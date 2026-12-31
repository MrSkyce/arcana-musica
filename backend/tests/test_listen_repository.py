from typing import Any

import pytest
from factories import NOON, listen, takeout

from arcana_musica.domain.listens import Listen
from arcana_musica.repositories.listens import ListenRepository

MONTH = 31 * 24 * 3600


@pytest.fixture
def repository(table: Any) -> ListenRepository:
    return ListenRepository(table)


def everything(repository: ListenRepository) -> list[Listen]:
    return repository.page(None, 1000)[0]


def test_keeps_every_field(repository: ListenRepository) -> None:
    full = listen(
        album="Grandes marées",
        recording_mbid="rec",
        release_group_mbid="group",
        artist_mbids=("a", "b"),
    )

    assert repository.save([full]) == 1
    assert everything(repository) == [full]


def test_saving_a_page_again_adds_nothing(repository: ListenRepository) -> None:
    page = [listen(NOON + i, f"Titre {i}") for i in range(5)]

    assert repository.save(page) == 5
    assert repository.save(page) == 0
    assert len(everything(repository)) == 5


def test_two_listens_of_a_track_are_both_kept(repository: ListenRepository) -> None:
    assert repository.save([listen(NOON), listen(NOON + 200)]) == 2


def test_imported_listen_already_known_is_ignored(repository: ListenRepository) -> None:
    repository.save([listen(NOON)])

    assert repository.save([takeout(NOON + 180)]) == 0
    assert everything(repository) == [listen(NOON)]


def test_periodic_source_replaces_the_imported_listen(repository: ListenRepository) -> None:
    repository.save([takeout(NOON + 180)])

    repository.save([listen(NOON)])

    assert everything(repository) == [listen(NOON)]
    assert repository.save([takeout(NOON + 180)]) == 0


def test_one_listen_only_replaces_the_closest_one(repository: ListenRepository) -> None:
    repository.save([takeout(NOON), takeout(NOON + 400)])

    repository.save([listen(NOON + 390)])

    assert everything(repository) == [listen(NOON + 390), takeout(NOON)]


def test_same_track_an_hour_later_is_kept(repository: ListenRepository) -> None:
    repository.save([listen(NOON)])

    assert repository.save([takeout(NOON + 3600)]) == 1


def test_duplicates_are_found_across_months(repository: ListenRepository) -> None:
    midnight = 1_751_328_000  # 2025-07-01T00:00:00Z
    repository.save([listen(midnight - 60)])

    assert repository.save([takeout(midnight + 60)]) == 0


def test_pages_follow_each_other_across_empty_months(repository: ListenRepository) -> None:
    listens = [listen(NOON + i * 60, f"Titre {i}") for i in range(3)]
    listens += [listen(NOON + 5 * MONTH + i * 60, f"Titre {i}") for i in range(4)]
    repository.save(listens)

    seen: list[Listen] = []
    before: str | None = None
    for size in (3, 2, 2):
        page, before = repository.page(before, size)
        assert len(page) == size
        seen += page

    assert before is None
    assert seen == sorted(listens, key=lambda item: item.listened_at, reverse=True)


def test_history_is_empty_at_first(repository: ListenRepository) -> None:
    assert repository.page(None, 10) == ([], None)
