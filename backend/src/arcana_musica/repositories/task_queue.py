"""Tasks waiting for the enrichment. They run one after the other, in order."""

import json
from collections.abc import Iterable
from dataclasses import asdict
from hashlib import sha256
from itertools import batched
from typing import Any

from arcana_musica.domain.enrichment import Task, TrackName

# A single group: MusicBrainz must not be called by two tasks at once.
GROUP = "enrichment"
SEND_SIZE = 10


class SqsTaskQueue:
    def __init__(self, client: Any, url: str) -> None:
        self._client = client
        self._url = url

    def send(self, tasks: Iterable[Task]) -> None:
        for batch in batched(tasks, SEND_SIZE, strict=False):
            entries = [
                {
                    "Id": str(index),
                    "MessageBody": body,
                    "MessageGroupId": GROUP,
                    # The same task sent twice within five minutes runs once.
                    "MessageDeduplicationId": sha256(body.encode()).hexdigest(),
                }
                for index, body in enumerate(map(encode, batch))
            ]
            response = self._client.send_message_batch(QueueUrl=self._url, Entries=entries)
            if response.get("Failed"):
                raise RuntimeError("Some tasks were not queued")

    def is_empty(self) -> bool:
        return self.size() == 0

    def size(self) -> int:
        """Approximate, with the task that is running."""
        names = ["ApproximateNumberOfMessages", "ApproximateNumberOfMessagesNotVisible"]
        response = self._client.get_queue_attributes(QueueUrl=self._url, AttributeNames=names)
        return sum(int(response["Attributes"][name]) for name in names)


def encode(task: Task) -> str:
    return json.dumps(asdict(task), ensure_ascii=False)


def decode(body: str) -> Task:
    data = json.loads(body)
    return Task(**{**data, "names": tuple(TrackName(**name) for name in data["names"])})
