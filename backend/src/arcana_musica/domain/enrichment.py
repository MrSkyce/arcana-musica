"""Links listens to known tracks, then completes their artists, one task at a time."""

import re
from collections.abc import Callable, Iterable, Mapping, Sequence
from dataclasses import dataclass
from itertools import batched
from typing import Literal, Protocol

from arcana_musica.domain.catalog import Album, Artist, Credit, FoundAlbum, Match, Summary
from arcana_musica.domain.listens import track_key
from arcana_musica.domain.sync import DAY, SourceError

FRESH_SECONDS = 30 * DAY
BATCH_SIZE = 50
# Waiting helps for these failures only.
TEMPORARY = frozenset({"unavailable", "rate_limited"})
# To increase when more tracks can be found: those that were not are then searched again.
MATCH_RULES = 2
# What YouTube adds to the name of an artist.
CHANNEL = re.compile(r"(?:[\s(\[|-]+official(?:\s+channel)?[)\]]?|\s*vevo)\s*$", re.IGNORECASE)


@dataclass(frozen=True, slots=True)
class TrackName:
    """A track as its source names it."""

    artist: str
    title: str
    recording_mbid: str | None = None
    """Known when the source has already identified the track."""

    @property
    def key(self) -> str:
        return track_key(self.artist, self.title)


@dataclass(frozen=True, slots=True)
class Task:
    kind: Literal["tracks", "track", "artist", "member"]
    """Tracks to find at once, or alone. Artists to complete, or only their bands."""
    names: tuple[TrackName, ...] = ()
    mbid: str = ""
    """For a track, limits the search to those of this artist."""
    force: bool = False
    """Reads the artist again even if it is up to date."""


@dataclass(frozen=True, slots=True)
class KnownArtist:
    updated_at: int
    complete: bool
    """False for a musician who is only known as a member."""
    members: tuple[str, ...] = ()

    def is_fresh(self, now: int) -> bool:
        return now - self.updated_at < FRESH_SECONDS


@dataclass(frozen=True, slots=True)
class Attachment:
    match: Match | None
    checked_at: int
    corrected: bool = False
    rules: int = MATCH_RULES
    """Those that were used to search it."""
    artist: Credit | None = None
    """Chosen by the user for this name: known even when the track is not."""
    album: FoundAlbum | None = None
    """Chosen by the user instead of the one of the match."""

    @property
    def is_searched(self) -> bool:
        return self.match is not None or self.checked_at > 0

    def is_settled(self, now: int) -> bool:
        """A track that was not found may be added to the source later."""
        if self.match is not None:
            return True
        return self.rules >= MATCH_RULES and now - self.checked_at < FRESH_SECONDS


class BatchMatcher(Protocol):
    def match(self, tracks: Sequence[tuple[str, str]]) -> list[Match | None]: ...

    def describe(self, recordings: Sequence[str | None]) -> list[Match | None]: ...


class Encyclopedia(Protocol):
    def match(self, artist: str, title: str) -> Match | None: ...

    def match_by(self, artist_mbid: str, title: str) -> Match | None: ...

    def artist(self, mbid: str) -> Artist: ...

    def albums(self, artist_mbid: str) -> list[Album]: ...


class Summaries(Protocol):
    def summary(self, wikidata_id: str) -> Summary | None: ...


class MatchStore(Protocol):
    def save(self, name: TrackName, match: Match | None, now: int) -> None: ...

    def save_by(self, artist_mbid: str, name: TrackName, match: Match | None, now: int) -> None: ...


class ArtistStore(Protocol):
    def known(self, mbids: Iterable[str]) -> Mapping[str, KnownArtist]: ...

    def save_artist(
        self, artist: Artist, albums: Sequence[Album], summary: Summary | None, now: int
    ) -> None: ...

    def save_member(self, artist: Artist, now: int) -> None: ...

    def save_missing(self, mbid: str, now: int) -> None: ...

    def save_merge(self, old: str, new: str, now: int) -> None: ...


class TaskQueue(Protocol):
    def send(self, tasks: Iterable[Task]) -> None: ...

    def size(self) -> int: ...


def plan(
    names: Iterable[TrackName],
    attachments: Mapping[str, Attachment],
    artists: Mapping[str, KnownArtist],
    now: int,
    chosen: Iterable[str] = (),
) -> list[Task]:
    """Everything that is missing or out of date: tracks, then bands, then their members.

    `chosen` are the artists that the user added without listening to them.
    """
    names = list(names)
    tasks = searches(names, attachments, now)
    wanted = dict.fromkeys(
        credit.mbid for item in attachments.values() if item.match for credit in item.match.artists
    )
    known = (attachments.get(name.key) for name in names)
    wanted |= dict.fromkeys(item.artist.mbid for item in known if item and item.artist)
    wanted |= dict.fromkeys(chosen)
    tasks += _artist_tasks(wanted, artists, now)
    members = dict.fromkeys(
        member for mbid in wanted if mbid in artists for member in artists[mbid].members
    )
    tasks += _member_tasks([mbid for mbid in members if mbid not in wanted], artists, now)
    return tasks


def searches(
    names: Iterable[TrackName], attachments: Mapping[str, Attachment], now: int
) -> list[Task]:
    """The tracks to find. First those of the artists that the user has just chosen."""
    by_artist: dict[str, Task] = {}
    others: dict[str, TrackName] = {}
    for name in names:
        attachment = attachments.get(name.key)
        if attachment and attachment.is_settled(now):
            continue
        if attachment and attachment.artist:
            by_artist[name.key] = Task("track", names=(name,), mbid=attachment.artist.mbid)
        else:
            others[name.key] = name
    batches = batched(others.values(), BATCH_SIZE, strict=False)
    return [*by_artist.values(), *(Task("tracks", names=batch) for batch in batches)]


def _artist_tasks(mbids: Iterable[str], known: Mapping[str, KnownArtist], now: int) -> list[Task]:
    return [
        Task("artist", mbid=mbid)
        for mbid in mbids
        if not ((artist := known.get(mbid)) and artist.complete and artist.is_fresh(now))
    ]


def _member_tasks(mbids: Iterable[str], known: Mapping[str, KnownArtist], now: int) -> list[Task]:
    return [
        Task("member", mbid=mbid)
        for mbid in mbids
        if not ((artist := known.get(mbid)) and artist.is_fresh(now))
    ]


class Enricher:
    def __init__(
        self,
        matcher: BatchMatcher,
        encyclopedia: Encyclopedia,
        summaries: Summaries,
        matches: MatchStore,
        artists: ArtistStore,
        queue: TaskQueue,
        clock: Callable[[], int],
    ) -> None:
        self._matcher = matcher
        self._encyclopedia = encyclopedia
        self._summaries = summaries
        self._matches = matches
        self._artists = artists
        self._queue = queue
        self._clock = clock

    def run(self, task: Task) -> None:
        """Raises a temporary `SourceError` when the task has to be tried again."""
        match task.kind:
            case "tracks":
                self._find_tracks(task.names)
            case "track":
                self._find_track(task.names[0], task.mbid)
            case "artist":
                self._complete_artist(task.mbid, force=task.force)
            case "member":
                self._read_member(task.mbid)

    def _find_tracks(self, names: Sequence[TrackName]) -> None:
        identified = [name for name in names if name.recording_mbid]
        others = [name for name in names if not name.recording_mbid]
        try:
            found = self._matcher.describe([name.recording_mbid for name in identified])
            found += self._matcher.match([(name.artist, name.title) for name in others])
        except SourceError as error:
            if error.reason in TEMPORARY:
                raise
            found = [None] * len(names)
        matches: list[Match] = []
        missing: list[TrackName] = []
        for name, match in zip([*identified, *others], found, strict=True):
            if match and match.artists:
                self._matches.save(name, match, self._clock())
                matches.append(match)
            else:
                missing.append(name)
        self._queue.send(Task("track", names=(name,)) for name in missing)
        self._queue_artists(matches)

    def _find_track(self, name: TrackName, artist_mbid: str) -> None:
        if artist_mbid:
            match = self._encyclopedia.match_by(artist_mbid, name.title)
            self._matches.save_by(artist_mbid, name, match, self._clock())
        else:
            match = self._encyclopedia.match(name.artist, name.title)
            # Only then: it may be the real name of a band.
            if match is None and (artist := without_channel(name.artist)):
                match = self._encyclopedia.match(artist, name.title)
            self._matches.save(name, match, self._clock())
        if match:
            self._queue_artists([match])

    def _queue_artists(self, matches: Iterable[Match]) -> None:
        mbids = dict.fromkeys(credit.mbid for match in matches for credit in match.artists)
        self._queue.send(_artist_tasks(mbids, self._artists.known(mbids), self._clock()))

    def _complete_artist(self, mbid: str, *, force: bool) -> None:
        now = self._clock()
        if not force and not _artist_tasks([mbid], self._artists.known([mbid]), now):
            return
        artist = self._read(mbid)
        if artist is None:
            return
        albums = self._encyclopedia.albums(artist.mbid)
        summary = self._summaries.summary(artist.wikidata_id) if artist.wikidata_id else None
        self._artists.save_artist(artist, albums, summary, now)
        members = members_of(artist)
        self._queue.send(_member_tasks(members, self._artists.known(members), now))

    def _read_member(self, mbid: str) -> None:
        now = self._clock()
        if not _member_tasks([mbid], self._artists.known([mbid]), now):
            return
        if artist := self._read(mbid):
            self._artists.save_member(artist, now)

    def _read(self, mbid: str) -> Artist | None:
        try:
            artist = self._encyclopedia.artist(mbid)
        except SourceError as error:
            if error.reason in TEMPORARY:
                raise
            self._artists.save_missing(mbid, self._clock())
            return None
        if artist.mbid != mbid:
            self._artists.save_merge(mbid, artist.mbid, self._clock())
        return artist


def without_channel(artist: str) -> str | None:
    """The name of the artist of an official channel. None for any other name."""
    name = CHANNEL.sub("", artist).strip()
    return name if name and name != artist.strip() else None


def members_of(artist: Artist) -> tuple[str, ...]:
    return tuple(
        relation.mbid
        for relation in artist.relations
        if relation.kind == "member" and not relation.outgoing
    )
