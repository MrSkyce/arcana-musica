import pytest
from factories import NOON, listen

from arcana_musica.domain.catalog import Credit, Match
from arcana_musica.domain.enrichment import Attachment
from arcana_musica.domain.library import Entry, Library, average, merge, reuse_tags
from arcana_musica.domain.listens import Listen

BAND, GUEST = Credit("band", "Les Phares"), Credit("guest", "Ada")
MATCH = Match("track", "Marée basse", (BAND, GUEST), "album", "Grandes marées")


def library(*entries: Entry, listens: list[Listen] | None = None, **merged: str) -> Library:
    heard = [listen()] if listens is None else listens
    attachments = {listen().track_key: Attachment(MATCH, NOON)}
    return Library({entry.key: entry for entry in entries}, heard, attachments, merged)


def test_a_recognised_listen_adds_its_band_album_and_track() -> None:
    shelf = library()

    assert {(item.kind, item.id, item.name) for item in shelf.items()} == {
        ("track", "track", "Marée basse"),
        ("album", "album", "Grandes marées"),
        ("artist", "band", "Les Phares"),
        ("artist", "guest", "Ada"),
    }
    album = shelf.get("album", "album")
    assert album
    assert album.artists == (BAND,)


def test_an_unknown_listen_adds_nothing() -> None:
    assert not list(library(listens=[listen(title="Inconnu")]).items())


def test_an_erased_entry_leaves_the_library_but_an_added_one_stays() -> None:
    shelf = library(
        Entry("artist", "erased", "Effacé"), Entry("artist", "kept", "Ajouté", added=True)
    )

    assert shelf.get("artist", "erased") is None
    assert shelf.get("artist", "kept")


def test_a_typed_listen_counts_for_the_album_and_its_artists() -> None:
    entry = Entry("album", "local:1", "Démo", (BAND, Credit("", "Anonyme")), added=True)
    heard = listen(title="Démo", source="vinyl", source_id="local:1", release_group_mbid="local:1")
    shelf = library(entry, listens=[heard])

    assert {item.id: len(item.listens) for item in shelf.items()} == {"local:1": 1, "band": 1}


def test_a_typed_listen_is_not_taken_for_a_track_of_the_same_name() -> None:
    heard = listen(source="vinyl", source_id="x", release_group_mbid="x")

    assert library(listens=[heard]).get("track", "track") is None
    assert not heard.is_same_as(listen(source="takeout"))


def test_what_was_heard_of_a_band_is_listed_once_with_every_listen() -> None:
    album = Entry("album", "local:1", "Démo", (BAND,), added=True)
    typed = listen(
        NOON - 90, "Démo", source="vinyl", source_id="local:1", release_group_mbid="local:1"
    )
    shelf = library(album, listens=[listen(NOON - 200), typed, listen(NOON), listen(title="?")])

    heard = shelf.heard_of("band")

    assert [(item.kind, item.name, len(times)) for item, times in heard] == [
        ("track", "Marée basse", 2),
        ("album", "Démo", 1),
    ]
    assert heard[0][1][0].listened_at == NOON
    band = shelf.get("artist", "band")
    assert band
    assert sum(len(times) for _, times in heard) == len(band.listens)
    assert shelf.heard_of("unknown") == []


def test_entries_of_merged_artists_are_gathered() -> None:
    shelf = library(
        Entry("artist", "old", "Ancien nom", rating=2, tags=("mer",)),
        Entry("artist", "band", "Les Phares", rating=8),
        Entry("album", "other", "Autre", (Credit("old", "Ancien nom"),), rating=6),
        old="band",
    )

    band = shelf.get("artist", "band")
    assert band and band.entry
    assert (band.entry.rating, band.entry.tags) == (8, ("mer",))
    assert shelf.get("artist", "old") is None
    assert shelf.ratings_of("band") == [6]


def test_merging_keeps_everything_and_prefers_the_kept_one() -> None:
    kept = Entry("album", "a", "A", rating=7, tags=("Mer",), media=("vinyl",))
    other = Entry(
        "album", "b", "B", rating=2, status="loved", tags=("mer", "nuit"), media=("cd",), added=True
    )

    assert merge(kept, other) == Entry(
        "album",
        "a",
        "A",
        added=True,
        rating=7,
        status="loved",
        tags=("Mer", "nuit"),
        media=("cd", "vinyl"),
    )


def test_a_tag_is_reused_whatever_its_case_and_spaces() -> None:
    known = ["Fin de soirée"]

    assert reuse_tags(["  fin  de SOIRÉE ", "Été", "été", " "], known) == ("Fin de soirée", "Été")


@pytest.mark.parametrize(
    ("ratings", "expected"),
    [
        ([], None),
        # The example of the specification: 4, 5 and 3.5.
        ([8, 10, 7], (4.2, 3)),
        # 4.25 is rounded up, not to the nearest even digit.
        ([8, 9], (4.3, 2)),
        ([1], (0.5, 1)),
    ],
)
def test_average(ratings: list[int], expected: tuple[float, int] | None) -> None:
    assert average(ratings) == expected
