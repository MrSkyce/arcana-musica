from types import SimpleNamespace
from typing import Any

import boto3
import pytest
from factories import listen

from arcana_musica.connectors.listenbrainz import ListenBrainzSource
from arcana_musica.handlers import sync
from arcana_musica.repositories.listens import ListenRepository
from arcana_musica.repositories.task_queue import decode


def test_reads_the_token_and_imports(
    table: Any, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    monkeypatch.setenv("AWS_DEFAULT_REGION", "eu-west-3")
    monkeypatch.setenv("TABLE_NAME", "table")
    monkeypatch.setenv("LISTENBRAINZ_USER", "someone")
    monkeypatch.setenv("LISTENBRAINZ_TOKEN_PARAMETER", "/token")
    monkeypatch.setenv("USER_AGENT", "Test/1")
    queue = boto3.client("sqs").create_queue(
        QueueName="tasks.fifo", Attributes={"FifoQueue": "true"}
    )
    monkeypatch.setenv("QUEUE_URL", queue["QueueUrl"])
    boto3.client("ssm").put_parameter(Name="/token", Value="secret\n", Type="SecureString")
    pages = [[listen(title="Confidentiel")], []]
    headers: list[str] = []

    def before(source: ListenBrainzSource, _timestamp: int) -> list[Any]:
        headers.append(source._client._headers["Authorization"])
        return pages.pop(0)

    monkeypatch.setattr(ListenBrainzSource, "before", before)

    sync.handler({}, SimpleNamespace(get_remaining_time_in_millis=lambda: 900_000))

    assert len(ListenRepository(table).page(None, 10)[0]) == 1
    assert headers == ["Token secret"] * 2
    assert "secret" not in caplog.text
    assert "Confidentiel" not in caplog.text
    [message] = boto3.client("sqs").receive_message(QueueUrl=queue["QueueUrl"])["Messages"]
    assert decode(message["Body"]).kind == "tracks"
