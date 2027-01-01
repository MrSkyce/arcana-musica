"""How long a task of the enrichment takes, lately."""

from typing import Any

KEY = {"pk": "STATE", "sk": "pace"}
# What a task takes when the sources answer well.
USUAL_MILLISECONDS = 3000
# The last ten tasks or so count the most.
WEIGHT = 0.1


class TaskPace:
    """Only one task runs at a time: two updates never cross."""

    def __init__(self, table: Any) -> None:
        self._table = table

    def milliseconds(self) -> int:
        item = self._table.get_item(Key=KEY).get("Item")
        return int(item["milliseconds"]) if item else USUAL_MILLISECONDS

    def add(self, milliseconds: int) -> None:
        average = self.milliseconds()
        average += round((milliseconds - average) * WEIGHT)
        self._table.put_item(Item={**KEY, "milliseconds": average})
