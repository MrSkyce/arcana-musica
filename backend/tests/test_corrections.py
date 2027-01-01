"""A single choice for a whole band, or for a whole album."""

from typing import Any

import pytest
from factories import NOON, answer, listen
from fake_api import Api

from arcana_musica.domain.attachments import Choices
from arcana_musica.domain.catalog import Album, Credit, FoundAlbum, Match
from arcana_musica.domain.enrichment import Task, TrackName


def mbid(number: int) -> str:
    return f"00000000-0000-0000-0000-{number:012d}"


BAND, NAMESAKE, OLD, NEW, THIRD = (mbid(number) for number in range(1, 6))
PHARES = Credit(BAND, "Les Phares")
WRONG = "Phares FM"
ELEMENT = "/api/library/{kind}/{id}"


def recognise(api: Api, title: str, artist: str = WRONG, album: str = OLD, by: str = BAND) -> Match:
    match = Match(f"rec-{title}", title, (Credit(by, "Les Phares"),), album, f"Album {album[-1]}")
    api.matches.save(TrackName(artist, title), match, NOON)
    return match


def choose_band(api: Api, artist: str = WRONG) -> Any:
    api.http.responses = [answer({"id": BAND, "name": "Les Phares", "type": "Group"})]
    body = {"kind": "artist", "artist": artist, "chosenId": BAND}
    return api.call("PUT /api/corrections", body)


def choose_album(api: Api, old: str, new: str) -> Any:
    group = {
        "id": new,
        "title": f"Album {new[-1]}",
        "primary-type": "Album",
        "artist-credit": [{"name": "Les Phares", "artist": {"id": BAND, "name": "Les Phares"}}],
    }
    api.http.responses = [answer(group)]
    body = {"kind": "album", "albumId": old, "chosenId": new}
    return api.call("PUT /api/corrections", body)


def history(api: Api) -> dict[str, Any]:
    return {item["title"]: item for item in api.call("GET /api/listens")[1]["listens"]}


def albums(api: Api) -> dict[str, Any]:
    items = api.call("GET /api/library")[1]["items"]
    return {item["id"]: item for item in items if item["kind"] == "album"}


def unmatched(api: Api) -> list[str]:
    return [item["title"] for item in api.call("GET /api/listens/unmatched")[1]["tracks"]]


def type_about(api: Api, album: str, **changes: Any) -> Any:
    body = {"name": "Album", "artists": [{"id": BAND, "name": "Les Phares"}], **changes}
    return api.call(f"PATCH {ELEMENT}", body, mbid=album, of="album")[1]


def test_a_chosen_band_shows_at_once_then_its_tracks_are_searched(api: Api) -> None:
    other = listen(NOON - 9, "Ailleurs", artist="Un autre")
    api.services.listens.save(
        [listen(NOON - i, title, artist=WRONG) for i, title in enumerate(("Rare", "Perdu"))]
        + [other]
    )
    recognise(api, "Rare", by=NAMESAKE)
    api.matches.save(TrackName(WRONG, "Perdu"), None, NOON)

    status, body = choose_band(api)

    assert (status, body) == (200, {"id": BAND, "name": "Les Phares", "artists": []})
    shown = history(api)
    for title in ("Rare", "Perdu"):
        assert shown[title]["artists"] == [{"id": BAND, "name": "Les Phares"}]
        assert shown[title]["recognition"] == "pending"
    assert shown["Ailleurs"]["artists"] == []
    assert unmatched(api) == []
    assert api.queue.tasks == [
        Task("artist", mbid=BAND),
        *(Task("track", (TrackName(WRONG, title),), BAND) for title in ("Perdu", "Rare")),
    ]

    found = Match("rec", "Rare", (PHARES,), NEW, "Album")
    api.matches.save_by(BAND, TrackName(WRONG, "Rare"), found, NOON)
    api.matches.save_by(BAND, TrackName(WRONG, "Perdu"), None, NOON)
    # The sources go on finding the namesake.
    recognise(api, "Rare", by=NAMESAKE)

    shown = history(api)
    assert (shown["Rare"]["recognition"], shown["Rare"]["trackId"]) == ("corrected", "rec")
    assert shown["Perdu"]["recognition"] == "unmatched"
    assert unmatched(api) == ["Perdu"]
    page = api.call("GET /api/artists/{id}", mbid=BAND)[1]
    assert page["listenCount"] == 2
    assert [(line["id"], line["name"]) for line in page["heard"]] == [
        ("rec", "Rare"),
        (None, "Perdu"),
    ]


def test_a_chosen_band_applies_to_later_listens_until_it_is_cancelled(api: Api) -> None:
    api.services.listens.save([listen(NOON, "Rare", artist=WRONG)])
    recognise(api, "Rare", by=NAMESAKE)
    choose_band(api)
    api.services.listens.save([listen(NOON + 60, "Nouveau", artist=WRONG.upper())])

    assert history(api)["Nouveau"]["artists"][0]["id"] == BAND
    assert api.call("GET /api/corrections")[1]["corrections"] == [
        {
            "kind": "artist",
            "artist": WRONG,
            "title": None,
            "albumId": None,
            "chosen": {"id": BAND, "name": "Les Phares", "artists": []},
        }
    ]

    assert api.call("DELETE /api/corrections", kind="artist", artist=WRONG) == (200, {})

    shown = history(api)
    assert shown["Rare"]["artists"][0]["id"] == NAMESAKE
    assert shown["Nouveau"]["artists"] == []
    assert api.call("GET /api/corrections")[1]["corrections"] == []


def test_a_chosen_album_replaces_the_other_one_everywhere(api: Api) -> None:
    corrected = TrackName(WRONG, "Corrigé")
    api.services.listens.save(
        [
            listen(NOON, "Un", artist=WRONG, album="Nom de la source"),
            listen(NOON - 60, "Corrigé", artist=WRONG, album="Nom de la source"),
            listen(NOON - 90, "Album 3", source="vinyl", source_id=OLD, release_group_mbid=OLD),
        ]
    )
    recognise(api, "Un")
    api.services.corrections.save(corrected, recognise(api, "Corrigé", album=THIRD), NOON)

    assert choose_album(api, OLD, NEW)[0] == 200

    shown = history(api)
    assert (shown["Un"]["album"], shown["Un"]["foundAlbumId"]) == ("Album 4", NEW)
    assert (shown["Corrigé"]["album"], shown["Corrigé"]["foundAlbumId"]) == ("Album 5", None)
    assert shown["Album 4"]["albumId"] == NEW
    assert albums(api).keys() == {NEW, THIRD}
    assert albums(api)[NEW]["listenCount"] == 2
    # A link to the former page still works.
    assert api.call(f"GET {ELEMENT}", mbid=OLD, of="album")[1]["id"] == NEW
    [choice] = [c for c in api.call("GET /api/corrections")[1]["corrections"] if c["albumId"]]
    assert (choice["kind"], choice["title"], choice["chosen"]["name"]) == (
        "album",
        "Album 3",
        "Album 4",
    )

    assert api.call("DELETE /api/corrections", kind="album", albumId=OLD) == (200, {})
    assert albums(api).keys() == {OLD, THIRD}
    assert history(api)["Un"]["album"] == "Nom de la source"


def test_what_was_typed_follows_the_album_and_goes_back(api: Api) -> None:
    api.services.listens.save([listen(NOON, "Un", artist=WRONG)])
    recognise(api, "Un")
    type_about(api, OLD, rating=4, status="loved", tags=["pluie", "nuit"], media=["vinyl"])
    type_about(api, NEW, rating=2)
    choose_album(api, OLD, NEW)

    item = albums(api)[NEW]
    assert (item["rating"], item["status"], item["name"]) == (2, "loved", "Album 4")
    assert (item["tags"], item["media"]) == (["pluie", "nuit"], ["vinyl"])

    # What is removed here does not come back from the other album.
    assert type_about(api, NEW, rating=None, tags=["nuit"])["status"] == "loved"
    item = albums(api)[NEW]
    assert (item["rating"], item["tags"], item["status"]) == (None, ["nuit"], "loved")
    route = "POST /api/library/albums/{id}/listens"
    assert api.call(route, {"medium": "vinyl"}, mbid=NEW)[0] == 201

    api.call("DELETE /api/corrections", kind="album", albumId=OLD)
    assert albums(api)[OLD]["status"] == "loved"
    assert albums(api)[OLD]["media"] == ["vinyl"]


def test_an_album_replaced_twice_then_put_back(api: Api) -> None:
    api.services.listens.save([listen(NOON, "Un", artist=WRONG)])
    recognise(api, "Un")

    choose_album(api, OLD, NEW)
    choose_album(api, NEW, THIRD)
    assert albums(api).keys() == {THIRD}

    # Back to the first one: the corrections must not turn in circles.
    assert choose_album(api, THIRD, OLD)[0] == 200
    assert albums(api).keys() == {OLD}


@pytest.mark.parametrize(
    ("old", "new", "status"), [(OLD, OLD, 400), (THIRD, NEW, 404), ("local:x", NEW, 400)]
)
def test_an_impossible_album_correction_is_refused(
    api: Api, old: str, new: str, status: int
) -> None:
    api.services.listens.save([listen(NOON, "Un", artist=WRONG)])
    recognise(api, "Un")

    assert choose_album(api, old, new)[0] == status


def test_albums_that_replace_each_other_do_not_block_reading() -> None:
    one, two = (FoundAlbum(Album(name, name, "album"), ()) for name in ("one", "two"))

    assert Choices(links={"one": two, "two": one}).albums == {"one": two, "two": one}
