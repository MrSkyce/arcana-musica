"""Bands, albums, tracks and members from MusicBrainz."""

import time
from collections.abc import Callable, Iterable
from typing import Any

import urllib3

from arcana_musica.connectors.json_http import JsonHttp
from arcana_musica.domain.catalog import (
    Album,
    AlbumKind,
    Artist,
    Credit,
    FoundAlbum,
    FoundArtist,
    Match,
    Period,
    Relation,
    RelationKind,
    Track,
    album_kind,
    core_title,
)
from arcana_musica.domain.listens import track_key
from arcana_musica.domain.sync import SourceError

API = "https://musicbrainz.org/ws/2"
PAGE_SIZE = 100
SEARCH_SIZE = 25
# The service often answers that it is busy, whoever is calling.
ATTEMPTS = 15
MAX_GENRES = 5

# Touring and guest musicians are left out: they would link nearly every band.
RELATIONS: dict[str, RelationKind] = {
    "member of band": "member",
    "is person": "alias",
    "subgroup": "subgroup",
}


class MusicBrainz:
    def __init__(
        self,
        user_agent: str,
        before_request: Callable[[], None],
        http: urllib3.PoolManager | None = None,
        sleep: Callable[[float], None] = time.sleep,
        attempts: int = ATTEMPTS,
    ) -> None:
        self._client = JsonHttp(
            "MusicBrainz",
            {"User-Agent": user_agent, "Accept": "application/json"},
            attempts=attempts,
            before_request=before_request,
            http=http,
            sleep=sleep,
        )

    def artist(self, mbid: str) -> Artist:
        data = self._get(f"artist/{mbid}", inc="artist-rels+url-rels+genres")
        return _read(_artist, data)

    def albums(self, artist_mbid: str) -> list[Album]:
        found: list[Album] = []
        total = 1
        while len(found) < total:
            data = self._get(
                "release-group",
                artist=artist_mbid,
                # Leaves bootlegs out, as the website does.
                **{"release-group-status": "website-default"},
                limit=str(PAGE_SIZE),
                offset=str(len(found)),
            )
            page = _read(lambda page: [_album(item) for item in page["release-groups"]], data)
            if not page:
                break
            found += page
            total = data["release-group-count"]
        return found

    def album(self, mbid: str) -> FoundAlbum:
        return _read(_found_album, self._get(f"release-group/{mbid}", inc="artist-credits"))

    def tracks(self, album_mbid: str) -> list[Track]:
        """The tracks of the first official edition."""
        data = self._get(
            "release",
            **{"release-group": album_mbid},
            status="official",
            inc="recordings+media",
            limit=str(PAGE_SIZE),
        )
        return _read(_first_edition, data)

    def match(self, artist: str, title: str) -> Match | None:
        """The track with this very artist and title, on its studio album if possible."""
        return self._find(title, f'artist:"{_quote(artist)}"', lambda found: _is_by(found, artist))

    def match_by(self, artist_mbid: str, title: str) -> Match | None:
        """The same, for an artist whose name does not matter."""
        return self._find(
            title,
            f"arid:{artist_mbid}",
            lambda found: any(credit.mbid == artist_mbid for credit in _credits(found)),
        )

    def _find(
        self, title: str, artist: str, is_by: Callable[[dict[str, Any]], bool]
    ) -> Match | None:
        core = core_title(title)
        query = f'recording:"{_quote(core)}" AND {artist}'
        # Bootlegs hide the official recordings of well-known tracks.
        recordings = self._same(f"{query} AND status:official", core, is_by)
        recordings = recordings or self._same(query, core, is_by)
        if not recordings:
            return None
        exact = track_key("", title)
        best = min(
            recordings,
            key=lambda item: (track_key("", item["title"]) != exact, _rank(_best_release(item))),
        )
        return _match(best)

    def recording(self, mbid: str) -> Match:
        data = self._get(f"recording/{mbid}", inc="artist-credits+releases+release-groups")
        return _read(_match, data)

    def suggest(self, artist: str, title: str) -> list[Match]:
        """Tracks that look alike, for the user to choose from."""
        words = [f"artist:({_escape(artist)})", f"recording:({_escape(title)})"]
        recordings = self._search(" AND ".join(words))
        # Equally close: the original album before the compilations.
        recordings.sort(key=lambda item: (-item.get("score", 0), _rank(_best_release(item))))
        return [_match(recording) for recording in recordings]

    def find_artists(self, words: str) -> list[FoundArtist]:
        data = self._get("artist", query=" AND ".join(_words(words)), limit=str(SEARCH_SIZE))
        return _read(lambda page: [_found_artist(item) for item in page["artists"]], data)

    def find_albums(self, words: str) -> list[FoundAlbum]:
        """Each word may come from the title or from the artist."""
        query = " AND ".join(f"(releasegroup:{word} OR artist:{word})" for word in _words(words))
        data = self._get("release-group", query=query, limit=str(SEARCH_SIZE))
        groups = _read(lambda page: list(page["release-groups"]), data)
        # Studio albums first, then the closest names.
        groups.sort(key=lambda group: (KIND_RANKS[_kind(group)], -group.get("score", 0)))
        return _read(lambda items: [_found_album(item) for item in items], groups)

    def _same(
        self, query: str, core: str, is_by: Callable[[dict[str, Any]], bool]
    ) -> list[dict[str, Any]]:
        return [
            recording
            for recording in self._search(query)
            if is_by(recording)
            and track_key("", core_title(recording["title"])) == track_key("", core)
        ]

    def _search(self, query: str) -> list[dict[str, Any]]:
        data = self._get("recording", query=query, limit=str(SEARCH_SIZE))
        return _read(lambda page: list(page["recordings"]), data)

    def _get(self, path: str, **fields: str) -> Any:
        return self._client.get(f"{API}/{path}", {**fields, "fmt": "json"})


def _read[T](parse: Callable[[Any], T], data: Any) -> T:
    try:
        return parse(data)
    except (KeyError, TypeError, ValueError) as error:
        raise SourceError("unexpected_response") from error


def _quote(text: str) -> str:
    return text.replace("\\", "\\\\").replace('"', '\\"')


def _words(text: str) -> list[str]:
    """Quoted, because a name may be made of symbols only."""
    return [f'"{_quote(word)}"' for word in text.split()]


def _escape(text: str) -> str:
    """Words only: operators such as "AND" or "~" would change the meaning of the search."""
    return " ".join(track_key("", text).removeprefix("|").split())


def _artist(data: dict[str, Any]) -> Artist:
    genres = sorted(data.get("genres", []), key=lambda genre: (-genre["count"], genre["name"]))
    wikidata = [
        relation["url"]["resource"].rsplit("/", 1)[-1]
        for relation in data.get("relations", [])
        if relation["type"] == "wikidata"
    ]
    return Artist(
        mbid=data["id"],
        name=data["name"],
        solo=data.get("type") == "Person",
        country=data.get("country"),
        genres=tuple(genre["name"] for genre in genres[:MAX_GENRES]),
        relations=_relations(data.get("relations", [])),
        wikidata_id=wikidata[0] if wikidata else None,
    )


def _found_artist(data: dict[str, Any]) -> FoundArtist:
    return FoundArtist(
        data["id"], data["name"], data.get("country"), data.get("disambiguation") or None
    )


def _found_album(data: dict[str, Any]) -> FoundAlbum:
    return FoundAlbum(_album(data), _credits(data))


def _credits(data: dict[str, Any]) -> tuple[Credit, ...]:
    return tuple(
        Credit(credit["artist"]["id"], credit["artist"]["name"]) for credit in data["artist-credit"]
    )


def _relations(items: Iterable[dict[str, Any]]) -> tuple[Relation, ...]:
    """The source gives a line for each period: they are gathered by artist."""
    grouped: dict[tuple[RelationKind, str, bool], list[dict[str, Any]]] = {}
    for item in items:
        if item["target-type"] == "artist" and (kind := RELATIONS.get(item["type"])):
            key = (kind, item["artist"]["id"], item["direction"] == "forward")
            grouped.setdefault(key, []).append(item)
    return tuple(
        Relation(
            kind=kind,
            mbid=mbid,
            name=lines[0]["artist"]["name"],
            solo=lines[0]["artist"].get("type") == "Person",
            outgoing=outgoing,
            roles=tuple(dict.fromkeys(role for line in lines for role in line["attributes"])),
            periods=tuple(
                sorted(
                    {
                        Period(line["begin"], line["end"], bool(line["ended"]))
                        for line in lines
                        if line["begin"] or line["end"] or line["ended"]
                    },
                    key=lambda period: period.begin or "",
                )
            ),
        )
        for (kind, mbid, outgoing), lines in grouped.items()
    )


def _kind(group: dict[str, Any]) -> AlbumKind:
    return album_kind(group.get("primary-type"), group.get("secondary-types") or [])


def _album(group: dict[str, Any]) -> Album:
    return Album(group["id"], group["title"], _kind(group), group.get("first-release-date") or None)


def _first_edition(data: dict[str, Any]) -> list[Track]:
    editions = [release for release in data["releases"] if release.get("media")]
    if not editions:
        return []
    # An unknown date comes last.
    first = min(editions, key=lambda release: release.get("date") or "9999")
    return [
        Track(
            mbid=track["recording"]["id"],
            title=track["title"],
            disc=disc,
            position=track["position"],
            milliseconds=track.get("length"),
        )
        for disc, medium in enumerate(first["media"], start=1)
        for track in medium.get("tracks", [])
    ]


def _is_by(recording: dict[str, Any], artist: str) -> bool:
    credits = recording["artist-credit"]
    names = ["".join(credit["name"] + credit.get("joinphrase", "") for credit in credits)]
    for credit in credits:
        names += [credit["name"], credit["artist"]["name"]]
        names += [alias["name"] for alias in credit["artist"].get("aliases", [])]
    return track_key(artist, "") in {track_key(name, "") for name in names}


KIND_RANKS = {"album": 0, "ep": 1, "single": 2, "other": 3, "compilation": 4, "live": 5}


def _rank(release: dict[str, Any] | None) -> tuple[bool, int, str]:
    if release is None:
        return (True, len(KIND_RANKS), "")
    kind = KIND_RANKS[_kind(release["release-group"])]
    return (release.get("status") != "Official", kind, release.get("date") or "9999")


def _best_release(recording: dict[str, Any]) -> dict[str, Any] | None:
    releases = [item for item in recording.get("releases", []) if item.get("release-group")]
    return min(releases, key=_rank, default=None)


def _match(recording: dict[str, Any]) -> Match:
    release = _best_release(recording)
    return Match(
        recording_mbid=recording["id"],
        title=recording["title"],
        artists=_credits(recording),
        release_group_mbid=release["release-group"]["id"] if release else None,
        album=(release["release-group"].get("title") or release["title"]) if release else None,
    )
