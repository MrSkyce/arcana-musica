from collections.abc import Callable, Iterable
from dataclasses import replace
from typing import Any

import pytest
from factories import NOON, FakeSource, listen

from arcana_musica.domain.listens import Listen
from arcana_musica.domain.sync import DAY, SyncState, synchronize
from arcana_musica.repositories.listens import ListenRepository
from arcana_musica.repositories.sync_state import SyncStateRepository


class Journey:
    """Runs synchronisations against a real repository."""

    def __init__(self, table: Any, listens: Iterable[Listen]) -> None:
        self.source = FakeSource(listens)
        self.repository = ListenRepository(table)
        self.states = SyncStateRepository(table)
        self.now = NOON

    def run(self, has_time_left: Callable[[], bool] = lambda: True) -> SyncState:
        return synchronize(
            self.source, self.repository, self.states, lambda: self.now, has_time_left
        )

    @property
    def titles(self) -> list[str]:
        return [item.title for item in self.repository.page(None, 1000)[0]]


def history(count: int, step: int = 3600) -> list[Listen]:
    return [listen(NOON - i * step, f"Titre {i}") for i in range(count)]


def test_first_run_reads_the_whole_history(table: Any) -> None:
    journey = Journey(table, history(10))

    state = journey.run()

    assert journey.titles == [f"Titre {i}" for i in range(10)]
    assert state.backfill_done
    assert state.succeeded_at == NOON
    assert journey.states.load() == state


def test_page_ending_in_the_middle_of_a_second_loses_nothing(table: Any) -> None:
    same_second = [listen(NOON, f"Titre {i}") for i in range(2)]
    journey = Journey(table, [listen(NOON + 1, "A"), listen(NOON + 1, "B"), *same_second])

    journey.run()

    assert len(journey.titles) == 4


def test_page_filled_by_a_single_second_does_not_loop(table: Any) -> None:
    journey = Journey(table, [listen(NOON, f"Titre {i}") for i in range(3)] + history(2, DAY)[1:])

    journey.run()

    assert len(journey.titles) == 4


def test_interrupted_history_resumes_where_it_stopped(table: Any) -> None:
    journey = Journey(table, history(10))
    journey.source.failures = {3}

    state = journey.run()

    assert state.error == "unavailable"
    assert state.succeeded_at is None
    assert 0 < len(journey.titles) < 10

    journey.source.requests.clear()
    journey.source.failures = set()
    state = journey.run()

    assert journey.titles == [f"Titre {i}" for i in range(10)]
    assert state.error is None


def test_history_continues_later_when_time_runs_out(table: Any) -> None:
    journey = Journey(table, history(10))
    answers = iter([True, False])

    state = journey.run(lambda: next(answers))

    assert not state.backfill_done
    assert state.error is None
    assert journey.run().backfill_done
    assert len(journey.titles) == 10


def test_next_runs_import_new_and_late_listens(table: Any) -> None:
    journey = Journey(table, history(10, DAY))
    journey.run()
    late = listen(NOON - 2 * DAY + 60, "En retard")
    journey.source.listens += [listen(NOON + 60, "Nouveau"), late]
    journey.now = NOON + 3600

    journey.run()

    assert journey.titles[:4] == ["Nouveau", "Titre 0", "Titre 1", "En retard"]
    assert len(journey.titles) == 12


def test_next_runs_do_not_read_the_whole_history_again(table: Any) -> None:
    journey = Journey(table, history(100, DAY))
    journey.run()
    journey.source.requests.clear()

    journey.run()

    assert len(journey.source.requests) <= 5


def test_failed_recent_reading_leaves_no_gap(table: Any) -> None:
    journey = Journey(table, history(3))
    journey.run()
    journey.now = NOON + 40 * DAY
    journey.source.listens += [listen(NOON + i * DAY, f"Absence {i}") for i in range(1, 31)]
    journey.source.requests.clear()
    journey.source.failures = {3}

    assert journey.run().error == "unavailable"
    journey.source.failures = set()
    journey.run()

    assert len(journey.titles) == 33


def test_unexpected_failure_is_recorded_and_raised(table: Any) -> None:
    journey = Journey(table, [])
    journey.source.page_size = "broken"  # type: ignore[assignment]
    journey.source.listens = history(1)

    with pytest.raises(TypeError):
        journey.run()

    assert journey.states.load().error == "internal"


def test_running_state_expires() -> None:
    state = SyncState(started_at=NOON)

    assert state.is_running(NOON + 60)
    assert not state.is_running(NOON + 3600)
    assert not replace(state, finished_at=NOON + 5).is_running(NOON + 60)
    assert not SyncState().is_running(NOON)
