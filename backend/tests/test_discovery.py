import logging
from datetime import date
from typing import Any

import pytest
from factories import NOON, FakeHttp, answer, listen, recorded
from fake_api import Api

from arcana_musica.connectors.listenbrainz import ListenBrainzDiscovery
from arcana_musica.domain.catalog import Album, Artist, Credit, Match
from arcana_musica.domain.discovery import (
    INTERVAL_SECONDS,
    MAX_SEEDS,
    SIMILAR_FRESH_SECONDS,
    Release,
    gather,
    is_current,
    propose,
    rank_seeds,
)
from arcana_musica.domain.enrichment import TrackName
from arcana_musica.domain.library import Entry, Item
from arcana_musica.domain.sync import DAY, SourceError
from arcana_musica.handlers import discovery

# NOON is on 2025-06-15.
PHARES, NOCTURNE, CARGO, BRUME, OTHER = (f"{n}0000000-0000-4000-8000-000000000000" for n in "12345")
NAMES = {
    PHARES: "Les Phares Imaginaires",
    NOCTURNE: "Nocturne Plastique",
    CARGO: "Cargo Fantôme",
    BRUME: "Brume Électrique",
}


def credit(mbid: str) -> Credit:
    return Credit(mbid, NAMES[mbid])


def release(identifier: str = "a", released: str = "2025-06-10", **changes: Any) -> Release:
    values: dict[str, Any] = {
        "id": identifier,
        "title": "Horizon",
        "kind": "album",
        "date": released,
        "artists": (PHARES,),
        "seen_at": NOON,
    }
    return Release(**values | changes)


class FakeSource:
    def __init__(self) -> None:
        self.close: dict[str, list[Credit]] = {}
        self.new: list[Release] = []
        self.failures: dict[str, str] = {}
        self.asked: list[str] = []

    def similar(self, mbid: str) -> list[Credit]:
        self.asked.append(mbid)
        if reason := self.failures.get(mbid):
            raise SourceError(reason)
        return self.close.get(mbid, [])

    def releases(self, _now: int) -> list[Release]:
        if reason := self.failures.get("releases"):
            raise SourceError(reason)
        return self.new


class World:
    """An API whose library holds two bands."""

    def __init__(self, table: Any, api: Api) -> None:
        self.table, self.api, self.source = table, api, FakeSource()
        self.source.close = {
            PHARES: [credit(BRUME), credit(CARGO), credit(NOCTURNE)],
            NOCTURNE: [credit(CARGO)],
        }

    def hear(self, mbid: str, times: int) -> None:
        title = f"Titre de {NAMES[mbid]}"
        self.api.matches.save(
            TrackName(NAMES[mbid], title), Match(f"r-{mbid}", title, (credit(mbid),)), NOON
        )
        self.api.services.listens.save(
            listen(NOON - rank, title, artist=NAMES[mbid]) for rank in range(times)
        )

    def job(self, at: int = NOON) -> None:
        discovery.update(self.table, self.source, at)  # type: ignore[arg-type]

    def shown(self) -> Any:
        status, body = self.api.call("GET /api/discovery")
        assert status == 200
        return body


@pytest.fixture
def world(table: Any, api: Api) -> World:
    world = World(table, api)
    world.hear(PHARES, 3)
    world.hear(NOCTURNE, 1)
    return world


def test_seeds_are_loved_then_well_rated_then_most_heard() -> None:
    def item(name: str, heard: int, **typed: Any) -> Item:
        entry = Entry("artist", name, name, added=True, **typed)
        return Item("artist", name, name, (), entry, [listen()] * heard)

    items = [
        item("heard", 5),
        item("never heard", 0),
        item("most heard", 9),
        item("rated 3.5", 1, rating=7),
        item("rated 4", 0, rating=8),
        item("loved", 0, status="loved"),
        Item("album", "album", "album", (), None, [listen()] * 20),
    ]

    assert rank_seeds(items) == ["loved", "rated 4", "most heard", "heard", "rated 3.5"]


def test_a_proposal_close_to_several_bands_comes_first() -> None:
    similar = {"a": [Credit("x", "X"), Credit("y", "Y")], "b": [Credit("z", "Z"), Credit("y", "Y")]}

    found = propose(similar, ["b", "a"], {"a": "A", "b": "B"}, [], {})

    assert [proposal.artist.name for proposal in found] == ["Y", "Z", "X"]
    assert found[0].because == (Credit("b", "B"), Credit("a", "A"))


def test_proposals_follow_the_identifiers_that_changed() -> None:
    similar = {"old a": [Credit("old b", "B"), Credit("old x", "X"), Credit("y", "Y")]}
    merged = {"old a": "a", "old b": "b", "old x": "x"}

    found = propose(similar, ["a"], {"a": "A", "b": "B"}, ["old x"], merged)

    assert [proposal.artist.mbid for proposal in found] == ["y"]


@pytest.mark.parametrize(
    ("released", "expected"),
    [
        ("2025-06-15", True),
        ("2025-03-18", True),
        ("2025-03-17", False),
        ("2025-04", True),
        ("2025-03", False),
        ("2025", False),
        ("2026", True),
        ("2026-02-03", True),
        ("unknown", False),
    ],
)
def test_releases_stay_ninety_days(released: str, expected: bool) -> None:
    assert is_current(released, date(2025, 6, 15)) is expected


def test_the_latest_news_about_a_release_wins() -> None:
    old = release(released="2025-06-20", seen_at=1, artists=(PHARES,))
    postponed = release(released="2025-07-20", seen_at=2, artists=(NOCTURNE,))

    for order in ([old, postponed], [postponed, old]):
        assert gather(order) == {
            "a": release(released="2025-07-20", seen_at=2, artists=(PHARES, NOCTURNE))
        }


def test_proposals_are_explained_and_absent_from_the_library(world: World) -> None:
    assert world.shown() == {"empty": False, "updatedAt": None, "artists": [], "releases": []}

    world.job()

    shown = world.shown()
    phares, nocturne = ({"id": mbid, "name": NAMES[mbid]} for mbid in (PHARES, NOCTURNE))
    assert shown["updatedAt"] == NOON
    assert shown["artists"] == [
        {"id": CARGO, "name": "Cargo Fantôme", "because": [phares, nocturne]},
        {"id": BRUME, "name": "Brume Électrique", "because": [phares]},
    ]


def test_an_added_proposal_joins_the_library_and_leaves_the_list(world: World) -> None:
    world.job()

    status, typed = world.api.call(
        "PATCH /api/library/{kind}/{id}",
        {"name": "Cargo Fantôme", "artists": [], "added": True},
        CARGO,
        "artist",
    )

    assert status == 200
    # Without any listen, the application shows it as "to discover".
    _, item = world.api.call("GET /api/library/{kind}/{id}", mbid=CARGO, of="artist")
    assert (typed["status"], item["listenCount"]) == (None, 0)
    assert [artist["id"] for artist in world.shown()["artists"]] == [BRUME]


def test_a_dismissed_proposal_never_comes_back_by_itself(world: World) -> None:
    world.job()
    route = "PUT /api/discovery/artists/{id}"

    assert world.api.call(route, {"name": "Cargo", "dismissed": True}, CARGO)[0] == 200
    world.job(NOON + 8 * DAY)
    assert [artist["id"] for artist in world.shown()["artists"]] == [BRUME]

    assert world.api.call(route, {"dismissed": False}, CARGO)[0] == 200
    assert [artist["id"] for artist in world.shown()["artists"]] == [CARGO, BRUME]


@pytest.mark.parametrize("body", [{}, {"dismissed": "yes"}, {"dismissed": True}])
def test_invalid_dismissals_are_refused(api: Api, body: Any) -> None:
    assert api.call("PUT /api/discovery/artists/{id}", body, CARGO)[0] == 400


def test_the_page_of_a_proposal_opens(world: World) -> None:
    world.job()

    status, artist = world.api.call("GET /api/artists/{id}", mbid=CARGO)

    assert (status, artist["name"], artist["pending"]) == (200, "Cargo Fantôme", True)


def test_an_empty_library_is_explored_as_soon_as_it_has_a_band(table: Any, api: Api) -> None:
    world = World(table, api)

    world.job()
    assert world.shown()["empty"] is True
    assert world.source.asked == []

    world.hear(PHARES, 1)
    world.job(NOON + 3600)
    assert world.source.asked == [PHARES]
    assert world.shown()["empty"] is False


def test_sources_are_read_once_a_day_and_close_bands_once_a_week(world: World) -> None:
    world.job()
    world.source.new = [release()]

    world.job(NOON + 3600)
    assert world.shown()["releases"] == []

    world.job(NOON + INTERVAL_SECONDS)
    assert len(world.shown()["releases"]) == 1
    assert world.source.asked == [PHARES, NOCTURNE]

    world.job(NOON + SIMILAR_FRESH_SECONDS)
    assert world.source.asked == [PHARES, NOCTURNE] * 2


def test_only_the_favourite_bands_are_starting_points(world: World) -> None:
    world.job()
    for rank in range(MAX_SEEDS):
        mbid = f"{rank:08}-0000-4000-8000-000000000000"
        entry = Entry("artist", mbid, f"Groupe {rank}", status="loved")
        world.api.services.library.update(entry, lambda entry: entry)

    world.job(NOON + DAY)

    assert len(world.source.asked) == 2 + MAX_SEEDS
    assert world.shown()["artists"] == []


def test_a_failure_keeps_the_last_lists_and_is_tried_again(
    world: World, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.INFO)
    world.source.new = [release()]
    world.job()
    world.source.failures = {PHARES: "unavailable"}
    world.source.new = [release(), release("b", "2025-07-01")]

    world.job(NOON + 7 * DAY)
    assert len(world.shown()["artists"]) == 2
    # One list does not wait for the other.
    assert len(world.shown()["releases"]) == 2
    assert world.shown()["updatedAt"] == NOON

    world.source.failures = {"releases": "rate_limited"}
    world.job(NOON + 7 * DAY + 3600)
    assert len(world.shown()["releases"]) == 2

    world.source.failures = {PHARES: "not_found"}
    world.job(NOON + 7 * DAY + 7200)
    assert world.shown()["updatedAt"] == NOON + 7 * DAY + 7200
    # Listens are personal data.
    assert not [name for name in (*NAMES, *NAMES.values()) if name in caplog.text]


def test_releases_of_the_library_only(world: World) -> None:
    world.source.new = [
        release("recent", "2025-06-10"),
        release("announced", "2025-06-29", artists=(OTHER, NOCTURNE)),
        release("stranger", "2025-06-10", artists=(OTHER,)),
    ]

    world.job()

    shown = {item["id"]: item for item in world.shown()["releases"]}
    assert shown.keys() == {"recent", "announced"}
    assert shown["announced"] == {
        "id": "announced",
        "title": "Horizon",
        "kind": "album",
        "date": "2025-06-29",
        "artists": [{"id": NOCTURNE, "name": "Nocturne Plastique"}],
    }


def test_a_guest_is_not_a_band_of_the_library(world: World) -> None:
    title = "Duo"
    match = Match("duo", title, (credit(PHARES), credit(BRUME)))
    world.api.matches.save(TrackName("Duo", title), match, NOON)
    world.api.services.listens.save([listen(NOON, title, artist="Duo")])
    world.api.services.catalog.save_member(Artist(BRUME, NAMES[BRUME], True), NOON)
    world.source.new = [release("guest", artists=(BRUME,))]
    world.job()

    shown = world.shown()

    assert BRUME not in world.source.asked
    assert shown["releases"] == []
    # Not in the library: it may be proposed.
    assert BRUME in [artist["id"] for artist in shown["artists"]]


def test_the_discography_completes_the_releases_without_duplicates(world: World) -> None:
    albums = [
        Album("both", "Horizon", "album", "2025-06-10"),
        Album("older", "Printemps", "ep", "2025-04-02"),
        Album("announced", "Hiver", "live", "2025-12"),
        Album("too old", "Grandes marées", "album", "1991-03-04"),
        Album("single", "Marée basse", "single", "2025-06-01"),
        Album("undated", "Inédits", "compilation", None),
    ]
    artist = Artist(PHARES, NAMES[PHARES], solo=False)
    world.api.services.catalog.save_artist(artist, albums, None, NOON - DAY)
    world.source.new = [release("both", "2025-06-11")]

    world.job()

    releases = world.shown()["releases"]
    assert sorted((item["id"], item["date"]) for item in releases) == [
        ("announced", "2025-12"),
        ("both", "2025-06-11"),
        ("older", "2025-04-02"),
    ]


def test_old_releases_and_old_starting_points_are_forgotten(world: World) -> None:
    world.source.new = [release()]
    world.job()
    store = world.api.services.discovery
    store.save_similar(OTHER, store.similar()[PHARES])
    world.source.new = []

    world.job(NOON + 90 * DAY)

    assert store.releases() == {}
    assert store.similar().keys() == {PHARES, NOCTURNE}


def test_reads_recorded_close_bands() -> None:
    http = FakeHttp(recorded("listenbrainz_similar"))
    source = ListenBrainzDiscovery("secret", "Test/1", http=http)  # type: ignore[arg-type]
    portishead = "8f6bd1e4-fbe1-4f50-aa9b-94c450ec0f11"

    found = source.similar(portishead)

    # The source gives the band itself too.
    assert {artist.name for artist in found} == {"Massive Attack", "Tricky"}
    [request] = http.requests
    assert request["url"].endswith(f"/lb-radio/artist/{portishead}")
    assert request["headers"]["Authorization"] == "Token secret"


def test_reads_recorded_releases() -> None:
    http = FakeHttp(recorded("listenbrainz_fresh"))
    source = ListenBrainzDiscovery("secret", "Test/1", http=http)  # type: ignore[arg-type]

    found = source.releases(NOON)

    # Neither the single nor the release of unknown type.
    assert [release.kind for release in found] == ["album", "ep", "live", "album"]
    assert all(release.artists and release.seen_at == NOON for release in found)
    assert http.requests[0]["fields"]["days"] == "14"


@pytest.mark.parametrize("content", [{"payload": {}}, [1], {"payload": {"releases": [{}, 1]}}])
def test_unexpected_answers_are_reported(content: Any) -> None:
    http = FakeHttp(answer(content))
    source = ListenBrainzDiscovery("secret", "Test/1", http=http)  # type: ignore[arg-type]

    with pytest.raises(SourceError, match="unexpected_response"):
        source.releases(NOON)
