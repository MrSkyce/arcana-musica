"""Which track each artist and title refers to: found by the sources, or chosen by the user.

Both are stored for a track name, not for a listen: past and future listens share them.
"""

from collections.abc import Iterable
from dataclasses import asdict
from hashlib import sha256
from typing import Any

from boto3.dynamodb.conditions import Key

from arcana_musica.domain.catalog import Credit, Match
from arcana_musica.domain.enrichment import MATCH_RULES, Attachment, TrackName
from arcana_musica.repositories.items import get_many, of_type, query, stored

FOUND, NOT_FOUND = "MATCH", "UNMATCHED"
CORRECTIONS = "CORRECTION"


def _digest(key: str) -> str:
    return sha256(key.encode()).hexdigest()[:32]


def _match_key(key: str) -> tuple[str, str]:
    return f"MATCH#{_digest(key)}", "META"


def _content(name: TrackName, match: Match | None, now: int) -> dict[str, Any]:
    return {
        "artist": name.artist,
        "title": name.title,
        "checked_at": now,
        "match": stored(asdict(match)) if match else None,
    }


class MatchRepository:
    """Written by the enrichment. Never touches a correction."""

    def __init__(self, table: Any) -> None:
        self._table = table

    def save(self, name: TrackName, match: Match | None, now: int) -> None:
        pk, sk = _match_key(name.key)
        item = {
            "pk": pk,
            "sk": sk,
            "type": FOUND if match else NOT_FOUND,
            "rules": MATCH_RULES,
        }
        self._table.put_item(Item=stored(item | _content(name, match, now)))


class CorrectionRepository:
    """Written at the request of the user only."""

    def __init__(self, table: Any) -> None:
        self._table = table

    def save(self, name: TrackName, match: Match, now: int) -> None:
        item = {"pk": CORRECTIONS, "sk": _digest(name.key)}
        self._table.put_item(Item=stored(item | _content(name, match, now)))


class AttachmentReader:
    """The choice of the user comes before what the sources found."""

    def __init__(self, table: Any) -> None:
        self._table = table

    def of(self, keys: Iterable[str]) -> dict[str, Attachment]:
        wanted = list(keys)
        found = get_many(self._table, map(_match_key, wanted))
        chosen = get_many(self._table, ((CORRECTIONS, _digest(key)) for key in wanted))
        return dict([*map(_read, found), *map(_read, chosen)])

    def all(self) -> dict[str, Attachment]:
        return {**self.unmatched(), **dict(map(_read, of_type(self._table, FOUND)))} | dict(
            map(_read, self._corrections())
        )

    def unmatched(self) -> dict[str, Attachment]:
        """Not found by the sources. May have been corrected since."""
        return dict(map(_read, of_type(self._table, NOT_FOUND)))

    def _corrections(self) -> Iterable[dict[str, Any]]:
        return query(self._table, KeyConditionExpression=Key("pk").eq(CORRECTIONS))


def _read(item: dict[str, Any]) -> tuple[str, Attachment]:
    key = TrackName(item["artist"], item["title"]).key
    match = _read_match(item["match"]) if "match" in item else None
    return key, Attachment(
        match,
        item["checked_at"],
        corrected=item["pk"] == CORRECTIONS,
        # The first version did not write it.
        rules=item.get("rules", 1),
    )


def _read_match(data: dict[str, Any]) -> Match:
    return Match(**{**data, "artists": tuple(Credit(**credit) for credit in data["artists"])})
