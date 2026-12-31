"""Listens recorded by ListenBrainz, and its search for the matching tracks."""

import logging
import time
from collections.abc import Callable, Sequence
from itertools import batched
from typing import Any

import urllib3

from arcana_musica.connectors.json_http import JsonHttp
from arcana_musica.domain.catalog import Credit, Match, album_kind
from arcana_musica.domain.discovery import Release
from arcana_musica.domain.listens import Listen
from arcana_musica.domain.sync import SourceError

API = "https://api.listenbrainz.org/1"
PAGE_SIZE = 1000
LOOKUP_SIZE = 50
# Before and after today. The whole world on 90 days would weigh 17 MB.
RELEASE_DAYS = 14
MAX_SIMILAR = 50

logger = logging.getLogger(__name__)


def _client(
    token: str,
    user_agent: str,
    http: urllib3.PoolManager | None,
    sleep: Callable[[float], None],
    before_request: Callable[[], None] = lambda: None,
) -> JsonHttp:
    return JsonHttp(
        "ListenBrainz",
        {"Authorization": f"Token {token}", "User-Agent": user_agent},
        http=http,
        sleep=sleep,
        before_request=before_request,
    )


class ListenBrainzSource:
    name = "listenbrainz"

    def __init__(
        self,
        user: str,
        token: str,
        user_agent: str,
        http: urllib3.PoolManager | None = None,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self._url = f"{API}/user/{user}/listens"
        self._client = _client(token, user_agent, http, sleep)

    def before(self, timestamp: int) -> list[Listen]:
        fields = {"max_ts": str(timestamp), "count": str(PAGE_SIZE)}
        payload = self._client.get(self._url, fields)
        try:
            return [self._parse(item) for item in payload["payload"]["listens"]]
        except (KeyError, TypeError, ValueError) as error:
            # Never log the content: listens are personal data.
            logger.warning("ListenBrainz: unreadable listens (%s)", type(error).__name__)
            raise SourceError("unexpected_response") from error

    def _parse(self, item: dict[str, Any]) -> Listen:
        track = item["track_metadata"]
        mapping = track.get("mbid_mapping") or {}
        return Listen(
            listened_at=int(item["listened_at"]),
            artist=track["artist_name"],
            title=track["track_name"],
            album=track.get("release_name") or None,
            source=self.name,
            source_id=item["recording_msid"],
            recording_mbid=mapping.get("recording_mbid"),
            release_group_mbid=mapping.get("release_group_mbid"),
            artist_mbids=tuple(mapping.get("artist_mbids") or ()),
        )


class ListenBrainzMatcher:
    """Finds many tracks at once."""

    def __init__(
        self,
        token: str,
        user_agent: str,
        before_request: Callable[[], None] = lambda: None,
        http: urllib3.PoolManager | None = None,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self._client = _client(token, user_agent, http, sleep, before_request)

    def match(self, tracks: Sequence[tuple[str, str]]) -> list[Match | None]:
        """One answer for each pair of artist and title, in the same order."""
        found: list[str | None] = []
        for batch in batched(tracks, LOOKUP_SIZE, strict=False):
            found += self._lookup(batch)
        return self.describe(found)

    def describe(self, recordings: Sequence[str | None]) -> list[Match | None]:
        details: dict[str, Any] = {}
        known = sorted({mbid for mbid in recordings if mbid})
        for batch in batched(known, LOOKUP_SIZE, strict=False):
            body = {"recording_mbids": batch, "inc": "artist release"}
            details |= self._client.post(f"{API}/metadata/recording/", body)
        try:
            return [
                _match(mbid, details[mbid]) if mbid and mbid in details else None
                for mbid in recordings
            ]
        except (KeyError, TypeError) as error:
            raise SourceError("unexpected_response") from error

    def _lookup(self, tracks: Sequence[tuple[str, str]]) -> list[str | None]:
        body = [{"artist_name": artist, "recording_name": title} for artist, title in tracks]
        answers = self._client.post(f"{API}/metadata/lookup/", {"recordings": body})
        found: list[str | None] = [None] * len(tracks)
        try:
            for answer in answers:
                found[answer["index"]] = answer.get("recording_mbid")
        except (KeyError, TypeError, IndexError) as error:
            raise SourceError("unexpected_response") from error
        return found


class ListenBrainzDiscovery:
    """Close bands, and the releases of everybody."""

    def __init__(
        self,
        token: str,
        user_agent: str,
        before_request: Callable[[], None] = lambda: None,
        http: urllib3.PoolManager | None = None,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self._client = _client(token, user_agent, http, sleep, before_request)

    def similar(self, mbid: str) -> list[Credit]:
        """Drawn at random by the source among the closest bands, without any score."""
        fields = {
            "mode": "easy",
            "max_similar_artists": str(MAX_SIMILAR),
            "max_recordings_per_artist": "1",
            "pop_begin": "0",
            "pop_end": "100",
        }
        found = self._client.get(f"{API}/lb-radio/artist/{mbid}", fields)
        try:
            return [
                Credit(artist, recordings[0]["similar_artist_name"])
                for artist, recordings in found.items()
                if recordings and artist != mbid
            ]
        except (AttributeError, KeyError, TypeError) as error:
            raise SourceError("unexpected_response") from error

    def releases(self, now: int) -> list[Release]:
        fields = {"days": str(RELEASE_DAYS), "past": "true", "future": "true"}
        payload = self._client.get(f"{API}/explore/fresh-releases/", fields)
        try:
            return [
                Release(
                    id=item["release_group_mbid"],
                    title=item["release_name"],
                    kind=album_kind(
                        item["release_group_primary_type"],
                        [item.get("release_group_secondary_type")],
                    ),
                    date=item["release_date"],
                    artists=tuple(item["artist_mbids"]),
                    seen_at=now,
                )
                for item in payload["payload"]["releases"]
                if item.get("release_group_primary_type") in ("Album", "EP")
            ]
        except (AttributeError, KeyError, TypeError) as error:
            raise SourceError("unexpected_response") from error


def _match(mbid: str, details: dict[str, Any]) -> Match:
    release = details.get("release") or {}
    return Match(
        recording_mbid=mbid,
        title=details["recording"]["name"],
        artists=tuple(
            Credit(artist["artist_mbid"], artist["name"]) for artist in details["artist"]["artists"]
        ),
        release_group_mbid=release.get("release_group_mbid"),
        album=release.get("name"),
    )
