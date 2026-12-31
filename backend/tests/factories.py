"""Invented data only: this repository is public."""

from collections.abc import Iterable
from typing import Any

from arcana_musica.domain.listens import Listen
from arcana_musica.domain.sync import SourceError

NOON = 1_750_000_000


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
