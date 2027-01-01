"""Which track each artist and title refers to: found by the sources, or chosen by the user.

Both are stored for a track name, not for a listen: past and future listens share them.
"""

from collections.abc import Iterable
from dataclasses import asdict, dataclass
from hashlib import sha256
from typing import Any

from boto3.dynamodb.conditions import Key

from arcana_musica.domain.catalog import Credit, Match
from arcana_musica.domain.enrichment import MATCH_RULES, Attachment, TrackName
from arcana_musica.repositories.items import get_many, of_type, query, stored

FOUND, NOT_FOUND = "MATCH", "UNMATCHED"
CORRECTIONS = "CORRECTION"
# In upper case, unlike the digests of the corrected tracks.
ERASED = "ERASED#"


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


@dataclass(frozen=True, slots=True)
class Choice:
    """A decision of the user about a track name."""

    name: TrackName
    match: Match | None
    """None when the track is erased."""
    decided_at: int


class CorrectionRepository:
    """Written at the request of the user only."""

    def __init__(self, table: Any) -> None:
        self._table = table

    def save(self, name: TrackName, match: Match, now: int) -> None:
        item = {"pk": CORRECTIONS, "sk": _digest(name.key)}
        self._table.put_item(Item=stored(item | _content(name, match, now)))

    def forget(self, name: TrackName) -> None:
        """Gives its place back to what the sources found."""
        self._delete(_digest(name.key))

    def erase(self, name: TrackName, now: int) -> None:
        """Hides the listens of a track, past and future. None is deleted."""
        item = {"pk": CORRECTIONS, "sk": ERASED + _digest(name.key)}
        self._table.put_item(Item=stored(item | _content(name, None, now)))

    def restore(self, name: TrackName) -> None:
        self._delete(ERASED + _digest(name.key))

    def choices(self) -> list[Choice]:
        """The latest first."""
        choices = [
            Choice(
                TrackName(item["artist"], item["title"]),
                _read_match(item["match"]) if "match" in item else None,
                item["checked_at"],
            )
            for item in _corrections(self._table)
        ]
        return sorted(choices, key=lambda choice: choice.decided_at, reverse=True)

    def _delete(self, sk: str) -> None:
        self._table.delete_item(Key={"pk": CORRECTIONS, "sk": sk})


def erased_tracks(table: Any) -> frozenset[str]:
    """The keys of the tracks that the user does not want to see any more."""
    condition = Key("pk").eq(CORRECTIONS) & Key("sk").begins_with(ERASED)
    items = query(table, KeyConditionExpression=condition, ConsistentRead=True)
    return frozenset(TrackName(item["artist"], item["title"]).key for item in items)


def _corrections(table: Any) -> Iterable[dict[str, Any]]:
    # Read at once after a change.
    return query(table, KeyConditionExpression=Key("pk").eq(CORRECTIONS), ConsistentRead=True)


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
            _read(item) for item in _corrections(self._table) if "match" in item
        )

    def unmatched(self) -> dict[str, Attachment]:
        """Not found by the sources. May have been corrected since."""
        return dict(map(_read, of_type(self._table, NOT_FOUND)))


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
