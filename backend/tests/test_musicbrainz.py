from typing import Any

import pytest
from factories import FakeHttp, answer, recorded

from arcana_musica.connectors.musicbrainz import ATTEMPTS, MusicBrainz
from arcana_musica.domain.catalog import Album, Credit, FoundAlbum, Period, Relation
from arcana_musica.domain.sync import SourceError

BAND = "8f6bd1e4-fbe1-4f50-aa9b-94c450ec0f11"


class Service:
    def __init__(self, *responses: Any) -> None:
        self.http = FakeHttp(*responses)
        self.slots = 0
        self.waits: list[float] = []
        self.api = MusicBrainz("Test/1", self._slot, self.http, self.waits.append)  # type: ignore[arg-type]

    def _slot(self) -> None:
        self.slots += 1


def busy() -> Any:
    return answer({"error": "busy"}, status=503, headers={"Retry-After": "1"})


def test_reads_a_band() -> None:
    service = Service(recorded("musicbrainz_artist"))

    band = service.api.artist(BAND)

    assert (band.mbid, band.name, band.solo, band.country) == (BAND, "Portishead", False, "GB")
    assert band.wikidata_id == "Q191352"
    assert "trip hop" in band.genres
    assert Relation(
        kind="member",
        mbid="619b1116-740e-42e0-bdfe-96af274f79f7",
        name="Adrian Utley",
        solo=True,
        outgoing=False,
        periods=(Period("1991", None, ended=False),),
    ) in [
        # The recorded dates may be updated without changing what is tested.
        relation
        for relation in band.relations
        if relation.name == "Adrian Utley"
    ]
    [request] = service.http.requests
    assert request["headers"]["User-Agent"] == "Test/1"
    assert request["fields"]["inc"] == "artist-rels+url-rels+genres"


def test_reads_the_bands_and_other_names_of_a_person() -> None:
    person = Service(recorded("musicbrainz_person")).api.artist("5082a11f")

    assert person.solo
    kinds = {relation.name: (relation.kind, relation.outgoing) for relation in person.relations}
    assert kinds["Portishead"] == ("member", True)
    assert kinds["The Jimi Entley Sound"] == ("alias", True)


def test_gathers_the_periods_and_roles_of_a_member() -> None:
    def line(begin: str | None, end: str | None, role: str, kind: str = "member of band") -> Any:
        return {
            "type": kind,
            "target-type": "artist",
            "direction": "backward",
            "artist": {"id": "m1", "name": "Membre", "type": "Person"},
            "begin": begin,
            "end": end,
            "ended": end is not None,
            "attributes": [role],
        }

    lines = [
        line("2001", None, "guitar"),
        line("1990", "1995", "guitar"),
        line("1990", "1995", "lead vocals"),
        line("1999", None, "guitar", kind="supporting musician"),
    ]
    band = Service(answer({"id": "b", "name": "Groupe", "relations": lines})).api.artist("b")

    [member] = band.relations
    assert member.roles == ("guitar", "lead vocals")
    assert member.periods == (Period("1990", "1995", True), Period("2001", None, False))


def test_a_merged_artist_is_given_under_its_new_identifier() -> None:
    assert Service(recorded("musicbrainz_artist")).api.artist("old-id").mbid == BAND


def test_sorts_albums_by_kind() -> None:
    service = Service(recorded("musicbrainz_albums"))

    albums = service.api.albums(BAND)

    assert len(albums) == 25
    assert Album("163339ab-813b-3d29-bba8-e1d5acf63cab", "Third", "album", "2008-04-08") in albums
    assert sorted(album.title for album in albums if album.kind == "album") == [
        "Dummy",
        "Portishead",
        "Third",
    ]
    assert {album.kind for album in albums} >= {"single", "ep", "live", "compilation", "other"}
    assert service.http.requests[0]["fields"]["release-group-status"] == "website-default"


def test_reads_every_page_of_albums() -> None:
    def page(*names: str) -> Any:
        groups = [{"id": name, "title": name, "primary-type": "Album"} for name in names]
        return answer({"release-group-count": 3, "release-groups": groups})

    service = Service(page("a", "b"), page("c"))

    assert [album.title for album in service.api.albums(BAND)] == ["a", "b", "c"]
    assert [request["fields"]["offset"] for request in service.http.requests] == ["0", "2"]


def test_reads_the_tracks_of_the_first_edition() -> None:
    tracks = Service(recorded("musicbrainz_releases")).api.tracks("dummy")

    assert len(tracks) == 11
    assert (tracks[0].title, tracks[0].disc, tracks[0].position) == ("Mysterons", 1, 1)
    assert tracks[-1].title == "Glory Box"


def test_matches_the_studio_album() -> None:
    match = Service(recorded("musicbrainz_search_official")).api.match("portishead", "Glory box")

    assert match is not None
    assert match.artists == (Credit(BAND, "Portishead"),)
    assert match.album == "Dummy"


def test_falls_back_to_unofficial_recordings() -> None:
    service = Service(answer({"recordings": []}), recorded("musicbrainz_search"))

    assert service.api.match("Portishead", "Glory Box") is not None
    first, second = [request["fields"]["query"] for request in service.http.requests]
    assert first == f"{second} AND status:official"


def test_does_not_match_another_artist_or_title() -> None:
    def search(artist: str, title: str) -> Any:
        return Service(recorded("musicbrainz_search"), recorded("musicbrainz_search")).api.match(
            artist, title
        )

    assert search("Quelqu'un", "Glory Box") is None
    assert search("Portishead", "Glory Box (Remix)") is None


def test_matches_a_track_of_a_given_artist_whatever_its_name() -> None:
    service = Service(recorded("musicbrainz_search_official"))

    found = service.api.match_by(BAND, "Glory Box")

    assert found
    assert found.artists == (Credit(BAND, "Portishead"),)
    query = service.http.requests[0]["fields"]["query"]
    assert query == f'recording:"Glory Box" AND arid:{BAND} AND status:official'
    other = Service(recorded("musicbrainz_search"), recorded("musicbrainz_search"))
    assert other.api.match_by("another", "Glory Box") is None


def test_reads_an_album_with_its_artists() -> None:
    group = {
        "id": "album",
        "title": "Dummy",
        "primary-type": "Album",
        "first-release-date": "1994",
        "artist-credit": [{"name": "P.", "artist": {"id": BAND, "name": "Portishead"}}],
    }
    service = Service(answer(group))

    assert service.api.album("album") == FoundAlbum(
        Album("album", "Dummy", "album", "1994"), (Credit(BAND, "Portishead"),)
    )
    assert service.http.requests[0]["fields"]["inc"] == "artist-credits"


def test_quotes_cannot_change_the_search() -> None:
    service = Service(answer({"recordings": []}), answer({"recordings": []}))

    service.api.match('A" OR artist:"B', "Titre")

    assert r'artist:"A\" OR artist:\"B"' in service.http.requests[0]["fields"]["query"]


def test_suggests_tracks() -> None:
    service = Service(recorded("musicbrainz_search"))

    assert len(service.api.suggest("Portishead", "Glory: Box!")) == 5
    query = service.http.requests[0]["fields"]["query"]
    assert query == "artist:(portishead) AND recording:(glory box)"


def test_a_busy_server_is_asked_again_within_the_shared_limit() -> None:
    service = Service(busy(), busy(), recorded("musicbrainz_artist"))

    service.api.artist(BAND)

    assert service.slots == 3
    assert service.waits == [1, 1]


def test_gives_up_when_the_server_stays_busy() -> None:
    with pytest.raises(SourceError) as error:
        Service(*[busy() for _ in range(ATTEMPTS)]).api.artist(BAND)

    assert error.value.reason == "unavailable"


@pytest.mark.parametrize(
    ("response", "reason"),
    [(answer({}, status=404), "not_found"), (answer({"id": "x"}), "unexpected_response")],
)
def test_explains_a_failure(response: Any, reason: str) -> None:
    with pytest.raises(SourceError) as error:
        Service(response).api.artist(BAND)

    assert error.value.reason == reason
