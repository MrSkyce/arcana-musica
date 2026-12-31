import pytest

from arcana_musica.domain.catalog import core_title


@pytest.mark.parametrize(
    ("title", "core"),
    [
        ("Marée basse (feat. Quelqu'un)", "Marée basse"),
        ("Marée basse [Remastered 2011]", "Marée basse"),
        ("Marée basse (Live à Brest)", "Marée basse (Live à Brest)"),
        ("Marée basse (Autre Remix)", "Marée basse (Autre Remix)"),
        ("(Intro)", "(Intro)"),
        ("Marée basse", "Marée basse"),
    ],
)
def test_only_drops_mentions_of_the_same_recording(title: str, core: str) -> None:
    assert core_title(title) == core
