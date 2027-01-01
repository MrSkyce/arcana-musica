"""The families that the user chose for a genre. Written at their request only, never by a job."""

from collections.abc import Iterable, Mapping
from typing import Any

from boto3.dynamodb.conditions import Key

from arcana_musica.repositories.items import query

GENRE = "GENRE"


class GenreRepository:
    def __init__(self, table: Any) -> None:
        self._table = table

    def chosen(self) -> Mapping[str, tuple[str, ...]]:
        # Read at once after a change.
        condition = Key("pk").eq(GENRE)
        items = query(self._table, KeyConditionExpression=condition, ConsistentRead=True)
        return {item["sk"]: tuple(item["families"]) for item in items}

    def save(self, genre: str, families: Iterable[str]) -> None:
        self._table.put_item(Item={"pk": GENRE, "sk": genre, "families": list(families)})

    def forget(self, genre: str) -> None:
        """Gives its place back to what the application decides."""
        self._table.delete_item(Key={"pk": GENRE, "sk": genre})
