from typing import Any

import pytest
from factories import FakeHttp, answer, recorded

from arcana_musica.connectors.wikipedia import Wikipedia
from arcana_musica.domain.catalog import Summary
from arcana_musica.domain.sync import SourceError


def summary(*responses: Any) -> tuple[Summary | None, list[str]]:
    http = FakeHttp(*responses)
    found = Wikipedia("Test/1", http, lambda _: None).summary("Q191352")  # type: ignore[arg-type]
    return found, [request["url"] for request in http.requests]


def sites(**titles: str) -> Any:
    links = {site: {"site": site, "title": title} for site, title in titles.items()}
    return answer({"entities": {"Q1": {"sitelinks": links}}})


ENGLISH = {
    "type": "standard",
    "extract": "An invented band.",
    "content_urls": {"desktop": {"page": "https://en.wikipedia.org/wiki/Band"}},
}


def test_prefers_french() -> None:
    found, urls = summary(recorded("wikidata"), recorded("wikipedia_fr"))

    assert found is not None
    assert found.language == "fr"
    assert found.text.startswith("Portishead est un groupe")
    assert found.url == "https://fr.wikipedia.org/wiki/Portishead_(groupe)"
    assert urls[1].endswith("/page/summary/Portishead_%28groupe%29")


def test_falls_back_to_english() -> None:
    english = Summary("An invented band.", "https://en.wikipedia.org/wiki/Band", "en")

    assert summary(sites(enwiki="Band"), answer(ENGLISH))[0] == english
    deleted = answer({}, status=404)
    assert summary(sites(frwiki="A", enwiki="Band"), deleted, answer(ENGLISH))[0] == english
    homonyms = answer(ENGLISH | {"type": "disambiguation"})
    assert summary(sites(frwiki="A", enwiki="Band"), homonyms, answer(ENGLISH))[0] == english


def test_no_article_gives_nothing() -> None:
    assert summary(sites()) == (None, ["https://www.wikidata.org/w/api.php"])
    assert summary(answer({"entities": {"Q1": {"id": "Q1", "missing": ""}}}))[0] is None


def test_a_failure_is_not_an_absence() -> None:
    with pytest.raises(SourceError):
        summary(sites(frwiki="A"), *[answer({}, status=503) for _ in range(4)])
