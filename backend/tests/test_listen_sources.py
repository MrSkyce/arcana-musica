"""What synchronisation expects from any source. A new source must be added here."""

import json
from collections.abc import Callable
from typing import Any

import pytest
import urllib3
from factories import NOON, FakeSource, listen

from arcana_musica.connectors import listenbrainz
from arcana_musica.domain.listens import Listen
from arcana_musica.domain.sync import ListenSource, synchronize
from arcana_musica.repositories.listens import ListenRepository
from arcana_musica.repositories.sync_state import SyncStateRepository

type MakeSource = Callable[[list[Listen]], ListenSource]
PAGE_SIZE = 3


class ListenBrainzServer:
    """Answers like the service: `max_ts` is exclusive, newest first."""

    def __init__(self, listens: list[Listen]) -> None:
        self.listens = FakeSource(listens, page_size=10**6)

    def request(self, _method: str, _url: str, fields: dict[str, str], **_options: Any) -> Any:
        page = self.listens.before(int(fields["max_ts"]))[: int(fields["count"])]
        items = [
            {
                "listened_at": item.listened_at,
                "recording_msid": item.source_id,
                "track_metadata": {"artist_name": item.artist, "track_name": item.title},
            }
            for item in page
        ]
        body = json.dumps({"payload": {"count": len(items), "listens": items}})
        return urllib3.HTTPResponse(body.encode(), status=200)


def make_listenbrainz(listens: list[Listen]) -> ListenSource:
    server: Any = ListenBrainzServer(listens)
    return listenbrainz.ListenBrainzSource("someone", "secret", "Test/1", server)


@pytest.fixture(params=[FakeSource, make_listenbrainz], ids=["fake", "listenbrainz"])
def make_source(request: pytest.FixtureRequest, monkeypatch: pytest.MonkeyPatch) -> MakeSource:
    monkeypatch.setattr(listenbrainz, "PAGE_SIZE", PAGE_SIZE)
    make: MakeSource = request.param
    return make


def test_reads_strictly_before_a_time_newest_first(make_source: MakeSource) -> None:
    source = make_source([listen(NOON + i, f"Titre {i}") for i in range(3)])

    assert source.before(NOON + 2) == [listen(NOON + 1, "Titre 1"), listen(NOON, "Titre 0")]


def test_has_nothing_before_the_oldest_listen(make_source: MakeSource) -> None:
    assert make_source([listen(NOON)]).before(NOON) == []
    assert make_source([]).before(NOON) == []


def test_history_is_complete_when_a_page_ends_within_a_second(
    make_source: MakeSource, table: Any
) -> None:
    times = [NOON + 1, NOON + 1, NOON, NOON, NOON - 1, NOON - 2, NOON - 2]
    listens = [listen(at, f"Titre {i}") for i, at in enumerate(times)]
    repository = ListenRepository(table)

    synchronize(make_source(listens), repository, SyncStateRepository(table), lambda: NOON)

    assert set(repository.page(None, 100)[0]) == set(listens)
