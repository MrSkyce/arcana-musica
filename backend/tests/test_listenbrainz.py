import json
from typing import Any

import pytest
import urllib3

from arcana_musica.connectors.listenbrainz import ListenBrainzSource
from arcana_musica.domain.listens import Listen
from arcana_musica.domain.sync import SourceError

# Shape of a real response, invented content.
MAPPED = {
    "inserted_at": 1750000010,
    "listened_at": 1750000000,
    "recording_msid": "msid-1",
    "user_name": "someone",
    "track_metadata": {
        "artist_name": "Les Phares Imaginaires",
        "track_name": "Marée basse",
        "release_name": "Grandes marées",
        "additional_info": {"submission_client": "Some Scrobbler"},
        "mbid_mapping": {
            "recording_mbid": "rec-1",
            "release_group_mbid": "group-1",
            "release_mbid": "release-1",
            "artist_mbids": ["artist-1", "artist-2"],
        },
    },
}
UNMAPPED = {
    "listened_at": 1749999000,
    "recording_msid": "msid-2",
    "track_metadata": {"artist_name": "Inconnu", "track_name": "Démo", "release_name": ""},
}


class FakeHttp:
    def __init__(self, *responses: Any) -> None:
        self.responses = list(responses)
        self.requests: list[dict[str, Any]] = []

    def request(self, method: str, url: str, **options: Any) -> Any:
        self.requests.append({"method": method, "url": url, **options})
        response = self.responses.pop(0)
        if isinstance(response, Exception):
            raise response
        return response


def reply(listens: list[Any] | None = None, status: int = 200, **headers: str) -> Any:
    body = json.dumps({"payload": {"count": len(listens or []), "listens": listens or []}})
    names = {name.replace("_", "-"): value for name, value in headers.items()}
    return urllib3.HTTPResponse(body.encode(), headers=names, status=status)


def read(*responses: Any) -> tuple[list[Listen], FakeHttp, list[float]]:
    http, waits = FakeHttp(*responses), list[float]()
    source = ListenBrainzSource("someone", "secret", "Test/1", http, waits.append)  # type: ignore[arg-type]
    return source.before(1750000001), http, waits


def test_reads_listens_with_and_without_identifiers() -> None:
    listens, http, _ = read(reply([MAPPED, UNMAPPED]))

    assert listens == [
        Listen(
            listened_at=1750000000,
            artist="Les Phares Imaginaires",
            title="Marée basse",
            album="Grandes marées",
            source="listenbrainz",
            source_id="msid-1",
            recording_mbid="rec-1",
            release_group_mbid="group-1",
            artist_mbids=("artist-1", "artist-2"),
        ),
        Listen(
            listened_at=1749999000,
            artist="Inconnu",
            title="Démo",
            source="listenbrainz",
            source_id="msid-2",
        ),
    ]
    [request] = http.requests
    assert request["url"] == "https://api.listenbrainz.org/1/user/someone/listens"
    assert request["fields"] == {"max_ts": "1750000001", "count": "1000"}
    assert request["headers"] == {"Authorization": "Token secret", "User-Agent": "Test/1"}


def test_waits_as_told_when_the_limit_is_reached() -> None:
    listens, _, waits = read(reply(status=429, X_RateLimit_Reset_In="7"), reply([MAPPED]))

    assert len(listens) == 1
    assert waits == [7]


def test_waits_before_exceeding_the_limit() -> None:
    _, _, waits = read(reply([MAPPED], X_RateLimit_Remaining="0", X_RateLimit_Reset_In="3"))

    assert waits == [3]


def test_retries_after_a_temporary_failure() -> None:
    timeout = urllib3.exceptions.TimeoutError()

    listens, _, waits = read(timeout, reply(status=503), reply([MAPPED]))

    assert len(listens) == 1
    assert waits == [1, 2]


@pytest.mark.parametrize(
    ("responses", "reason"),
    [
        ([reply(status=503)] * 4, "unavailable"),
        ([reply(status=429)] * 4, "rate_limited"),
        ([reply(status=401)], "unauthorized"),
        ([reply(status=404)], "unexpected_response"),
        ([urllib3.HTTPResponse(b"<html>", status=200)], "unexpected_response"),
        ([urllib3.HTTPResponse(b"{}", status=200)], "unexpected_response"),
    ],
)
def test_gives_a_reason_when_it_gives_up(responses: list[Any], reason: str) -> None:
    with pytest.raises(SourceError) as error:
        read(*responses)

    assert error.value.reason == reason
