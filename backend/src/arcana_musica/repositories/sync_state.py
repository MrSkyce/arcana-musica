from dataclasses import asdict
from decimal import Decimal
from typing import Any

from arcana_musica.domain.sync import SyncState

KEY = {"pk": "STATE", "sk": "sync"}


class SyncStateRepository:
    def __init__(self, table: Any) -> None:
        self._table = table

    def load(self) -> SyncState:
        item = self._table.get_item(Key=KEY, ConsistentRead=True).get("Item", {})
        values: dict[str, Any] = {
            name: int(value) if isinstance(value, Decimal) else value
            for name, value in item.items()
            if name not in KEY
        }
        return SyncState(**values)

    def store(self, state: SyncState) -> None:
        values = {name: value for name, value in asdict(state).items() if value is not None}
        self._table.put_item(Item={**KEY, **values})
