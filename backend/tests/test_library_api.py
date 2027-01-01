import base64
import gzip
import json
from typing import Any

import pytest
from factories import NOON, answer, listen
from fake_api import Api

from arcana_musica.domain.catalog import (
    Album,
    Artist,
    Credit,
    FoundAlbum,
    Match,
    Period,
    Relation,
    Track,
)
from arcana_musica.domain.enrichment import Task, TrackName
from arcana_musica.handlers.api import handle


def mbid(number: int) -> str:
    return f"00000000-0000-0000-0000-{number:012d}"


BAND, OLD_BAND, ALBUM, TRACK = mbid(1), mbid(2), mbid(3), mbid(4)
ARTISTS = [{"id": BAND, "name": "Les Phares"}]
NAME = {"name": "Grandes marées", "artists": ARTISTS}
ELEMENT = "/api/library/{kind}/{id}"
ALBUMS = "/api/library/albums"


@pytest.fixture(autouse=True)
def heard(api: Api) -> None:
    """A band with an album, of which one track was heard."""
    api.services.listens.save([listen()])
    credit = (Credit(BAND, "Les Phares"),)
    match = Match(TRACK, "Marée basse", credit, ALBUM, "Grandes marées")
    api.matches.save(TrackName(listen().artist, listen().title), match, NOON)
    albums = [Album(ALBUM, "Grandes marées", "album", "1991")]
    api.services.catalog.save_artist(
        Artist(BAND, "Les Phares", solo=False, genres=("rock",)), albums, None, NOON
    )


def change(api: Api, kind: str, identifier: str, **changes: Any) -> tuple[int, Any]:
    return api.call(f"PATCH {ELEMENT}", NAME | changes, mbid=identifier, of=kind)


def element(api: Api, kind: str, identifier: str) -> Any:
    status, body = api.call(f"GET {ELEMENT}", mbid=identifier, of=kind)
    return body if status == 200 else None


def artist(api: Api) -> Any:
    return api.call("GET /api/artists/{id}", mbid=BAND)[1]


def own(api: Api, **changes: Any) -> str:
    """An album typed by hand."""
    body = {"artist": "Anonyme", "title": "Démo"}
    identifier: str = api.call(f"POST {ALBUMS}", body)[1]["id"]
    if changes:
        artists = [{"id": None, "name": "Anonyme"}]
        api.call(
            f"PATCH {ELEMENT}",
            {"name": "Démo", "artists": artists, **changes},
            mbid=identifier,
            of="album",
        )
    return identifier


def test_library_holds_what_was_heard(api: Api) -> None:
    items = {item["id"]: item for item in api.call("GET /api/library")[1]["items"]}

    assert items.keys() == {BAND, ALBUM, TRACK}
    assert items[ALBUM] == {
        "kind": "album",
        "id": ALBUM,
        "name": "Grandes marées",
        "artists": ARTISTS,
        "genres": ["rock"],
        "rating": None,
        "status": None,
        "tags": [],
        "media": [],
        "listenCount": 1,
        "latest": NOON,
    }


def test_adds_an_artist_never_heard_only_once(api: Api) -> None:
    other = mbid(9)
    for _ in range(2):
        assert change(api, "artist", other, name="À voir", added=True)[0] == 200

    assert element(api, "artist", other)["listenCount"] == 0
    assert api.queue.tasks == [Task("artist", mbid=other)] * 2
    assert [i["id"] for i in api.call("GET /api/library")[1]["items"]].count(other) == 1
    # Its page opens before the sources have been read.
    status, page = api.call("GET /api/artists/{id}", mbid=other)
    assert (status, page["name"], page["pending"]) == (200, "À voir", True)


def test_adding_an_artist_again_keeps_what_was_typed(api: Api) -> None:
    change(api, "artist", BAND, rating=4, status="loved")
    change(api, "artist", BAND, added=True)

    assert artist(api)["personal"]["rating"] == 4
    assert artist(api)["personal"]["status"] == "loved"


def test_chosen_status_survives_a_new_listen_and_can_be_erased(api: Api) -> None:
    change(api, "track", TRACK, status="to_discover")
    api.services.listens.save([listen(NOON + 60)])

    shown = element(api, "track", TRACK)
    assert (shown["status"], shown["listenCount"]) == ("to_discover", 2)

    change(api, "track", TRACK, status=None)
    assert element(api, "track", TRACK)["status"] is None


def test_tags_are_shared_between_elements(api: Api) -> None:
    change(api, "album", ALBUM, tags=["Fin de soirée"])
    _, body = change(api, "track", TRACK, tags=[" fin de  SOIRÉE", "mer"])

    assert body["tags"] == ["Fin de soirée", "mer"]
    assert api.call("GET /api/tags")[1] == {"tags": ["Fin de soirée", "mer"]}


def test_ratings_are_independent(api: Api) -> None:
    change(api, "track", TRACK, rating=5)
    change(api, "album", ALBUM, rating=3.5)

    assert element(api, "track", TRACK)["rating"] == 5
    assert element(api, "album", ALBUM)["rating"] == 3.5
    assert artist(api)["personal"]["rating"] is None


@pytest.mark.parametrize("rating", [0, 3.7, 5.5, -1, "4", True, [4]])
def test_invalid_rating_keeps_the_former_one(api: Api, rating: Any) -> None:
    change(api, "album", ALBUM, rating=2)

    assert change(api, "album", ALBUM, rating=rating)[0] == 400
    assert element(api, "album", ALBUM)["rating"] == 2


def test_an_erased_rating_is_not_zero(api: Api) -> None:
    change(api, "album", ALBUM, rating=2)
    change(api, "album", ALBUM, rating=None)

    assert element(api, "album", ALBUM)["rating"] is None
    assert artist(api)["average"] is None


def test_average_of_the_band_leaves_out_its_own_rating(api: Api) -> None:
    change(api, "album", ALBUM, rating=4)
    change(api, "track", TRACK, rating=5)
    change(api, "track", mbid(5), rating=3.5)
    change(api, "artist", BAND, rating=1)

    assert artist(api)["average"] == {"rating": 4.2, "count": 3}


def test_heart_shows_wherever_the_track_is(api: Api) -> None:
    change(api, "track", TRACK, rating=2)
    _, body = change(api, "track", TRACK, status="loved")

    assert (body["status"], body["rating"]) == ("loved", 2)
    assert api.call("GET /api/listens")[1]["listens"][0]["loved"] is True

    # The first edition holds another recording of the same track.
    tracks = [Track(mbid(8), "Marée basse", 1, 1), Track(mbid(7), "Autre", 1, 2)]
    api.services.catalog.save_tracks(ALBUM, tracks, NOON)
    [first, second] = api.call("GET /api/albums/{id}/tracks", mbid=ALBUM)[1]["tracks"]
    assert (first["personal"]["id"], first["personal"]["status"]) == (TRACK, "loved")
    assert (second["personal"]["id"], second["personal"]["listenCount"]) == (mbid(7), 0)


def test_owned_album(api: Api) -> None:
    change(api, "album", ALBUM, media=["vinyl"], rating=3)
    _, body = change(api, "album", ALBUM, media=["vinyl", "cd", "vinyl"])
    assert body["media"] == ["cd", "vinyl"]

    change(api, "album", ALBUM, media=[], rating=None)
    unheard = mbid(6)
    change(api, "album", unheard, media=["file"])
    change(api, "album", unheard, media=[])

    assert element(api, "album", ALBUM)["media"] == []
    assert element(api, "album", unheard)["listenCount"] == 0


def test_typed_album_is_created_once(api: Api) -> None:
    first = own(api, rating=4, tags=["cave"], media=["file"])
    again = api.call(f"POST {ALBUMS}", {"artist": "anonyme", "title": "DÉMO"})

    assert again == (200, {"id": first})
    shown = element(api, "album", first)
    assert (shown["rating"], shown["tags"], shown["media"]) == (4, ["cave"], ["file"])
    assert shown["artists"] == [{"id": None, "name": "Anonyme"}]


def test_typed_album_is_attached_with_all_it_holds(api: Api) -> None:
    local = own(api, rating=4, tags=["cave"], media=["file"])
    listens = f"POST {ALBUMS}/{{id}}/listens"
    api.call(listens, {"medium": "file", "listenedAt": NOON - 3600}, mbid=local)
    change(api, "album", ALBUM, rating=2, media=["cd"])

    target = {"id": ALBUM, **NAME}
    attach = f"POST {ALBUMS}/{{id}}/attachment"
    assert api.call(attach, target, mbid=local) == (200, {"id": ALBUM})
    # A second attempt, after a lost answer.
    assert api.call(attach, target, mbid=local) == (200, {"id": ALBUM})

    shown = element(api, "album", ALBUM)
    # Both had a rating: the one of the known album wins.
    assert (shown["rating"], shown["tags"], shown["media"]) == (2, ["cave"], ["cd", "file"])
    assert shown["listenCount"] == 2
    assert element(api, "album", local) is None
    typed = api.call("GET /api/listens")[1]["listens"][1]
    assert (typed["title"], typed["albumId"], typed["artists"]) == (
        "Grandes marées",
        ALBUM,
        ARTISTS,
    )


def test_a_known_album_cannot_be_attached(api: Api) -> None:
    body = {"id": mbid(6), **NAME}
    assert api.call(f"POST {ALBUMS}/{{id}}/attachment", body, mbid=ALBUM)[0] == 400


def test_typed_listens_take_their_place_in_the_history(api: Api) -> None:
    change(api, "album", ALBUM, media=["vinyl"])
    route = f"POST {ALBUMS}/{{id}}/listens"
    assert api.call(route, {"medium": "vinyl"}, mbid=ALBUM)[0] == 201
    long_ago = 500_000_000
    _, old = api.call(route, {"medium": "vinyl", "listenedAt": long_ago}, mbid=ALBUM)

    listens = api.call("GET /api/listens")[1]["listens"]
    assert sorted(item["listenedAt"] for item in listens) == [long_ago, NOON, NOON]
    assert listens[-1] == {
        "id": old["id"],
        "listenedAt": long_ago,
        "artist": "Les Phares",
        "title": "Grandes marées",
        "album": None,
        "source": "vinyl",
        "recognition": "typed",
        "artists": ARTISTS,
        "trackId": None,
        "albumId": ALBUM,
        "foundAlbumId": None,
        "loved": False,
    }
    assert artist(api)["listenCount"] == 3

    assert api.call("DELETE /api/listens", id=old["id"])[0] == 200
    shown = element(api, "album", ALBUM)
    assert (shown["listenCount"], shown["media"]) == (2, ["vinyl"])


@pytest.mark.parametrize(
    "body",
    [
        {"medium": "cd"},
        {},
        {"medium": "vinyl", "listenedAt": NOON + 86_400},
        {"medium": "vinyl", "listenedAt": 0},
        {"medium": "vinyl", "listenedAt": "hier"},
        {"medium": "vinyl", "listenedAt": True},
    ],
)
def test_invalid_typed_listen_is_refused(api: Api, body: Any) -> None:
    change(api, "album", ALBUM, media=["vinyl"])

    assert api.call(f"POST {ALBUMS}/{{id}}/listens", body, mbid=ALBUM)[0] == 400


def test_only_typed_listens_can_be_deleted(api: Api) -> None:
    assert api.call("DELETE /api/listens", id=listen().key)[0] == 400
    assert api.call("DELETE /api/listens")[0] == 400
    assert len(api.call("GET /api/listens")[1]["listens"]) == 1


def test_what_was_typed_follows_a_merged_artist(api: Api) -> None:
    change(api, "artist", OLD_BAND, rating=3, tags=["mer"])
    api.services.catalog.save_merge(OLD_BAND, BAND, NOON)
    assert artist(api)["personal"]["rating"] == 3

    change(api, "artist", BAND, rating=None)

    # The former rating must not come back.
    personal = artist(api)["personal"]
    assert (personal["rating"], personal["tags"]) == (None, ["mer"])


@pytest.mark.parametrize(
    ("kind", "identifier", "changes"),
    [
        ("track", TRACK, {}),
        ("track", TRACK, {"status": "bof"}),
        ("track", TRACK, {"media": ["cd"]}),
        ("album", ALBUM, {"media": ["cassette"]}),
        ("album", ALBUM, {"media": [["cd"]]}),
        ("album", ALBUM, {"tags": "mer"}),
        ("album", ALBUM, {"tags": ["x" * 51]}),
        ("album", ALBUM, {"added": False}),
        ("album", ALBUM, {"rating": 3, "listenCount": 9}),
        ("album", ALBUM, {"rating": 3, "artists": []}),
        ("album", ALBUM, {"rating": 3, "artists": [{"id": "x", "name": "X"}]}),
        ("album", ALBUM, {"rating": 3, "name": " "}),
        ("album", "oops", {"rating": 3}),
        ("artist", f"local:{mbid(1)}", {"rating": 3}),
        ("listen", ALBUM, {"rating": 3}),
    ],
)
def test_invalid_change_is_refused(
    api: Api, kind: str, identifier: str, changes: dict[str, Any]
) -> None:
    assert change(api, kind, identifier, **changes)[0] == 400
    assert not api.services.library.all()


def test_searches_artists_and_albums(api: Api) -> None:
    credit = [{"artist": {"id": BAND, "name": "Les Phares"}}]
    api.http.responses = [
        answer({"artists": [{"id": BAND, "name": "Les Phares", "disambiguation": "Brest"}]}),
        answer(
            {
                "release-groups": [
                    {
                        "id": mbid(6),
                        "title": "En public",
                        "score": 100,
                        "primary-type": "Album",
                        "secondary-types": ["Live"],
                        "artist-credit": credit,
                    },
                    {
                        "id": ALBUM,
                        "title": "Grandes marées",
                        "score": 80,
                        "primary-type": "Album",
                        "first-release-date": "1991",
                        "artist-credit": credit,
                    },
                ]
            }
        ),
    ]

    _, artists = api.call("GET /api/search", kind="artist", q="phares")
    _, albums = api.call("GET /api/search", kind="album", q='phares "marées')

    assert artists["results"] == [
        {
            "kind": "artist",
            "id": BAND,
            "name": "Les Phares",
            "artists": [],
            "country": None,
            "details": "Brest",
        }
    ]
    # The studio album comes first.
    assert [result["id"] for result in albums["results"]] == [ALBUM, mbid(6)]
    assert api.http.requests[1]["fields"]["query"] == (
        '(releasegroup:"phares" OR artist:"phares")'
        ' AND (releasegroup:"\\"marées" OR artist:"\\"marées")'
    )


@pytest.mark.parametrize("query", [{"kind": "artist"}, {"q": "x"}, {"kind": "track", "q": "x"}])
def test_invalid_search_is_refused(api: Api, query: dict[str, str]) -> None:
    event = {"routeKey": "GET /api/search", "queryStringParameters": query}
    assert handle(event, api.services)["statusCode"] == 400


def test_a_long_answer_is_compressed(api: Api) -> None:
    for number in range(100):
        change(api, "album", mbid(100 + number), media=["cd"])
    event = {"routeKey": "GET /api/library", "headers": {"accept-encoding": "br, gzip"}}

    response = handle(event, api.services)

    assert response["headers"]["content-encoding"] == "gzip"
    body = gzip.decompress(base64.b64decode(response["body"]))
    assert len(json.loads(body)["items"]) == 103
    assert "content-encoding" not in handle(event | {"headers": {}}, api.services)["headers"]


def test_sorts_the_genres_of_the_bands(api: Api) -> None:
    status, body = api.call("GET /api/genres")

    assert status == 200
    assert body["genres"] == {"rock": ["rock"]}
    assert body["families"][0] == {"id": "metal", "name": "Metal", "parent": None}


def test_moves_a_genre_whatever_the_sources_say_next(api: Api) -> None:
    move = {"genre": "rock", "families": ["metal-doom", "pop"]}
    assert api.call("PUT /api/genres", move)[0] == 200

    band = Artist(BAND, "Les Phares", solo=False, genres=("rock", "jazz"))
    api.services.catalog.save_artist(band, [], None, NOON + 1)
    body = api.call("GET /api/genres")[1]
    assert body["genres"] == {"jazz": ["jazz"], "rock": ["metal", "metal-doom", "pop"]}
    assert body["changed"] == ["rock"]

    status, body = api.call("PUT /api/genres", {"genre": "rock", "families": None})
    assert (status, body) == api.call("GET /api/genres")
    assert (body["genres"]["rock"], body["changed"]) == (["rock"], [])


@pytest.mark.parametrize("families", [[], ["zouk"], [["rock"]], "rock", [1]])
def test_refuses_a_genre_without_any_known_family(api: Api, families: Any) -> None:
    status, _ = api.call("PUT /api/genres", {"genre": "rock", "families": families})

    assert status == 400
    assert api.call("GET /api/genres")[1]["changed"] == []


def test_tracks_follow_the_album_that_the_user_listened_to(api: Api) -> None:
    other, shared, alone = mbid(5), mbid(7), mbid(9)
    titles = {ALBUM: (TRACK, shared), other: (shared, alone)}
    for album, tracks in titles.items():
        listed = [Track(track, track, 1, place) for place, track in enumerate(tracks, 1)]
        api.services.catalog.save_tracks(album, listed, NOON)
    change(api, "track", shared, rating=4)
    change(api, "track", alone, rating=4)

    def followed() -> dict[str, list[str]]:
        shown = {"library": api.call("GET /api/library")[1]["items"]}
        for album in titles:
            tracks = api.call("GET /api/albums/{id}/tracks", mbid=album)[1]["tracks"]
            shown[album] = [track["personal"] for track in tracks]
        return {
            where: sorted(item["id"] for item in items if item.get("albumListened"))
            for where, items in shown.items()
        }

    before = len(api.call("GET /api/library")[1]["items"])
    # One of its tracks was heard: that does not mean the others were.
    nothing: dict[str, list[str]] = {"library": [], ALBUM: [], other: []}
    assert followed() == nothing

    for status in ("listened", "loved"):
        change(api, "album", ALBUM, status=status)
        # The screen of the album knows its status already.
        assert followed() == {"library": sorted([TRACK, shared]), ALBUM: [], other: [shared]}
        assert element(api, "track", shared)["albumListened"] is True
        assert element(api, "track", shared)["status"] is None
    assert len(api.call("GET /api/library")[1]["items"]) == before

    for erased in ("to_discover", None):
        change(api, "album", ALBUM, status=erased)
        assert followed() == nothing


def test_a_track_tells_its_album_and_its_musicians(api: Api) -> None:
    members = (
        Relation(
            "member", mbid(20), "Ada", True, False, ("guitar",), (Period("1990", None, False),)
        ),
        Relation(
            "member", mbid(21), "Bruno", True, False, ("bass",), (Period("1992", None, False),)
        ),
        Relation("member", mbid(22), "Clément", True, False),
    )
    albums = [Album(ALBUM, "Grandes marées", "album", "1991-03")]
    band = Artist(BAND, "Les Phares", solo=False, relations=members)
    api.services.catalog.save_artist(band, albums, None, NOON)

    track = element(api, "track", TRACK)
    assert track["albums"] == [{"id": ALBUM, "name": "Grandes marées"}]
    assert track["lineup"] == {
        "year": 1991,
        "musicians": [
            {"id": mbid(20), "name": "Ada", "roles": ["guitar"], "doubt": None},
            {
                "id": mbid(22),
                "name": "Clément",
                "roles": [],
                "doubt": {"begin": None, "end": None, "ended": True},
            },
        ],
    }
    assert "albums" not in element(api, "album", ALBUM)


def test_a_track_follows_the_album_chosen_by_the_user(api: Api) -> None:
    other = mbid(30)
    chosen = FoundAlbum(
        Album(other, "Petites marées", "album", "1999"), (Credit(BAND, "Les Phares"),)
    )
    name = TrackName("Les Phares", "Grandes marées")
    api.services.corrections.save_album(ALBUM, name, chosen, NOON)

    ada = Relation("member", mbid(20), "Ada", True, False)
    band = Artist(BAND, "Les Phares", solo=False, relations=(ada,))
    api.services.catalog.save_artist(band, [], None, NOON)

    track = element(api, "track", TRACK)
    assert track["albums"] == [{"id": other, "name": "Petites marées"}]
    # Even when the album is not in the discography of the band.
    assert track["lineup"]["year"] == 1999


def test_a_track_heard_on_several_albums(api: Api) -> None:
    other = mbid(31)
    heard = listen(NOON + 60, title="Marée basse (en public)")
    api.services.listens.save([heard])
    match = Match(TRACK, "Marée basse", (Credit(BAND, "Les Phares"),), other, "En public")
    api.matches.save(TrackName(heard.artist, heard.title), match, NOON)

    albums = element(api, "track", TRACK)["albums"]
    assert [album["name"] for album in albums] == ["En public", "Grandes marées"]


def test_a_track_without_any_album(api: Api) -> None:
    change(api, "track", mbid(32), rating=4)

    track = element(api, "track", mbid(32))
    assert (track["albums"], track["lineup"]) == ([], None)
