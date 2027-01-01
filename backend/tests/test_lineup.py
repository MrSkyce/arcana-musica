import pytest

from arcana_musica.domain.catalog import Album, AlbumKind, Artist, Credit, Period, Relation
from arcana_musica.domain.lineup import UNKNOWN, lineup

BAND, GUEST = Credit("band", "Les Phares"), Credit("guest", "Dora")


def member(name: str, *periods: Period, outgoing: bool = False) -> Relation:
    return Relation("member", name, name, True, outgoing, ("guitar",), periods)


def band(*members: Relation) -> Artist:
    return Artist("band", "Les Phares", solo=False, relations=members)


def album(released: str | None = "1994-05", kind: AlbumKind = "album") -> Album:
    return Album("album", "Grandes marées", kind, released)


def names(*members: Relation, year: str = "1994") -> list[str]:
    found = lineup([BAND], {"band": band(*members)}, [album(year)])
    return [musician.member.name for musician in found.musicians] if found else []


@pytest.mark.parametrize(
    ("begin", "end", "ended", "plays"),
    [
        ("1990", None, False, True),
        ("1990", "1993", True, False),
        # Only the year counts.
        ("1990", "1994-01", True, True),
        ("1994-12", None, False, True),
        ("1995", None, False, False),
        (None, "1996", True, True),
        (None, "1993", True, False),
    ],
)
def test_members_of_the_year(begin: str | None, end: str | None, ended: bool, plays: bool) -> None:
    assert names(member("Ada", Period(begin, end, ended))) == (["Ada"] if plays else [])


def test_a_member_who_came_back() -> None:
    ada = member("Ada", Period("1985", "1988", True), Period("1993", "1995", True))

    assert names(ada) == ["Ada"]
    assert names(ada, year="1990") == []


def test_doubtful_members_come_last() -> None:
    left = Period("1990", None, ended=True)
    artist = band(
        member("Without period"),
        member("Without dates", Period(None, None, ended=False)),
        member("Left one day", left),
        member("Ada", Period("1990", None, ended=False)),
    )
    found = lineup([BAND], {"band": artist}, [album()])

    assert found is not None
    assert [(item.member.name, item.doubt) for item in found.musicians] == [
        ("Ada", None),
        ("Without period", UNKNOWN),
        ("Without dates", UNKNOWN),
        ("Left one day", left),
    ]


def test_the_first_album_tells_the_year() -> None:
    artists = {"band": band(member("Ada"))}
    unknown = [album(None), album("????-05")]
    albums = [album("2004"), album("1994"), album("1980", "compilation"), *unknown]
    found = lineup([BAND], artists, albums)

    assert found is not None
    assert found.year == 1994


def test_the_first_band_credited_plays() -> None:
    solo = Artist("guest", "Dora", solo=True, relations=(member("Other band", outgoing=True),))
    artists = {"band": band(member("Ada")), "guest": solo}

    for credits in ([BAND, GUEST], [GUEST, BAND]):
        found = lineup(credits, artists, [album()])
        assert found is not None
        assert [item.member.name for item in found.musicians] == ["Ada"]


def test_nobody_rather_than_a_guess() -> None:
    artists = {"band": band(member("Ada"))}
    solo = Artist("band", "Ada", solo=True, relations=(member("Les Phares", outgoing=True),))

    assert lineup([BAND], {"band": solo}, [album()]) is None
    assert lineup([BAND], {"band": band()}, [album()]) is None
    assert lineup([BAND], artists, [album(None)]) is None
    assert lineup([BAND], artists, [album("1994", "compilation")]) is None
    assert lineup([BAND], artists, []) is None
    # The artist not read yet may be the band, and the other one a guest.
    assert lineup([GUEST, BAND], artists, [album()]) is None
