"""The functions of the application, on a simulated AWS. Nothing leaves this computer."""

import os
import sys
import threading
import traceback
from types import SimpleNamespace
from typing import Any
from unittest.mock import patch

import boto3
from botocore.client import BaseClient
from moto import mock_aws

from arcana_musica.connectors import json_http
from arcana_musica.handlers import api, enrich, sync
from arcana_musica.repositories import request_slots
from arcana_musica.repositories.discovery import STATE
from world import World

REGION = "eu-west-3"
TABLE, QUEUE, TOKEN = "e2e", "e2e.fifo", "/e2e/token"


def _refuse_network(event: str, arguments: tuple[Any, ...]) -> None:
    """Whatever is not simulated fails here, instead of reaching a real service."""
    if event == "socket.connect" and isinstance(arguments[1], tuple):
        host = arguments[1][0]
    elif event == "socket.getaddrinfo":
        host = arguments[0]
    else:
        return
    if host not in ("localhost", "127.0.0.1", "::1"):
        raise ConnectionError(f"Not simulated: {host}")


class Cloud:
    """The table and the queue are emptied by `reset`, before each test."""

    def __init__(self) -> None:
        os.environ |= {
            "AWS_ACCESS_KEY_ID": "e2e",
            "AWS_SECRET_ACCESS_KEY": "e2e",
            "AWS_DEFAULT_REGION": REGION,
            "TABLE_NAME": TABLE,
            "LISTENBRAINZ_USER": "someone",
            "LISTENBRAINZ_TOKEN_PARAMETER": TOKEN,
            "SYNC_FUNCTION_NAME": "sync",
            "USER_AGENT": "ArcanaMusicaE2e/1",
        }
        # Real credentials must never be used, even by mistake.
        os.environ.pop("AWS_PROFILE", None)
        sys.addaudithook(_refuse_network)
        self.world = World()
        self.errors: list[str] = []
        # The simulated table is not safe when two calls overlap.
        self._lock = threading.RLock()
        self._simulate()
        self._sqs = boto3.client("sqs")
        boto3.client("ssm").put_parameter(Name=TOKEN, Value="e2e", Type="SecureString")
        self._create()

    def _simulate(self) -> None:
        mock_aws().start()
        # No need to spare services that are not real.
        request_slots.INTERVAL_MILLISECONDS = 0
        json_http.MAX_BACKOFF_SECONDS = 0
        patch("urllib3.PoolManager", lambda **_: self).start()
        call = BaseClient._make_api_call

        def make_api_call(client: Any, operation: str, arguments: Any) -> Any:
            if operation != "Invoke":
                return call(client, operation, arguments)
            threading.Thread(target=self.run_job, daemon=True).start()
            return {"StatusCode": 202}

        patch.object(BaseClient, "_make_api_call", make_api_call).start()

    def request(self, method: str, url: str, **options: Any) -> Any:
        """The connectors keep their client: it always leads to the current world."""
        return self.world.request(method, url, **options)

    def reset(self) -> None:
        with self._lock:
            boto3.resource("dynamodb").Table(TABLE).delete()
            self._sqs.delete_queue(QueueUrl=os.environ["QUEUE_URL"])
            self._create()
            self.world = World()
            self.errors.clear()

    def _create(self) -> None:
        queue = self._sqs.create_queue(QueueName=QUEUE, Attributes={"FifoQueue": "true"})
        os.environ["QUEUE_URL"] = queue["QueueUrl"]
        boto3.resource("dynamodb").create_table(
            TableName=TABLE,
            BillingMode="PAY_PER_REQUEST",
            KeySchema=_keys("pk", "sk"),
            AttributeDefinitions=[
                {"AttributeName": name, "AttributeType": "S"} for name in ("pk", "sk", "type")
            ],
            GlobalSecondaryIndexes=[
                {
                    "IndexName": "by-type",
                    "KeySchema": _keys("type", "pk"),
                    "Projection": {"ProjectionType": "ALL"},
                }
            ],
        )

    def call_api(self, event: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            try:
                return api.handler(event, None)
            except Exception:
                # As API Gateway does.
                self.errors.append(traceback.format_exc())
                return {"statusCode": 500, "headers": {}, "body": "{}"}

    def run_job(self, tasks: int | None = None) -> None:
        """The hourly job, then the queue: all of it, or only the first tasks."""
        try:
            with self._lock:
                sync.handler({}, SimpleNamespace(get_remaining_time_in_millis=lambda: 900_000))
            while tasks is None or tasks > 0:
                if not self._run_task():
                    return
                tasks = None if tasks is None else tasks - 1
        except Exception:
            self.errors.append(traceback.format_exc())

    def forget_discovery_date(self) -> None:
        """As if a day had passed."""
        with self._lock:
            boto3.resource("dynamodb").Table(TABLE).delete_item(Key=STATE)

    def forget_matches(self) -> None:
        """As if the first version of the application had searched every track in vain."""
        with self._lock:
            table = boto3.resource("dynamodb").Table(TABLE)
            for item in table.scan()["Items"]:
                if item.get("type") == "MATCH":
                    old = {name: item[name] for name in item if name not in ("match", "rules")}
                    table.put_item(Item=old | {"type": "UNMATCHED"})

    def _run_task(self) -> bool:
        with self._lock:
            url = os.environ["QUEUE_URL"]
            messages = self._sqs.receive_message(QueueUrl=url).get("Messages", [])
            for message in messages:
                enrich.handler({"Records": [{"body": message["Body"]}]}, None)
                self._sqs.delete_message(QueueUrl=url, ReceiptHandle=message["ReceiptHandle"])
            return bool(messages)


def _keys(partition: str, sort: str) -> list[dict[str, str]]:
    return [
        {"AttributeName": partition, "KeyType": "HASH"},
        {"AttributeName": sort, "KeyType": "RANGE"},
    ]
