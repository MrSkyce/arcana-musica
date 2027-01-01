"""Invented data only: this repository is public."""

import json
from collections.abc import Iterable
from pathlib import Path
from typing import Any

import urllib3

from arcana_musica.domain.enrichment import Task
from arcana_musica.domain.listens import Listen
from arcana_musica.domain.sync import SourceError

NOON = 1_750_000_000
RESPONSES = Path(__file__).parent / "responses"


def listen(at: int = NOON, title: str = "Marée basse", **changes: Any) -> Listen:
    values: dict[str, Any] = {
        "listened_at": at,
        "artist": "Les Phares Imaginaires",
        "title": title,
        "source": "listenbrainz",
        "source_id": f"msid-{title}",
    }
    return Listen(**values | changes)


def takeout(at: int = NOON, title: str = "Marée basse", **changes: Any) -> Listen:
    return listen(at, title, **{"source": "takeout", "source_id": f"video-{title}"} | changes)


class FakeSource:
    """In memory. Fails on the requests whose rank is in `failures`."""

    def __init__(self, listens: Iterable[Listen], page_size: int = 3) -> None:
        self.listens = list(listens)
        self.page_size = page_size
        self.failures: set[int] = set()
        self.requests: list[int] = []

    def before(self, timestamp: int) -> list[Listen]:
        self.requests.append(timestamp)
        if len(self.requests) in self.failures:
            raise SourceError("unavailable")
        older = [item for item in self.listens if item.listened_at < timestamp]
        return sorted(older, key=lambda item: item.listened_at, reverse=True)[: self.page_size]


class FakeHttp:
    def __init__(self, *responses: Any) -> None:
        self.responses = list(responses)
        self.requests: list[dict[str, Any]] = []

    def request(self, method: str, url: str, **options: Any) -> Any:
        self.requests.append({"method": method, "url": url, **options})
        response = self.responses.pop(0)
        if isinstance(response, Exception):
            raise response
        return response


def recorded(name: str, **changes: Any) -> Any:
    """A real answer about a well-known band, shortened."""
    content = json.loads((RESPONSES / f"{name}.json").read_text())
    return answer(content | changes if changes else content)


def answer(content: Any, status: int = 200, headers: dict[str, str] | None = None) -> Any:
    return urllib3.HTTPResponse(json.dumps(content).encode(), headers=headers, status=status)


class FakeQueue:
    def __init__(self) -> None:
        self.tasks: list[Task] = []

    def send(self, tasks: Iterable[Task]) -> None:
        self.tasks += tasks

    def size(self) -> int:
        return len(self.tasks)
