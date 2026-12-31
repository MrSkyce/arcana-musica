"""Copies listens from a source, without loss nor duplicates."""

from collections.abc import Callable, Iterable
from dataclasses import dataclass, replace
from typing import Protocol

from arcana_musica.domain.listens import Listen

DAY = 24 * 60 * 60
LATE_SUBMISSION_SECONDS = 7 * DAY
RUN_TIMEOUT_SECONDS = 15 * 60


class SourceError(Exception):
    """The source cannot be read. `reason` is shown to the user by the application."""

    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


class ListenSource(Protocol):
    def before(self, timestamp: int) -> list[Listen]:
        """Listens strictly older than a time, newest first. Empty when there are none left."""


class ListenStore(Protocol):
    def save(self, listens: Iterable[Listen]) -> int:
        """Returns how many listens were added."""


@dataclass(frozen=True, slots=True)
class SyncState:
    started_at: int | None = None
    finished_at: int | None = None
    succeeded_at: int | None = None
    error: str | None = None
    latest_listen: int | None = None
    """Every listen up to this time has been read, late submissions aside."""
    backfill_before: int | None = None
    """Where to resume the history from."""
    backfill_done: bool = False

    def is_running(self, now: int) -> bool:
        if self.started_at is None or now - self.started_at > RUN_TIMEOUT_SECONDS:
            return False
        return self.finished_at is None or self.finished_at < self.started_at


class SyncStateStore(Protocol):
    def load(self) -> SyncState: ...

    def store(self, state: SyncState) -> None: ...


def synchronize(
    source: ListenSource,
    listens: ListenStore,
    states: SyncStateStore,
    clock: Callable[[], int],
    has_time_left: Callable[[], bool] = lambda: True,
) -> SyncState:
    state = replace(states.load(), started_at=clock(), finished_at=None)
    states.store(state)
    try:
        if state.latest_listen is not None:
            state = _read_recent(state, source, listens, clock)
            states.store(state)
        while not state.backfill_done and has_time_left():
            state = _read_history_page(state, source, listens, clock)
            states.store(state)
    except SourceError as error:
        state = replace(state, finished_at=clock(), error=error.reason)
    except Exception:
        states.store(replace(state, finished_at=clock(), error="internal"))
        raise
    else:
        now = clock()
        state = replace(state, finished_at=now, succeeded_at=now, error=None)
    states.store(state)
    return state


def _start(clock: Callable[[], int]) -> int:
    # Tolerates devices whose clock is ahead.
    return clock() + DAY


def _next(before: int, page: list[Listen]) -> int:
    """`before` is exclusive: read the last second again, a page may end in its middle."""
    oldest = page[-1].listened_at
    return oldest + 1 if oldest + 1 < before else oldest


def _read_recent(
    state: SyncState, source: ListenSource, listens: ListenStore, clock: Callable[[], int]
) -> SyncState:
    known = state.latest_listen or 0
    latest, before = known, _start(clock)
    while before > known - LATE_SUBMISSION_SECONDS and (page := source.before(before)):
        listens.save(page)
        latest = max(latest, page[0].listened_at)
        before = _next(before, page)
    # Only now: an interrupted run must read the same period again.
    return replace(state, latest_listen=latest)


def _read_history_page(
    state: SyncState, source: ListenSource, listens: ListenStore, clock: Callable[[], int]
) -> SyncState:
    before = state.backfill_before or _start(clock)
    page = source.before(before)
    if not page:
        return replace(state, backfill_done=True)
    listens.save(page)
    return replace(
        state,
        backfill_before=_next(before, page),
        latest_listen=max(state.latest_listen or 0, page[0].listened_at),
    )
