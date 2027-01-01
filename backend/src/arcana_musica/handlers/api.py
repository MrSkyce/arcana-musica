"""HTTP API. API Gateway has already checked the access token."""

import os
import re
import time
from collections.abc import Callable
from dataclasses import asdict
from functools import cache
from typing import Any

import boto3

from arcana_musica.connectors.musicbrainz import MusicBrainz
from arcana_musica.domain.attachments import artist_key
from arcana_musica.domain.catalog import Credit, FoundAlbum, Match, Relation, RelationKind
from arcana_musica.domain.enrichment import FRESH_SECONDS, Attachment, Task, TrackName, searches
from arcana_musica.domain.library import Entry, Key, average
from arcana_musica.domain.listens import Listen
from arcana_musica.domain.sync import DAY, SourceError, SyncState
from arcana_musica.handlers import constellation, discovery, genres, library
from arcana_musica.handlers.http import (
    Event,
    InvalidRequest,
    NotFound,
    Response,
    Services,
    answer,
    compressed,
    mbid,
    read_body,
    read_mbid,
    read_query,
    show_credits,
    text,
)
from arcana_musica.repositories.catalog import ArtistRecord, CatalogRepository
from arcana_musica.repositories.discovery import DiscoveryRepository, DismissalRepository
from arcana_musica.repositories.genres import GenreRepository
from arcana_musica.repositories.library import LibraryRepository
from arcana_musica.repositories.listens import ListenRepository
from arcana_musica.repositories.matches import AttachmentReader, CorrectionRepository
from arcana_musica.repositories.request_slots import RequestSlots
from arcana_musica.repositories.sync_state import SyncStateRepository
from arcana_musica.repositories.task_pace import TaskPace
from arcana_musica.repositories.task_queue import SqsTaskQueue

PAGE_SIZE = 50
MAX_IMPORT_SIZE = 200
CURSOR = re.compile(r"\d{10}#[a-z]+#.{1,200}")
YOUTUBE_ID = re.compile(r"[\w-]{1,20}")
# The user is waiting: better to give up soon.
INTERACTIVE_ATTEMPTS = 4


def get_me(event: Event, _services: Services) -> Response:
    claims = event["requestContext"]["authorizer"]["jwt"]["claims"]
    return answer(200, {"id": claims["sub"]})


def get_listens(event: Event, services: Services) -> Response:
    before = read_query(event, "before") or None
    if before is not None and not CURSOR.fullmatch(before):
        raise InvalidRequest
    page, following = services.listens.page(before, PAGE_SIZE)
    tracks = {listen.track_key for listen in page if not listen.is_album}
    attachments = services.attachments.of(tracks)
    keys: list[Key] = [
        ("album", listen.release_group_mbid)
        for listen in page
        if listen.is_album and listen.release_group_mbid
    ]
    keys += [("track", item.match.recording_mbid) for item in attachments.values() if item.match]
    entries = services.library.some(keys)
    return answer(
        200,
        {
            "listens": [
                _album_listen(
                    listen,
                    entries.get(("album", listen.release_group_mbid or "")),
                    attachments.albums.get(listen.release_group_mbid or ""),
                )
                if listen.is_album
                else _listen(listen, attachments.get(listen.track_key), entries)
                for listen in page
            ],
            "next": following,
        },
    )


def _listen(
    listen: Listen, attachment: Attachment | None, entries: dict[Key, Entry]
) -> dict[str, Any]:
    match = attachment.match if attachment else None
    entry = entries.get(("track", match.recording_mbid)) if match else None
    return {
        **_origin(listen),
        "album": _album_name(listen, attachment),
        "recognition": _recognition(attachment),
        "artists": _artists(attachment),
        "trackId": match.recording_mbid if match else None,
        "albumId": None,
        "foundAlbumId": _found_album_id(attachment),
        "loved": entry is not None and entry.status == "loved",
    }


def _album_name(listen: Listen, attachment: Attachment | None) -> str | None:
    if attachment and attachment.album:
        return attachment.album.album.title
    found = attachment.match.album if attachment and attachment.match else None
    # The choice of the user comes before what the source says.
    return found or listen.album if attachment and attachment.corrected else listen.album or found


def _found_album_id(attachment: Attachment | None) -> str | None:
    """The album that can be corrected. A corrected track keeps the one chosen with it."""
    if attachment is None or attachment.match is None or attachment.corrected:
        return None
    if attachment.album:
        return attachment.album.album.mbid
    return attachment.match.release_group_mbid


def _album_listen(listen: Listen, entry: Entry | None, chosen: FoundAlbum | None) -> dict[str, Any]:
    artists = chosen.artists if chosen else entry.artists if entry else ()
    return {
        **_origin(listen),
        "title": chosen.album.title if chosen else listen.title,
        "album": None,
        "recognition": "typed",
        "artists": show_credits(artists),
        "trackId": None,
        "albumId": chosen.album.mbid if chosen else listen.release_group_mbid,
        "foundAlbumId": None,
        "loved": False,
    }


def _origin(listen: Listen) -> dict[str, Any]:
    return {
        "id": listen.key,
        "listenedAt": listen.listened_at,
        "artist": listen.artist,
        "title": listen.title,
        "source": listen.source,
    }


def _recognition(attachment: Attachment | None) -> str:
    if attachment is None or not attachment.is_searched:
        return "pending"
    if attachment.match is None:
        return "unmatched"
    chosen = attachment.corrected or attachment.artist or attachment.album
    return "corrected" if chosen else "matched"


def _artists(attachment: Attachment | None) -> list[dict[str, str | None]]:
    if attachment and attachment.match:
        return show_credits(attachment.match.artists)
    return show_credits((attachment.artist,)) if attachment and attachment.artist else []


def get_artist(event: Event, services: Services) -> Response:
    mbid, record = _find_artist(read_mbid(event), services)
    shelf, _ = library.load(services)
    item = shelf.get("artist", mbid)
    artist = record.artist if record else None
    name = artist.name if artist else item.name if item else None
    if name is None and record is None:
        # Another band of a member, or a proposal.
        name = services.catalog.name_in_relations(mbid) or services.discovery.name_of(mbid)
    if name is None:
        raise NotFound
    # A source that knows nothing more will not be asked again soon.
    pending = record is None or not record.complete
    if pending:
        # Nothing else asks for artists that are neither listened to nor chosen.
        services.queue.send([Task("artist", mbid=mbid)])
    related = {relation.mbid for relation in artist.relations} if artist else set()
    others = services.catalog.artists(related)
    ratings = average(shelf.ratings_of(mbid))
    return answer(
        200,
        {
            "id": mbid,
            "name": name,
            "pending": pending,
            "solo": artist.solo if artist else False,
            "country": artist.country if artist else None,
            "genres": artist.genres if artist else [],
            "summary": asdict(record.summary) if record and record.summary else None,
            "relations": [
                _relation(relation, others.get(relation.mbid), mbid)
                for relation in (artist.relations if artist else ())
            ],
            "albums": [
                asdict(album)
                | {
                    "personal": library.personal(
                        "album", album.mbid, shelf.get("album", album.mbid)
                    )
                }
                for album in services.catalog.albums(mbid)
            ],
            "personal": library.personal("artist", mbid, item),
            "average": {"rating": ratings[0], "count": ratings[1]} if ratings else None,
            "listenCount": len(item.listens) if item else 0,
            "heard": [
                {
                    "kind": element.kind,
                    # A track that was not found has no page.
                    "id": element.id or None,
                    "name": element.name,
                    "listenCount": len(times),
                    "latest": times[0].listened_at,
                }
                for element, times in shelf.heard_of(mbid)
            ],
        },
    )


def _find_artist(mbid: str, services: Services) -> tuple[str, ArtistRecord | None]:
    record = services.catalog.artists([mbid]).get(mbid)
    if record and record.merged_into:
        return record.merged_into, services.catalog.artists([record.merged_into]).get(
            record.merged_into
        )
    return mbid, record


def _relation(relation: Relation, other: ArtistRecord | None, mbid: str) -> dict[str, Any]:
    others = other.artist.relations if other and other.artist and relation.solo else ()

    def named(kind: RelationKind) -> list[dict[str, str]]:
        return [
            {"id": found.mbid, "name": found.name}
            for found in others
            if found.kind == kind and found.outgoing and found.mbid != mbid
        ]

    return {
        "kind": relation.kind,
        "id": relation.mbid,
        "name": relation.name,
        "solo": relation.solo,
        "outgoing": relation.outgoing,
        "roles": relation.roles,
        "periods": [asdict(period) for period in relation.periods],
        "current": not relation.periods or any(not period.ended for period in relation.periods),
        "otherBands": named("member"),
        # A stage name may have its own records, but it is not a band.
        "otherNames": named("alias"),
    }


def refresh_artist(event: Event, services: Services) -> Response:
    services.queue.send([Task("artist", mbid=read_mbid(event), force=True)])
    return answer(202, {})


def get_tracks(event: Event, services: Services) -> Response:
    mbid, now = read_mbid(event), services.clock()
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
    shelf, _ = library.load(services)
    # The screen follows the status of this album by itself, as soon as the user changes it.
    elsewhere = library.listened_tracks(services, shelf, but=mbid)
    return answer(200, {"tracks": library.show_tracks(mbid, tracks, shelf, elsewhere)})


def get_updates(_event: Event, services: Services) -> Response:
    """What the background job still has to read, and about how long it will take."""
    waiting = services.queue.size()
    seconds = waiting * services.pace.milliseconds() // 1000
    return answer(200, {"waiting": waiting, "seconds": seconds})


def get_unmatched(_event: Event, services: Services) -> Response:
    attachments = services.attachments.all()
    groups: dict[str, list[Listen]] = {}
    for listen in services.listens.everything():
        if not listen.is_album and _recognition(attachments.get(listen.track_key)) == "unmatched":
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
    return answer(200, {"tracks": tracks})


def get_suggestions(event: Event, services: Services) -> Response:
    matches = services.musicbrainz.suggest(
        text(read_query(event, "artist")), text(read_query(event, "title"))
    )
    # The same track on the same album is only useful once.
    distinct = {(match.title, match.artists, match.release_group_mbid): match for match in matches}
    return answer(200, {"tracks": [_suggestion(match) for match in distinct.values()]})


def _suggestion(match: Match) -> dict[str, Any]:
    return {
        "id": match.recording_mbid,
        "title": match.title,
        "artists": show_credits(match.artists),
        "album": match.album,
    }


def put_correction(event: Event, services: Services) -> Response:
    """What is chosen is read from the source, rather than trusted from the request."""
    body = read_body(event)
    match body.get("kind"):
        case "track":
            return _correct_track(body, services)
        case "artist":
            return _correct_artist(body, services)
        case "album":
            return _correct_album(body, services)
    raise InvalidRequest


def _correct_track(body: dict[str, Any], services: Services) -> Response:
    name = TrackName(text(body.get("artist")), text(body.get("title")))
    chosen = services.musicbrainz.recording(mbid(body.get("chosenId")))
    services.corrections.save(name, chosen, services.clock())
    services.queue.send(Task("artist", mbid=credit.mbid) for credit in chosen.artists)
    return answer(200, _chosen(chosen))


def _correct_artist(body: dict[str, Any], services: Services) -> Response:
    """Shown at once. The tracks are then searched among those of this artist."""
    name, now = text(body.get("artist")), services.clock()
    found = services.musicbrainz.artist(mbid(body.get("chosenId")))
    chosen = Credit(found.mbid, found.name)
    services.corrections.save_artist(name, chosen, now)
    names = {
        listen.track_key: TrackName(listen.artist, listen.title)
        for listen in services.listens.everything()
        if not listen.is_album and artist_key(listen.artist) == artist_key(name)
    }
    tasks = searches(names.values(), services.attachments.of(names), now)
    services.queue.send([Task("artist", mbid=chosen.mbid), *tasks])
    return answer(200, _chosen(chosen))


def _correct_album(body: dict[str, Any], services: Services) -> Response:
    old, new = mbid(body.get("albumId")), mbid(body.get("chosenId"))
    item = library.load(services)[0].get("album", old)
    if item is None:
        raise NotFound
    chosen = services.musicbrainz.album(new)
    if chosen.album.mbid == old:
        raise InvalidRequest
    replaced = services.attachments.choices().chain(chosen.album.mbid)
    if any(found.album.mbid == old for found in replaced):
        # The user goes back to an album that had been replaced.
        services.corrections.forget_album(chosen.album.mbid)
    name = TrackName(", ".join(artist.name for artist in item.artists), item.name)
    services.corrections.save_album(old, name, chosen, services.clock())
    return answer(200, _chosen(chosen))


def _chosen(chosen: Match | Credit | FoundAlbum) -> dict[str, Any]:
    match chosen:
        case Match():
            identifier, name, artists = chosen.recording_mbid, chosen.title, chosen.artists
        case Credit():
            identifier, name, artists = chosen.mbid, chosen.name, ()
        case FoundAlbum():
            identifier, name, artists = chosen.album.mbid, chosen.album.title, chosen.artists
    return {"id": identifier, "name": name, "artists": show_credits(artists)}


def get_corrections(_event: Event, services: Services) -> Response:
    """Everything that the user decided about the names of their sources."""
    return answer(
        200,
        {
            "corrections": [
                {
                    "kind": choice.kind,
                    "artist": choice.artist,
                    "title": choice.title or None,
                    "albumId": choice.album_id or None,
                    "chosen": _chosen(choice.chosen) if choice.chosen else None,
                }
                for choice in services.corrections.choices()
            ]
        },
    )


def delete_correction(event: Event, services: Services) -> Response:
    """The listens are again what they would be without this decision."""
    match read_query(event, "kind"):
        case "track":
            services.corrections.forget(_track_name(event))
        case "erased":
            services.corrections.restore(_track_name(event))
        case "artist":
            services.corrections.forget_artist(text(read_query(event, "artist")))
        case "album":
            services.corrections.forget_album(mbid(read_query(event, "albumId")))
        case _:
            raise InvalidRequest
    return answer(200, {})


def _track_name(event: Event) -> TrackName:
    return TrackName(text(read_query(event, "artist")), text(read_query(event, "title")))


def put_erasure(event: Event, services: Services) -> Response:
    body = read_body(event)
    name = TrackName(text(body.get("artist")), text(body.get("title")))
    services.corrections.erase(name, services.clock())
    return answer(200, {})


def get_sync(_event: Event, services: Services) -> Response:
    state = services.sync_states.load()
    running = state.is_running(services.clock())
    return answer(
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
    return answer(202, {})


def post_takeout(event: Event, services: Services) -> Response:
    items = read_body(event).get("listens")
    if not isinstance(items, list) or not 0 < len(items) <= MAX_IMPORT_SIZE:
        raise InvalidRequest
    latest = services.clock() + DAY
    listens = [_takeout_listen(item, latest) for item in items]
    added = services.listens.save(listens)
    return answer(200, {"added": added, "ignored": len(listens) - added})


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
                artist=text(artist),
                title=text(title),
                source="takeout",
                source_id=video_id,
            )
    raise InvalidRequest


ROUTES: dict[str, Callable[[Event, Services], Response]] = {
    "GET /api/me": get_me,
    "GET /api/listens": get_listens,
    "GET /api/listens/unmatched": get_unmatched,
    "GET /api/artists/{id}": get_artist,
    "POST /api/artists/{id}/refresh": refresh_artist,
    "GET /api/albums/{id}/tracks": get_tracks,
    "GET /api/tracks/suggestions": get_suggestions,
    "GET /api/corrections": get_corrections,
    "PUT /api/corrections": put_correction,
    "DELETE /api/corrections": delete_correction,
    "PUT /api/erasures": put_erasure,
    "DELETE /api/listens": library.delete_listen,
    "GET /api/library": library.get_library,
    "GET /api/library/{kind}/{id}": library.get_element,
    "PATCH /api/library/{kind}/{id}": library.patch_element,
    "POST /api/library/albums": library.post_album,
    "POST /api/library/albums/{id}/listens": library.post_listen,
    "POST /api/library/albums/{id}/attachment": library.attach_album,
    "GET /api/tags": library.get_tags,
    "GET /api/genres": genres.get_genres,
    "PUT /api/genres": genres.put_genre,
    "GET /api/constellation": constellation.get_constellation,
    "GET /api/discovery": discovery.get_discovery,
    "PUT /api/discovery/artists/{id}": discovery.put_artist,
    "GET /api/search": library.search,
    "GET /api/updates": get_updates,
    "GET /api/sync": get_sync,
    "POST /api/sync": post_sync,
    "POST /api/imports/takeout": post_takeout,
}


def handle(event: Event, services: Services) -> Response:
    route = ROUTES.get(event["routeKey"])
    if route is None:
        return answer(404, {"error": "not_found"})
    try:
        return compressed(event, route(event, services))
    except InvalidRequest:
        return answer(400, {"error": "invalid_request"})
    except NotFound:
        return answer(404, {"error": "not_found"})
    except SourceError as error:
        if error.reason == "not_found":
            return answer(404, {"error": "not_found"})
        return answer(502, {"error": "source_unavailable"})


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
        LibraryRepository(table),
        DiscoveryRepository(table),
        DismissalRepository(table),
        GenreRepository(table),
        MusicBrainz(
            os.environ["USER_AGENT"],
            RequestSlots(table, "musicbrainz").wait,
            attempts=INTERACTIVE_ATTEMPTS,
        ),
        SqsTaskQueue(boto3.client("sqs"), os.environ["QUEUE_URL"]),
        TaskPace(table),
        lambda: int(time.time()),
    )


def handler(event: Event, _context: object) -> Response:
    return handle(event, _services())
