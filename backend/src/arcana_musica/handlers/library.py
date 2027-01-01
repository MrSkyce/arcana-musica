"""What the user keeps, rates, tags and owns."""

import re
from collections.abc import Callable, Container
from dataclasses import asdict, replace
from typing import Any
from uuid import uuid4

from arcana_musica.domain.catalog import Credit, Track
from arcana_musica.domain.enrichment import Task
from arcana_musica.domain.library import (
    KINDS,
    LOCAL,
    MEDIA,
    STATUSES,
    Entry,
    Item,
    Kind,
    Library,
    merge,
    reuse_tags,
    withdraw,
)
from arcana_musica.domain.lineup import Musician, lineup
from arcana_musica.domain.listens import ALBUM_SOURCES, Listen, track_key
from arcana_musica.handlers.http import (
    MBID,
    Event,
    InvalidRequest,
    NotFound,
    Response,
    Services,
    answer,
    mbid,
    read_body,
    read_path,
    read_query,
    show_credits,
    text,
)
from arcana_musica.repositories.catalog import Outline

LOCAL_ID = re.compile(rf"{LOCAL}[0-9a-f-]{{36}}")
ALBUM_LISTEN = re.compile(rf"\d{{10}}#({'|'.join(sorted(ALBUM_SOURCES))})#.{{1,60}}")
MAX_ARTISTS = 50
MAX_TAGS = 30
MAX_TAG_LENGTH = 50
MAX_WORDS = 200
# The clocks of the phone and of the server may differ a little.
CLOCK_MARGIN = 5 * 60


def load(services: Services, outline: Outline | None = None) -> tuple[Library, Outline]:
    outline = outline or services.catalog.outline()
    attachments = services.attachments.all()
    library = Library(
        services.library.all(),
        services.listens.everything(),
        attachments,
        outline.merged,
        attachments.albums,
    )
    return library, outline


def listened_tracks(services: Services, library: Library, but: str = "") -> frozenset[str]:
    """The tracks of the albums marked as listened, maybe except one."""
    albums = [album for album in library.albums_listened() if album != but]
    lists = services.catalog.tracks_of(albums).values()
    return frozenset(track.mbid for tracks in lists for track in tracks)


def personal(
    kind: Kind, identifier: str, item: Item | None, listened: Container[str] = ()
) -> dict[str, Any]:
    """`status` is null until the user chooses one: the default one depends on the rest."""
    entry = item.entry if item else None
    with_album = kind == "track" and identifier in listened
    return {
        "kind": kind,
        "id": identifier,
        **_typed(entry),
        "listenCount": len(item.listens) if item else 0,
        **({"albumListened": True} if with_album else {}),
    }


def _typed(entry: Entry | None) -> dict[str, Any]:
    return {
        "rating": entry.rating / 2 if entry and entry.rating else None,
        "status": entry.status if entry else None,
        "tags": entry.tags if entry else [],
        "media": entry.media if entry else [],
    }


def get_library(_event: Event, services: Services) -> Response:
    library, outline = load(services)
    listened = listened_tracks(services, library)
    items = [_item(item, outline, listened) for item in library.shown(outline.people)]
    return answer(200, {"items": items})


def get_element(event: Event, services: Services) -> Response:
    kind, identifier = _element(event)
    library, outline = load(services)
    item = library.find(kind, identifier)
    if item is None:
        raise NotFound
    if kind != "track":
        return answer(200, _item(item, outline, ()))
    shown = _item(item, outline, listened_tracks(services, library))
    return answer(200, shown | _context(item, library, services))


def _context(track: Item, library: Library, services: Services) -> dict[str, Any]:
    """The albums of a track, and its musicians."""
    albums = library.albums_of(track.id)
    artists = {artist.mbid for item in (track, *albums) for artist in item.artists if artist.mbid}
    discographies = services.catalog.discographies(artists).values()
    known = {album.mbid: album for found in (library.chosen, *discographies) for album in found}
    records = services.catalog.artists(artist.mbid for artist in track.artists if artist.mbid)
    bands = {mbid: record.artist for mbid, record in records.items() if record.artist}
    found = lineup(track.artists, bands, [known[a.id] for a in albums if a.id in known])
    return {
        "albums": [{"id": album.id, "name": album.name} for album in albums],
        "lineup": {"year": found.year, "musicians": [_musician(m) for m in found.musicians]}
        if found
        else None,
    }


def _musician(musician: Musician) -> dict[str, Any]:
    member, doubt = musician.member, musician.doubt
    return {
        "id": member.mbid,
        "name": member.name,
        "roles": member.roles,
        "doubt": asdict(doubt) if doubt else None,
    }


def _item(item: Item, outline: Outline, listened: Container[str]) -> dict[str, Any]:
    sources = [artist.mbid for artist in item.artists] if item.kind != "artist" else [item.id]
    genres = dict.fromkeys(genre for mbid in sources for genre in outline.genres.get(mbid, ()))
    return {
        **personal(item.kind, item.id, item, listened),
        "name": item.name,
        "artists": show_credits(item.artists),
        "genres": list(genres),
        "latest": item.listens[0].listened_at if item.listens else None,
    }


def patch_element(event: Event, services: Services) -> Response:
    """Changes only what the request names. A null value erases."""
    kind, identifier = _element(event)
    body = read_body(event)
    new = Entry(kind, identifier, text(body.get("name")), _artists(body.get("artists"), kind))
    changes = _changes(body, kind)
    if tags := changes.get("tags"):
        known = [tag for entry in services.library.all().values() for tag in entry.tags]
        changes["tags"] = reuse_tags(tags, known)
    if kind == "artist":
        # What was typed under a former identifier would come back once erased here.
        merged = services.catalog.outline().merged
        for old in [old for old, current in merged.items() if current == identifier]:
            services.library.move(kind, old, new)

    def change(entry: Entry) -> Entry:
        # The name may have changed in the source.
        artists = tuple(dict.fromkeys([*entry.artists, *new.artists]))
        return replace(entry, name=new.name, artists=artists, **changes)

    entry = services.library.update(new, change)
    if changes.get("added"):
        _complete(entry, services)
    if kind == "album":
        for old, chosen in services.attachments.choices().albums.items():
            # Its entry stays apart, in case the user takes the correction back.
            if chosen.album.mbid == identifier and (typed := services.library.get(kind, old)):
                left = services.library.update(typed, lambda entry: withdraw(entry, changes))
                entry = merge(entry, left)
    return answer(200, _typed(entry))


def _changes(body: dict[str, Any], kind: Kind) -> dict[str, Any]:
    readers: dict[str, Callable[[Any], Any]] = {
        "rating": _rating,
        "status": _status,
        "tags": _tags,
        "added": _added,
    }
    if kind == "album":
        readers["media"] = _media
    if unknown := body.keys() - readers.keys() - {"name", "artists"}:
        raise InvalidRequest(unknown)
    changes = {name: read(body[name]) for name, read in readers.items() if name in body}
    if not changes:
        raise InvalidRequest
    # An album stays in the library after its last medium is taken away.
    return changes | {"added": True} if "media" in changes else changes


def _rating(value: Any) -> int | None:
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, int | float):
        raise InvalidRequest
    half_points = value * 2
    if half_points not in range(1, 11):
        raise InvalidRequest
    return int(half_points)


def _status(value: Any) -> Any:
    if value is not None and value not in STATUSES:
        raise InvalidRequest
    return value


def _tags(value: Any) -> list[str]:
    if not isinstance(value, list) or len(value) > MAX_TAGS:
        raise InvalidRequest
    return [text(tag, MAX_TAG_LENGTH) for tag in value]


def _added(value: Any) -> bool:
    if value is not True:
        raise InvalidRequest
    return True


def _media(value: Any) -> tuple[str, ...]:
    if not isinstance(value, list) or any(medium not in MEDIA for medium in value):
        raise InvalidRequest
    return tuple(medium for medium in MEDIA if medium in value)


def _artists(value: Any, kind: Kind) -> tuple[Credit, ...]:
    if kind == "artist":
        return ()
    if not isinstance(value, list) or not 0 < len(value) <= MAX_ARTISTS:
        raise InvalidRequest
    return tuple(map(_credit, value))


def _credit(value: Any) -> Credit:
    match value:
        case {"id": None, "name": name}:
            return Credit("", text(name))
        case {"id": identifier, "name": name}:
            return Credit(mbid(identifier), text(name))
    raise InvalidRequest


def _complete(entry: Entry, services: Services) -> None:
    artists = [entry.id] if entry.kind == "artist" else [item.mbid for item in entry.artists]
    services.queue.send(Task("artist", mbid=artist) for artist in artists if artist)


def _element(event: Event) -> tuple[Kind, str]:
    kind, identifier = read_path(event, "kind"), read_path(event)
    for known in KINDS:
        if kind == known and (MBID.fullmatch(identifier) or _is_local(known, identifier)):
            return known, identifier
    raise InvalidRequest


def _is_local(kind: Kind, identifier: str) -> bool:
    return kind == "album" and LOCAL_ID.fullmatch(identifier) is not None


def _album_id(event: Event) -> str:
    identifier = read_path(event)
    if not MBID.fullmatch(identifier) and not _is_local("album", identifier):
        raise InvalidRequest
    return identifier


def get_tags(_event: Event, services: Services) -> Response:
    tags = {tag for entry in services.library.all().values() for tag in entry.tags}
    return answer(200, {"tags": sorted(tags, key=str.casefold)})


def search(event: Event, services: Services) -> Response:
    words = text(read_query(event, "q"), MAX_WORDS)
    results: list[dict[str, Any]]
    match read_query(event, "kind"):
        case "artist":
            results = [
                {
                    "kind": "artist",
                    "id": artist.mbid,
                    "name": artist.name,
                    "artists": [],
                    "country": artist.country,
                    "details": artist.details,
                }
                for artist in services.musicbrainz.find_artists(words)
            ]
        case "album":
            results = [
                {
                    "kind": "album",
                    "id": found.album.mbid,
                    "name": found.album.title,
                    "artists": show_credits(found.artists),
                    "albumKind": found.album.kind,
                    "released": found.album.released,
                }
                for found in services.musicbrainz.find_albums(words)
            ]
        case _:
            raise InvalidRequest
    return answer(200, {"results": results})


def post_album(event: Event, services: Services) -> Response:
    """An album that the sources do not know."""
    body = read_body(event)
    artist, title = text(body.get("artist")), text(body.get("title"))
    for entry in services.library.all().values():
        if entry.id.startswith(LOCAL) and _name(entry) == track_key(artist, title):
            return answer(200, {"id": entry.id})
    new = Entry("album", f"{LOCAL}{uuid4()}", title, (Credit("", artist),), added=True)
    services.library.update(new, lambda entry: entry)
    return answer(201, {"id": new.id})


def _name(entry: Entry) -> str:
    return track_key(", ".join(artist.name for artist in entry.artists), entry.name)


def attach_album(event: Event, services: Services) -> Response:
    """Gives to a known album all that was typed about a local one, listens included."""
    old, body = _album_id(event), read_body(event)
    if not old.startswith(LOCAL):
        raise InvalidRequest
    artists = _artists(body.get("artists"), "album")
    target = Entry("album", mbid(body.get("id")), text(body.get("name")), artists)
    # The listens first: a second attempt still finds the entry.
    for listen in list(services.listens.everything()):
        if listen.is_album and listen.release_group_mbid == old:
            services.listens.save([_album_listen(target, listen.source, listen.listened_at)])
            services.listens.delete(listen.key)
    entry = services.library.move("album", old, target)
    _complete(entry, services)
    return answer(200, {"id": entry.id})


def post_listen(event: Event, services: Services) -> Response:
    body, now = read_body(event), services.clock()
    # Its media may have been typed about an album that it replaces.
    item = load(services)[0].find("album", _album_id(event))
    if item is None or item.entry is None:
        raise NotFound
    entry = item.entry
    medium, listened_at = body.get("medium"), body.get("listenedAt", now)
    if medium not in entry.media:
        raise InvalidRequest
    if type(listened_at) is not int or not 0 < listened_at <= now + CLOCK_MARGIN:
        raise InvalidRequest
    listen = _album_listen(entry, medium, listened_at)
    services.listens.save([listen])
    return answer(201, {"id": listen.key})


def _album_listen(album: Entry, medium: str, listened_at: int) -> Listen:
    return Listen(
        listened_at=listened_at,
        artist=", ".join(artist.name for artist in album.artists),
        title=album.name,
        source=medium,
        source_id=album.id,
        album=album.name,
        release_group_mbid=album.id,
        artist_mbids=tuple(artist.mbid for artist in album.artists if artist.mbid),
    )


def delete_listen(event: Event, services: Services) -> Response:
    """Only for a listen typed by hand: the others would come back."""
    key = read_query(event, "id")
    if not ALBUM_LISTEN.fullmatch(key):
        raise InvalidRequest
    services.listens.delete(key)
    return answer(200, {})


def show_tracks(
    album_id: str, tracks: list[Track], library: Library, listened: Container[str]
) -> list[dict[str, Any]]:
    """A listen may refer to another recording of the same track: both share their rating."""
    album = library.get("album", album_id)
    keys = {listen.key for listen in album.listens} if album else set()
    heard = {
        track_key("", item.name): item
        for item in (library.items() if keys else ())
        if item.kind == "track" and any(listen.key in keys for listen in item.listens)
    }
    shown = []
    for track in tracks:
        item = library.get("track", track.mbid) or heard.get(track_key("", track.title))
        identifier = item.id if item else track.mbid
        shown.append(asdict(track) | {"personal": personal("track", identifier, item, listened)})
    return shown
