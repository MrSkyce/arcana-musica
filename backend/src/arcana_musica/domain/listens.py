"""A listen, whatever its source."""

import re
import unicodedata
from dataclasses import dataclass

# Two sources rarely record the same instant for the same listen.
SAME_LISTEN_SECONDS = 10 * 60
# Typed by the user, for a whole album.
ALBUM_SOURCES = frozenset({"cd", "vinyl", "file"})


@dataclass(frozen=True, slots=True)
class Listen:
    listened_at: int
    """Unix timestamp, in seconds."""
    artist: str
    title: str
    source: str
    source_id: str
    """Identifies the track in its source."""
    album: str | None = None
    recording_mbid: str | None = None
    release_group_mbid: str | None = None
    artist_mbids: tuple[str, ...] = ()

    @property
    def key(self) -> str:
        """Unique, and sorted by time."""
        return f"{self.listened_at:010d}#{self.source}#{self.source_id}"

    @property
    def track_key(self) -> str:
        return track_key(self.artist, self.title)

    @property
    def is_album(self) -> bool:
        """Whether a whole album was heard. The title is then the one of the album."""
        return self.source in ALBUM_SOURCES

    def is_same_as(self, other: Listen) -> bool:
        """Whether another source reported this very listen."""
        return (
            self.source != other.source
            # A track is often named after its album.
            and not (self.is_album or other.is_album)
            and abs(self.listened_at - other.listened_at) < SAME_LISTEN_SECONDS
            and self.track_key == other.track_key
        )


def track_key(artist: str, title: str) -> str:
    """Same value for spelling variants: case, accents, punctuation, spaces."""
    return f"{_simplify(artist)}|{_simplify(title)}"


def _simplify(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text.casefold())
    letters = "".join(char for char in decomposed if not unicodedata.combining(char))
    # Names made only of symbols are kept as they are.
    return " ".join(re.sub(r"[\W_]+", " ", letters).split()) or text.strip()
