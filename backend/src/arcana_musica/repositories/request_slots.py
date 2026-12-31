import time
from collections.abc import Callable
from typing import Any

from botocore.exceptions import ClientError

# One request per second is allowed: the margin absorbs clocks that differ slightly.
INTERVAL_MILLISECONDS = 1100


class RequestSlots:
    """Spaces out the requests to a service, across every running function."""

    def __init__(
        self,
        table: Any,
        service: str,
        clock: Callable[[], float] = time.time,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self._table = table
        self._key = {"pk": "STATE", "sk": f"slots#{service}"}
        self._clock = clock
        self._sleep = sleep

    def wait(self) -> None:
        """Books the next free slot, and returns when it starts."""
        while True:
            now = int(self._clock() * 1000)
            if self._book_now(now):
                return
            if (start := self._book_next(now)) is not None:
                self._sleep((start - now) / 1000)
                return
            # The last booked slot ended between both attempts.

    def _book_now(self, now: int) -> bool:
        booked = self._update(
            UpdateExpression="SET next_at = :next",
            ConditionExpression="attribute_not_exists(next_at) OR next_at <= :now",
            ExpressionAttributeValues={":now": now, ":next": now + INTERVAL_MILLISECONDS},
        )
        return booked is not None

    def _book_next(self, now: int) -> int | None:
        booked = self._update(
            UpdateExpression="SET next_at = next_at + :interval",
            ConditionExpression="next_at > :now",
            ExpressionAttributeValues={":now": now, ":interval": INTERVAL_MILLISECONDS},
            ReturnValues="UPDATED_OLD",
        )
        return None if booked is None else int(booked["Attributes"]["next_at"])

    def _update(self, **arguments: Any) -> dict[str, Any] | None:
        try:
            response: dict[str, Any] = self._table.update_item(Key=self._key, **arguments)
        except ClientError as error:
            if error.response["Error"]["Code"] == "ConditionalCheckFailedException":
                return None
            raise
        return response
