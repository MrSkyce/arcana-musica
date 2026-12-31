"""Runs the CloudFront function with Node.js, which CDK needs anyway."""

import json
import subprocess
from typing import Any

import pytest

from arcana_infra.web import VIEWER_REQUEST

DOMAIN = "music.apps.example.com"


def run(host: str, uri: str) -> dict[str, Any]:
    event = {"request": {"uri": uri, "headers": {"host": {"value": host}}}}
    script = (
        f"{VIEWER_REQUEST % json.dumps(DOMAIN)}"
        f"\nconsole.log(JSON.stringify(handler({json.dumps(event)})))"
    )
    output = subprocess.run(["node", "-e", script], capture_output=True, check=True)  # noqa: S603, S607
    result: dict[str, Any] = json.loads(output.stdout)
    return result


def test_other_hosts_are_redirected_to_the_domain() -> None:
    result = run("d111111abcdef8.cloudfront.net", "/library")

    assert result["statusCode"] == 301
    assert result["headers"]["location"]["value"] == f"https://{DOMAIN}/library"


@pytest.mark.parametrize(
    ("uri", "served"),
    [
        ("/", "/index.html"),
        ("/library", "/index.html"),
        ("/assets/index-abc.js", "/assets/index-abc.js"),
        ("/config.json", "/config.json"),
    ],
)
def test_application_routes_serve_the_single_page(uri: str, served: str) -> None:
    assert run(DOMAIN, uri)["uri"] == served
