"""Bands close to those of the user, and the new releases of their bands."""

import logging
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass, replace
from datetime import UTC, date, datetime, timedelta
from typing import Protocol

from arcana_musica.domain.catalog import AlbumKind, Credit
from arcana_musica.domain.library import Item
from arcana_musica.domain.sync import DAY, SourceError

# A little less than a day: the hourly job never runs at the exact same time.
INTERVAL_SECONDS = 23 * 60 * 60
# The source draws its answers at random: the list would change completely every day.
SIMILAR_FRESH_SECONDS = 7 * DAY
MAX_SEEDS = 50
MAX_PROPOSALS = 50
LIKED_FROM = 8
"""In half points: 4 out of 5."""
RECENT = timedelta(days=90)

logger = logging.getLogger(__name__)


@dataclass(frozen=True, slots=True)
class Similar:
    """The bands close to one of the library."""

    updated_at: int
    artists: tuple[Credit, ...]


@dataclass(frozen=True, slots=True)
class Proposal:
    artist: Credit
    because: tuple[Credit, ...]
    """The bands of the library that it is close to, the favourite ones first."""


@dataclass(frozen=True, slots=True)
class Release:
    id: str
    title: str
    kind: AlbumKind
    date: str
    """A year, a month or a day, depending on what is known."""
    artists: tuple[str, ...]
    seen_at: int
    """When the source said so."""


class DiscoverySource(Protocol):
    def similar(self, mbid: str) -> list[Credit]: ...

    def releases(self, now: int) -> list[Release]:
        """Those of everybody, over the last days and the next ones."""


class DiscoveryStore(Protocol):
    def similar(self) -> dict[str, Similar]: ...

    def save_similar(self, mbid: str, similar: Similar) -> None: ...

    def delete_similar(self, mbid: str) -> None: ...

    def releases(self) -> dict[str, Release]: ...

    def save_release(self, release: Release) -> None: ...

    def delete_release(self, identifier: str) -> None: ...


def rank_seeds(items: Iterable[Item]) -> list[str]:
    """The bands that the user listens to or likes: loved, then well rated, then most heard."""

    def rank(item: Item) -> tuple[bool, bool, int, str]:
        entry = item.entry
        loved = entry is not None and entry.status == "loved"
        rated = entry is not None and (entry.rating or 0) >= LIKED_FROM
        return not loved, not rated, -len(item.listens), item.id

    ranked = sorted(rank(item) for item in items if item.kind == "artist")
    # Nothing says yet that the others please.
    return [mbid for *indifferent, heard, mbid in ranked if heard or not all(indifferent)]


def propose(
    similar: Mapping[str, Iterable[Credit]],
    seeds: Iterable[str],
    library: Mapping[str, str],
    dismissed: Iterable[str],
    merged: Mapping[str, str],
) -> list[Proposal]:
    """The more bands lead to a proposal, the sooner it comes: the source gives no score."""
    refused = {merged.get(mbid, mbid) for mbid in dismissed}
    current = {merged.get(mbid, mbid): artists for mbid, artists in similar.items()}
    found: dict[str, Proposal] = {}
    for seed in seeds:
        # In the order of the seeds: a proposal of the favourite ones is found first.
        for artist in dict.fromkeys(current.get(seed, ())):
            mbid = merged.get(artist.mbid, artist.mbid)
            if mbid in library or mbid in refused:
                continue
            known = found.get(mbid, Proposal(Credit(mbid, artist.name), ()))
            found[mbid] = replace(known, because=(*known.because, Credit(seed, library[seed])))
    ranked = sorted(found.values(), key=lambda proposal: len(proposal.because), reverse=True)
    return ranked[:MAX_PROPOSALS]


def day_of(now: int) -> date:
    return datetime.fromtimestamp(now, UTC).date()


def is_current(released: str, today: date) -> bool:
    """Out for less than 90 days, or announced. An incomplete date counts from its first day."""
    try:
        first_day = date.fromisoformat(f"{released}-01-01"[:10])
    except ValueError:
        return False
    return first_day > today - RECENT


def gather(releases: Iterable[Release]) -> dict[str, Release]:
    """One of each. The latest news wins: a release may be postponed."""
    gathered: dict[str, Release] = {}
    for release in sorted(releases, key=lambda release: release.seen_at):
        known = gathered.get(release.id)
        artists = dict.fromkeys([*(known.artists if known else ()), *release.artists])
        gathered[release.id] = replace(release, artists=tuple(artists))
    return gathered


def explore(
    source: DiscoverySource,
    store: DiscoveryStore,
    seeds: Iterable[str],
    library: Mapping[str, str],
    discographies: Iterable[Release],
    now: int,
) -> bool:
    """Updates both lists, each one on its own. Tells whether nothing failed."""
    steps: list[Callable[[], None]] = [
        lambda: _update_similar(source, store, list(seeds)[:MAX_SEEDS], now),
        lambda: _update_releases(source, store, library, discographies, now),
    ]
    complete = True
    for step in steps:
        try:
            step()
        except SourceError as error:
            # What was known stays. The next hourly job tries again.
            logger.warning("Discovery interrupted: %s", error.reason)
            complete = False
    return complete


def _update_similar(
    source: DiscoverySource, store: DiscoveryStore, seeds: list[str], now: int
) -> None:
    known = store.similar()
    for mbid in seeds:
        if mbid in known and now - known[mbid].updated_at < SIMILAR_FRESH_SECONDS:
            continue
        try:
            artists = source.similar(mbid)
        except SourceError as error:
            if error.reason != "not_found":
                raise
            artists = []
        store.save_similar(mbid, Similar(now, tuple(artists)))
    for mbid in known.keys() - set(seeds):
        store.delete_similar(mbid)


def _update_releases(
    source: DiscoverySource,
    store: DiscoveryStore,
    library: Mapping[str, str],
    discographies: Iterable[Release],
    now: int,
) -> None:
    known = store.releases()
    today = day_of(now)
    announced = [
        release
        for release in source.releases(now)
        if any(artist in library for artist in release.artists)
    ]
    gathered = gather([*known.values(), *discographies, *announced])
    for release in gathered.values():
        if not is_current(release.date, today):
            if release.id in known:
                store.delete_release(release.id)
        elif release != known.get(release.id):
            store.save_release(release)
