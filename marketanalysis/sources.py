"""External data sources.

* GGG public currency-exchange digests (hourly, per pair):
  https://web.poecdn.com/api/currency-exchange/poe2/<hour>
* RePoE (PoE2 export) for Metadata id -> item name.
* poe.ninja for the current league name and item icons.
"""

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
        if m.get("league") != league:
            continue
        pair = m.get("market_pair") or []
        if len(pair) != 2:
            continue
        a, b = sorted(pair)
        vol = m.get("volume_traded", {})
        va, vb = vol.get(a, 0), vol.get(b, 0)
        if not va or not vb:
            continue

        def rate(d):
            qa, qb = (d or {}).get(a), (d or {}).get(b)
            return qa / qb if qa and qb else None

        lo, hi = rate(m.get("lowest_ratio")), rate(m.get("highest_ratio"))
        if lo is not None and hi is not None and lo > hi:
            lo, hi = hi, lo
        slo, shi = m.get("lowest_stock", {}), m.get("highest_stock", {})
        rows.append((a, b, va, vb, lo, hi, slo.get(a), slo.get(b), shi.get(a), shi.get(b)))
    return rows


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
