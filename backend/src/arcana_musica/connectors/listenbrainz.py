"""Listens recorded by ListenBrainz."""

import json
import logging
import time
from collections.abc import Callable
from typing import Any

import urllib3

from arcana_musica.domain.listens import Listen
from arcana_musica.domain.sync import SourceError

API = "https://api.listenbrainz.org/1"
logger = logging.getLogger(__name__)

PAGE_SIZE = 1000
ATTEMPTS = 4
MAX_WAIT_SECONDS = 60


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
        self._headers = {"Authorization": f"Token {token}", "User-Agent": user_agent}
        self._http = http or urllib3.PoolManager(timeout=30, retries=False)
        self._sleep = sleep

    def before(self, timestamp: int) -> list[Listen]:
        payload = self._get({"max_ts": str(timestamp), "count": str(PAGE_SIZE)})
        try:
            return [self._parse(item) for item in payload["payload"]["listens"]]
        except (KeyError, TypeError, ValueError) as error:
            # Never log the content: listens are personal data.
            logger.warning("ListenBrainz: unreadable listens (%s)", type(error).__name__)
            raise SourceError("unexpected_response") from error

    def _get(self, fields: dict[str, str]) -> dict[str, Any]:
        reason = "unavailable"
        for attempt in range(ATTEMPTS):
            try:
                response = self._http.request(
                    "GET", self._url, fields=fields, headers=self._headers
                )
            except urllib3.exceptions.HTTPError as error:
                logger.warning("ListenBrainz: no response (%s)", type(error).__name__)
                reason, wait = "unavailable", 2.0**attempt
            else:
                if response.status == 200:
                    self._pause_if_exhausted(response)
                    return self._decode(response.data)
                logger.warning("ListenBrainz: status %s", response.status)
                if response.status == 401:
                    raise SourceError("unauthorized")
                if response.status == 429:
                    reason, wait = "rate_limited", self._reset_in(response)
                elif response.status >= 500:
                    reason, wait = "unavailable", 2.0**attempt
                else:
                    raise SourceError("unexpected_response")
            if attempt < ATTEMPTS - 1:
                self._sleep(wait)
        raise SourceError(reason)

    @staticmethod
    def _decode(data: bytes) -> dict[str, Any]:
        try:
            decoded = json.loads(data)
        except ValueError as error:
            logger.warning("ListenBrainz: not JSON (%s bytes)", len(data))
            raise SourceError("unexpected_response") from error
        if not isinstance(decoded, dict):
            raise SourceError("unexpected_response")
        return decoded

    def _pause_if_exhausted(self, response: urllib3.BaseHTTPResponse) -> None:
        if response.headers.get("X-RateLimit-Remaining") == "0":
            self._sleep(self._reset_in(response))

    @staticmethod
    def _reset_in(response: urllib3.BaseHTTPResponse) -> float:
        value = response.headers.get("X-RateLimit-Reset-In", "")
        return min(float(value), MAX_WAIT_SECONDS) if value.isdigit() else 10.0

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
