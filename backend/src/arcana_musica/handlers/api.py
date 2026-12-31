"""HTTP API. API Gateway has already checked the access token."""

import base64
import json
import os
import re
import time
from collections.abc import Callable
from dataclasses import asdict, dataclass
from functools import cache
from typing import Any

import boto3

from arcana_musica.connectors.musicbrainz import MusicBrainz
from arcana_musica.domain.catalog import Match, Relation
from arcana_musica.domain.enrichment import FRESH_SECONDS, Attachment, Task, TaskQueue, TrackName
from arcana_musica.domain.listens import Listen
from arcana_musica.domain.sync import DAY, SourceError, SyncState
from arcana_musica.repositories.catalog import ArtistRecord, CatalogRepository
from arcana_musica.repositories.listens import ListenRepository
from arcana_musica.repositories.matches import AttachmentReader, CorrectionRepository
from arcana_musica.repositories.request_slots import RequestSlots
from arcana_musica.repositories.sync_state import SyncStateRepository
from arcana_musica.repositories.task_queue import SqsTaskQueue

type Event = dict[str, Any]
type Response = dict[str, Any]

PAGE_SIZE = 50
MAX_IMPORT_SIZE = 200
MAX_TEXT_LENGTH = 500
CURSOR = re.compile(r"\d{10}#[a-z]+#.{1,200}")
YOUTUBE_ID = re.compile(r"[\w-]{1,20}")
MBID = re.compile(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}")
LATEST_LISTENS = 10
# The user is waiting: better to give up soon.
INTERACTIVE_ATTEMPTS = 4


@dataclass(frozen=True, slots=True)
class Services:
    listens: ListenRepository
    sync_states: SyncStateRepository
    start_sync: Callable[[], None]
    attachments: AttachmentReader
    corrections: CorrectionRepository
    catalog: CatalogRepository
    musicbrainz: MusicBrainz
    queue: TaskQueue
    clock: Callable[[], int] = lambda: int(time.time())


class InvalidRequest(Exception):
    pass


class NotFound(Exception):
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
    attachments = services.attachments.of({listen.track_key for listen in page})
    return _json(
        200,
        {
            "listens": [_listen(listen, attachments.get(listen.track_key)) for listen in page],
            "next": following,
        },
    )


def _listen(listen: Listen, attachment: Attachment | None) -> dict[str, Any]:
    match = attachment.match if attachment else None
    return {
        "id": listen.key,
        "listenedAt": listen.listened_at,
        "artist": listen.artist,
        "title": listen.title,
        "album": listen.album or (match.album if match else None),
        "source": listen.source,
        "recognition": _recognition(attachment),
        "artists": _credits(match),
    }


def _recognition(attachment: Attachment | None) -> str:
    if attachment is None:
        return "pending"
    if attachment.match is None:
        return "unmatched"
    return "corrected" if attachment.corrected else "matched"


def _credits(match: Match | None) -> list[dict[str, str]]:
    return [{"id": credit.mbid, "name": credit.name} for credit in match.artists] if match else []


def get_artist(event: Event, services: Services) -> Response:
    mbid, record = _find_artist(_mbid(event), services)
    listens, name = _listens_of(mbid, services)
    artist = record.artist if record else None
    if artist is None and name is None:
        raise NotFound
    related = {relation.mbid for relation in artist.relations} if artist else set()
    others = services.catalog.artists(related)
    return _json(
        200,
        {
            "id": mbid,
            "name": artist.name if artist else name,
            # A source that knows nothing more will not be asked again soon.
            "pending": record is None or not record.complete,
            "solo": artist.solo if artist else False,
            "country": artist.country if artist else None,
            "genres": artist.genres if artist else [],
            "summary": asdict(record.summary) if record and record.summary else None,
            "relations": [
                _relation(relation, others.get(relation.mbid), mbid)
                for relation in (artist.relations if artist else ())
            ],
            "albums": [asdict(album) for album in services.catalog.albums(mbid)],
            "listenCount": len(listens),
            "latestListens": listens[:LATEST_LISTENS],
        },
    )


def _find_artist(mbid: str, services: Services) -> tuple[str, ArtistRecord | None]:
    record = services.catalog.artists([mbid]).get(mbid)
    if record and record.merged_into:
        return record.merged_into, services.catalog.artists([record.merged_into]).get(
            record.merged_into
        )
    return mbid, record


def _listens_of(mbid: str, services: Services) -> tuple[list[dict[str, Any]], str | None]:
    """Newest first, with the name of the artist when a listen gives it."""
    aliases = services.catalog.merged_into(mbid) | {mbid}
    names: dict[str, str] = {}
    for key, attachment in services.attachments.all().items():
        for credit in attachment.match.artists if attachment.match else ():
            if credit.mbid in aliases:
                names[key] = credit.name
    if not names:
        return [], None
    listens = [listen for listen in services.listens.everything() if listen.track_key in names]
    listens.sort(key=lambda listen: listen.key, reverse=True)
    shown = [
        {"id": listen.key, "listenedAt": listen.listened_at, "title": listen.title}
        for listen in listens
    ]
    return shown, next(iter(names.values()))


def _relation(relation: Relation, other: ArtistRecord | None, mbid: str) -> dict[str, Any]:
    bands = other.artist.relations if other and other.artist and relation.solo else ()
    return {
        "kind": relation.kind,
        "id": relation.mbid,
        "name": relation.name,
        "outgoing": relation.outgoing,
        "roles": relation.roles,
        "periods": [asdict(period) for period in relation.periods],
        "current": not relation.periods or any(not period.ended for period in relation.periods),
        "otherBands": [
            {"id": band.mbid, "name": band.name}
            for band in bands
            if band.outgoing and band.mbid != mbid
        ],
    }


def refresh_artist(event: Event, services: Services) -> Response:
    services.queue.send([Task("artist", mbid=_mbid(event), force=True)])
    return _json(202, {})


def get_tracks(event: Event, services: Services) -> Response:
    mbid, now = _mbid(event), services.clock()
    known = services.catalog.tracks(mbid)
    if known is None or now - known[1] >= FRESH_SECONDS:
        try:
            tracks = services.musicbrainz.tracks(mbid)
        except SourceError:
            # Old data is better than none.
            if known is None:
                raise
            tracks = known[0]
        else:
            services.catalog.save_tracks(mbid, tracks, now)
    else:
        tracks = known[0]
    return _json(200, {"tracks": [asdict(track) for track in tracks]})


def get_unmatched(_event: Event, services: Services) -> Response:
    unmatched = {
        key for key, attachment in services.attachments.all().items() if attachment.match is None
    }
    groups: dict[str, list[Listen]] = {}
    for listen in services.listens.everything() if unmatched else ():
        if listen.track_key in unmatched:
            groups.setdefault(listen.track_key, []).append(listen)
    tracks = [
        {
            "artist": listens[0].artist,
            "title": listens[0].title,
            "listenCount": len(listens),
            "latest": max(listen.listened_at for listen in listens),
        }
        for listens in groups.values()
    ]
    tracks.sort(key=lambda track: (track["listenCount"], track["latest"]), reverse=True)
    return _json(200, {"tracks": tracks})


def get_suggestions(event: Event, services: Services) -> Response:
    query = event.get("queryStringParameters") or {}
    matches = services.musicbrainz.suggest(
        _text(query.get("artist", "")), _text(query.get("title", ""))
    )
    # The same track on the same album is only useful once.
    distinct = {(match.title, match.artists, match.release_group_mbid): match for match in matches}
    return _json(200, {"tracks": [_suggestion(match) for match in distinct.values()]})


def _suggestion(match: Match) -> dict[str, Any]:
    return {
        "id": match.recording_mbid,
        "title": match.title,
        "artists": _credits(match),
        "album": match.album,
    }


def put_correction(event: Event, services: Services) -> Response:
    match _body(event):
        case {"artist": str(artist), "title": str(title), "recordingId": str(mbid)} if (
            MBID.fullmatch(mbid)
        ):
            name = TrackName(_text(artist), _text(title))
        case _:
            raise InvalidRequest
    # Read from the source rather than trusted from the request.
    chosen = services.musicbrainz.recording(mbid)
    services.corrections.save(name, chosen, services.clock())
    services.queue.send(Task("artist", mbid=credit.mbid) for credit in chosen.artists)
    return _json(200, _suggestion(chosen))


def _mbid(event: Event) -> str:
    mbid: str = (event.get("pathParameters") or {}).get("id", "")
    if not MBID.fullmatch(mbid):
        raise InvalidRequest
    return mbid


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
    "GET /api/listens/unmatched": get_unmatched,
    "GET /api/artists/{id}": get_artist,
    "POST /api/artists/{id}/refresh": refresh_artist,
    "GET /api/albums/{id}/tracks": get_tracks,
    "GET /api/tracks/suggestions": get_suggestions,
    "PUT /api/corrections": put_correction,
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
    except NotFound:
        return _json(404, {"error": "not_found"})
    except SourceError as error:
        if error.reason == "not_found":
            return _json(404, {"error": "not_found"})
        return _json(502, {"error": "source_unavailable"})


@cache
def _services() -> Services:
    table = boto3.resource("dynamodb").Table(os.environ["TABLE_NAME"])
    lambda_client = boto3.client("lambda")

    def start_sync() -> None:
        lambda_client.invoke(FunctionName=os.environ["SYNC_FUNCTION_NAME"], InvocationType="Event")

    return Services(
        ListenRepository(table),
        SyncStateRepository(table),
        start_sync,
        AttachmentReader(table),
        CorrectionRepository(table),
        CatalogRepository(table),
        MusicBrainz(
            os.environ["USER_AGENT"],
            RequestSlots(table, "musicbrainz").wait,
            attempts=INTERACTIVE_ATTEMPTS,
        ),
        SqsTaskQueue(boto3.client("sqs"), os.environ["QUEUE_URL"]),
    )


def handler(event: Event, _context: object) -> Response:
    return handle(event, _services())
