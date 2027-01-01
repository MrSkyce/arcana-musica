"""Who plays on a track: the members of the band when its album came out.

The sources rarely tell when a track was recorded, nor who plays on it.
"""

from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass

from arcana_musica.domain.catalog import Album, Artist, Credit, Period, Relation

UNKNOWN = Period(None, None, ended=True)


@dataclass(frozen=True, slots=True)
class Musician:
    member: Relation
    doubt: Period | None = None
    """What is known of their time in the band, when it does not tell whether they played."""


@dataclass(frozen=True, slots=True)
class Lineup:
    year: int
    musicians: tuple[Musician, ...]


def lineup(
    credits: Sequence[Credit], artists: Mapping[str, Artist], albums: Iterable[Album]
) -> Lineup | None:
    """None rather than a guess, when the band, the year or the members are unknown."""
    band, year = _band(credits, artists), _year(albums)
    if band is None or year is None:
        return None
    members = (item for item in band.relations if item.kind == "member" and not item.outgoing)
    musicians = [found for member in members if (found := _musician(member, year))]
    musicians.sort(key=lambda musician: musician.doubt is not None)
    return Lineup(year, tuple(musicians)) if musicians else None


def _band(credits: Sequence[Credit], artists: Mapping[str, Artist]) -> Artist | None:
    for credit in credits:
        artist = artists.get(credit.mbid)
        # The next one may be a guest: an artist not read yet may well be the band.
        if artist is None or not artist.solo:
            return artist
    return None


def _year(albums: Iterable[Album]) -> int | None:
    """Of the first album: the closest to the recording. A compilation tells nothing."""
    years = [_year_of(album.released) for album in albums if album.kind != "compilation"]
    return min((year for year in years if year is not None), default=None)


def _year_of(date: str | None) -> int | None:
    """A source may know the day without the year."""
    year = (date or "")[:4]
    return int(year) if year.isdecimal() else None


def _musician(member: Relation, year: int) -> Musician | None:
    doubt = None if member.periods else UNKNOWN
    for period in member.periods:
        begin, end = _year_of(period.begin), _year_of(period.end)
        if begin is None and end is None:
            doubt = doubt or UNKNOWN
        elif (begin is None or begin <= year) and (end is None or year <= end):
            if end is not None or not period.ended:
                return Musician(member)
            # They left, but nobody knows when.
            doubt = period
    return Musician(member, doubt) if doubt else None
