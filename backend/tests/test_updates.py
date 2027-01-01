from types import SimpleNamespace
from typing import Any

import pytest
from fake_api import Api

from arcana_musica.domain.enrichment import Task
from arcana_musica.handlers import enrich
from arcana_musica.repositories.task_pace import TaskPace
from arcana_musica.repositories.task_queue import encode


def test_nothing_waits(api: Api) -> None:
    assert api.call("GET /api/updates") == (200, {"waiting": 0, "seconds": 0})


def test_tells_how_many_tasks_wait_and_for_how_long(api: Api) -> None:
    api.queue.send(Task("artist", mbid=str(number)) for number in range(40))
    assert api.call("GET /api/updates") == (200, {"waiting": 40, "seconds": 120})

    # The source slows down: the estimate follows, little by little.
    for _ in range(50):
        api.services.pace.add(10_000)
    _, updates = api.call("GET /api/updates")
    assert 380 <= updates["seconds"] <= 400


def test_each_task_is_timed_even_when_it_fails(table: Any, monkeypatch: pytest.MonkeyPatch) -> None:
    pace = TaskPace(table)
    times = iter([0.0, 13.0, 20.0, 33.0])
    monkeypatch.setattr(enrich, "_pace", lambda: pace)
    monkeypatch.setattr(enrich, "time", SimpleNamespace(monotonic=lambda: next(times)))
    event = {"Records": [{"body": encode(Task("artist", mbid="phares"))}]}

    monkeypatch.setattr(enrich, "_enricher", lambda: SimpleNamespace(run=lambda _: None))
    enrich.handler(event, None)
    assert pace.milliseconds() == 4000

    def fail(_: Task) -> None:
        raise RuntimeError

    monkeypatch.setattr(enrich, "_enricher", lambda: SimpleNamespace(run=fail))
    with pytest.raises(RuntimeError):
        enrich.handler(event, None)
    assert pace.milliseconds() == 4900
