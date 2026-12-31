from typing import Any

from factories import FakeHttp, answer, recorded

from arcana_musica.connectors.listenbrainz import LOOKUP_SIZE, ListenBrainzMatcher
from arcana_musica.domain.catalog import Credit, Match


def matcher(*responses: Any) -> tuple[ListenBrainzMatcher, FakeHttp]:
    http = FakeHttp(*responses)
    return ListenBrainzMatcher("secret", "Test/1", http=http), http  # type: ignore[arg-type]


def test_gives_the_artists_and_album_of_known_tracks() -> None:
    api, _ = matcher(recorded("listenbrainz_lookup"), recorded("listenbrainz_recording"))

    assert api.match([("Portishead", "Glory Box"), ("Zzqx Inventé", "Rien du tout zzqx")]) == [
        Match(
            recording_mbid="145f5c43-0ac2-4886-8b09-63d0e92ded5d",
            title="Glory Box",
            artists=(Credit("8f6bd1e4-fbe1-4f50-aa9b-94c450ec0f11", "Portishead"),),
            release_group_mbid="48140466-cff6-3222-bd55-63c27e43190d",
            album="Dummy",
        ),
        None,
    ]


def test_asks_by_batches_and_keeps_the_order() -> None:
    count = LOOKUP_SIZE + 1
    names = [f"r{i}" for i in range(count)]

    def lookup(part: list[str]) -> Any:
        # The answers may come in any order: only the index counts.
        items = [{"index": i, "recording_mbid": name} for i, name in enumerate(part)]
        return answer(items[::-1])

    def details(part: list[str]) -> Any:
        return answer({n: {"recording": {"name": n}, "artist": {"artists": []}} for n in part})

    ordered = sorted(names)
    api, http = matcher(
        lookup(names[:LOOKUP_SIZE]),
        lookup(names[LOOKUP_SIZE:]),
        details(ordered[:LOOKUP_SIZE]),
        details(ordered[LOOKUP_SIZE:]),
    )

    matches = api.match([("Artiste", name) for name in names])

    assert [match and match.recording_mbid for match in matches] == names
    assert [request["method"] for request in http.requests] == ["POST"] * 4


def test_nothing_found_asks_for_no_detail() -> None:
    api, http = matcher(answer([{"index": 0}]))

    assert api.match([("Artiste", "Titre")]) == [None]
    assert len(http.requests) == 1
