import json

from arcana_musica.handlers.api import handler


def test_me_returns_the_signed_in_user() -> None:
    event = {
        "routeKey": "GET /api/me",
        "requestContext": {"authorizer": {"jwt": {"claims": {"sub": "user-1"}}}},
    }

    response = handler(event, None)

    assert response["statusCode"] == 200
    assert json.loads(response["body"]) == {"id": "user-1"}
    assert response["headers"]["cache-control"] == "no-store"


def test_unknown_route_is_not_found() -> None:
    assert handler({"routeKey": "GET /api/unknown"}, None)["statusCode"] == 404
