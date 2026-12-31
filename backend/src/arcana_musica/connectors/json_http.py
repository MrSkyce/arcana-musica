"""Calls to the open services: patient with failures, and never faster than allowed."""

import json
import logging
import time
from collections.abc import Callable
from typing import Any

import urllib3

from arcana_musica.domain.sync import SourceError

logger = logging.getLogger(__name__)

MAX_WAIT_SECONDS = 60
MAX_BACKOFF_SECONDS = 8


class JsonHttp:
    def __init__(
        self,
        service: str,
        headers: dict[str, str],
        *,
        attempts: int = 4,
        before_request: Callable[[], None] = lambda: None,
        http: urllib3.PoolManager | None = None,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self._service = service
        self._headers = headers
        self._attempts = attempts
        self._before_request = before_request
        self._http = http or urllib3.PoolManager(timeout=30, retries=False)
        self._sleep = sleep

    def get(self, url: str, fields: dict[str, str] | None = None) -> Any:
        return self._request("GET", url, fields=fields, headers=self._headers)

    def post(self, url: str, body: object) -> Any:
        headers = {**self._headers, "Content-Type": "application/json"}
        return self._request("POST", url, body=json.dumps(body), headers=headers)

    def _request(self, method: str, url: str, **options: Any) -> Any:
        reason = "unavailable"
        for attempt in range(self._attempts):
            self._before_request()
            wait = float(min(2**attempt, MAX_BACKOFF_SECONDS))
            try:
                response = self._http.request(method, url, **options)
            except urllib3.exceptions.HTTPError as error:
                self._warn("no response", type(error).__name__)
                reason = "unavailable"
            else:
                if response.status == 200:
                    if response.headers.get("X-RateLimit-Remaining") == "0":
                        self._sleep(_requested_wait(response))
                    try:
                        return json.loads(response.data)
                    except ValueError:
                        # An overloaded service may send an error page as a success.
                        self._warn("not JSON, bytes:", len(response.data))
                        reason = "unavailable"
                else:
                    self._warn("status", response.status)
                    reason = _reason(response.status)
                if reason not in ("unavailable", "rate_limited"):
                    raise SourceError(reason)
                # The server knows better than us how long to wait.
                wait = _requested_wait(response) or wait
            if attempt < self._attempts - 1:
                self._sleep(wait)
        raise SourceError(reason)

    def _warn(self, what: str, detail: object) -> None:
        # Never log a URL nor a content: they tell what the user listens to.
        logger.warning("%s: %s %s", self._service, what, detail)


def _reason(status: int) -> str:
    if status == 429:
        return "rate_limited"
    if status >= 500:
        return "unavailable"
    return {401: "unauthorized", 404: "not_found"}.get(status, "unexpected_response")


def _requested_wait(response: urllib3.BaseHTTPResponse) -> float:
    headers = response.headers
    value = headers.get("X-RateLimit-Reset-In") or headers.get("Retry-After") or ""
    return float(min(int(value), MAX_WAIT_SECONDS)) if value.isdigit() else 0.0
