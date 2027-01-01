"""The families of genres. The names come from the public list of MusicBrainz."""

import pytest

from arcana_musica.domain.genres import FAMILIES, complete, describe, families_of


@pytest.mark.parametrize(
    ("genre", "expected"),
    [
        ("metal", ["metal"]),
        ("folk metal", ["metal", "metal-folk", "folk"]),
        ("atmospheric black metal", ["metal", "metal-black"]),
        ("symphonic black metal", ["metal", "metal-black", "metal-symphonic"]),
        ("melodic death metal", ["metal", "metal-death"]),
        ("metalcore", ["metal", "metal-core"]),
        ("deathcore", ["metal", "metal-core"]),
        ("grindcore", ["metal", "metal-core"]),
        ("deathgrind", ["metal", "metal-death", "metal-core"]),
        ("thrash metal", ["metal", "metal-thrash"]),
        ("groove metal", ["metal", "metal-groove"]),
        ("crossover thrash", ["metal", "metal-thrash", "punk"]),
        ("nu metal", ["metal", "metal-nu"]),
        # Neither electronic music, nor classical music, nor rock.
        ("industrial metal", ["metal", "metal-industrial"]),
        ("neoclassical metal", ["metal", "metal-heavy"]),
        ("gothic metal", ["metal", "metal-doom"]),
        # Their name does not tell it.
        ("djent", ["metal", "metal-progressive"]),
        ("nwobhm", ["metal", "metal-heavy"]),
        ("pop rock", ["rock", "pop"]),
        ("punk rock", ["rock", "punk"]),
        ("dance-pop", ["pop", "electronic"]),
        ("trip hop", ["electronic"]),
        ("hip hop", ["hip-hop"]),
        ("hardcore punk", ["punk"]),
        ("happy hardcore", ["electronic"]),
        ("hardcore hip hop", ["hip-hop"]),
        ("psytrance", ["electronic"]),
        ("heartland rock", ["rock"]),
        ("trap", ["hip-hop"]),
        ("Jazz", ["jazz"]),
        ("children's music", ["others"]),
    ],
)
def test_sorts_a_genre(genre: str, expected: list[str]) -> None:
    assert list(families_of(genre)) == expected


@pytest.mark.parametrize("family", ["Rock", "Pop", "Jazz", "Reggae", "Metal", "Chanson"])
def test_a_genre_to_come_joins_the_family_that_it_names(family: str) -> None:
    (expected,) = [
        known.id for known in FAMILIES if known.name.startswith(family) and not known.parent
    ]

    assert expected in families_of(f"lunar {family.lower()}")


def test_every_subfamily_comes_with_its_family() -> None:
    parents = {family.id: family.parent for family in FAMILIES}
    for genre in ("speed metal", "goregrind", "doomgaze", "neue deutsche härte"):
        found = families_of(genre)
        assert {parents[family] for family in found} - {None} <= set(found)


def test_describes_the_families_and_each_genre_once() -> None:
    found = describe(["rock", "black metal", "rock"], {})

    assert found["genres"] == {"black metal": ("metal", "metal-black"), "rock": ("rock",)}
    families = found["families"]
    assert isinstance(families, list)
    assert families[0] == {"id": "metal", "name": "Metal", "parent": None}
    assert families[1] == {"id": "metal-black", "name": "Black metal", "parent": "metal"}
    assert sum(family["parent"] == "metal" for family in families) == 12


def test_the_choice_of_the_user_replaces_every_family() -> None:
    found = describe(["rock", "folk metal"], {"folk metal": ("folk",), "unheard": ("pop",)})

    assert found["genres"] == {"folk metal": ("folk",), "rock": ("rock",)}
    assert found["changed"] == ["folk metal"]


def test_a_chosen_subfamily_brings_its_family() -> None:
    assert complete(["rock", "metal-doom", "rock"]) == ("metal", "metal-doom", "rock")
    with pytest.raises(ValueError, match="unknown"):
        complete(["rock", "zouk"])
