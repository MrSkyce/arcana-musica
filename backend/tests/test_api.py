import json
from dataclasses import replace
from typing import Any

import pytest
from factories import NOON, answer, listen, recorded
from fake_api import Api

from arcana_musica.domain.catalog import Album, Artist, Credit, Match, Period, Relation, Summary
from arcana_musica.domain.enrichment import FRESH_SECONDS, Task, TrackName
from arcana_musica.domain.sync import SyncState
from arcana_musica.handlers.api import PAGE_SIZE


def sent(**changes: Any) -> dict[str, Any]:
    values = {"listenedAt": NOON - 60, "artist": "Artiste", "title": "Titre", "videoId": "abc-_1"}
    return values | changes


def test_me_returns_the_signed_in_user(api: Api) -> None:
    assert api.call("GET /api/me") == (200, {"id": "user-1"})


def test_unknown_route_is_not_found(api: Api) -> None:
    assert api.call("GET /api/unknown")[0] == 404


def test_history_is_paginated(api: Api) -> None:
    count = PAGE_SIZE + 5
    api.services.listens.save(listen(NOON - i * 60, f"Titre {i}") for i in range(count))

    _, first = api.call("GET /api/listens")
    _, second = api.call("GET /api/listens", before=first["next"])

    titles = [item["title"] for item in first["listens"] + second["listens"]]
    assert titles == [f"Titre {i}" for i in range(count)]
    assert second["next"] is None
    assert first["listens"][0] == {
        "id": f"{NOON}#listenbrainz#msid-Titre 0",
        "listenedAt": NOON,
        "artist": "Les Phares Imaginaires",
        "title": "Titre 0",
        "album": None,
        "source": "listenbrainz",
        "recognition": "pending",
        "artists": [],
        "trackId": None,
        "albumId": None,
        "foundAlbumId": None,
        "loved": False,
    }


def test_invalid_cursor_is_refused(api: Api) -> None:
    assert api.call("GET /api/listens", before="oops")[0] == 400


@pytest.mark.parametrize(
    ("state", "running", "error"),
    [
        (SyncState(), False, None),
        (SyncState(started_at=NOON - 5), True, None),
        (SyncState(started_at=NOON - 5, finished_at=NOON - 1), False, None),
        (
            SyncState(started_at=NOON - 9, finished_at=NOON, error="unavailable"),
            False,
            "unavailable",
        ),
        (SyncState(started_at=NOON - 5, error="unavailable"), True, None),
        (SyncState(started_at=NOON - 7200), False, "internal"),
    ],
)
def test_reports_the_synchronisation(
    api: Api, state: SyncState, running: bool, error: str | None
) -> None:
    api.services.sync_states.store(state)

    _, body = api.call("GET /api/sync")

    assert (body["running"], body["error"]) == (running, error)


def test_starts_a_synchronisation_unless_one_is_running(api: Api) -> None:
    assert api.call("POST /api/sync")[0] == 202
    assert api.started == 1

    api.services.sync_states.store(SyncState(started_at=NOON - 5))
    assert api.call("POST /api/sync")[0] == 202
    assert api.started == 1


def test_imports_takeout_listens_once(api: Api) -> None:
    body = {"listens": [sent(), sent(listenedAt=NOON - 3600)]}

    assert api.call("POST /api/imports/takeout", body) == (200, {"added": 2, "ignored": 0})
    assert api.call("POST /api/imports/takeout", body) == (200, {"added": 0, "ignored": 2})
    assert api.call("GET /api/listens")[1]["listens"][0]["source"] == "takeout"


@pytest.mark.parametrize(
    "body",
    [
        "not json",
        [],
        {},
        {"listens": []},
        {"listens": [sent()] * 201},
        {"listens": ["text"]},
        {"listens": [sent(artist=" ")]},
        {"listens": [sent(title="x" * 501)]},
        {"listens": [sent(listenedAt="yesterday")]},
        {"listens": [sent(listenedAt=NOON + 10**8)]},
        {"listens": [sent(videoId="a#b")]},
    ],
)
def test_refuses_an_invalid_import_as_a_whole(api: Api, body: Any) -> None:
    assert api.call("POST /api/imports/takeout", body)[0] == 400
    assert api.call("GET /api/listens")[1]["listens"] == []


BAND, PERSON, OLD, ALBUM, RECORDING = (f"{i}0000000-0000-4000-8000-000000000000" for i in range(5))
NAME = TrackName("Les Phares Imaginaires", "Marée basse")
FOUND = Match(RECORDING, "Marée basse", (Credit(BAND, "Les Phares"),), ALBUM, "Grandes marées")


def enriched(api: Api) -> None:
    catalog = api.services.catalog
    member = Relation(
        "member", PERSON, "Ada", True, False, ("guitar",), (Period("1990", "1995", True),)
    )
    band = Artist(BAND, "Les Phares", False, "FR", ("rock",), (member,), "Q1")
    albums = [Album(ALBUM, "Grandes marées", "album", "1991")]
    catalog.save_artist(band, albums, Summary("Un groupe.", "https://fr.example", "fr"), NOON)
    bands = [
        Relation("member", mbid, name, False, True) for mbid, name in ((BAND, "A"), (OLD, "B"))
    ]
    stage = Relation("alias", RECORDING, "Vigie", True, True)
    catalog.save_member(Artist(PERSON, "Ada", True, relations=(stage, *bands)), NOON)


def test_history_tells_what_was_recognised(api: Api) -> None:
    api.services.listens.save([listen(NOON), listen(NOON - 60, "Inconnu"), listen(NOON - 90, "?")])
    api.matches.save(NAME, FOUND, NOON)
    api.matches.save(TrackName(NAME.artist, "Inconnu"), None, NOON)

    first, second, third = api.call("GET /api/listens")[1]["listens"]

    assert first["recognition"] == "matched"
    assert first["artists"] == [{"id": BAND, "name": "Les Phares"}]
    assert first["album"] == "Grandes marées"
    assert (second["recognition"], second["title"]) == ("unmatched", "Inconnu")
    assert third["recognition"] == "pending"


def test_artist_page(api: Api) -> None:
    api.services.listens.save([listen(NOON), listen(NOON - 60), listen(NOON - 90, "Autre")])
    api.matches.save(NAME, FOUND, NOON)
    enriched(api)

    status, page = api.call("GET /api/artists/{id}", mbid=BAND)

    assert status == 200
    assert (page["name"], page["country"], page["genres"]) == ("Les Phares", "FR", ["rock"])
    assert not page["pending"]
    assert page["summary"] == {"text": "Un groupe.", "url": "https://fr.example", "language": "fr"}
    assert page["listenCount"] == 2
    assert [(line["kind"], line["listenCount"], line["latest"]) for line in page["heard"]] == [
        ("track", 2, NOON)
    ]
    assert page["albums"][0]["title"] == "Grandes marées"
    assert page["relations"] == [
        {
            "kind": "member",
            "id": PERSON,
            "name": "Ada",
            "solo": True,
            "outgoing": False,
            "roles": ["guitar"],
            "periods": [{"begin": "1990", "end": "1995", "ended": True}],
            "current": False,
            "otherBands": [{"id": OLD, "name": "B"}],
            "otherNames": [{"id": RECORDING, "name": "Vigie"}],
        }
    ]


def test_artist_waiting_for_its_details(api: Api) -> None:
    api.services.listens.save([listen(NOON)])
    api.matches.save(NAME, FOUND, NOON)

    page = api.call("GET /api/artists/{id}", mbid=BAND)[1]

    assert (page["name"], page["pending"], page["listenCount"]) == ("Les Phares", True, 1)


def test_other_band_of_a_member(api: Api) -> None:
    enriched(api)

    status, page = api.call("GET /api/artists/{id}", mbid=OLD)

    assert (status, page["name"], page["pending"], page["listenCount"]) == (200, "B", True, 0)
    # Nobody listens to it: opening its page is what asks for the rest.
    assert api.queue.tasks == [Task("artist", mbid=OLD)]


def test_musician_only_known_as_a_member(api: Api) -> None:
    enriched(api)

    page = api.call("GET /api/artists/{id}", mbid=PERSON)[1]

    assert (page["name"], page["pending"]) == ("Ada", True)
    assert api.queue.tasks == [Task("artist", mbid=PERSON)]


def test_complete_artist_is_not_queued(api: Api) -> None:
    enriched(api)

    assert api.call("GET /api/artists/{id}", mbid=BAND)[0] == 200
    assert api.queue.tasks == []


def test_former_identifier_of_an_artist(api: Api) -> None:
    former = Match(RECORDING, "Marée basse", (Credit(OLD, "Les Phares"),))
    api.services.listens.save([listen(NOON)])
    api.matches.save(NAME, former, NOON)
    enriched(api)
    api.services.catalog.save_merge(OLD, BAND, NOON)

    page = api.call("GET /api/artists/{id}", mbid=OLD)[1]

    assert (page["id"], page["listenCount"]) == (BAND, 1)


def test_unknown_artist(api: Api) -> None:
    assert api.call("GET /api/artists/{id}", mbid=BAND)[0] == 404
    assert api.call("GET /api/artists/{id}", mbid="oops")[0] == 400


def test_refresh_is_queued(api: Api) -> None:
    assert api.call("POST /api/artists/{id}/refresh", mbid=BAND)[0] == 202
    assert api.queue.tasks == [Task("artist", mbid=BAND, force=True)]


def test_tracks_are_read_once_a_month(api: Api) -> None:
    api.http.responses = [recorded("musicbrainz_releases")]

    first = api.call("GET /api/albums/{id}/tracks", mbid=ALBUM)[1]
    second = api.call("GET /api/albums/{id}/tracks", mbid=ALBUM)[1]

    assert first == second
    assert first["tracks"][0]["title"] == "Mysterons"
    assert len(api.http.requests) == 1


def test_old_tracks_are_shown_when_the_source_fails(api: Api) -> None:
    api.services.catalog.save_tracks(ALBUM, [], NOON - FRESH_SECONDS)
    api.http.responses = [answer({}, status=400)]

    assert api.call("GET /api/albums/{id}/tracks", mbid=ALBUM) == (200, {"tracks": []})


def test_source_failure_is_told(api: Api) -> None:
    api.http.responses = [answer({}, status=400)]

    assert api.call("GET /api/albums/{id}/tracks", mbid=ALBUM)[0] == 502


def test_unmatched_tracks_most_heard_first(api: Api) -> None:
    titles = ["Une fois", "Deux fois", "Deux fois"]
    api.services.listens.save(listen(NOON - i * 60, title) for i, title in enumerate(titles))
    for title in titles:
        api.matches.save(TrackName(NAME.artist, title), None, NOON)

    tracks = api.call("GET /api/listens/unmatched")[1]["tracks"]

    assert [(track["title"], track["listenCount"]) for track in tracks] == [
        ("Deux fois", 2),
        ("Une fois", 1),
    ]


def test_suggestions(api: Api) -> None:
    api.http.responses = [recorded("musicbrainz_search_official")]

    query = {"artist": "Portishead", "title": "Glory Box"}
    tracks = api.call("GET /api/tracks/suggestions", **query)[1]["tracks"]

    assert tracks[0]["album"] == "Dummy"
    assert tracks[0]["artists"][0]["name"] == "Portishead"
    assert api.call("GET /api/tracks/suggestions", artist="A")[0] == 400


def test_correction_applies_to_past_and_future_listens(api: Api) -> None:
    api.services.listens.save([listen(NOON - 60)])
    api.matches.save(NAME, None, NOON)
    recording = json.loads(recorded("musicbrainz_search_official").data)["recordings"][0]
    api.http.responses = [answer(recording)]
    body = {
        "kind": "track",
        "artist": NAME.artist,
        "title": NAME.title,
        "chosenId": RECORDING,
    }

    assert api.call("PUT /api/corrections", body)[0] == 200
    api.services.listens.save([listen(NOON)])
    # The source changes its mind: the choice of the user stays.
    api.matches.save(NAME, FOUND, NOON)

    listens = api.call("GET /api/listens")[1]["listens"]
    assert [item["recognition"] for item in listens] == ["corrected", "corrected"]
    assert {item["artists"][0]["name"] for item in listens} == {"Portishead"}
    assert api.call("GET /api/listens/unmatched")[1]["tracks"] == []
    assert [task.kind for task in api.queue.tasks] == ["artist"]


def test_invalid_correction_is_refused(api: Api) -> None:
    body = {"kind": "track", "artist": "A", "title": "B", "chosenId": "x"}

    assert api.call("PUT /api/corrections", body)[0] == 400
    assert api.call("PUT /api/corrections", body | {"kind": "other"})[0] == 400


def erase(api: Api, name: TrackName) -> None:
    body = {"artist": name.artist, "title": name.title}
    assert api.call("PUT /api/erasures", body) == (200, {})


def shown(api: Api) -> list[int]:
    return [item["listenedAt"] for item in api.call("GET /api/listens")[1]["listens"]]


def test_an_erased_track_leaves_every_screen_until_it_is_restored(api: Api) -> None:
    noise = TrackName("Personne", "Bruit")
    api.services.listens.save([listen(NOON), listen(NOON - 60, "Bruit", artist="Personne")])
    api.matches.save(noise, None, NOON)

    erase(api, noise)
    # Sources go on reporting it, spelled in another way.
    api.services.listens.save([listen(NOON + 60, "BRUIT", artist="personne")])

    assert shown(api) == [NOON]
    assert api.call("GET /api/listens/unmatched")[1]["tracks"] == []
    assert [item.track_key for item in api.services.listens.everything()] == [listen().track_key]
    assert api.call("GET /api/corrections")[1]["corrections"] == [
        {
            "kind": "erased",
            "artist": "Personne",
            "title": "Bruit",
            "albumId": None,
            "chosen": None,
        }
    ]

    query = {"kind": "erased", "artist": "Personne", "title": "Bruit"}
    assert api.call("DELETE /api/corrections", **query) == (200, {})

    assert shown(api) == [NOON + 60, NOON, NOON - 60]
    [track] = api.call("GET /api/listens/unmatched")[1]["tracks"]
    assert track["listenCount"] == 2
    assert api.call("GET /api/corrections")[1]["corrections"] == []


def test_an_import_does_not_count_erased_tracks_as_added(api: Api) -> None:
    erase(api, NAME)
    item = {"listenedAt": NOON, "artist": NAME.artist, "title": NAME.title, "videoId": "a" * 11}
    other = item | {"title": "Autre", "videoId": "b" * 11}

    answered = api.call("POST /api/imports/takeout", {"listens": [item, other]})[1]

    assert answered == {"added": 1, "ignored": 1}


def test_a_cancelled_correction_gives_back_what_the_sources_found(api: Api) -> None:
    api.services.listens.save([listen(NOON)])
    api.matches.save(NAME, FOUND, NOON)
    chosen = replace(FOUND, title="Autre morceau")
    api.services.corrections.save(NAME, chosen, NOON)
    [correction] = api.call("GET /api/corrections")[1]["corrections"]
    assert (correction["kind"], correction["chosen"]["name"]) == ("track", "Autre morceau")

    query = {"kind": "track", "artist": NAME.artist, "title": NAME.title}
    assert api.call("DELETE /api/corrections", **query) == (200, {})

    [item] = api.call("GET /api/listens")[1]["listens"]
    assert item["recognition"] == "matched"
    assert api.call("DELETE /api/corrections", **query | {"kind": "other"})[0] == 400
    assert api.call("PUT /api/erasures", {"artist": "A"})[0] == 400


def test_erasing_keeps_the_correction_of_the_track(api: Api) -> None:
    api.services.listens.save([listen(NOON)])
    api.services.corrections.save(NAME, FOUND, NOON)

    erase(api, NAME)
    assert shown(api) == []
    assert len(api.call("GET /api/corrections")[1]["corrections"]) == 2
    api.services.corrections.restore(NAME)

    assert api.call("GET /api/listens")[1]["listens"][0]["recognition"] == "corrected"
