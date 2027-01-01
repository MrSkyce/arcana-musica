"""How the bands of the library are linked."""

from dataclasses import asdict
from typing import Any

from arcana_musica.domain.constellation import Link, Part, build
from arcana_musica.handlers import library
from arcana_musica.handlers.http import Event, Response, Services, answer, read_query
from arcana_musica.repositories.catalog import outline_of


def get_constellation(event: Event, services: Services) -> Response:
    """The side projects are only sent on demand: they are far more numerous."""
    records = services.catalog.everything()
    shelf, outline = library.load(services, outline_of(records))
    shown = shelf.shown(outline.people)
    bands = {item.id: item.name for item in shown if item.kind == "artist"}
    waiting = [mbid for mbid in bands if mbid not in records or not records[mbid].complete]
    found = build(
        bands,
        (record.artist for record in records.values() if record.artist),
        outline.merged,
        side_projects=read_query(event, "side") == "1",
    )
    return answer(
        200,
        {
            "nodes": [asdict(node) for node in found.nodes],
            "links": [_link(link) for link in found.links],
            # Their musicians are not known yet: links may be missing.
            "pending": len(waiting),
        },
    )


def _link(link: Link) -> dict[str, Any]:
    return {
        "source": link.source,
        "target": link.target,
        "subgroup": link.subgroup,
        "musicians": [
            {
                "name": shared.name,
                "source": _part(shared.source),
                "target": _part(shared.target),
            }
            for shared in link.musicians
        ],
    }


def _part(part: Part) -> dict[str, Any]:
    return {
        "solo": part.itself,
        "roles": part.roles,
        "periods": [asdict(period) for period in part.periods],
    }
