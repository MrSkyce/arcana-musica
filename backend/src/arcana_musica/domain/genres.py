"""A few families for the many genres of MusicBrainz. Metal comes first, and is divided."""

import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass

METAL = "metal"
OTHERS = "others"


@dataclass(frozen=True, slots=True)
class Family:
    id: str
    """In the addresses of the application: it must not change."""
    name: str
    words: str
    """A pattern, looked for in the name of a genre."""
    parent: str | None = None


def _metal(identifier: str, name: str, words: str) -> Family:
    return Family(f"{METAL}-{identifier}", name, words, METAL)


FAMILIES = (
    Family(
        METAL,
        "Metal",
        r"metal|deathcore|mathcore|mincecore|grind|thrash\b|\bdjent|nwobhm|blackgaze|doomgaze"
        r"|(black|death) 'n' roll|neue deutsche härte",
    ),
    _metal("black", "Black metal", r"black"),
    _metal("death", "Death metal", r"death(?!core)"),
    _metal("heavy", "Heavy, power et speed", r"heavy|power|speed|glam|nwobhm|neoclassical"),
    _metal("thrash", "Thrash metal", r"thrash"),
    _metal("groove", "Groove metal", r"groove"),
    _metal("doom", "Doom, gothic et sludge", r"doom|gothic|sludge|stoner|drone|post-metal"),
    _metal("folk", "Folk, viking et pagan", r"folk|viking|celtic|medieval|pagan"),
    _metal(
        "progressive", "Progressif et avant-garde", r"progressive|technical|avant-garde|\bdjent"
    ),
    _metal("symphonic", "Symphonique", r"symphonic"),
    _metal("core", "Metalcore, deathcore et grindcore", r"core\b|grind"),
    _metal("nu", "Nu et alternatif", r"\bnu\b|alternative|\brap\b|\bfunk\b|\btrap\b"),
    _metal("industrial", "Industriel", r"industrial|cyber metal|neue deutsche härte"),
    Family(
        "rock",
        "Rock",
        r"rock|grunge|shoegaze|\baor\b|britpop|new wave|dark wave|post-punk|merseybeat|jam band"
        r"|visual kei|symphonic prog|neo-psychedelia|^gothic$|rhythm & blues|\blo-fi\b|steampunk",
    ),
    Family(
        "punk",
        "Punk et hardcore",
        r"\bpunk|(?<!happy )(?<!uk )hardcore(?! hip hop| techno| breaks)|\bemo\b|emocore|screamo"
        r"|crust|thrashcore|crossover thrash|rapcore|\boi\b|riot grrrl|powerviolence",
    ),
    Family("pop", "Pop", r"pop\b|new romantic|merseybeat|schlager|neue deutsche welle"),
    Family(
        "electronic",
        "Électronique",
        r"electro|house\b|techno|trance\b|\b(edm|ebm|idm)\b|dance\b|ambient|downtempo"
        r"|trip hop|(synth|chill|vapor|cold|dark ?)wave|chillout|break(beat|core)|big beat"
        r"|drum and bass|dubstep|\bjungle\b|garage(?! rock| punk| psych)|indietronica|folktronica"
        r"|disco\b|synth\b|synth-pop|industrial|new rave|gabber|hardstyle"
        r"|(happy|uk|digital) hardcore|hardcore techno",
    ),
    Family(
        "folk",
        "Folk et country",
        r"folk|country|americana|bluegrass|celtic|medieval|sea shanty|singer-songwriter"
        r"|liedermacher|stomp and holler",
    ),
    Family("jazz", "Jazz et blues", r"jazz|blues|dixieland|bossa nova|\bswing\b|bebop|big band"),
    Family("hip-hop", "Hip-hop", r"\bhip[ -]hop|\brap\b|rapcore|boom bap|\btrap\b"),
    Family("soul", "Soul, funk et R&B", r"\bsoul\b|\bfunk\b|r&b|gospel|motown|\bdisco\b"),
    Family("reggae", "Reggae et ska", r"reggae|\bska\b|\bdub\b|dancehall|ragga\b|rocksteady"),
    Family("chanson", "Chanson", r"chanson|cabaret|^musical$"),
    Family(
        "world",
        "Musiques du monde",
        r"world|\blatin\b|cumbia|salsa|bossa nova|samba|flamenco|tango|fado|afrobeat|throat singing"
        r"|\braï\b|klezmer|reggaeton",
    ),
    Family("classical", "Classique", r"classical|orchestral|\bbaroque\b(?! pop)|opera|choral"),
    Family(OTHERS, "Autres", r"(?!)"),
)
# A genre of metal is only shared with these ones: "industrial metal" is not electronic music.
_WITH_METAL = frozenset({"punk", "pop", "folk", "hip-hop", "soul"})
_PATTERNS = {family.id: re.compile(family.words) for family in FAMILIES}


def families_of(genre: str) -> tuple[str, ...]:
    """In the order of `FAMILIES`. A subfamily always comes with its family."""
    name = genre.casefold()
    found = {family.id for family in FAMILIES if _PATTERNS[family.id].search(name)}
    is_metal = METAL in found
    kept = tuple(
        family.id
        for family in FAMILIES
        if family.id in found
        and (
            family.id == METAL or family.parent or family.id in _WITH_METAL
            if is_metal
            else family.parent is None
        )
    )
    return kept or (OTHERS,)


def complete(families: Iterable[str]) -> tuple[str, ...]:
    """In the order of `FAMILIES`. A subfamily brings its family."""
    wanted = set(families)
    if unknown := wanted - _PATTERNS.keys():
        raise ValueError(f"unknown families: {unknown}")
    wanted |= {family.parent for family in FAMILIES if family.parent and family.id in wanted}
    return tuple(family.id for family in FAMILIES if family.id in wanted)


def describe(genres: Iterable[str], chosen: Mapping[str, tuple[str, ...]]) -> Mapping[str, object]:
    """What the filters need. What the user chose for a genre replaces its own families."""
    names = sorted(set(genres))
    return {
        "families": [
            {"id": family.id, "name": family.name, "parent": family.parent} for family in FAMILIES
        ],
        "genres": {genre: chosen.get(genre) or families_of(genre) for genre in names},
        "changed": [genre for genre in names if genre in chosen],
    }
