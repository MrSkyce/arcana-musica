"""HTTP API. API Gateway has already checked the access token."""

import json
from collections.abc import Callable
from typing import Any

type Event = dict[str, Any]
type Response = dict[str, Any]


def _json(status: int, body: object) -> Response:
    return {
        "statusCode": status,
        "headers": {"content-type": "application/json", "cache-control": "no-store"},
        "body": json.dumps(body, ensure_ascii=False),
    }


def get_me(event: Event) -> Response:
    claims = event["requestContext"]["authorizer"]["jwt"]["claims"]
    return _json(200, {"id": claims["sub"]})


ROUTES: dict[str, Callable[[Event], Response]] = {
    "GET /api/me": get_me,
}


def handler(event: Event, _context: object) -> Response:
    route = ROUTES.get(event["routeKey"])
    return route(event) if route else _json(404, {"error": "not_found"})
