"""What was found for the user, and the proposals that they have dismissed."""

from collections.abc import Iterable
from dataclasses import asdict
from typing import Any

from arcana_musica.domain.catalog import Credit
from arcana_musica.domain.discovery import Release, Similar
from arcana_musica.repositories.items import of_type, stored

SIMILAR, RELEASE, DISMISSED = "SIMILAR", "RELEASE", "DISMISSED"
META, USER = "META", "USER"
STATE = {"pk": "STATE", "sk": "discovery"}


class DiscoveryRepository:
    """Can be rebuilt at any time. Holds nothing typed by the user."""

    def __init__(self, table: Any) -> None:
        self._table = table

    def updated_at(self) -> int | None:
        item = self._table.get_item(Key=STATE, ConsistentRead=True).get("Item")
        return int(item["updated_at"]) if item else None

    def save_update(self, now: int) -> None:
        self._table.put_item(Item={**STATE, "updated_at": now})

    def similar(self) -> dict[str, Similar]:
        return {
            item["pk"].removeprefix(f"{SIMILAR}#"): Similar(
                item["updated_at"], tuple(Credit(**artist) for artist in item["artists"])
            )
            for item in of_type(self._table, SIMILAR)
        }

    def name_of(self, mbid: str) -> str | None:
        """The name of a band that was proposed, and maybe never read."""
        return next(
            (
                artist.name
                for similar in self.similar().values()
                for artist in similar.artists
                if artist.mbid == mbid
            ),
            None,
        )

    def save_similar(self, mbid: str, similar: Similar) -> None:
        self._put(SIMILAR, mbid, asdict(similar))

    def delete_similar(self, mbid: str) -> None:
        self._delete(SIMILAR, mbid)

    def releases(self) -> dict[str, Release]:
        return {item["id"]: _read_release(item) for item in of_type(self._table, RELEASE)}

    def save_release(self, release: Release) -> None:
        self._put(RELEASE, release.id, asdict(release))

    def delete_release(self, identifier: str) -> None:
        self._delete(RELEASE, identifier)

    def _put(self, kind: str, identifier: str, values: dict[str, Any]) -> None:
        key = {"pk": f"{kind}#{identifier}", "sk": META, "type": kind}
        self._table.put_item(Item=stored(key | values))

    def _delete(self, kind: str, identifier: str) -> None:
        self._table.delete_item(Key={"pk": f"{kind}#{identifier}", "sk": META})


class DismissalRepository:
    """Written at the request of the user only, never by a job."""

    def __init__(self, table: Any) -> None:
        self._table = table

    def all(self) -> Iterable[str]:
        return [
            item["pk"].removeprefix(f"{DISMISSED}#") for item in of_type(self._table, DISMISSED)
        ]

    def add(self, mbid: str, name: str, now: int) -> None:
        self._table.put_item(
            Item={**_dismissal(mbid), "type": DISMISSED, "name": name, "dismissed_at": now}
        )

    def remove(self, mbid: str) -> None:
        self._table.delete_item(Key=_dismissal(mbid))


def _dismissal(mbid: str) -> dict[str, str]:
    return {"pk": f"{DISMISSED}#{mbid}", "sk": USER}


def _read_release(item: dict[str, Any]) -> Release:
    fields: dict[str, Any] = {name: item[name] for name in Release.__slots__}
    fields["artists"] = tuple(item["artists"])
    return Release(**fields)
