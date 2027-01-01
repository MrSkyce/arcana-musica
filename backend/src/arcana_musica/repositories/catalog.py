"""What the external sources say about artists and albums. Holds nothing typed by the user."""

from collections.abc import Iterable, Mapping, Sequence
from dataclasses import asdict, dataclass
from typing import Any

from arcana_musica.domain.catalog import Album, Artist, Period, Relation, Summary, Track
from arcana_musica.domain.enrichment import KnownArtist, members_of
from arcana_musica.repositories.items import get_many, of_type, plain, stored

ARTIST = "ARTIST"
META, ALBUMS, TRACKS = "META", "ALBUMS", "TRACKS"


@dataclass(frozen=True, slots=True)
class ArtistRecord:
    updated_at: int
    complete: bool
    artist: Artist | None = None
    """None when the source does not know this identifier."""
    summary: Summary | None = None
    merged_into: str | None = None


@dataclass(frozen=True, slots=True)
class Outline:
    """The little that the whole library needs to know about the artists."""

    genres: Mapping[str, tuple[str, ...]]
    merged: Mapping[str, str]
    """New identifiers, by former one."""
    people: frozenset[str] = frozenset()
    """The artists that are a person, not a band."""


class CatalogRepository:
    def __init__(self, table: Any) -> None:
        self._table = table

    def known(self, mbids: Iterable[str]) -> Mapping[str, KnownArtist]:
        return _known(self.artists(mbids))

    def all_known(self) -> Mapping[str, KnownArtist]:
        return _known(self.everything())

    def everything(self) -> dict[str, ArtistRecord]:
        return dict(map(_read_artist, of_type(self._table, ARTIST)))

    def artists(self, mbids: Iterable[str]) -> dict[str, ArtistRecord]:
        keys = ((f"{ARTIST}#{mbid}", META) for mbid in mbids)
        return dict(map(_read_artist, get_many(self._table, keys)))

    def name_in_relations(self, mbid: str) -> str | None:
        """The name of an artist that was never read, as the artists linked to it give it."""
        return next(
            (
                relation["name"]
                for item in of_type(self._table, ARTIST, "artist.relations")
                for relation in item.get("artist", {}).get("relations", [])
                if relation["mbid"] == mbid
            ),
            None,
        )

    def outline(self) -> Outline:
        genres: dict[str, tuple[str, ...]] = {}
        merged: dict[str, str] = {}
        people: set[str] = set()
        fields = ("pk", "merged_into", "artist.genres", "artist.solo")
        for item in of_type(self._table, ARTIST, *fields):
            mbid = item["pk"].removeprefix(f"{ARTIST}#")
            artist = item.get("artist") or {}
            if "merged_into" in item:
                merged[mbid] = item["merged_into"]
            elif found := artist.get("genres"):
                genres[mbid] = tuple(found)
            if artist.get("solo"):
                people.add(mbid)
        return Outline(genres, merged, frozenset(people))

    def albums(self, artist_mbid: str) -> list[Album]:
        return self.discographies([artist_mbid]).get(artist_mbid, [])

    def discographies(self, artist_mbids: Iterable[str]) -> dict[str, list[Album]]:
        keys = ((f"{ARTIST}#{mbid}", ALBUMS) for mbid in artist_mbids)
        return {
            item["pk"].removeprefix(f"{ARTIST}#"): [Album(**album) for album in item["albums"]]
            for item in get_many(self._table, keys)
        }

    def tracks(self, album_mbid: str) -> tuple[list[Track], int] | None:
        """With the time of their last update."""
        item = self._get(f"ALBUM#{album_mbid}", TRACKS)
        return ([Track(**track) for track in item["tracks"]], item["updated_at"]) if item else None

    def tracks_of(self, album_mbids: Iterable[str]) -> dict[str, list[Track]]:
        """Without the albums whose tracks were never read."""
        return {
            item["pk"].removeprefix("ALBUM#"): [Track(**track) for track in item["tracks"]]
            for item in get_many(self._table, ((f"ALBUM#{mbid}", TRACKS) for mbid in album_mbids))
        }

    def save_artist(
        self, artist: Artist, albums: Sequence[Album], summary: Summary | None, now: int
    ) -> None:
        # The albums first: the artist is not up to date without them.
        self._put(f"{ARTIST}#{artist.mbid}", ALBUMS, albums=[asdict(album) for album in albums])
        self._put_artist(
            artist.mbid,
            updated_at=now,
            complete=True,
            artist=asdict(artist),
            summary=asdict(summary) if summary else None,
        )

    def save_member(self, artist: Artist, now: int) -> None:
        self._put_artist(artist.mbid, updated_at=now, complete=False, artist=asdict(artist))

    def save_missing(self, mbid: str, now: int) -> None:
        self._put_artist(mbid, updated_at=now, complete=True)

    def save_merge(self, old: str, new: str, now: int) -> None:
        self._put_artist(old, updated_at=now, complete=True, merged_into=new)

    def save_tracks(self, album_mbid: str, tracks: Sequence[Track], now: int) -> None:
        items = [asdict(track) for track in tracks]
        self._put(f"ALBUM#{album_mbid}", TRACKS, tracks=items, updated_at=now)

    def _put_artist(self, mbid: str, **values: Any) -> None:
        self._put(f"{ARTIST}#{mbid}", META, type=ARTIST, **values)

    def _put(self, pk: str, sk: str, **values: Any) -> None:
        self._table.put_item(Item=stored({"pk": pk, "sk": sk, **values}))

    def _get(self, pk: str, sk: str) -> dict[str, Any] | None:
        item: dict[str, Any] | None = self._table.get_item(Key={"pk": pk, "sk": sk}).get("Item")
        return plain(item) if item else None


def outline_of(records: Mapping[str, ArtistRecord]) -> Outline:
    """The same as `CatalogRepository.outline`, from what was already read."""
    return Outline(
        {mbid: record.artist.genres for mbid, record in records.items() if record.artist},
        {mbid: record.merged_into for mbid, record in records.items() if record.merged_into},
        frozenset(mbid for mbid, record in records.items() if record.artist and record.artist.solo),
    )


def _known(records: Mapping[str, ArtistRecord]) -> dict[str, KnownArtist]:
    return {
        mbid: KnownArtist(
            record.updated_at, record.complete, members_of(record.artist) if record.artist else ()
        )
        for mbid, record in records.items()
    }


def _read_artist(item: dict[str, Any]) -> tuple[str, ArtistRecord]:
    record = ArtistRecord(
        updated_at=item["updated_at"],
        complete=item["complete"],
        artist=_artist(item["artist"]) if "artist" in item else None,
        summary=Summary(**item["summary"]) if "summary" in item else None,
        merged_into=item.get("merged_into"),
    )
    return item["pk"].removeprefix(f"{ARTIST}#"), record


def _artist(data: dict[str, Any]) -> Artist:
    relations = tuple(
        Relation(
            **{
                **relation,
                "roles": tuple(relation["roles"]),
                "periods": tuple(
                    Period(period.get("begin"), period.get("end"), period["ended"])
                    for period in relation["periods"]
                ),
            }
        )
        for relation in data["relations"]
    )
    return Artist(**{**data, "genres": tuple(data["genres"]), "relations": relations})
