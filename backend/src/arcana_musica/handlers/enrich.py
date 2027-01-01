"""Background job: runs the tasks of the queue one at a time."""

import logging
import os
import time
from functools import cache
from typing import Any

import boto3

from arcana_musica.connectors.listenbrainz import ListenBrainzMatcher
from arcana_musica.connectors.musicbrainz import MusicBrainz
from arcana_musica.connectors.wikipedia import Wikipedia
from arcana_musica.domain.enrichment import Enricher
from arcana_musica.handlers.token import listenbrainz_token
from arcana_musica.repositories.catalog import CatalogRepository
from arcana_musica.repositories.matches import MatchRepository
from arcana_musica.repositories.request_slots import RequestSlots
from arcana_musica.repositories.task_pace import TaskPace
from arcana_musica.repositories.task_queue import SqsTaskQueue, decode

logger = logging.getLogger()
logger.setLevel(logging.INFO)


@cache
def _enricher() -> Enricher:
    table = boto3.resource("dynamodb").Table(os.environ["TABLE_NAME"])
    user_agent = os.environ["USER_AGENT"]
    listenbrainz, musicbrainz = (
        RequestSlots(table, service) for service in ("listenbrainz", "musicbrainz")
    )
    return Enricher(
        ListenBrainzMatcher(listenbrainz_token(), user_agent, listenbrainz.wait),
        MusicBrainz(user_agent, musicbrainz.wait),
        Wikipedia(user_agent),
        MatchRepository(table),
        CatalogRepository(table),
        SqsTaskQueue(boto3.client("sqs"), os.environ["QUEUE_URL"]),
        clock=lambda: int(time.time()),
    )


@cache
def _pace() -> TaskPace:
    return TaskPace(boto3.resource("dynamodb").Table(os.environ["TABLE_NAME"]))


def handler(event: dict[str, Any], _context: object) -> None:
    # The queue gives one task at a time. A failure makes it come back later,
    # then sets it apart so that the next ones can run.
    for record in event["Records"]:
        task = decode(record["body"])
        start = time.monotonic()
        try:
            _enricher().run(task)
        finally:
            # A source that does not answer also slows down the others.
            _pace().add(round((time.monotonic() - start) * 1000))
        # Never log names: they tell what the user listens to.
        logger.info("Task done: %s", task.kind)
