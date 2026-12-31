"""Short presentation of an artist, in French if possible."""

import time
from collections.abc import Callable
from urllib.parse import quote

import urllib3

from arcana_musica.connectors.json_http import JsonHttp
from arcana_musica.domain.catalog import Summary
from arcana_musica.domain.sync import SourceError

WIKIDATA = "https://www.wikidata.org/w/api.php"
LANGUAGES = ("fr", "en")


class Wikipedia:
    def __init__(
        self,
        user_agent: str,
        http: urllib3.PoolManager | None = None,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self._client = JsonHttp("Wikipedia", {"User-Agent": user_agent}, http=http, sleep=sleep)

    def summary(self, wikidata_id: str) -> Summary | None:
        titles = self._titles(wikidata_id)
        for language in LANGUAGES:
            if (title := titles.get(language)) and (found := self._read(language, title)):
                return found
        return None

    def _titles(self, wikidata_id: str) -> dict[str, str]:
        data = self._client.get(
            WIKIDATA,
            {
                "action": "wbgetentities",
                "ids": wikidata_id,
                "props": "sitelinks",
                "sitefilter": "|".join(f"{language}wiki" for language in LANGUAGES),
                "format": "json",
            },
        )
        # A merged item is given under its new identifier.
        links = {
            site: link["title"]
            for entity in data.get("entities", {}).values()
            for site, link in entity.get("sitelinks", {}).items()
        }
        return {name: links[f"{name}wiki"] for name in LANGUAGES if f"{name}wiki" in links}

    def _read(self, language: str, title: str) -> Summary | None:
        path = quote(title.replace(" ", "_"), safe="")
        try:
            page = self._client.get(
                f"https://{language}.wikipedia.org/api/rest_v1/page/summary/{path}"
            )
            if page["type"] != "standard" or not page["extract"]:
                return None
            return Summary(page["extract"], page["content_urls"]["desktop"]["page"], language)
        except SourceError as error:
            if error.reason == "not_found":
                return None
            raise
        except (KeyError, TypeError) as error:
            raise SourceError("unexpected_response") from error
