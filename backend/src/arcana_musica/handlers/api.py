"""HTTP API. API Gateway has already checked the access token."""

import base64
import json
import os
import re
import time
from collections.abc import Callable
from dataclasses import dataclass
from functools import cache
from typing import Any

import boto3

from arcana_musica.domain.listens import Listen
from arcana_musica.domain.sync import DAY, SyncState
from arcana_musica.repositories.listens import ListenRepository
from arcana_musica.repositories.sync_state import SyncStateRepository

type Event = dict[str, Any]
type Response = dict[str, Any]

PAGE_SIZE = 50
MAX_IMPORT_SIZE = 200
MAX_TEXT_LENGTH = 500
CURSOR = re.compile(r"\d{10}#[a-z]+#.{1,200}")
YOUTUBE_ID = re.compile(r"[\w-]{1,20}")


@dataclass(frozen=True, slots=True)
class Services:
    listens: ListenRepository
    sync_states: SyncStateRepository
    start_sync: Callable[[], None]
    clock: Callable[[], int] = lambda: int(time.time())


class InvalidRequest(Exception):
    pass


def _json(status: int, body: object) -> Response:
    return {
        "statusCode": status,
        "headers": {"content-type": "application/json", "cache-control": "no-store"},
        "body": json.dumps(body, ensure_ascii=False),
    }


def get_me(event: Event, _services: Services) -> Response:
    claims = event["requestContext"]["authorizer"]["jwt"]["claims"]
    return _json(200, {"id": claims["sub"]})


def get_listens(event: Event, services: Services) -> Response:
    before = (event.get("queryStringParameters") or {}).get("before")
    if before is not None and not CURSOR.fullmatch(before):
        raise InvalidRequest
    page, following = services.listens.page(before, PAGE_SIZE)
    return _json(
        200,
        {
            "listens": [
                {
                    "id": listen.key,
                    "listenedAt": listen.listened_at,
                    "artist": listen.artist,
                    "title": listen.title,
                    "album": listen.album,
                    "source": listen.source,
                }
                for listen in page
            ],
            "next": following,
        },
    )


def get_sync(_event: Event, services: Services) -> Response:
    state = services.sync_states.load()
    running = state.is_running(services.clock())
    return _json(
        200,
        {
            "running": running,
            "succeededAt": state.succeeded_at,
            "error": None if running else _error(state),
            "historyComplete": state.backfill_done,
        },
    )


def _error(state: SyncState) -> str | None:
    # A run stopped by AWS never records its end.
    interrupted = state.started_at is not None and state.finished_at is None
    return "internal" if interrupted else state.error


def post_sync(_event: Event, services: Services) -> Response:
    if not services.sync_states.load().is_running(services.clock()):
        services.start_sync()
    return _json(202, {})


def post_takeout(event: Event, services: Services) -> Response:
    items = _body(event).get("listens")
    if not isinstance(items, list) or not 0 < len(items) <= MAX_IMPORT_SIZE:
        raise InvalidRequest
    latest = services.clock() + DAY
    listens = [_takeout_listen(item, latest) for item in items]
    added = services.listens.save(listens)
    return _json(200, {"added": added, "ignored": len(listens) - added})


def _takeout_listen(item: Any, latest: int) -> Listen:
    match item:
        case {
            "listenedAt": int(listened_at),
            "artist": str(artist),
            "title": str(title),
            "videoId": str(video_id),
        } if 0 < listened_at < latest and YOUTUBE_ID.fullmatch(video_id):
            return Listen(
                listened_at=listened_at,
                artist=_text(artist),
                title=_text(title),
                source="takeout",
                source_id=video_id,
            )
    raise InvalidRequest


def _text(value: str) -> str:
    text = value.strip()
    if not 0 < len(text) <= MAX_TEXT_LENGTH:
        raise InvalidRequest
    return text


def _body(event: Event) -> dict[str, Any]:
    try:
        raw = event.get("body") or ""
        body = json.loads(base64.b64decode(raw) if event.get("isBase64Encoded") else raw)
    except ValueError as error:
        raise InvalidRequest from error
    if not isinstance(body, dict):
        raise InvalidRequest
    return body


ROUTES: dict[str, Callable[[Event, Services], Response]] = {
    "GET /api/me": get_me,
    "GET /api/listens": get_listens,
    "GET /api/sync": get_sync,
    "POST /api/sync": post_sync,
    "POST /api/imports/takeout": post_takeout,
}


def handle(event: Event, services: Services) -> Response:
    route = ROUTES.get(event["routeKey"])
    if route is None:
        return _json(404, {"error": "not_found"})
    try:
        return route(event, services)
    except InvalidRequest:
        return _json(400, {"error": "invalid_request"})


@cache
def _services() -> Services:
    table = boto3.resource("dynamodb").Table(os.environ["TABLE_NAME"])
    lambda_client = boto3.client("lambda")

    def start_sync() -> None:
        lambda_client.invoke(FunctionName=os.environ["SYNC_FUNCTION_NAME"], InvocationType="Event")

    return Services(ListenRepository(table), SyncStateRepository(table), start_sync)


def handler(event: Event, _context: object) -> Response:
    return handle(event, _services())
