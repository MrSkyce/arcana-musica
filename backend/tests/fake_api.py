"""The API with a simulated table and recorded sources."""

import json
from typing import Any

from factories import NOON, FakeHttp, FakeQueue

from arcana_musica.connectors.musicbrainz import MusicBrainz
from arcana_musica.handlers.api import handle
from arcana_musica.handlers.http import Services
from arcana_musica.repositories.catalog import CatalogRepository
from arcana_musica.repositories.discovery import DiscoveryRepository, DismissalRepository
from arcana_musica.repositories.genres import GenreRepository
from arcana_musica.repositories.library import LibraryRepository
from arcana_musica.repositories.listens import ListenRepository
from arcana_musica.repositories.matches import (
    AttachmentReader,
    CorrectionRepository,
    MatchRepository,
)
from arcana_musica.repositories.sync_state import SyncStateRepository
from arcana_musica.repositories.task_pace import TaskPace


class Api:
    def __init__(self, table: Any) -> None:
        self.started = 0
        self.queue = FakeQueue()
        self.http = FakeHttp()
        self.services = Services(
            ListenRepository(table),
            SyncStateRepository(table),
            self._start,
            AttachmentReader(table),
            CorrectionRepository(table),
            CatalogRepository(table),
            LibraryRepository(table),
            DiscoveryRepository(table),
            DismissalRepository(table),
            GenreRepository(table),
            MusicBrainz("Test/1", lambda: None, self.http, lambda _: None),  # type: ignore[arg-type]
            self.queue,
            TaskPace(table),
            lambda: NOON,
        )
        self.matches = MatchRepository(table)

    def _start(self) -> None:
        self.started += 1

    def call(
        self, route: str, body: Any = None, mbid: str = "", of: str = "", **query: str
    ) -> tuple[int, Any]:
        event = {
            "routeKey": route,
            "queryStringParameters": query or None,
            "pathParameters": {"id": mbid, "kind": of} if mbid else None,
            "body": body if isinstance(body, str) else json.dumps(body),
            "requestContext": {"authorizer": {"jwt": {"claims": {"sub": "user-1"}}}},
        }
        response = handle(event, self.services)
        assert response["headers"]["cache-control"] == "no-store"
        return response["statusCode"], json.loads(response["body"])
