from collections.abc import Iterable
from datetime import UTC, datetime
from typing import Any

from boto3.dynamodb.conditions import Key
from botocore.exceptions import ClientError

from arcana_musica.domain.listens import SAME_LISTEN_SECONDS, Listen
from arcana_musica.repositories.items import of_type
from arcana_musica.repositories.matches import erased_tracks

TYPE = "LISTEN"
# The periodic source is more precise than an imported file: its version is kept.
IMPORTED_SOURCES = frozenset({"takeout"})


def _partition(timestamp: int) -> str:
    return f"{TYPE}#{datetime.fromtimestamp(timestamp, UTC):%Y-%m}"


def _previous(partition: str) -> str:
    year, month = map(int, partition.removeprefix(f"{TYPE}#").split("-"))
    year, month = (year, month - 1) if month > 1 else (year - 1, 12)
    return f"{TYPE}#{year:04d}-{month:02d}"


class ListenRepository:
    """Keeps every listen, and only shows those of the tracks that the user has not erased."""

    def __init__(self, table: Any) -> None:
        self._table = table

    def save(self, listens: Iterable[Listen]) -> int:
        """Adds the listens that are not known yet, and returns how many the user will see."""
        new = sorted(listens, key=lambda listen: listen.key)
        if not new:
            return 0
        known = {
            listen.key: listen
            for listen in self._between(
                new[0].listened_at - SAME_LISTEN_SECONDS,
                new[-1].listened_at + SAME_LISTEN_SECONDS,
            )
        }
        by_track: dict[str, list[Listen]] = {}
        for listen in known.values():
            by_track.setdefault(listen.track_key, []).append(listen)

        erased = erased_tracks(self._table)
        added = 0
        for listen in new:
            if listen.key in known:
                continue
            twins = [
                other for other in by_track.get(listen.track_key, []) if listen.is_same_as(other)
            ]
            if listen.source in IMPORTED_SOURCES and twins:
                continue
            if not self._put(listen):
                continue
            known[listen.key] = listen
            by_track.setdefault(listen.track_key, []).append(listen)
            replaced = [other for other in twins if other.source in IMPORTED_SOURCES]
            if replaced:
                # A single listen replaces a single listen, the closest one.
                closest = min(replaced, key=lambda o: abs(o.listened_at - listen.listened_at))
                self.delete(closest.key)
                by_track[listen.track_key].remove(closest)
            elif _is_shown(listen, erased):
                added += 1
        return added

    def page(self, before: str | None, limit: int) -> tuple[list[Listen], str | None]:
        """Newest first. `before` is the value returned with the previous page."""
        partition = _partition(int(before.split("#")[0])) if before else self._newest()

        erased = erased_tracks(self._table)
        found: list[Listen] = []
        while partition and len(found) <= limit:
            condition = Key("pk").eq(partition)
            if before:
                condition &= Key("sk").lt(before)
            response = self._table.query(
                KeyConditionExpression=condition,
                ScanIndexForward=False,
                # One more than asked, to know whether there is a next page.
                Limit=limit + 1,
            )
            listens = map(_from_item, response["Items"])
            found += [listen for listen in listens if _is_shown(listen, erased)]
            if "LastEvaluatedKey" not in response:
                partition = self._newest(before=partition)
            else:
                before = response["LastEvaluatedKey"]["sk"]
        page = found[:limit]
        return page, page[-1].key if len(found) > limit else None

    def everything(self) -> Iterable[Listen]:
        """In no useful order."""
        erased = erased_tracks(self._table)
        listens = map(_from_item, of_type(self._table, TYPE))
        return (listen for listen in listens if _is_shown(listen, erased))

    def _between(self, start: int, end: int) -> Iterable[Listen]:
        partition, first = _partition(end), _partition(start)
        while partition >= first:
            arguments: dict[str, Any] = {
                "KeyConditionExpression": Key("pk").eq(partition)
                & Key("sk").between(f"{max(start, 0):010d}", f"{end + 1:010d}"),
                "ConsistentRead": True,
            }
            while True:
                response = self._table.query(**arguments)
                yield from map(_from_item, response["Items"])
                if "LastEvaluatedKey" not in response:
                    break
                arguments["ExclusiveStartKey"] = response["LastEvaluatedKey"]
            partition = _previous(partition)

    def _newest(self, before: str | None = None) -> str | None:
        """The last month with listens. Someone may recall a listen from decades ago."""
        condition = Key("type").eq(TYPE)
        if before:
            condition &= Key("pk").lt(before)
        response = self._table.query(
            IndexName="by-type", KeyConditionExpression=condition, ScanIndexForward=False, Limit=1
        )
        return response["Items"][0]["pk"] if response["Items"] else None

    def _put(self, listen: Listen) -> bool:
        try:
            self._table.put_item(
                Item=_to_item(listen), ConditionExpression="attribute_not_exists(pk)"
            )
        except ClientError as error:
            if error.response["Error"]["Code"] == "ConditionalCheckFailedException":
                return False
            raise
        return True

    def delete(self, key: str) -> None:
        self._table.delete_item(Key={"pk": _partition(int(key.split("#")[0])), "sk": key})


def _is_shown(listen: Listen, erased: frozenset[str]) -> bool:
    # An album heard as a whole may have the name of an erased track.
    return listen.is_album or listen.track_key not in erased


def _to_item(listen: Listen) -> dict[str, Any]:
    item = {
        "pk": _partition(listen.listened_at),
        "sk": listen.key,
        "type": TYPE,
        "listened_at": listen.listened_at,
        "artist": listen.artist,
        "title": listen.title,
        "album": listen.album,
        "source": listen.source,
        "source_id": listen.source_id,
        "recording_mbid": listen.recording_mbid,
        "release_group_mbid": listen.release_group_mbid,
        "artist_mbids": list(listen.artist_mbids),
    }
    return {name: value for name, value in item.items() if value not in (None, [])}


def _from_item(item: dict[str, Any]) -> Listen:
    return Listen(
        listened_at=int(item["listened_at"]),
        artist=item["artist"],
        title=item["title"],
        source=item["source"],
        source_id=item["source_id"],
        album=item.get("album"),
        recording_mbid=item.get("recording_mbid"),
        release_group_mbid=item.get("release_group_mbid"),
        artist_mbids=tuple(item.get("artist_mbids", ())),
    )
