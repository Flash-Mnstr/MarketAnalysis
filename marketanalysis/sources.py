"""External data sources.

* GGG public currency-exchange digests (hourly, per pair):
  https://web.poecdn.com/api/currency-exchange/poe2/<hour>
* RePoE (PoE2 export) for Metadata id -> item name.
* poe.ninja for the current league name and item icons.
"""

import math
from urllib.parse import quote

from .http_util import HttpError, get_json

GGG_EXCHANGE = "https://web.poecdn.com/api/currency-exchange/poe2/{hour}"
REPOE_BASE_ITEMS = "https://repoe-fork.github.io/poe2/base_items.min.json"
NINJA_LEAGUES = "https://poe.ninja/poe2/api/economy/leagues"
NINJA_OVERVIEW = "https://poe.ninja/poe2/api/economy/exchange/current/overview?league={league}&type={type}"
NINJA_TYPES = [
    "Currency", "Fragments", "Abyss", "UncutGems", "LineageSupportGems", "Essences",
    "SoulCores", "Idols", "Runes", "Ritual", "Expedition", "Delirium", "Breach",
    "Verisium", "Forgemarks",
]

DIVINE = "Metadata/Items/Currency/CurrencyModValues"
EXALTED = "Metadata/Items/Currency/CurrencyAddModToRare"
CHAOS = "Metadata/Items/Currency/CurrencyRerollRare"
HUBS = (DIVINE, EXALTED, CHAOS)


def fetch_hour(hour: int):
    """Return (markets, next_change_id) for one hour, or None if not published yet."""
    try:
        data = get_json(GGG_EXCHANGE.format(hour=hour), timeout=60)
    except HttpError as e:
        if e.status == 404:
            return None
        raise
    return data.get("markets", []), data.get("next_change_id")


def compact_markets(markets: list[dict], league: str) -> list[tuple]:
    """Filter one hour's markets to a league and flatten to store rows.

    GGG gives ratios as {item: qty} dicts; the ratio is qty(pair[0]) / qty(pair[1]).
    We sort the pair so a < b and store rates as a per b.
    """
    rows = []
    for m in markets:
        if not isinstance(m, dict) or m.get("league") != league:
            continue
        pair = m.get("market_pair") or []
        if not isinstance(pair, list) or len(pair) != 2 or not all(isinstance(x, str) for x in pair):
            continue
        a, b = sorted(pair)
        vol = _dict(m.get("volume_traded"))
        va, vb = _num(vol.get(a)), _num(vol.get(b))
        if not va or not vb:
            continue

        def rate(d):
            d = _dict(d)
            qa, qb = _num(d.get(a)), _num(d.get(b))
            return qa / qb if qa and qb else None

        lo, hi = rate(m.get("lowest_ratio")), rate(m.get("highest_ratio"))
        if lo is not None and hi is not None and lo > hi:
            lo, hi = hi, lo
        slo, shi = _dict(m.get("lowest_stock")), _dict(m.get("highest_stock"))
        rows.append((a, b, va, vb, lo, hi, _num(slo.get(a)), _num(slo.get(b)), _num(shi.get(a)), _num(shi.get(b))))
    return rows


def _dict(v) -> dict:
    return v if isinstance(v, dict) else {}


def _num(v) -> float | None:
    """Upstream number, or None if missing, non-numeric, negative or non-finite."""
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return None
    return v if math.isfinite(v) and v >= 0 else None


def fetch_item_names() -> list[tuple]:
    data = get_json(REPOE_BASE_ITEMS, timeout=120)
    return [(k, v.get("name") or k.rsplit("/", 1)[-1], v.get("item_class")) for k, v in data.items()]


def fetch_leagues() -> list[str]:
    return [lg["id"] for lg in get_json(NINJA_LEAGUES)]


def fetch_icons(league: str) -> dict[str, str]:
    icons = {}
    for t in NINJA_TYPES:
        try:
            data = get_json(NINJA_OVERVIEW.format(league=quote(league), type=t))
        except Exception:
            continue
        for it in data.get("items", []) + data.get("core", {}).get("items", []):
            if it.get("name") and it.get("image"):
                icons[it["name"]] = it["image"]
    return icons
