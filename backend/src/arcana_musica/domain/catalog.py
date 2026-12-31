"""Bands, albums and tracks, as described by the external sources."""

import re
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Literal

type RelationKind = Literal["member", "alias", "subgroup"]
type AlbumKind = Literal["album", "ep", "single", "live", "compilation", "other"]

_PRIMARY_KINDS: dict[str | None, AlbumKind] = {"Album": "album", "EP": "ep", "Single": "single"}

# What brackets add to a title without making it another recording.
_SAME_RECORDING = re.compile(
    r"\s*[(\[](?![^)\]]*\b(?:live|remix|mix|acoustic|acoustique|demo|démo|instrumental|cover)\b)"
    r"[^)\]]*[)\]]",
    re.IGNORECASE,
)


def album_kind(primary: str | None, secondary: Iterable[str | None]) -> AlbumKind:
    """From the types of MusicBrainz, which ListenBrainz uses too."""
    others = {name for name in secondary if name}
    if "Live" in others:
        return "live"
    if "Compilation" in others:
        return "compilation"
    return "other" if others else _PRIMARY_KINDS.get(primary, "other")


def core_title(title: str) -> str:
    """The title without mentions such as "(feat. …)" or "(Remastered)"."""
    return _SAME_RECORDING.sub("", title).strip() or title


@dataclass(frozen=True, slots=True)
class Credit:
    mbid: str
    name: str


@dataclass(frozen=True, slots=True)
class Match:
    """The track that a listen refers to."""

    recording_mbid: str
    title: str
    artists: tuple[Credit, ...]
    release_group_mbid: str | None = None
    album: str | None = None


@dataclass(frozen=True, slots=True)
class Period:
    begin: str | None
    end: str | None
    ended: bool
    """Someone may have left at an unknown date."""


@dataclass(frozen=True, slots=True)
class Relation:
    kind: RelationKind
    mbid: str
    name: str
    solo: bool
    """Whether the other artist is a person."""
    outgoing: bool
    """For a member: true when the artist belongs to the other one."""
    roles: tuple[str, ...] = ()
    periods: tuple[Period, ...] = ()


@dataclass(frozen=True, slots=True)
class Artist:
    mbid: str
    """Differs from the requested one when both were merged."""
    name: str
    solo: bool
    country: str | None = None
    genres: tuple[str, ...] = ()
    relations: tuple[Relation, ...] = ()
    wikidata_id: str | None = None


@dataclass(frozen=True, slots=True)
class Album:
    mbid: str
    title: str
    kind: AlbumKind
    released: str | None = None
    """A year, a month or a day, depending on what is known."""


@dataclass(frozen=True, slots=True)
class Track:
    mbid: str
    title: str
    disc: int
    position: int
    milliseconds: int | None = None


@dataclass(frozen=True, slots=True)
class FoundArtist:
    mbid: str
    name: str
    country: str | None
    details: str | None
    """Tells namesakes apart."""


@dataclass(frozen=True, slots=True)
class FoundAlbum:
    album: Album
    artists: tuple[Credit, ...]


@dataclass(frozen=True, slots=True)
class Summary:
    text: str
    url: str
    language: str
