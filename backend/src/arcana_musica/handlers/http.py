"""Reading requests and writing answers."""

import base64
import gzip
import json
import re
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any
from urllib.parse import unquote

from arcana_musica.connectors.musicbrainz import MusicBrainz
from arcana_musica.domain.catalog import Credit
from arcana_musica.domain.enrichment import TaskQueue
from arcana_musica.repositories.catalog import CatalogRepository
from arcana_musica.repositories.discovery import DiscoveryRepository, DismissalRepository
from arcana_musica.repositories.genres import GenreRepository
from arcana_musica.repositories.library import LibraryRepository
from arcana_musica.repositories.listens import ListenRepository
from arcana_musica.repositories.matches import AttachmentReader, CorrectionRepository
from arcana_musica.repositories.sync_state import SyncStateRepository
from arcana_musica.repositories.task_pace import TaskPace

type Event = dict[str, Any]
type Response = dict[str, Any]

MAX_TEXT_LENGTH = 500
MBID = re.compile(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}")
# Below, compressing takes longer than sending.
COMPRESSED_FROM = 10_000


@dataclass(frozen=True, slots=True)
class Services:
    listens: ListenRepository
    sync_states: SyncStateRepository
    start_sync: Callable[[], None]
    attachments: AttachmentReader
    corrections: CorrectionRepository
    catalog: CatalogRepository
    library: LibraryRepository
    discovery: DiscoveryRepository
    dismissals: DismissalRepository
    genres: GenreRepository
    musicbrainz: MusicBrainz
    queue: TaskQueue
    pace: TaskPace
    clock: Callable[[], int]


class InvalidRequest(Exception):
    pass


class NotFound(Exception):
    pass


def answer(status: int, body: object) -> Response:
    return {
        "statusCode": status,
        "headers": {"content-type": "application/json", "cache-control": "no-store"},
        "body": json.dumps(body, ensure_ascii=False, separators=(",", ":")),
    }


def compressed(event: Event, response: Response) -> Response:
    accepted = event.get("headers", {}).get("accept-encoding", "")
    if len(response["body"]) < COMPRESSED_FROM or "gzip" not in accepted:
        return response
    return response | {
        "headers": response["headers"] | {"content-encoding": "gzip"},
        "body": base64.b64encode(gzip.compress(response["body"].encode())).decode(),
        "isBase64Encoded": True,
    }


def read_body(event: Event) -> dict[str, Any]:
    try:
        raw = event.get("body") or ""
        body = json.loads(base64.b64decode(raw) if event.get("isBase64Encoded") else raw)
    except ValueError as error:
        raise InvalidRequest from error
    if not isinstance(body, dict):
        raise InvalidRequest
    return body


def read_query(event: Event, name: str) -> str:
    return str((event.get("queryStringParameters") or {}).get(name, ""))


def read_path(event: Event, name: str = "id") -> str:
    return unquote(str((event.get("pathParameters") or {}).get(name, "")))


def read_mbid(event: Event) -> str:
    return mbid(read_path(event))


def mbid(value: object) -> str:
    if not isinstance(value, str) or not MBID.fullmatch(value):
        raise InvalidRequest
    return value


def text(value: object, longest: int = MAX_TEXT_LENGTH) -> str:
    shown = value.strip() if isinstance(value, str) else ""
    if not 0 < len(shown) <= longest:
        raise InvalidRequest
    return shown


def show_credits(artists: tuple[Credit, ...]) -> list[dict[str, str | None]]:
    """An artist typed by hand has no page: its identifier is null."""
    return [{"id": artist.mbid or None, "name": artist.name} for artist in artists]
