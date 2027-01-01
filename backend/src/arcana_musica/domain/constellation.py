"""How bands are linked by their musicians."""

from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field, replace
from itertools import combinations

from arcana_musica.domain.catalog import Artist, Period


@dataclass(frozen=True, slots=True)
class Part:
    """What a musician does in a band."""

    roles: tuple[str, ...] = ()
    periods: tuple[Period, ...] = ()
    itself: bool = False
    """The band is the musician: a solo career."""
    name: str = field(default="", compare=False)
    """In this band: many musicians have a stage name in some of their bands only."""

    @property
    def is_known(self) -> bool:
        return bool(self.roles or self.periods or self.itself)


@dataclass(frozen=True, slots=True)
class Shared:
    """A musician that two bands have in common, with their part in each of them."""

    name: str
    source: Part
    target: Part


@dataclass(frozen=True, slots=True)
class Node:
    id: str
    name: str
    genres: tuple[str, ...] = ()
    side: bool = False
    """A side project: linked to the library without being part of it."""


@dataclass(slots=True)
class Link:
    source: str
    target: str
    musicians: list[Shared] = field(default_factory=list)
    subgroup: bool = False
    """One of the bands comes from the other. Their musicians may be unknown."""


@dataclass(frozen=True, slots=True)
class Constellation:
    nodes: list[Node]
    links: list[Link]


def build(
    library: Mapping[str, str],
    artists: Iterable[Artist],
    merged: Mapping[str, str],
    *,
    side_projects: bool = False,
) -> Constellation:
    """`library` gives the names of its artists. `merged` gives new identifiers by former one."""
    known = _Relations(artists, merged)
    known.add_solo_careers(library)
    links: dict[tuple[str, str], Link] = {}

    def link(one: str, other: str) -> Link | None:
        """None when the user must not see it."""
        inside = [band for band in (one, other) if band in library]
        if not inside or (len(inside) == 1 and not side_projects):
            return None
        # The library first, then always in the same order.
        source, target = sorted((one, other), key=lambda band: (band not in library, band))
        return links.setdefault((source, target), Link(source, target))

    for musician, bands in known.bands.items():
        for one, other in combinations(bands, 2):
            if found := link(one, other):
                source, target = bands[found.source], bands[found.target]
                name = known.name_of(musician, source, target)
                found.musicians.append(Shared(name, source, target))
    for one, other in known.subgroups:
        if found := link(one, other):
            found.subgroup = True

    for found in links.values():
        found.musicians.sort(key=lambda shared: shared.name.casefold())
    linked = dict.fromkeys(band for pair in links for band in pair)
    nodes = [Node(mbid, name, known.genres.get(mbid, ())) for mbid, name in library.items()] + [
        Node(mbid, known.names[mbid], known.genres.get(mbid, ()), side=True)
        for mbid in linked
        if mbid not in library
    ]
    return Constellation(nodes, list(links.values()))


class _Relations:
    """Each relation is described by both artists, or by the only one that was read."""

    def __init__(self, artists: Iterable[Artist], merged: Mapping[str, str]) -> None:
        self.names: dict[str, str] = {}
        self.genres: dict[str, tuple[str, ...]] = {}
        self.bands: dict[str, dict[str, Part]] = {}
        """The bands of each musician."""
        self.subgroups: dict[tuple[str, str], None] = {}
        self._same: dict[str, str] = {}
        """Other names of a musician, step by step to a single identifier."""
        members: list[tuple[str, str, Part]] = []
        for artist in artists:
            self.names[artist.mbid] = artist.name
            self.genres[artist.mbid] = artist.genres
            for relation in artist.relations:
                other = merged.get(relation.mbid, relation.mbid)
                if other == artist.mbid:
                    continue
                self.names.setdefault(other, relation.name)
                first, second = (artist.mbid, other) if relation.outgoing else (other, artist.mbid)
                match relation.kind:
                    case "member":
                        members.append((first, second, Part(relation.roles, relation.periods)))
                    case "alias":
                        # The person performs under the second name.
                        self._same[self._musician(second)] = self._musician(first)
                    case "subgroup":
                        self.subgroups[min(first, second), max(first, second)] = None
        # Once every other name is known.
        for person, band, part in members:
            self._add(self._musician(person), band, replace(part, name=self.names[person]))

    def add_solo_careers(self, artists: Iterable[str]) -> None:
        """A solo artist counts as a band of which they are the only musician."""
        musicians = self.bands.keys() | {self._musician(mbid) for mbid in self._same}
        for mbid in artists:
            if (musician := self._musician(mbid)) in musicians:
                self._add(musician, mbid, Part(itself=True))

    def _add(self, musician: str, band: str, part: Part) -> None:
        self.names.setdefault(musician, self.names.get(band, ""))
        bands = self.bands.setdefault(musician, {})
        if band not in bands or not bands[band].is_known:
            bands[band] = part

    def name_of(self, musician: str, *parts: Part) -> str:
        """As these bands name this musician, so that they are found on their pages."""
        names = dict.fromkeys(part.name for part in parts if part.name)
        person = self.names[musician]
        if not names:
            return person
        # The name of the person first, then the one of the stage.
        first, *others = sorted(names, key=lambda name: name != person)
        return f"{first} ({', '.join(others)})" if others else first

    def _musician(self, mbid: str) -> str:
        while (other := self._same.get(mbid, mbid)) != mbid:
            mbid = other
        return mbid
