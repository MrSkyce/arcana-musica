"""What the user typed. Written at their request only, never by a job."""

from collections.abc import Callable, Iterable
from dataclasses import asdict, replace
from typing import Any

from botocore.exceptions import ClientError

from arcana_musica.domain.catalog import Credit
from arcana_musica.domain.library import Entry, Key, Kind, merge
from arcana_musica.repositories.items import get_many, of_type, plain, stored

TYPE = "LIBRARY"
USER = "USER"
ATTEMPTS = 5


def _pk(kind: Kind, identifier: str) -> str:
    return f"{kind.upper()}#{identifier}"


class LibraryRepository:
    def __init__(self, table: Any) -> None:
        self._table = table

    def all(self) -> dict[Key, Entry]:
        return {entry.key: entry for entry in map(_read, of_type(self._table, TYPE))}

    def some(self, keys: Iterable[Key]) -> dict[Key, Entry]:
        items = get_many(self._table, ((_pk(*key), USER) for key in keys))
        return {entry.key: entry for entry in map(_read, items)}

    def get(self, kind: Kind, identifier: str) -> Entry | None:
        item = self._load(kind, identifier)
        return _read(item) if item else None

    def update(self, new: Entry, change: Callable[[Entry], Entry]) -> Entry:
        """Applies `change` to the known entry, or to `new`. Two changes at once are both kept."""
        for attempt in range(ATTEMPTS):
            item = self._load(new.kind, new.id)
            entry = change(_read(item) if item else new)
            try:
                self._save(entry, item["revision"] if item else None)
            except ClientError as error:
                conflict = error.response["Error"]["Code"] == "ConditionalCheckFailedException"
                if not conflict or attempt == ATTEMPTS - 1:
                    raise
            else:
                return entry
        raise AssertionError("unreachable")

    def move(self, kind: Kind, old: str, target: Entry) -> Entry:
        """Gives to `target` what was typed about `old`. Safe to run again after a failure."""
        source = self.get(kind, old)
        if source is None:
            return self.get(kind, target.id) or target
        moved = self.update(target, lambda kept: merge(kept, source))
        self._table.delete_item(Key={"pk": _pk(kind, old), "sk": USER})
        return moved

    def _load(self, kind: Kind, identifier: str) -> dict[str, Any] | None:
        key = {"pk": _pk(kind, identifier), "sk": USER}
        item = self._table.get_item(Key=key, ConsistentRead=True).get("Item")
        return plain(item) if item else None

    def _save(self, entry: Entry, revision: int | None) -> None:
        item: dict[str, Any] = {"pk": _pk(entry.kind, entry.id), "sk": USER, "type": TYPE}
        item |= asdict(entry) | {"revision": (revision or 0) + 1}
        condition: dict[str, Any] = {"ConditionExpression": "attribute_not_exists(pk)"}
        if revision is not None:
            condition = {
                "ConditionExpression": "revision = :revision",
                "ExpressionAttributeValues": {":revision": revision},
            }
        self._table.put_item(Item=stored(item), **condition)


def _read(item: dict[str, Any]) -> Entry:
    names = Entry.__dataclass_fields__.keys()
    entry = Entry(**{name: value for name, value in item.items() if name in names})
    return replace(
        entry,
        artists=tuple(Credit(**credit) for credit in item["artists"]),
        tags=tuple(item["tags"]),
        media=tuple(item["media"]),
    )
