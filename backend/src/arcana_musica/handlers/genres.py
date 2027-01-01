"""How the genres are gathered into families, for the filters."""

from arcana_musica.domain.genres import complete, describe
from arcana_musica.handlers.http import (
    Event,
    InvalidRequest,
    Response,
    Services,
    answer,
    read_body,
    text,
)


def get_genres(_event: Event, services: Services) -> Response:
    known = services.catalog.outline().genres.values()
    genres = (genre for genres in known for genre in genres)
    return answer(200, describe(genres, services.genres.chosen()))


def put_genre(event: Event, services: Services) -> Response:
    """Replaces all the families of a genre. Null gives back the original ones."""
    body = read_body(event)
    genre, families = text(body.get("genre")), body.get("families")
    if families is None:
        services.genres.forget(genre)
    else:
        services.genres.save(genre, _families(families))
    return get_genres(event, services)


def _families(value: object) -> tuple[str, ...]:
    if not isinstance(value, list) or not value:
        raise InvalidRequest
    if not all(isinstance(family, str) for family in value):
        raise InvalidRequest
    try:
        return complete(value)
    except ValueError as error:
        raise InvalidRequest from error
