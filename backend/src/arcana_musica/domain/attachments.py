"""What the listens refer to, once the choices of the user are applied.

Nothing is rewritten: taking a choice back gives the listens what they would have without it.
"""

from collections.abc import Iterator, Mapping
from dataclasses import dataclass, field, replace

from arcana_musica.domain.catalog import Credit, FoundAlbum
from arcana_musica.domain.enrichment import Attachment
from arcana_musica.domain.listens import track_key


@dataclass(frozen=True, slots=True)
class Choices:
    """The corrections of the user."""

    tracks: Mapping[str, Attachment] = field(default_factory=dict)
    artists: Mapping[str, Credit] = field(default_factory=dict)
    """By original name, see `artist_key`."""
    links: Mapping[str, FoundAlbum] = field(default_factory=dict)
    """From the identifier of an album to the one that replaces it."""

    def artist_of(self, key: str) -> Credit | None:
        """The one chosen for the artist of a track key."""
        return self.artists.get(_artist_part(key))

    def chain(self, album_id: str) -> list[FoundAlbum]:
        """An album may replace another one, then be replaced too."""
        chain: list[FoundAlbum] = []
        seen = {album_id}
        while (found := self.links.get(album_id)) and found.album.mbid not in seen:
            album_id = found.album.mbid
            seen.add(album_id)
            chain.append(found)
        return chain

    @property
    def albums(self) -> dict[str, FoundAlbum]:
        """The album to show instead of each replaced one."""
        return {old: chain[-1] for old in self.links if (chain := self.chain(old))}


class Attachments(Mapping[str, Attachment]):
    """By track key. The correction of a track comes first, then the one of its artist.

    Going through them only gives the tracks that were searched or corrected, whereas asking for
    a track also tells when only its artist is known.
    """

    def __init__(
        self,
        found: Mapping[str, Attachment],
        among: Mapping[tuple[str, str], Attachment],
        choices: Choices,
    ) -> None:
        """`among` is what was found for a track among those of a chosen artist."""
        self._found, self._among, self.choices = found, among, choices
        self.albums = choices.albums

    def __getitem__(self, key: str) -> Attachment:
        if corrected := self.choices.tracks.get(key):
            return corrected
        attachment = self._found.get(key)
        artist = self.choices.artist_of(key)
        if artist and not (attachment and _is_by(attachment, artist)):
            among = self._among.get((key, artist.mbid), Attachment(None, checked_at=0))
            attachment = replace(among, artist=artist)
        if attachment is None:
            raise KeyError(key)
        match = attachment.match
        album = self.albums.get(match.release_group_mbid or "") if match else None
        return replace(attachment, album=album) if album else attachment

    def __iter__(self) -> Iterator[str]:
        among = (key for key, mbid in self._among if self._is_chosen(key, mbid))
        return iter(dict.fromkeys([*self._found, *among, *self.choices.tracks]))

    def __len__(self) -> int:
        return sum(1 for _ in self)

    def _is_chosen(self, key: str, mbid: str) -> bool:
        artist = self.choices.artist_of(key)
        return artist is not None and artist.mbid == mbid


def artist_key(name: str) -> str:
    """Same value for spelling variants."""
    return _artist_part(track_key(name, ""))


def _artist_part(key: str) -> str:
    return key.partition("|")[0]


def _is_by(attachment: Attachment, artist: Credit) -> bool:
    match = attachment.match
    return match is not None and any(credit.mbid == artist.mbid for credit in match.artists)
