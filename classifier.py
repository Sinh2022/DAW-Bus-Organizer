import contextvars
import re
from contextlib import contextmanager
from dataclasses import dataclass
from typing import Optional


@dataclass(frozen=True)
class BusDef:
    name: str
    nuendo_color: int
    ableton_color: int
    reaper_rgb: tuple[int, int, int]
    hex_color: str


BUS_DEFINITIONS: list[BusDef] = [
    BusDef("DRUM BUS", 1, 10, (232, 122, 36), "#E87A24"),
    BusDef("BASS BUS", 3, 20, (46, 158, 107), "#2E9E6B"),
    BusDef("GUITAR BUS", 6, 39, (59, 130, 246), "#3B82F6"),
    BusDef("KEY BUS", 7, 53, (139, 92, 246), "#8B5CF6"),
    BusDef("STRINGS BUS", 9, 60, (236, 72, 153), "#EC4899"),
    BusDef("FX BUS", 11, 66, (20, 184, 166), "#14B8A6"),
]

VOCAL_BUS_DEF = BusDef("VOCAL BUS", 14, 1, (239, 68, 68), "#EF4444")

BUS_BY_NAME: dict[str, BusDef] = {b.name: b for b in BUS_DEFINITIONS + [VOCAL_BUS_DEF]}

_ACTIVE_BUS_OVERRIDES: contextvars.ContextVar[Optional[dict[str, Optional[str]]]] = contextvars.ContextVar(
    "daw_bus_overrides", default=None
)


def _norm_override_key(name: str) -> str:
    return re.sub(r"[\s_-]+", " ", (name or "").strip()).lower()


@contextmanager
def bus_override_scope(overrides: Optional[dict[str, Optional[str]]]):
    """Temporarily override classify_track() results for specific track names within this context."""
    if not overrides:
        yield
        return
    normalized: dict[str, Optional[str]] = {}
    for k, v in overrides.items():
        if not k:
            continue
        val: Optional[str]
        if v is None or v == "" or v == "UNGROUPED":
            val = None
        elif v in BUS_BY_NAME:
            val = v
        else:
            continue
        normalized[k.strip().lower()] = val
        normalized[_norm_override_key(k)] = val
    token = _ACTIVE_BUS_OVERRIDES.set(normalized)
    try:
        yield
    finally:
        _ACTIVE_BUS_OVERRIDES.reset(token)


def list_bus_definitions() -> list[dict]:
    return [{"name": b.name, "hex_color": b.hex_color} for b in BUS_DEFINITIONS + [VOCAL_BUS_DEF]]


def _compile_keywords(words: list[str]) -> re.Pattern[str]:
    escaped = [re.escape(w).replace(r"\ ", r"[\s_-]+") for w in words]
    return re.compile(r"\b(?:" + "|".join(escaped) + r")\b", re.IGNORECASE)


_VOCAL_RE = _compile_keywords(
    ["vocal", "vocals", "vox", "bgv", "backing", "harmony", "rap", "adlib", "adlibs", "doub", "double"]
)
_DRUM_RE = _compile_keywords(
    [
        "kick",
        "comp kick",
        "snare",
        "rim",
        "rimshot",
        "clap",
        "hihat",
        "hi hat",
        "hat",
        "hh",
        "tom",
        "toms",
        "oh",
        "overhead",
        "overheads",
        "room",
        "cymbal",
        "crash",
        "ride",
        "perc",
        "percussion",
        "shaker",
        "tamb",
        "tambourine",
        "drum",
        "drums",
        "top loop",
        "drum reverb",
    ]
)
_BASS_RE = _compile_keywords(["bass", "sub", "808", "contrabass", "upright"])
_GUITAR_RE = _compile_keywords(
    [
        "guitar",
        "gtr",
        "ag",
        "ag fx",
        "ag mel",
        "strum",
        "slow strum",
        "clean",
        "reverse clean",
        "dist g",
        "crunch",
        "lead",
        "ink",
        "slide g",
        "acoustic",
        "electric",
        "riff",
        "solo g",
    ]
)
_KEY_RE = _compile_keywords(
    [
        "piano",
        "piano r",
        "ep",
        "e-piano",
        "rhodes",
        "wurli",
        "key",
        "keys",
        "synth",
        "pad",
        "organ",
        "clav",
        "bell",
        "bells",
        "pluck",
        "mallet",
        "kalimba",
        "arp",
    ]
)
_STRINGS_RE = _compile_keywords(
    [
        "string",
        "strings",
        "violin",
        "viola",
        "cello",
        "spicc",
        "stacc",
        "legato",
        "pizz",
        "orch",
        "orchestra",
        "brass",
        "horn",
        "flute",
        "choir",
    ]
)


def classify_track(name: str, group_vocals: bool = False) -> Optional[str]:
    """
    Classify a track name into one of the 6 bus folders (or VOCAL BUS / None).
    Returns None when the track is a Vocal track and group_vocals is False.
    """
    overrides = _ACTIVE_BUS_OVERRIDES.get()
    if overrides:
        k_raw = (name or "").strip().lower()
        k_norm = _norm_override_key(name)
        if k_raw in overrides:
            return overrides[k_raw]
        if k_norm in overrides:
            return overrides[k_norm]

    norm = re.sub(r"[-_]+", " ", name).strip()
    if _VOCAL_RE.search(norm):
        return VOCAL_BUS_DEF.name if group_vocals else None
    if _DRUM_RE.search(norm):
        return "DRUM BUS"
    if _BASS_RE.search(norm):
        return "BASS BUS"
    if _GUITAR_RE.search(norm):
        return "GUITAR BUS"
    if _KEY_RE.search(norm):
        return "KEY BUS"
    if _STRINGS_RE.search(norm):
        return "STRINGS BUS"
    return "FX BUS"


def reaper_color_int(rgb: tuple[int, int, int]) -> int:
    r, g, b = rgb
    return 0x01000000 | (b << 16) | (g << 8) | r
