"""How the genres are gathered into families, for the filters."""

from arcana_musica.domain.genres import describe
from arcana_musica.handlers.http import Event, Response, Services, answer


def get_genres(_event: Event, services: Services) -> Response:
    known = services.catalog.outline().genres.values()
    return answer(200, describe(genre for genres in known for genre in genres))
