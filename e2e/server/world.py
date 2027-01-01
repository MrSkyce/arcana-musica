"""ListenBrainz, MusicBrainz, Wikidata and Wikipedia, about bands that do not exist.

Only what the application reads is given back, in the format of the real services.
"""

import json
import re
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import unquote, urlsplit
from uuid import NAMESPACE_URL, uuid5

import urllib3

from arcana_musica.domain.listens import track_key

FRENCH, ENGLISH = "fr", "en"


def mbid(name: str) -> str:
    return str(uuid5(NAMESPACE_URL, name))


@dataclass(frozen=True)
class Band:
    name: str
    kind: str = "Group"
    country: str | None = None
    genres: tuple[str, ...] = ()
    summary: tuple[str, str] | None = None
    """Language, then text."""
    details: str | None = None
    """Tells namesakes apart."""

    @property
    def id(self) -> str:
        return mbid(self.name)


@dataclass(frozen=True)
class Member:
    person: str
    band: str
    role: str
    begin: str | None = None
    end: str | None = None
    other_roles: tuple[str, ...] = ()


@dataclass(frozen=True)
class Album:
    band: str
    title: str
    released: str
    tracks: tuple[str, ...]
    secondary: tuple[str, ...] = ()

    @property
    def id(self) -> str:
        return mbid(f"{self.band}/{self.title}")

    def recording(self, track: str) -> str:
        return mbid(f"{self.band}/{track}")


TWO_MONTHS_AGO = (datetime.now(UTC) - timedelta(days=60)).date().isoformat()

BANDS = (
    Band(
        "Les Phares Imaginaires",
        country="FR",
        genres=("rock", "trip hop"),
        summary=(FRENCH, "Les Phares Imaginaires sont un groupe inventé."),
    ),
    Band("Nocturne Plastique", country="BE", genres=("electronic",)),
    Band("Les Inconnus du Quai", country="CA", summary=(ENGLISH, "An invented band.")),
    Band("Ada Corail", kind="Person"),
    Band("Bruno Écume", kind="Person"),
    Band("Fanfare du Môle"),
    Band("Cargo Fantôme", country="FR", genres=("rock",)),
    Band("Brume Électrique"),
    Band("Rafiot Sonore"),
    Band("Forge Boréale", country="NO", genres=("symphonic black metal", "folk metal")),
    Band("Enclume Noire", country="FR", genres=("atmospheric black metal", "metal")),
    Band("Broyeur d'Algues", country="BE", genres=("grindcore", "deathcore")),
    Band("Rire Jaune", country="FR", genres=("comedy",)),
    # The second one really has this name.
    Band("Bureau des Brumes", country="FR", details="groupe de Brest"),
    Band("Bureau des Brumes Official"),
    Band("Clément Vase", kind="Person"),
    Band("Dora Quille", kind="Person"),
    Band("La Vigie", kind="Person"),
    Band("Élie Silex", kind="Person"),
)
# The person, then the name used on stage.
STAGE_NAMES = (("Ada Corail", "La Vigie"),)
MEMBERS = (
    Member("Ada Corail", "Les Phares Imaginaires", "lead vocals", "1990"),
    Member("Bruno Écume", "Les Phares Imaginaires", "guitar", "1990", "1995"),
    Member("Ada Corail", "Nocturne Plastique", "keyboard", "2001"),
    Member("Bruno Écume", "Fanfare du Môle", "trumpet", "1998"),
    Member("Clément Vase", "Rafiot Sonore", "membranophone", "2005", None, ("drums (drum set)",)),
    Member("Dora Quille", "Rafiot Sonore", "foghorn", "2005"),
    # Nobody knows when.
    Member("Élie Silex", "Enclume Noire", "bass guitar"),
)
ESCALES = tuple(f"Escale {number}" for number in range(1, 13))
ALBUMS = (
    Album(
        "Les Phares Imaginaires",
        "Grandes marées",
        "1991-03-04",
        ("Marée basse", "Phare éteint", "Sel"),
    ),
    Album("Les Phares Imaginaires", "Second souffle", "1996", ("Reprendre", "Le large")),
    Album("Les Phares Imaginaires", "Tempête en public", "1993", ("Marée basse",), ("Live",)),
    Album("Nocturne Plastique", "Néons", "2004", ("Néon un", "Néon deux")),
    Album("Ada Corail", "Seule en mer", "2010", ("Récif",)),
    Album("Dora Quille", "Phare à vue", "2012", ("Lanterne",)),
    Album("Les Inconnus du Quai", "Sans attache", "2015", ("Amarre",)),
    Album("Rafiot Sonore", "Douze escales", "2006", ESCALES),
    Album("Bureau des Brumes", "Guichet", "2011", ("Tampon", "Formulaire")),
    Album("Bureau des Brumes Official", "Cachet", "2012", ("Tampon",)),
    Album("Forge Boréale", "Braises", "2008", ("Étincelle",)),
    Album("Enclume Noire", "Marteau", "2009", ("Frappe",)),
    Album("Broyeur d'Algues", "Varech", "2013", ("Laminaire",)),
    Album("Rire Jaune", "Grimaces", "2014", ("Clown",)),
    # Too old for the announcements, which cover a few days.
    Album("Cargo Fantôme", "Soute", TWO_MONTHS_AGO, ("Cale",)),
)
# By track: a musician who only plays on it.
GUESTS = {"Reprendre": "Dora Quille"}
CLOSE = {
    "Les Phares Imaginaires": ("Brume Électrique", "Cargo Fantôme", "Nocturne Plastique"),
    "Nocturne Plastique": ("Cargo Fantôme",),
}
# Band, title, main type, and days from today.
RELEASES = (
    ("Les Phares Imaginaires", "Horizon neuf", "Album", -5),
    ("Les Phares Imaginaires", "Un seul titre", "Single", -5),
    ("Nocturne Plastique", "Néons futurs", "EP", 10),
    ("Brume Électrique", "Sans rapport", "Album", -3),
)
# ListenBrainz does not know every track.
ONLY_IN_MUSICBRAINZ = frozenset({"Sel", "Tampon"})

SERVICES = {
    "api.listenbrainz.org": "listenbrainz",
    "musicbrainz.org": "musicbrainz",
    "www.wikidata.org": "wikidata",
    "fr.wikipedia.org": "wikipedia",
    "en.wikipedia.org": "wikipedia",
}


@dataclass
class World:
    listens: list[dict[str, Any]] = field(default_factory=list)
    failures: dict[str, int] = field(default_factory=dict)
    """Status that a service answers with, instead of working."""

    def add_listen(self, artist: str, title: str, listened_at: int) -> None:
        self.listens.append(
            {
                "listened_at": listened_at,
                "recording_msid": mbid(f"msid/{artist}/{title}"),
                "track_metadata": {"artist_name": artist, "track_name": title},
            }
        )

    def request(self, _method: str, url: str, **options: Any) -> urllib3.HTTPResponse:
        """Stands for `urllib3.PoolManager`: nothing leaves this computer."""
        address = urlsplit(url)
        service = SERVICES[address.hostname or ""]
        if status := self.failures.get(service):
            return urllib3.HTTPResponse(b"busy", status=status)
        fields = options.get("fields") or {}
        body = json.loads(options["body"]) if options.get("body") else None
        path = unquote(address.path)
        content = getattr(self, f"_{service}")(path, body if body is not None else fields)
        status = 404 if content is None else 200
        return urllib3.HTTPResponse(json.dumps(content).encode(), status=status)

    def _listenbrainz(self, path: str, query: Any) -> Any:
        if path.endswith("/listens"):
            older = [item for item in self.listens if item["listened_at"] < int(query["max_ts"])]
            older.sort(key=lambda item: item["listened_at"], reverse=True)
            return {"payload": {"listens": older[: int(query["count"])]}}
        if path == "/1/metadata/lookup/":
            return [
                {"index": index, "recording_mbid": found[0].recording(found[1])}
                for index, asked in enumerate(query["recordings"])
                if (found := _find(asked["artist_name"], asked["recording_name"]))
                and found[1] not in ONLY_IN_MUSICBRAINZ
            ]
        if path == "/1/metadata/recording/":
            known = {
                album.recording(track): (album, track)
                for album in reversed(ALBUMS)
                for track in album.tracks
            }
            return {
                recording: {
                    "artist": {
                        "artists": [
                            {"artist_mbid": mbid(name), "name": name}
                            for name in _artists(album, track)
                        ]
                    },
                    "recording": {"name": track},
                    "release": {"release_group_mbid": album.id, "name": album.title},
                }
                for recording in query["recording_mbids"]
                for album, track in [known[recording]]
            }
        if path.startswith("/1/lb-radio/artist/"):
            band = next(band for band in BANDS if path.endswith(band.id))
            return {
                mbid(name): [{"recording_mbid": mbid(f"{name}/hit"), "similar_artist_name": name}]
                for name in CLOSE.get(band.name, ())
            }
        if path == "/1/explore/fresh-releases/":
            return {"payload": {"releases": [_release(*release) for release in RELEASES]}}
        raise LookupError(path)

    def _musicbrainz(self, path: str, query: Any) -> Any:
        kind, _, identifier = path.removeprefix("/ws/2/").partition("/")
        words = query.get("query", "")
        match kind:
            case "artist" if identifier:
                return next((_band(band) for band in BANDS if band.id == identifier), None)
            case "artist":
                return {"artists": [_band(band) for band in BANDS if _matches(words, band.name)]}
            case "release-group" if identifier:
                return next((_group(album) for album in ALBUMS if album.id == identifier), None)
            case "release-group":
                if words:
                    found = [
                        album for album in ALBUMS if _matches(words, f"{album.band} {album.title}")
                    ]
                else:
                    found = [album for album in ALBUMS if mbid(album.band) == query["artist"]]
                return {
                    "release-groups": [_group(album) for album in found],
                    "release-group-count": len(found),
                }
            case "release":
                asked = query["release-group"]
                return {"releases": [_edition(album) for album in ALBUMS if album.id == asked]}
            case "recording" if identifier:
                return next(
                    (item for item in _recordings() if item["id"] == identifier),
                    None,
                )
            case "recording":
                by = re.search(r" AND arid:([\w-]+)", words)
                words = words.replace(by[0], "") if by else words
                return {
                    "recordings": [
                        item
                        for item in _recordings()
                        if _matches(words, f"{item['artist-credit'][0]['name']} {item['title']}")
                        and (not by or item["artist-credit"][0]["artist"]["id"] == by[1])
                    ]
                }
        raise LookupError(path)

    def _wikidata(self, _path: str, query: Any) -> Any:
        band = next(band for band in BANDS if _wikidata_id(band) == query["ids"])
        language = band.summary[0] if band.summary else ""
        return {
            "entities": {query["ids"]: {"sitelinks": {f"{language}wiki": {"title": band.name}}}}
        }

    def _wikipedia(self, path: str, _query: Any) -> Any:
        name = path.rsplit("/", 1)[-1].replace("_", " ")
        band = next(band for band in BANDS if band.name == name)
        assert band.summary
        address = f"https://{band.summary[0]}.wikipedia.org/wiki/{path.rsplit('/', 1)[-1]}"
        return {
            "type": "standard",
            "extract": band.summary[1],
            "content_urls": {"desktop": {"page": address}},
        }


def _find(artist: str, title: str) -> tuple[Album, str] | None:
    return next(
        (
            (album, track)
            for album in ALBUMS
            for track in album.tracks
            if track_key(album.band, track) == track_key(artist, title)
        ),
        None,
    )


def _matches(query: str, text: str) -> bool:
    """Every word must be there. The names of the fields and the operators are left out."""
    without_fields = re.sub(r"\b[a-z]+:|\bstatus:\w+|\b(?:AND|OR)\b", " ", query)
    words = track_key("", without_fields).removeprefix("|").split()
    words = [word for word in words if word != "official"]
    known = track_key("", text).removeprefix("|").split()
    return all(word in known for word in words)


def _wikidata_id(band: Band) -> str:
    return f"Q{BANDS.index(band) + 1}"


def _band(band: Band) -> dict[str, Any]:
    relations: list[dict[str, Any]] = []
    for member in MEMBERS:
        if band.name in (member.band, member.person):
            forward = band.name == member.person
            other = next(b for b in BANDS if b.name == (member.band if forward else member.person))
            relations.append(
                {
                    "type": "member of band",
                    "target-type": "artist",
                    "direction": "forward" if forward else "backward",
                    "artist": {"id": other.id, "name": other.name, "type": other.kind},
                    "attributes": [member.role, *member.other_roles],
                    "begin": member.begin,
                    "end": member.end,
                    "ended": member.end is not None,
                }
            )
    for person, stage in STAGE_NAMES:
        if band.name in (person, stage):
            forward = band.name == person
            other = next(b for b in BANDS if b.name == (stage if forward else person))
            relations.append(
                {
                    "type": "is person",
                    "target-type": "artist",
                    "direction": "forward" if forward else "backward",
                    "artist": {"id": other.id, "name": other.name, "type": other.kind},
                    "attributes": [],
                    "begin": None,
                    "end": None,
                    "ended": False,
                }
            )
    if band.summary:
        address = f"https://www.wikidata.org/wiki/{_wikidata_id(band)}"
        relations.append({"type": "wikidata", "target-type": "url", "url": {"resource": address}})
    return {
        "id": band.id,
        "name": band.name,
        "type": band.kind,
        "country": band.country,
        "disambiguation": band.details or "",
        "genres": [
            {"name": genre, "count": len(band.genres) - rank}
            for rank, genre in enumerate(band.genres)
        ],
        "relations": relations,
    }


def _day(days: int) -> str:
    return (datetime.now(UTC) + timedelta(days=days)).date().isoformat()


def _release(band: str, title: str, kind: str, days: int) -> dict[str, Any]:
    return {
        "release_group_mbid": mbid(f"{band}/{title}"),
        "release_name": title,
        "release_group_primary_type": kind,
        "release_date": _day(days),
        "artist_credit_name": band,
        "artist_mbids": [mbid(band)],
    }


def _artists(album: Album, track: str = "") -> list[str]:
    return [album.band, *([GUESTS[track]] if track in GUESTS else [])]


def _credit(album: Album, track: str = "") -> list[dict[str, Any]]:
    return [
        {"name": name, "artist": {"id": mbid(name), "name": name}}
        for name in _artists(album, track)
    ]


def _group(album: Album) -> dict[str, Any]:
    return {
        "id": album.id,
        "title": album.title,
        "primary-type": "Album",
        "secondary-types": list(album.secondary),
        "first-release-date": album.released,
        "artist-credit": _credit(album),
    }


def _edition(album: Album) -> dict[str, Any]:
    """The listens refer to other recordings than this edition, as it often happens."""
    tracks = [
        {
            "title": track,
            "position": position,
            "length": 180_000 + position * 1000,
            "recording": {"id": mbid(f"{album.id}/{track}")},
        }
        for position, track in enumerate(album.tracks, start=1)
    ]
    return {"date": album.released, "media": [{"tracks": tracks}]}


def _recordings() -> list[dict[str, Any]]:
    found: dict[str, dict[str, Any]] = {}
    for album in ALBUMS:
        for track in album.tracks:
            recording = found.setdefault(
                album.recording(track),
                {
                    "id": album.recording(track),
                    "title": track,
                    "score": 100,
                    "artist-credit": _credit(album, track),
                    "releases": [],
                },
            )
            recording["releases"].append(
                {
                    "title": album.title,
                    "status": "Official",
                    "date": album.released,
                    "release-group": _group(album),
                }
            )
    return list(found.values())
