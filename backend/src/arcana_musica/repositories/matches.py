"""Which track each artist and title refers to: found by the sources, or chosen by the user.

Both are stored for a name, not for a listen: past and future listens share them.
"""

from collections.abc import Iterable
from dataclasses import asdict, dataclass
from hashlib import sha256
from typing import Any, Literal

from boto3.dynamodb.conditions import Key

from arcana_musica.domain.attachments import Attachments, Choices, artist_key
from arcana_musica.domain.catalog import Album, Credit, FoundAlbum, Match
from arcana_musica.domain.enrichment import MATCH_RULES, Attachment, TrackName
from arcana_musica.repositories.items import get_many, of_type, query, stored

type ChoiceKind = Literal["track", "erased", "artist", "album"]

FOUND, NOT_FOUND = "MATCH", "UNMATCHED"
# Found or not among the tracks of an artist chosen by the user.
AMONG = "ARTIST_MATCH"
CORRECTIONS = "CORRECTION"
# In upper case, unlike the digests of the corrected tracks.
ERASED, ARTIST, ALBUM = "ERASED#", "ARTIST#", "ALBUM#"


def _digest(key: str) -> str:
    return sha256(key.encode()).hexdigest()[:32]


def _match_key(key: str) -> tuple[str, str]:
    return f"MATCH#{_digest(key)}", "META"


def _among_key(key: str, artist_mbid: str) -> tuple[str, str]:
    return _match_key(key)[0], f"{ARTIST}{artist_mbid}"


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

    def save_by(self, artist_mbid: str, name: TrackName, match: Match | None, now: int) -> None:
        """Beside the match without this artist, which applies again if the user changes it."""
        pk, sk = _among_key(name.key, artist_mbid)
        item = {
            "pk": pk,
            "sk": sk,
            "type": AMONG,
            "artist_mbid": artist_mbid,
            "rules": MATCH_RULES,
        }
        self._table.put_item(Item=stored(item | _content(name, match, now)))


@dataclass(frozen=True, slots=True)
class Choice:
    """A decision of the user."""

    kind: ChoiceKind
    artist: str
    title: str
    """Of the track or of the album. Empty for an artist."""
    chosen: Match | Credit | FoundAlbum | None
    """None when the track is erased."""
    decided_at: int
    album_id: str = ""
    """Of the replaced album."""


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

    def save_artist(self, name: str, artist: Credit, now: int) -> None:
        """For every listen with this original name, past and future."""
        item = {"pk": CORRECTIONS, "sk": ARTIST + _digest(artist_key(name))}
        content = {"artist": name, "chosen": asdict(artist), "checked_at": now}
        self._table.put_item(Item=stored(item | content))

    def forget_artist(self, name: str) -> None:
        self._delete(ARTIST + _digest(artist_key(name)))

    def save_album(self, album_id: str, name: TrackName, album: FoundAlbum, now: int) -> None:
        """`name` is the one of the replaced album, and of its artists."""
        item = {"pk": CORRECTIONS, "sk": ALBUM + album_id}
        content = {"artist": name.artist, "title": name.title, "chosen": asdict(album)}
        self._table.put_item(Item=stored(item | content | {"checked_at": now}))

    def forget_album(self, album_id: str) -> None:
        self._delete(ALBUM + album_id)

    def choices(self) -> list[Choice]:
        """The latest first."""
        choices = map(_read_choice, _corrections(self._table))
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


def _read_choice(item: dict[str, Any]) -> Choice:
    def read(
        kind: ChoiceKind, chosen: Match | Credit | FoundAlbum | None, album_id: str = ""
    ) -> Choice:
        title = item.get("title", "")
        return Choice(kind, item["artist"], title, chosen, item["checked_at"], album_id)

    match item["sk"].partition("#"):
        case "ERASED", _, _:
            return read("erased", None)
        case "ARTIST", _, _:
            return read("artist", Credit(**item["chosen"]))
        case "ALBUM", _, album_id:
            return read("album", _read_album(item["chosen"]), album_id)
    return read("track", _read_match(item["match"]))


class AttachmentReader:
    """The choice of the user comes before what the sources found."""

    def __init__(self, table: Any) -> None:
        self._table = table

    def of(self, keys: Iterable[str]) -> Attachments:
        wanted, choices = list(keys), self.choices()
        found = get_many(self._table, map(_match_key, wanted))
        among = get_many(
            self._table,
            (_among_key(key, artist.mbid) for key in wanted if (artist := choices.artist_of(key))),
        )
        return Attachments(dict(map(_read, found)), dict(map(_read_among, among)), choices)

    def all(self) -> Attachments:
        found = {**self.unmatched(), **dict(map(_read, of_type(self._table, FOUND)))}
        choices = self.choices()
        # Most of the time, no artist was ever corrected.
        among = of_type(self._table, AMONG) if choices.artists else ()
        return Attachments(found, dict(map(_read_among, among)), choices)

    def choices(self) -> Choices:
        tracks: dict[str, Attachment] = {}
        artists: dict[str, Credit] = {}
        links: dict[str, FoundAlbum] = {}
        for choice in map(_read_choice, _corrections(self._table)):
            match choice.chosen:
                case Match():
                    key = TrackName(choice.artist, choice.title).key
                    tracks[key] = Attachment(choice.chosen, choice.decided_at, corrected=True)
                case Credit():
                    artists[artist_key(choice.artist)] = choice.chosen
                case FoundAlbum():
                    links[choice.album_id] = choice.chosen
        return Choices(tracks, artists, links)

    def unmatched(self) -> dict[str, Attachment]:
        """Not found by the sources. May have been corrected since."""
        return dict(map(_read, of_type(self._table, NOT_FOUND)))


def _read(item: dict[str, Any]) -> tuple[str, Attachment]:
    key = TrackName(item["artist"], item["title"]).key
    match = _read_match(item["match"]) if "match" in item else None
    return key, Attachment(
        match,
        item["checked_at"],
        # The first version did not write it.
        rules=item.get("rules", 1),
    )


def _read_among(item: dict[str, Any]) -> tuple[tuple[str, str], Attachment]:
    key, attachment = _read(item)
    return (key, item["artist_mbid"]), attachment


def _read_album(data: dict[str, Any]) -> FoundAlbum:
    artists = tuple(Credit(**credit) for credit in data["artists"])
    return FoundAlbum(Album(**data["album"]), artists)


def _read_match(data: dict[str, Any]) -> Match:
    return Match(**{**data, "artists": tuple(Credit(**credit) for credit in data["artists"])})
