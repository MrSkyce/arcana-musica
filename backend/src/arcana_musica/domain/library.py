"""The bands, albums and tracks of the user, with what they think of them."""

from collections.abc import Container, Iterable, Mapping
from dataclasses import dataclass, field, replace
from typing import Any, Literal, get_args

from arcana_musica.domain.catalog import Credit, FoundAlbum
from arcana_musica.domain.enrichment import Attachment
from arcana_musica.domain.listens import Listen, track_key

type Kind = Literal["artist", "album", "track"]
type Status = Literal["to_discover", "listened", "loved"]
type Medium = Literal["cd", "vinyl", "file"]
type Key = tuple[Kind, str]

KINDS: tuple[Kind, ...] = get_args(Kind.__value__)
STATUSES: tuple[Status, ...] = get_args(Status.__value__)
MEDIA: tuple[Medium, ...] = get_args(Medium.__value__)

# Albums that no source knows have an identifier of ours.
LOCAL = "local:"


@dataclass(frozen=True, slots=True)
class Entry:
    """What the user typed about an element. No job may change it."""

    kind: Kind
    id: str
    name: str
    artists: tuple[Credit, ...] = ()
    """Empty for an artist. Without identifier when typed by hand."""
    added: bool = False
    """Kept in the library even without any listen."""
    rating: int | None = None
    """In half points, from 1 to 10: no rounding."""
    status: Status | None = None
    """Only when chosen: the default one depends on the listens."""
    tags: tuple[str, ...] = ()
    media: tuple[Medium, ...] = ()

    @property
    def key(self) -> Key:
        return self.kind, self.id

    @property
    def is_kept(self) -> bool:
        return bool(self.added or self.rating or self.status or self.tags or self.media)


@dataclass(slots=True)
class Item:
    """An element of the library, listened to or not."""

    kind: Kind
    id: str
    name: str
    artists: tuple[Credit, ...]
    entry: Entry | None = None
    listens: list[Listen] = field(default_factory=list)


def merge(kept: Entry, other: Entry) -> Entry:
    """Two elements turn out to be the same: nothing typed is lost, `kept` wins."""
    return replace(
        kept,
        added=kept.added or other.added,
        rating=kept.rating or other.rating,
        status=kept.status or other.status,
        tags=reuse_tags([*kept.tags, *other.tags], []),
        media=tuple(medium for medium in MEDIA if medium in {*kept.media, *other.media}),
    )


def withdraw(entry: Entry, changes: Mapping[str, Any]) -> Entry:
    """Takes away what was just removed from the element that `entry` is merged into.

    It would come back otherwise, since nothing typed is lost in a merge.
    """
    removed: dict[str, Any] = {
        name: None for name in ("rating", "status") if name in changes and changes[name] is None
    }
    for name in ("tags", "media"):
        if name in changes:
            kept = {_fold(value) for value in changes[name]}
            removed[name] = tuple(v for v in getattr(entry, name) if _fold(v) in kept)
    return replace(entry, **removed)


def reuse_tags(tags: Iterable[str], known: Iterable[str]) -> tuple[str, ...]:
    """Cleaned, without duplicates, spelled as the tags that already exist."""
    spellings: dict[str, str] = {}
    for tag in known:
        spellings.setdefault(_fold(tag), tag)
    cleaned = (" ".join(tag.split()) for tag in tags)
    return tuple(dict.fromkeys(spellings.setdefault(_fold(tag), tag) for tag in cleaned if tag))


def _fold(tag: str) -> str:
    return " ".join(tag.casefold().split())


def average(ratings: Iterable[int]) -> tuple[float, int] | None:
    """From half points to a mark out of 5, rounded to the nearest tenth, with their number."""
    values = list(ratings)
    if not values:
        return None
    # Whole numbers only: 4.25 must always give 4.3.
    tenths = (10 * sum(values) + len(values)) // (2 * len(values))
    return tenths / 10, len(values)


class Library:
    """Computed on reading: what was heard, plus what the user added or commented."""

    def __init__(
        self,
        entries: Mapping[Key, Entry],
        listens: Iterable[Listen],
        attachments: Mapping[str, Attachment],
        merged: Mapping[str, str],
        albums: Mapping[str, FoundAlbum] | None = None,
    ) -> None:
        """`merged` gives the new identifier of the artists that have changed it.

        `albums` are those that the user chose, by identifier of the replaced one.
        """
        self._merged = merged
        self._albums = albums or {}
        self.chosen = [found.album for found in self._albums.values()]
        self._attachments = attachments
        self._entries = self._gather(entries.values())
        self._items: dict[Key, Item] = {}
        self._signing: set[str] = set()
        """The artists of an album, or the first ones of a track. The others are guests."""
        for listen in sorted(listens, key=lambda listen: listen.key, reverse=True):
            for item in self._heard(listen):
                item.listens.append(listen)
                self._sign(item)
        for entry in self._entries.values():
            if entry.is_kept or entry.key in self._items:
                item = self._item(entry.kind, entry.id, entry.name, entry.artists)
                item.entry = entry
                self._sign(item)

    def get(self, kind: Kind, identifier: str) -> Item | None:
        return self._items.get((kind, identifier))

    def find(self, kind: Kind, identifier: str) -> Item | None:
        """Also finds an album under the identifier of one that it replaces."""
        chosen = self._albums.get(identifier) if kind == "album" else None
        return self.get(kind, chosen.album.mbid if chosen else identifier)

    def items(self) -> Iterable[Item]:
        return self._items.values()

    def shown(self, people: Container[str]) -> list[Item]:
        """Without the musicians who are only guests on the tracks of others.

        `people` are the artists known to be a person. Anything typed about a guest keeps them.
        """
        return [
            item
            for item in self._items.values()
            if item.kind != "artist"
            or item.id in self._signing
            or item.id not in people
            or (item.entry and item.entry.is_kept)
        ]

    def albums_listened(self) -> list[str]:
        """The albums that the user says they have listened to. Their listens do not matter."""
        return [
            entry.id
            for entry in self._entries.values()
            if entry.kind == "album" and entry.status in ("listened", "loved")
        ]

    def albums_of(self, track_id: str) -> list[Item]:
        """Those that the listens of a track belong to, the latest heard first."""
        track = self.get("track", track_id)
        return list(
            {
                item.id: item
                for listen in (track.listens if track else ())
                for item in self._heard(listen)
                if item.kind == "album"
            }.values()
        )

    def heard_of(self, artist_id: str) -> list[tuple[Item, list[Listen]]]:
        """The tracks heard of an artist, and the albums heard as a whole, each with its listens.

        The latest first. Each listen of the artist is counted once.
        """
        artist = self.get("artist", artist_id)
        heard: dict[Key, tuple[Item, list[Listen]]] = {}
        for listen in artist.listens if artist else ():
            # The element itself comes before its album and its artists.
            item = next(iter(self._heard(listen)))
            key = item.kind, item.id
            if item.kind == "artist":
                # The user chose the artist, but the track is unknown.
                item = Item("track", "", listen.title, ())
                key = "track", track_key("", listen.title)
            heard.setdefault(key, (item, []))[1].append(listen)
        return list(heard.values())

    def ratings_of(self, artist_id: str) -> list[int]:
        """Of the albums and tracks of an artist. Not the rating of the artist."""
        return [
            entry.rating
            for entry in self._entries.values()
            if entry.rating and any(credit.mbid == artist_id for credit in entry.artists)
        ]

    def _gather(self, entries: Iterable[Entry]) -> dict[Key, Entry]:
        gathered: dict[Key, Entry] = {}
        # Those of the current identifiers first: they win.
        for entry in sorted(entries, key=self._is_replaced):
            identifier = self._merged.get(entry.id, entry.id)
            current = replace(entry, id=identifier, artists=self._current(entry.artists))
            if entry.kind == "album" and (chosen := self._albums.get(entry.id)):
                album, artists = chosen.album, self._current(chosen.artists)
                current = replace(entry, id=album.mbid, name=album.title, artists=artists)
            known = gathered.get(current.key)
            gathered[current.key] = merge(known, current) if known else current
        return gathered

    def _is_replaced(self, entry: Entry) -> bool:
        return entry.id in self._merged or (entry.kind == "album" and entry.id in self._albums)

    def _heard(self, listen: Listen) -> Iterable[Item]:
        attachment = None if listen.is_album else self._attachments.get(listen.track_key)
        match = attachment.match if attachment else None
        album_id = listen.release_group_mbid
        if listen.is_album and (chosen := self._albums.get(album_id or "")):
            artists = self._current(chosen.artists)
            yield self._item("album", chosen.album.mbid, chosen.album.title, artists)
        elif listen.is_album and album_id:
            entry = self._entries.get(("album", album_id))
            artists = entry.artists if entry else ()
            yield self._item("album", album_id, listen.title, artists)
        elif attachment and match:
            artists = self._current(match.artists)
            yield self._item("track", match.recording_mbid, match.title, artists)
            if album := attachment.album:
                signed = self._current(album.artists)
                yield self._item("album", album.album.mbid, album.album.title, signed)
            elif match.release_group_mbid and match.album:
                # Guests on a track do not sign the album.
                yield self._item("album", match.release_group_mbid, match.album, artists[:1])
        elif attachment and attachment.artist:
            artists = self._current([attachment.artist])
            self._signing.update(artist.mbid for artist in artists)
        else:
            return
        for artist in artists:
            if artist.mbid:
                yield self._item("artist", artist.mbid, artist.name, ())

    def _sign(self, item: Item) -> None:
        signed = item.artists[:1] if item.kind == "track" else item.artists
        self._signing.update(artist.mbid for artist in signed)

    def _item(self, kind: Kind, identifier: str, name: str, artists: tuple[Credit, ...]) -> Item:
        return self._items.setdefault((kind, identifier), Item(kind, identifier, name, artists))

    def _current(self, artists: Iterable[Credit]) -> tuple[Credit, ...]:
        credits = (
            Credit(self._merged.get(artist.mbid, artist.mbid), artist.name) for artist in artists
        )
        return tuple(dict.fromkeys(credits))
