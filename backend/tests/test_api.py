import json
from typing import Any

import pytest
from factories import NOON, listen

from arcana_musica.domain.sync import SyncState
from arcana_musica.handlers.api import PAGE_SIZE, Services, handle
from arcana_musica.repositories.listens import ListenRepository
from arcana_musica.repositories.sync_state import SyncStateRepository


class Api:
    def __init__(self, table: Any) -> None:
        self.started = 0
        self.services = Services(
            ListenRepository(table), SyncStateRepository(table), self._start, lambda: NOON
        )

    def _start(self) -> None:
        self.started += 1

    def call(self, route: str, body: Any = None, **query: str) -> tuple[int, Any]:
        event = {
            "routeKey": route,
            "queryStringParameters": query or None,
            "body": body if isinstance(body, str) else json.dumps(body),
            "requestContext": {"authorizer": {"jwt": {"claims": {"sub": "user-1"}}}},
        }
        response = handle(event, self.services)
        assert response["headers"]["cache-control"] == "no-store"
        return response["statusCode"], json.loads(response["body"])


@pytest.fixture
def api(table: Any) -> Api:
    return Api(table)


def sent(**changes: Any) -> dict[str, Any]:
    values = {"listenedAt": NOON - 60, "artist": "Artiste", "title": "Titre", "videoId": "abc-_1"}
    return values | changes


def test_me_returns_the_signed_in_user(api: Api) -> None:
    assert api.call("GET /api/me") == (200, {"id": "user-1"})


def test_unknown_route_is_not_found(api: Api) -> None:
    assert api.call("GET /api/unknown")[0] == 404


def test_history_is_paginated(api: Api) -> None:
    count = PAGE_SIZE + 5
    api.services.listens.save(listen(NOON - i * 60, f"Titre {i}") for i in range(count))

    _, first = api.call("GET /api/listens")
    _, second = api.call("GET /api/listens", before=first["next"])

    titles = [item["title"] for item in first["listens"] + second["listens"]]
    assert titles == [f"Titre {i}" for i in range(count)]
    assert second["next"] is None
    assert first["listens"][0] == {
        "id": f"{NOON}#listenbrainz#msid-Titre 0",
        "listenedAt": NOON,
        "artist": "Les Phares Imaginaires",
        "title": "Titre 0",
        "album": None,
        "source": "listenbrainz",
    }


def test_invalid_cursor_is_refused(api: Api) -> None:
    assert api.call("GET /api/listens", before="oops")[0] == 400


@pytest.mark.parametrize(
    ("state", "running", "error"),
    [
        (SyncState(), False, None),
        (SyncState(started_at=NOON - 5), True, None),
        (SyncState(started_at=NOON - 5, finished_at=NOON - 1), False, None),
        (
            SyncState(started_at=NOON - 9, finished_at=NOON, error="unavailable"),
            False,
            "unavailable",
        ),
        (SyncState(started_at=NOON - 5, error="unavailable"), True, None),
        (SyncState(started_at=NOON - 7200), False, "internal"),
    ],
)
def test_reports_the_synchronisation(
    api: Api, state: SyncState, running: bool, error: str | None
) -> None:
    api.services.sync_states.store(state)

    _, body = api.call("GET /api/sync")

    assert (body["running"], body["error"]) == (running, error)


def test_starts_a_synchronisation_unless_one_is_running(api: Api) -> None:
    assert api.call("POST /api/sync")[0] == 202
    assert api.started == 1

    api.services.sync_states.store(SyncState(started_at=NOON - 5))
    assert api.call("POST /api/sync")[0] == 202
    assert api.started == 1


def test_imports_takeout_listens_once(api: Api) -> None:
    body = {"listens": [sent(), sent(listenedAt=NOON - 3600)]}

    assert api.call("POST /api/imports/takeout", body) == (200, {"added": 2, "ignored": 0})
    assert api.call("POST /api/imports/takeout", body) == (200, {"added": 0, "ignored": 2})
    assert api.call("GET /api/listens")[1]["listens"][0]["source"] == "takeout"


@pytest.mark.parametrize(
    "body",
    [
        "not json",
        [],
        {},
        {"listens": []},
        {"listens": [sent()] * 201},
        {"listens": ["text"]},
        {"listens": [sent(artist=" ")]},
        {"listens": [sent(title="x" * 501)]},
        {"listens": [sent(listenedAt="yesterday")]},
        {"listens": [sent(listenedAt=NOON + 10**8)]},
        {"listens": [sent(videoId="a#b")]},
    ],
)
def test_refuses_an_invalid_import_as_a_whole(api: Api, body: Any) -> None:
    assert api.call("POST /api/imports/takeout", body)[0] == 400
    assert api.call("GET /api/listens")[1]["listens"] == []
