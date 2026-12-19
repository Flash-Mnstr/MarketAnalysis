"""External data sources.

* GGG public currency-exchange digests (hourly, per pair):
  https://web.poecdn.com/api/currency-exchange/poe2/<hour>
* RePoE (PoE2 export) for Metadata id -> item name.
* poe.ninja for the current league name, item icons and exchange categories.
* GGG trade site static data, to fill in categories poe.ninja lacks.
* poe2db's Currency Exchange page for the gold fee of every exchange item.
"""

import html
import math
import re
from urllib.parse import quote

from .http_util import HttpError, get_json, get_text

GGG_EXCHANGE = "https://web.poecdn.com/api/currency-exchange/poe2/{hour}"
REPOE_BASE_ITEMS = "https://repoe-fork.github.io/poe2/base_items.min.json"
NINJA_LEAGUES = "https://poe.ninja/poe2/api/economy/leagues"
NINJA_OVERVIEW = "https://poe.ninja/poe2/api/economy/exchange/current/overview?league={league}&type={type}"
NINJA_TYPES = [
    "Currency", "Fragments", "Abyss", "UncutGems", "LineageSupportGems", "Essences",
    "SoulCores", "Idols", "Runes", "Ritual", "Expedition", "Delirium", "Breach",
    "Verisium", "Forgemarks",
]
GGG_TRADE_STATIC = "https://www.pathofexile.com/api/trade2/data/static"
# Lists every exchange item with its gold fee: placing an order costs this much gold per unit of the
# item you want (the "I want" side), paid up front.
POE2DB_EXCHANGE = "https://poe2db.tw/us/Currency_Exchange"

# Categories as the in-game currency exchange lists them, in its order: (key, label).
CATEGORIES = [
    ("currency", "Currency"), ("essences", "Essences"), ("delirium", "Delirium"), ("breach", "Breach"),
    ("abyss", "Abyss"), ("temple", "Atziri's Temple"), ("fragments", "Fragments"), ("runes", "Runes"),
    ("ritual", "Ritual"), ("soulcores", "Soul Cores"), ("idols", "Idols"), ("uncutgems", "Uncut Gems"),
    ("expedition", "Expedition"), ("gems", "Gems"), ("conquerors", "Conquerors"),
]
CATEGORY_KEYS = {k for k, _ in CATEGORIES}
# poe.ninja exchange type -> category. Verisium and Forgemarks are the Conquerors league items.
NINJA_CATEGORY = {
    "Currency": "currency", "Fragments": "fragments", "Abyss": "abyss", "UncutGems": "uncutgems",
    "LineageSupportGems": "gems", "Essences": "essences", "SoulCores": "soulcores", "Idols": "idols",
    "Runes": "runes", "Ritual": "ritual", "Expedition": "expedition", "Delirium": "delirium",
    "Breach": "breach", "Verisium": "conquerors", "Forgemarks": "conquerors",
}
# GGG trade category -> category, used where poe.ninja has no entry. "Vaal" is Atziri's Temple.
TRADE_CATEGORY = {**NINJA_CATEGORY, "Vaal": "temple"}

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


def fetch_ninja(league: str) -> tuple[dict[str, str], dict[str, str]]:
    """Icons and exchange categories from poe.ninja, both keyed by item name.

    Each type's "core" block repeats the base currencies (Divine, Exalted, Chaos) in every type, so
    only its own "items" decide the category."""
    icons, cats = {}, {}
    for t in NINJA_TYPES:
        try:
            data = get_json(NINJA_OVERVIEW.format(league=quote(league), type=t))
        except Exception:
            continue
        for it in data.get("items", []) + data.get("core", {}).get("items", []):
            if it.get("name") and it.get("image"):
                icons[it["name"]] = it["image"]
        for it in data.get("items", []):
            if it.get("name"):
                cats.setdefault(it["name"], NINJA_CATEGORY[t])
    return icons, cats


def fetch_trade_categories() -> dict[str, str]:
    """GGG trade site category per item name (its own grouping, e.g. "Vaal"), mapped to our keys."""
    out = {}
    for group in _dict(get_json(GGG_TRADE_STATIC)).get("result", []):
        key = TRADE_CATEGORY.get(_dict(group).get("id"))
        for e in _dict(group).get("entries", []) if key else []:
            if isinstance(e, dict) and isinstance(e.get("text"), str) and e["text"]:
                out.setdefault(e["text"], key)
    return out


def categorize(ninja: dict[str, str], trade: dict[str, str]) -> dict[str, str]:
    """Item name -> category key. poe.ninja wins; GGG's list fills gaps. poe.ninja files the temple's
    Vaal currency (Architect's Orb, Vaal infusers, ...) under Currency, while GGG files it under Vaal:
    those go to Atziri's Temple, as in game. Soul cores stay under Soul Cores, which has its own tab."""
    out = dict(trade)
    out.update(ninja)
    for name, key in trade.items():
        if key == "temple" and ninja.get(name) == "currency":
            out[name] = "temple"
    for hub in ("Divine Orb", "Exalted Orb", "Chaos Orb"):
        out[hub] = "currency"
    return out


# One entry on the poe2db page: <a ...>Chaos Orb</a><span>160</span>
_GOLD_ROW = re.compile(r"<a [^>]*>([^<]+)</a>\s*<span>([\d,]+)</span>")


def fetch_gold_fees() -> dict[str, int]:
    """Item name -> gold paid per unit bought on the exchange, from poe2db."""
    out = {}
    for name, gold in _GOLD_ROW.findall(get_text(POE2DB_EXCHANGE)):
        out.setdefault(html.unescape(name).strip(), int(gold.replace(",", "")))
    if len(out) < 100:  # the page changed shape; keep the fees we have rather than wipe them
        raise ValueError(f"poe2db exchange page listed only {len(out)} gold fees")
    return out
