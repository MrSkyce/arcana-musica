"""Hourly job: imports the listens recorded by ListenBrainz."""

import logging
import os
import time
from typing import Any

import boto3

from arcana_musica.connectors.listenbrainz import ListenBrainzSource
from arcana_musica.domain.sync import synchronize
from arcana_musica.repositories.listens import ListenRepository
from arcana_musica.repositories.sync_state import SyncStateRepository

logger = logging.getLogger()
logger.setLevel(logging.INFO)

# Enough to finish the page being read before AWS stops the job.
MARGIN_MILLISECONDS = 120_000


def handler(_event: object, context: Any) -> None:
    table = boto3.resource("dynamodb").Table(os.environ["TABLE_NAME"])
    token = boto3.client("ssm").get_parameter(
        Name=os.environ["LISTENBRAINZ_TOKEN_PARAMETER"], WithDecryption=True
    )["Parameter"]["Value"]
    state = synchronize(
        ListenBrainzSource(
            user=os.environ["LISTENBRAINZ_USER"],
            token=token.strip(),
            user_agent=os.environ["USER_AGENT"],
        ),
        ListenRepository(table),
        SyncStateRepository(table),
        clock=lambda: int(time.time()),
        has_time_left=lambda: context.get_remaining_time_in_millis() > MARGIN_MILLISECONDS,
    )
    # Never log listens: they are personal data.
    if state.error:
        logger.error("Synchronisation failed: %s", state.error)
    else:
        logger.info("Synchronisation succeeded, history complete: %s", state.backfill_done)
