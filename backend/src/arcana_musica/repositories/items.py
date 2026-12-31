"""Reading and writing table items, whatever they hold."""

from collections.abc import Iterable, Iterator
from decimal import Decimal
from itertools import batched
from typing import Any

from boto3.dynamodb.conditions import Key

BATCH_GET_SIZE = 100


def plain(value: Any) -> Any:
    """The table stores numbers as decimals."""
    match value:
        case Decimal():
            return int(value)
        case dict():
            return {name: plain(item) for name, item in value.items()}
        case list():
            return [plain(item) for item in value]
    return value


def stored(value: Any) -> Any:
    """Drops what is unknown. Tuples become lists."""
    match value:
        case dict():
            return {name: stored(item) for name, item in value.items() if item is not None}
        case list() | tuple():
            return [stored(item) for item in value]
    return value


def query(table: Any, **arguments: Any) -> Iterator[dict[str, Any]]:
    while True:
        response = table.query(**arguments)
        yield from map(plain, response["Items"])
        if "LastEvaluatedKey" not in response:
            return
        arguments["ExclusiveStartKey"] = response["LastEvaluatedKey"]


def of_type(table: Any, name: str) -> Iterator[dict[str, Any]]:
    condition = Key("type").eq(name)
    return query(table, IndexName="by-type", KeyConditionExpression=condition)


def get_many(table: Any, keys: Iterable[tuple[str, str]]) -> Iterator[dict[str, Any]]:
    for batch in batched(dict.fromkeys(keys), BATCH_GET_SIZE, strict=False):
        request: Any = {table.name: {"Keys": [{"pk": pk, "sk": sk} for pk, sk in batch]}}
        while request:
            response = table.meta.client.batch_get_item(RequestItems=request)
            yield from map(plain, response["Responses"].get(table.name, []))
            request = response.get("UnprocessedKeys")
