from concurrent.futures import ThreadPoolExecutor
from itertools import pairwise
from threading import Lock
from typing import Any

import pytest
from factories import NOON

from arcana_musica.repositories.request_slots import RequestSlots


class AtomicTable:
    """DynamoDB updates an item atomically, the simulated table does not."""

    def __init__(self, table: Any) -> None:
        self._table = table
        self._lock = Lock()

    def update_item(self, **arguments: Any) -> Any:
        with self._lock:
            return self._table.update_item(**arguments)


class Caller:
    """A running function: it has its own clock, and shares the table."""

    def __init__(self, table: Any, service: str = "musicbrainz") -> None:
        self.now = float(NOON)
        self.sent: list[float] = []
        self._slots = RequestSlots(table, service, lambda: self.now, self._sleep)

    def _sleep(self, seconds: float) -> None:
        self.now += seconds

    def send(self) -> None:
        self._slots.wait()
        self.sent.append(self.now)


def gaps(*callers: Caller) -> list[float]:
    times = sorted(time for caller in callers for time in caller.sent)
    return [later - earlier for earlier, later in pairwise(times)]


def test_first_request_does_not_wait(table: Any) -> None:
    caller = Caller(table)

    caller.send()

    assert caller.sent == [NOON]


def test_two_simultaneous_callers_share_one_request_per_second(table: Any) -> None:
    shared = AtomicTable(table)
    search, enrichment = Caller(shared), Caller(shared)

    def send_five(caller: Caller) -> None:
        for _ in range(5):
            caller.send()

    with ThreadPoolExecutor() as pool:
        list(pool.map(send_five, (search, enrichment)))

    assert len(search.sent) == len(enrichment.sent) == 5
    assert min(gaps(search, enrichment)) >= 1


def test_idle_time_is_not_saved_up(table: Any) -> None:
    caller = Caller(table)
    caller.send()
    caller.now += 60

    for _ in range(3):
        caller.send()

    assert caller.sent[1] == NOON + 60
    assert gaps(caller)[1:] == pytest.approx([1.1, 1.1], abs=0.01)


def test_services_do_not_wait_for_each_other(table: Any) -> None:
    Caller(table).send()
    other = Caller(table, "other")

    other.send()

    assert other.sent == [NOON]
