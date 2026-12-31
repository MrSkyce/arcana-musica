from dataclasses import replace
from typing import Any

import pytest
from botocore.exceptions import ClientError

from arcana_musica.domain.catalog import Artist, Credit
from arcana_musica.domain.library import Entry
from arcana_musica.repositories.catalog import CatalogRepository
from arcana_musica.repositories.library import LibraryRepository

ALBUM = Entry("album", "a", "Marées", (Credit("band", "Les Phares"), Credit("", "Anonyme")))


def test_an_entry_is_read_back(table: Any) -> None:
    library = LibraryRepository(table)
    full = replace(ALBUM, rating=7, status="loved", tags=("mer",), media=("cd",), added=True)

    library.update(ALBUM, lambda _: full)

    assert library.get("album", "a") == full
    assert library.all() == library.some([full.key]) == {full.key: full}


def test_two_changes_at_once_are_both_kept(table: Any) -> None:
    library = LibraryRepository(table)
    library.update(ALBUM, lambda entry: entry)
    interrupted = False

    def rate(entry: Entry) -> Entry:
        nonlocal interrupted
        if not interrupted:
            interrupted = True
            library.update(ALBUM, lambda other: replace(other, status="loved"))
        return replace(entry, rating=9)

    saved = library.update(ALBUM, rate)

    assert (saved.rating, saved.status) == (9, "loved")
    assert library.get("album", "a") == saved


def test_gives_up_when_the_table_fails(table: Any) -> None:
    table.delete()

    with pytest.raises(ClientError):
        LibraryRepository(table).update(ALBUM, lambda entry: entry)


def test_moving_twice_changes_nothing_more(table: Any) -> None:
    library = LibraryRepository(table)
    library.update(ALBUM, lambda entry: replace(entry, rating=7))
    target = replace(ALBUM, id="b", name="Grandes marées")

    first = library.move("album", "a", target)

    assert first == replace(target, rating=7)
    assert library.get("album", "a") is None
    assert library.move("album", "a", target) == first


def test_refreshing_an_artist_keeps_what_was_typed(table: Any) -> None:
    library, catalog = LibraryRepository(table), CatalogRepository(table)
    typed = Entry("artist", "band", "Les Phares", rating=9, status="loved", tags=("mer",))
    library.update(typed, lambda entry: entry)

    catalog.save_artist(Artist("band", "Nouveau nom", solo=False), [], None, 1)
    catalog.save_merge("band", "other", 2)
    catalog.save_missing("band", 3)

    assert library.get("artist", "band") == typed
