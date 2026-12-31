import pytest
from factories import NOON, listen, takeout

from arcana_musica.domain.listens import track_key


@pytest.mark.parametrize(
    ("artist", "title"),
    [
        ("LES PHARES IMAGINAIRES", "maree basse"),
        ("Les Phares  Imaginaires", "Marée basse !"),
        ("Les\u00a0Phares Imaginaires", "Mare\u0301e-basse"),
    ],
)
def test_spelling_variants_are_the_same_track(artist: str, title: str) -> None:
    assert track_key(artist, title) == listen().track_key


def test_names_made_of_symbols_stay_distinct() -> None:
    assert track_key("!!!", "?") != track_key("***", "?")


def test_same_listen_needs_two_sources_and_a_close_time() -> None:
    assert listen().is_same_as(takeout(NOON + 180))
    assert listen().is_same_as(takeout(NOON - 180))
    assert not listen().is_same_as(takeout(NOON + 3600))
    assert not listen().is_same_as(listen(NOON + 180))
    assert not listen().is_same_as(takeout(NOON, title="Autre titre"))
