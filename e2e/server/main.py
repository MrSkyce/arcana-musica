"""Serves the built site with its API on one port, and the sign-in service on the next one.

The second port also lets the tests prepare what they need, under /control/.
"""

import json
import mimetypes
import re
import sys
import threading
from base64 import b64decode, urlsafe_b64encode
from hashlib import md5, sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from secrets import token_urlsafe
from typing import Any, ClassVar
from urllib.parse import parse_qsl, urlencode, urlsplit

from arcana_infra.security_policy import security_policy
from arcana_musica.handlers.api import ROUTES
from cloud import Cloud

DIST = Path(__file__).parents[2] / "frontend" / "dist"
CLIENT_ID = "e2e"
# The only date of this form in the site.
RELEASED = re.compile(rb"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:Z|[+-]\d\d:\d\d)")


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def reply(self, status: int, body: bytes = b"", **headers: str) -> None:
        self.send_response(status)
        for name, value in headers.items():
            self.send_header(name.replace("_", "-"), value)
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def body(self) -> str:
        return self.rfile.read(int(self.headers.get("content-length") or 0)).decode()

    def handle_request(self) -> None:
        raise NotImplementedError

    def do_GET(self) -> None:
        self.handle_request()

    do_POST = do_PUT = do_PATCH = do_DELETE = do_OPTIONS = do_GET

    def log_message(self, *_: Any) -> None:
        """Silent."""


class SignIn(Handler):
    """The part of Cognito that the application uses. PKCE is really checked."""

    cloud: ClassVar[Cloud]
    site: ClassVar[str]
    codes: ClassVar[dict[str, dict[str, str]]] = {}
    access: ClassVar[set[str]] = set()
    refresh: ClassVar[set[str]] = set()

    def handle_request(self) -> None:
        address, body = urlsplit(self.path), self.body()
        query = dict(parse_qsl(address.query))
        match address.path:
            case "/oauth2/authorize":
                code = token_urlsafe()
                self.codes[code] = query
                answer = urlencode({"code": code, "state": query["state"]})
                self.reply(302, location=f"{query['redirect_uri']}?{answer}")
            case "/oauth2/token":
                self._give_tokens(dict(parse_qsl(body)))
            case "/oauth2/revoke":
                self.refresh.discard(dict(parse_qsl(body)).get("token", ""))
                self._send(200, {})
            case "/logout":
                self.reply(302, location=query["logout_uri"])
            case path if path.startswith("/control/"):
                self._control(path.removeprefix("/control/"), json.loads(body or "{}"))
            case _:
                self._send(404, {})

    def _give_tokens(self, form: dict[str, str]) -> None:
        if form["grant_type"] == "authorization_code":
            asked = self.codes.pop(form["code"], {})
            digest = sha256(form["code_verifier"].encode()).digest()
            proof = urlsafe_b64encode(digest).decode().rstrip("=")
            valid = asked.get("code_challenge_method") == "S256" and proof == asked.get(
                "code_challenge"
            )
        else:
            valid = form["refresh_token"] in self.refresh
        if not valid:
            self._send(400, {"error": "invalid_grant"})
            return
        access, refresh = token_urlsafe(), token_urlsafe()
        self.access.add(access)
        self.refresh.add(refresh)
        claims = {"sub": "user", "iss": "e2e", "aud": CLIENT_ID, "exp": 9_999_999_999, "iat": 1}
        parts = [json.dumps({"alg": "none"}), json.dumps(claims), "signature"]
        identity = ".".join(urlsafe_b64encode(part.encode()).decode().rstrip("=") for part in parts)
        self._send(
            200,
            {
                "access_token": access,
                "refresh_token": refresh,
                "id_token": identity,
                "token_type": "Bearer",
                "expires_in": 3600,
            },
        )

    def _control(self, action: str, body: dict[str, Any]) -> None:
        match action:
            case "reset":
                self.cloud.reset()
                Site.files = Site.built
                for tokens in (self.codes, self.access, self.refresh):
                    tokens.clear()
            case "listens":
                for listen in body["listens"]:
                    self.cloud.world.add_listen(
                        listen["artist"], listen["title"], listen["listenedAt"]
                    )
            case "failures":
                self.cloud.world.failures = body
            case "job":
                self.cloud.run_job(body.get("tasks"))
            case "next-day":
                self.cloud.forget_discovery_date()
            case "previous-rules":
                self.cloud.forget_matches()
            case "publish":
                Site.publish(body["name"], body.get("released"))
            case "end-sessions":
                self.access.clear()
                self.refresh.clear()
            case "state":
                pass
            case _:
                self._send(404, {})
                return
        self._send(200, {"errors": self.cloud.errors, "sessions": len(self.refresh)})

    def _send(self, status: int, content: Any) -> None:
        headers = {"access_control_allow_origin": self.site, "content_type": "application/json"}
        self.reply(status, json.dumps(content).encode(), **headers)


class Site(Handler):
    """What CloudFront and API Gateway do."""

    cloud: ClassVar[Cloud]
    login_url: ClassVar[str]
    built: ClassVar[dict[str, bytes]] = {}
    files: ClassVar[dict[str, bytes]] = {}
    routes: ClassVar[list[tuple[str, re.Pattern[str]]]] = [
        (route, re.compile(re.sub(r"\{(\w+)\}", r"(?P<\1>[^/]+)", route)))
        # The exact paths first.
        for route in sorted(ROUTES, key=lambda route: "{" in route)
    ]

    @classmethod
    def publish(cls, name: str, released: str | None) -> None:
        """A new version: its main script has another name, as after any change."""
        page = cls.built["/index.html"]
        script = re.findall(rb"/assets/(index-[^\"]+)\.js", page)[0]
        revision = md5(page, usedforsecurity=False).hexdigest().encode()
        new = {
            path.replace(script.decode(), name): content.replace(script, name.encode()).replace(
                revision, name.encode()
            )
            if path.endswith((".html", ".js"))
            else content
            for path, content in cls.built.items()
        }
        if released:
            main = f"/assets/{name}.js"
            new[main] = RELEASED.sub(released.encode(), new[main])
        # The old scripts stay, for the pages that still run the old version.
        cls.files = cls.files | new

    def handle_request(self) -> None:
        path = urlsplit(self.path).path
        if path.startswith("/api/"):
            self._api(path)
            return
        if path == "/config.json":
            config = {"loginUrl": self.login_url, "clientId": CLIENT_ID}
            self._file(path, json.dumps(config).encode())
            return
        # Every page of the application is the same file.
        name = path if "." in path.rsplit("/", 1)[-1] else "/index.html"
        if name in self.files:
            self._file(name, self.files[name])
        else:
            self.reply(403)

    def _file(self, name: str, content: bytes) -> None:
        kind = mimetypes.guess_type(name)[0] or "application/octet-stream"
        self.reply(
            200,
            content,
            content_type="application/manifest+json" if name.endswith(".webmanifest") else kind,
            content_security_policy=security_policy(self.login_url),
            cache_control="no-cache",
        )

    def _api(self, path: str) -> None:
        body = self.body()
        token = self.headers.get("authorization", "").removeprefix("Bearer ")
        if token not in SignIn.access:
            self.reply(401, b"{}")
            return
        asked = f"{self.command} {path}"
        found = next(
            (
                (route, match)
                for route, pattern in self.routes
                if (match := pattern.fullmatch(asked))
            ),
            None,
        )
        if found is None:
            self.reply(404, b"{}")
            return
        route, match = found
        response = self.cloud.call_api(
            {
                "routeKey": route,
                "headers": {name.lower(): value for name, value in self.headers.items()},
                "pathParameters": match.groupdict() or None,
                "queryStringParameters": dict(parse_qsl(urlsplit(self.path).query)) or None,
                "body": body,
                "requestContext": {"authorizer": {"jwt": {"claims": {"sub": "user"}}}},
            }
        )
        content = response["body"].encode()
        if response.get("isBase64Encoded"):
            content = b64decode(content)
        headers = {name.replace("-", "_"): value for name, value in response["headers"].items()}
        self.reply(response["statusCode"], content, **headers)


def main(port: int) -> None:
    if not DIST.exists():
        sys.exit("Build the site first: npm run build --workspace frontend")
    site, login = f"http://localhost:{port}", f"http://localhost:{port + 1}"
    Site.cloud = SignIn.cloud = Cloud()
    Site.login_url, SignIn.site = login, site
    Site.files = Site.built = {
        f"/{file.relative_to(DIST)}": file.read_bytes()
        for file in DIST.rglob("*")
        if file.is_file()
    }
    servers = [
        ThreadingHTTPServer(("127.0.0.1", port), Site),
        ThreadingHTTPServer(("127.0.0.1", port + 1), SignIn),
    ]
    threading.Thread(target=servers[1].serve_forever, daemon=True).start()
    print("ready", flush=True)
    servers[0].serve_forever()


if __name__ == "__main__":
    main(int(sys.argv[1]))
