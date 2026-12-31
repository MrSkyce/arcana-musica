"""Hourly job: imports the listens recorded by ListenBrainz, then plans the enrichment.

Once a day, it also looks for bands to discover and new releases.
"""

import logging
import os
import time
from typing import Any

import boto3

from arcana_musica.connectors.listenbrainz import ListenBrainzDiscovery, ListenBrainzSource
from arcana_musica.domain.enrichment import TrackName, plan
from arcana_musica.domain.sync import synchronize
from arcana_musica.handlers import discovery
from arcana_musica.handlers.token import listenbrainz_token
from arcana_musica.repositories.catalog import CatalogRepository
from arcana_musica.repositories.library import LibraryRepository
from arcana_musica.repositories.listens import ListenRepository
from arcana_musica.repositories.matches import AttachmentReader
from arcana_musica.repositories.request_slots import RequestSlots
from arcana_musica.repositories.sync_state import SyncStateRepository
from arcana_musica.repositories.task_queue import SqsTaskQueue

logger = logging.getLogger()
logger.setLevel(logging.INFO)

# Enough to finish the page being read before AWS stops the job.
MARGIN_MILLISECONDS = 120_000
# Some fifty requests, one per second, and as many retries.
DISCOVERY_MILLISECONDS = 300_000


def handler(_event: object, context: Any) -> None:
    table = boto3.resource("dynamodb").Table(os.environ["TABLE_NAME"])
    listens = ListenRepository(table)
    state = synchronize(
        ListenBrainzSource(
            user=os.environ["LISTENBRAINZ_USER"],
            token=listenbrainz_token(),
            user_agent=os.environ["USER_AGENT"],
        ),
        listens,
        SyncStateRepository(table),
        clock=lambda: int(time.time()),
        has_time_left=lambda: context.get_remaining_time_in_millis() > MARGIN_MILLISECONDS,
    )
    # Never log listens: they are personal data.
    if state.error:
        logger.error("Synchronisation failed: %s", state.error)
    else:
        logger.info("Synchronisation succeeded, history complete: %s", state.backfill_done)
    # Even after a failure: listens may also come from a file.
    _plan_enrichment(table, listens)
    # A long history may have taken all the time: the next job will do it.
    if context.get_remaining_time_in_millis() > DISCOVERY_MILLISECONDS:
        source = ListenBrainzDiscovery(
            listenbrainz_token(),
            os.environ["USER_AGENT"],
            RequestSlots(table, "listenbrainz").wait,
        )
        discovery.update(table, source, int(time.time()))


def _plan_enrichment(table: Any, listens: ListenRepository) -> None:
    queue = SqsTaskQueue(boto3.client("sqs"), os.environ["QUEUE_URL"])
    if not queue.is_empty():
        logger.info("Enrichment in progress")
        return
    names = [
        TrackName(listen.artist, listen.title, listen.recording_mbid)
        for listen in listens.everything()
        if not listen.is_album
    ]
    entries = LibraryRepository(table).all().values()
    chosen = [entry.id for entry in entries if entry.kind == "artist"]
    chosen += [credit.mbid for entry in entries for credit in entry.artists if credit.mbid]
    attachments = AttachmentReader(table).all()
    artists = CatalogRepository(table).all_known()
    tasks = plan(names, attachments, artists, int(time.time()), chosen)
    queue.send(tasks)
    logger.info("Enrichment planned, tasks: %s", len(tasks))
