"""Bands to discover and new releases."""

import logging
from collections.abc import Iterable
from typing import Any

from arcana_musica.connectors.listenbrainz import ListenBrainzDiscovery
from arcana_musica.domain.discovery import (
    INTERVAL_SECONDS,
    Release,
    day_of,
    explore,
    is_current,
    propose,
    rank_seeds,
)
from arcana_musica.domain.library import Item, Library
from arcana_musica.handlers import library
from arcana_musica.handlers.http import (
    Event,
    InvalidRequest,
    Response,
    Services,
    answer,
    read_body,
    read_mbid,
    text,
)
from arcana_musica.repositories.catalog import CatalogRepository, outline_of
from arcana_musica.repositories.discovery import DiscoveryRepository
from arcana_musica.repositories.library import LibraryRepository
from arcana_musica.repositories.listens import ListenRepository
from arcana_musica.repositories.matches import AttachmentReader

# In a discography, "other" and "single" hold more than albums and EPs.
KINDS = frozenset({"album", "ep", "live", "compilation"})

logger = logging.getLogger(__name__)


def update(table: Any, source: ListenBrainzDiscovery, now: int) -> None:
    """Part of the hourly job, once a day."""
    store = DiscoveryRepository(table)
    updated_at = store.updated_at()
    if updated_at is not None and now - updated_at < INTERVAL_SECONDS:
        return
    catalog = CatalogRepository(table)
    records = catalog.everything()
    attachments = AttachmentReader(table).all()
    outline = outline_of(records)
    shelf = Library(
        LibraryRepository(table).all(),
        ListenRepository(table).everything(),
        attachments,
        outline.merged,
        attachments.albums,
    ).shown(outline.people)
    bands = _bands(shelf)
    if not bands:
        # The first bands will not have to wait until tomorrow.
        return
    # Completes the announcements, which only cover a few days: a band may just have been added.
    known = {mbid: records[mbid] for mbid in bands if mbid in records and records[mbid].complete}
    discographies = [
        Release(
            album.mbid, album.title, album.kind, album.released, (mbid,), known[mbid].updated_at
        )
        for mbid, albums in catalog.discographies(known).items()
        for album in albums
        if album.released and album.kind in KINDS and is_current(album.released, day_of(now))
    ]
    if explore(source, store, rank_seeds(shelf), bands, discographies, now):
        store.save_update(now)
        logger.info("Discovery updated")


def get_discovery(_event: Event, services: Services) -> Response:
    everything, outline = library.load(services)
    shelf = everything.shown(outline.people)
    bands = _bands(shelf)
    today = day_of(services.clock())
    proposals = propose(
        {mbid: similar.artists for mbid, similar in services.discovery.similar().items()},
        rank_seeds(shelf),
        bands,
        services.dismissals.all(),
        outline.merged,
    )
    releases = [
        _release(release, bands, outline.merged)
        for release in services.discovery.releases().values()
        if is_current(release.date, today)
    ]
    return answer(
        200,
        {
            "empty": not bands,
            "updatedAt": services.discovery.updated_at(),
            "artists": [
                {
                    "id": proposal.artist.mbid,
                    "name": proposal.artist.name,
                    "because": [{"id": band.mbid, "name": band.name} for band in proposal.because],
                }
                for proposal in proposals
            ],
            "releases": [release for release in releases if release["artists"]],
        },
    )


def put_artist(event: Event, services: Services) -> Response:
    """Dismisses a proposal, or takes it back."""
    mbid, body = read_mbid(event), read_body(event)
    match body.get("dismissed"):
        case True:
            services.dismissals.add(mbid, text(body.get("name")), services.clock())
        case False:
            services.dismissals.remove(mbid)
        case _:
            raise InvalidRequest
    return answer(200, {})


def _bands(shelf: Iterable[Item]) -> dict[str, str]:
    return {item.id: item.name for item in shelf if item.kind == "artist"}


def _release(release: Release, bands: dict[str, str], merged: Any) -> dict[str, Any]:
    signed = dict.fromkeys(merged.get(mbid, mbid) for mbid in release.artists)
    return {
        "id": release.id,
        "title": release.title,
        "kind": release.kind,
        "date": release.date,
        "artists": [{"id": mbid, "name": bands[mbid]} for mbid in signed if mbid in bands],
    }
