from factories import NOON, listen
from fake_api import Api

from arcana_musica.domain.catalog import Artist, Credit, Match, Period, Relation
from arcana_musica.domain.constellation import Constellation, Link, Node, Part, build
from arcana_musica.domain.enrichment import TrackName


def band(
    name: str, *relations: Relation, genres: tuple[str, ...] = (), solo: bool = False
) -> Artist:
    return Artist(name, name.title(), solo, genres=genres, relations=relations)


def member(name: str, *roles: str, periods: tuple[Period, ...] = ()) -> Relation:
    return Relation("member", name, name.title(), True, False, roles, periods)


def of(name: str, *roles: str) -> Relation:
    """From a musician to a band."""
    return Relation("member", name, name.title(), False, True, roles)


def graph(
    library: str, *artists: Artist, merged: dict[str, str] | None = None, **options: bool
) -> Constellation:
    names = {name: name.title() for name in library.split()}
    return build(names, artists, merged or {}, **options)


def ends(found: Constellation) -> list[tuple[str, str]]:
    return sorted((link.source, link.target) for link in found.links)


def names(link: Link) -> list[str]:
    return [shared.name for shared in link.musicians]


def test_a_common_musician_links_two_bands_whatever_the_period() -> None:
    then, later = Period("1990", "1995", True), Period("2001", None, False)
    found = graph(
        "phares neons",
        band("phares", member("ada", "guitar", periods=(then,))),
        band("neons", member("ada", "bass", periods=(later,)), member("bruno")),
    )

    [link] = found.links
    assert ends(found) == [("neons", "phares")]
    [shared] = link.musicians
    assert shared.name == "Ada"
    assert shared.source == Part(("bass",), (later,))
    assert shared.target == Part(("guitar",), (then,))


def test_several_common_musicians_make_a_single_link() -> None:
    found = graph(
        "phares neons",
        band("phares", member("bruno"), member("ada")),
        band("neons", member("ada"), member("bruno")),
    )

    [link] = found.links
    assert names(link) == ["Ada", "Bruno"]


def test_a_solo_career_is_linked_to_the_band() -> None:
    found = graph("phares ada", band("phares", member("ada", "guitar")), band("ada", solo=True))

    [link] = found.links
    assert (link.source, link.target) == ("ada", "phares")
    assert link.musicians[0].source == Part(itself=True)
    assert link.musicians[0].target.roles == ("guitar",)


def test_a_solo_career_under_another_name() -> None:
    # Ada performs as Coral. The relation is known from either side.
    stage = Relation("alias", "ada", "Ada", True, False)
    found = graph("phares coral", band("phares", member("ada")), band("coral", stage, solo=True))
    assert ends(found) == [("coral", "phares")]
    assert names(found.links[0]) == ["Ada"]

    person = Relation("alias", "coral", "Coral", True, True)
    found = graph("phares coral", band("phares", member("ada")), band("ada", person, solo=True))
    assert ends(found) == [("coral", "phares")]
    assert names(found.links[0]) == ["Ada"]


def test_two_projects_of_the_same_person() -> None:
    stage = Relation("alias", "ada", "Ada", True, False)

    found = graph("coral moss", band("coral", stage), band("moss", stage))

    assert ends(found) == [("coral", "moss")]
    assert names(found.links[0]) == ["Ada"]


def test_a_musician_has_the_name_used_in_the_linked_bands() -> None:
    """A stage name of a single band must not replace the real one everywhere."""
    person = Relation("alias", "vigie", "Vigie", True, True)

    found = graph(
        "phares nocturne masques",
        band("phares", member("ada")),
        band("nocturne", member("ada")),
        band("masques", member("vigie")),
        band("ada", person, solo=True),
    )

    by_ends = {(link.source, link.target): names(link) for link in found.links}
    assert by_ends == {
        ("nocturne", "phares"): ["Ada"],
        ("masques", "phares"): ["Ada (Vigie)"],
        ("masques", "nocturne"): ["Ada (Vigie)"],
    }


def test_a_subgroup_is_linked_without_any_known_musician() -> None:
    part = Relation("subgroup", "trio", "Trio", False, False)
    other = Relation("subgroup", "duo", "Duo", False, False)

    found = graph("phares trio duo", band("phares", part, other))

    # Not to each other.
    assert ends(found) == [("duo", "phares"), ("phares", "trio")]
    assert all(link.subgroup and not link.musicians for link in found.links)


def test_bands_without_link_are_there_too() -> None:
    found = graph("phares inconnu", band("phares", member("ada"), genres=("rock",)))

    assert found.nodes == [Node("phares", "Phares", ("rock",)), Node("inconnu", "Inconnu")]
    assert found.links == []


def test_side_projects_come_on_demand() -> None:
    artists = (
        band("phares", member("ada")),
        band("ada", of("phares"), of("neons", "bass"), of("trio"), solo=True),
    )

    assert [node.id for node in graph("phares", *artists).nodes] == ["phares"]
    found = graph("phares", *artists, side_projects=True)

    assert [(node.id, node.side) for node in found.nodes] == [
        ("phares", False),
        ("neons", True),
        ("trio", True),
    ]
    # The library comes first. Two side projects are not linked to each other.
    assert ends(found) == [("phares", "neons"), ("phares", "trio")]
    assert found.links[0].musicians[0].target.roles == ("bass",)


def test_former_identifiers_are_the_same_band() -> None:
    found = graph(
        "phares neons",
        band("phares", member("former")),
        band("neons", member("ada")),
        merged={"former": "ada"},
    )

    assert ends(found) == [("neons", "phares")]


BAND, OTHER, PERSON, SIDE = (f"{i}0000000-0000-4000-8000-000000000000" for i in range(4))


def enriched(api: Api) -> None:
    for index, (mbid, name) in enumerate(((BAND, "Les Phares"), (OTHER, "Néons"))):
        heard = listen(NOON - index, f"Titre {index}")
        api.services.listens.save([heard])
        match = Match(f"{index}", heard.title, (Credit(mbid, name),))
        api.matches.save(TrackName(heard.artist, heard.title), match, NOON)
    ada = Relation(
        "member", PERSON, "Ada", True, False, ("guitar",), (Period("1990", None, False),)
    )
    catalog = api.services.catalog
    catalog.save_artist(
        Artist(BAND, "Les Phares", False, genres=("rock",), relations=(ada,)), [], None, NOON
    )
    bands = tuple(of(mbid) for mbid in (BAND, OTHER, SIDE))
    catalog.save_member(Artist(PERSON, "Ada", True, relations=bands), NOON)


def test_api_gives_the_graph(api: Api) -> None:
    enriched(api)

    status, body = api.call("GET /api/constellation")

    assert status == 200
    assert sorted(body["nodes"], key=lambda node: str(node["id"])) == [
        {"id": BAND, "name": "Les Phares", "genres": ["rock"], "side": False},
        {"id": OTHER, "name": "Néons", "genres": [], "side": False},
    ]
    assert body["links"] == [
        {
            "source": BAND,
            "target": OTHER,
            "subgroup": False,
            "musicians": [
                {
                    "name": "Ada",
                    "source": {
                        "solo": False,
                        "roles": ["guitar"],
                        "periods": [{"begin": "1990", "end": None, "ended": False}],
                    },
                    "target": {"solo": False, "roles": [], "periods": []},
                }
            ],
        }
    ]
    # One of the bands has not been read yet.
    assert body["pending"] == 1


def test_api_adds_side_projects_on_demand(api: Api) -> None:
    enriched(api)

    body = api.call("GET /api/constellation", side="1")[1]

    assert [node["id"] for node in body["nodes"] if node["side"]] == [SIDE]
    assert len(body["links"]) == 3


def test_api_of_an_empty_library(api: Api) -> None:
    assert api.call("GET /api/constellation") == (200, {"nodes": [], "links": [], "pending": 0})
