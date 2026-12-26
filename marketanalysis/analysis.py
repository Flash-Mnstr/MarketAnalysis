"""Turn hourly pair digests into flip candidates.

Data per pair and hour (from GGG): traded volume on each side, the lowest and
highest rate seen in the hour, and order-book stock. There is no live order
book, so:

* the hour's *average* rate is vol_a / vol_b (exact: it is what actually traded),
* the hour's lo..hi *range* is our proxy for the spread a flipper can work,
* triangle "gaps" compare average rates and are candidates to verify in game.
"""

import math
import statistics
from collections import defaultdict

from .sources import DIVINE, HUBS

HOUR = 3600
MAX_EDGE = 1.0  # an hour whose nearer extreme is >100% away has no usable edge
PERIOD = 6  # hours averaged at each end of an inflation comparison: one hour alone is too noisy
THIN_UNITS = 10  # items traded in a period below which its price says little
SERIES_UNITS = 3  # the same for one hour's price


def _aggregate(rows):
    """Group rows by pair -> list of per-hour dicts."""
    pairs = defaultdict(list)
    for r in rows:
        pairs[(r["a"], r["b"])].append(r)
    return pairs


def value_items(pairs) -> dict[str, float]:
    """Value every item in Divine Orbs (see value_items_vol)."""
    return value_items_vol(pairs)[0]


def value_items_vol(pairs) -> tuple[dict[str, float], dict[str, float]]:
    """Value every item in Divine Orbs, each from its busiest market against a hub currency.

    Exalted and Chaos are valued first, then every other item against the three hubs; items no hub
    trades with are valued through the items they do trade with. Busiest means most units of the item
    traded, not most Divine: one overpaid trade ("1 div for a cheap essence") counts as a lot of
    Divine, but as few units, so it can't outweigh the market where the item really trades.

    Returns the values, and for each item the volume (in Divine) its value is based on."""
    tot = {k: (sum(r["vol_a"] for r in v), sum(r["vol_b"] for r in v)) for k, v in pairs.items()}
    markets = defaultdict(list)  # item -> [(other item, units of item, units of other)]
    for (a, b), (va, vb) in tot.items():
        markets[a].append((b, va, vb))
        markets[b].append((a, vb, va))
    val, vol = {DIVINE: 1.0}, {DIVINE: math.inf}

    def value(items, known):
        """Value the items that trade against `known` ones; all from the same known values."""
        found = {}
        for i in items:
            best = max(((units, paid * val[k]) for k, units, paid in markets[i] if k in known), default=None)
            if best:
                found[i] = best
        for i, (units, div) in found.items():
            val[i], vol[i] = div / units, div
        return found

    while value([h for h in HUBS if h in markets and h not in val], set(val)):
        pass  # twice at most: a hub without a Divine market is valued through the other one
    known = set(val)
    while value([i for i in markets if i not in val], known):
        known = set(val)  # after the hubs: whatever has a value by now
    return val, vol


def _median(xs):
    return statistics.median(xs) if xs else None


def pair_stats(rows, window_hours: int, min_vol: float = 0.0):
    """Per-pair flip metrics over the window. Volumes are in Divine Orbs."""
    pairs = _aggregate(rows)
    val = value_items(pairs)
    if not pairs:
        return [], val
    latest_hour = max(r["hour"] for r in rows)
    out = []
    for (a, b), hrs in pairs.items():
        if a not in val or b not in val:
            continue
        # Orient: price of the more valuable item ("hi") counted in the cheaper one ("lo").
        hi_item, lo_item = (a, b) if val[a] >= val[b] else (b, a)
        flip = hi_item == a  # stored rates are a per b; invert when a is the valuable one

        def oriented(rate):
            if rate is None or rate <= 0:
                return None
            return 1 / rate if flip else rate

        va = sum(r["vol_a"] for r in hrs)
        vb = sum(r["vol_b"] for r in hrs)
        vol_div = (va * val[a] + vb * val[b]) / 2
        vol_h = vol_div / window_hours
        if vol_h < min_vol:
            continue

        vwap = oriented(va / vb)
        last = hrs[-1]
        recent = oriented(last["vol_a"] / last["vol_b"])
        last_rate = recent if last["hour"] == latest_hour else None

        # Edge: per hour, distance from the average to the *nearer* extreme trade.
        # One side is often a fat-finger fill (e.g. 1 Divine for 25 Exalted), the
        # nearer side shows how far from average real trades happened.
        edges, avgs = [], []
        for r in hrs:
            avg = r["vol_a"] / r["vol_b"]
            avgs.append(avg)
            if r["lo_rate"] and r["hi_rate"]:
                e = min(avg / r["lo_rate"] - 1, r["hi_rate"] / avg - 1)
                if 0 <= e <= MAX_EDGE:
                    edges.append(e)
        edge = _median(edges)
        # Swing: typical hour-to-hour move of the average rate.
        moves = [abs(y / x - 1) for x, y in zip(avgs, avgs[1:]) if x > 0]
        swing = _median(moves)

        depths = []
        for r in hrs:
            if r["stock_lo_a"] is not None and r["stock_lo_b"] is not None:
                depths.append(min(r["stock_lo_a"] * val[a], r["stock_lo_b"] * val[b]))
        depth = _median(depths)

        score = (edge or 0) * math.sqrt(vol_h)
        out.append({
            "hi": hi_item, "lo": lo_item, "a": a, "b": b,
            "price": vwap,               # lo per hi, window VWAP
            "last": last_rate,           # lo per hi, latest hour average
            "recent": recent,            # lo per hi, average of the last hour it traded in
            "trend": (last_rate / vwap - 1) if last_rate and vwap else None,
            "edge": edge,                # median nearer-extreme distance from average
            "swing": swing,              # median |hour-over-hour change| of the average
            "vol_h": vol_h,              # divine traded per hour (window average)
            "hours": len(hrs),
            "depth": depth,              # median thinnest-side stock, divine
            "score": score,
        })
    out.sort(key=lambda p: p["score"], reverse=True)
    return out, val


def triangles(rows, window_hours: int, min_vol: float, min_gap: float, val: dict,
              max_gap: float = 1.0, limit: int = 200):
    """Find 3-currency loops whose average rates multiply to more than 1.

    Each loop also gets a per-hour check: in how many hours of the window did the
    gap hold in the same direction? Persistent gaps are the interesting ones; a
    one-hour gap is usually timing noise inside the hourly average.
    """
    pairs = _aggregate(rows)
    rate: dict[tuple[str, str], float] = {}  # rate[(x, y)] = y received per 1 x
    hourly: dict[tuple[str, str], dict[int, float]] = {}
    vol_h: dict[frozenset, float] = {}
    adj = defaultdict(set)
    for (a, b), hrs in pairs.items():
        if a not in val or b not in val:
            continue
        va = sum(r["vol_a"] for r in hrs)
        vb = sum(r["vol_b"] for r in hrs)
        v = (va * val[a] + vb * val[b]) / 2 / window_hours
        if v < min_vol:
            continue
        r_ab = va / vb  # a per b
        rate[(b, a)] = r_ab
        rate[(a, b)] = 1 / r_ab
        hourly[(b, a)] = {r["hour"]: r["vol_a"] / r["vol_b"] for r in hrs}
        hourly[(a, b)] = {h: 1 / x for h, x in hourly[(b, a)].items()}
        vol_h[frozenset((a, b))] = v
        adj[a].add(b)
        adj[b].add(a)

    found = []
    for x in adj:
        for y in adj[x]:
            if y <= x:
                continue
            for z in adj[x] & adj[y]:
                if z <= y:
                    continue
                p = rate[(x, y)] * rate[(y, z)] * rate[(z, x)]
                cycle = [x, y, z] if p >= 1 else [x, z, y]
                gap = (p if p >= 1 else 1 / p) - 1
                if gap < min_gap or gap > max_gap:
                    continue
                # Start the loop at a hub currency (or the most valuable item).
                start = next((h for h in HUBS if h in cycle), max(cycle, key=lambda i: val[i]))
                k = cycle.index(start)
                cycle = cycle[k:] + cycle[:k]
                edges = [(cycle[i], cycle[(i + 1) % 3]) for i in range(3)]
                common = set.intersection(*(set(hourly[e]) for e in edges))
                hour_gaps = [math.prod(hourly[e][h] for e in edges) - 1 for h in sorted(common)]
                held = sum(1 for g in hour_gaps if g >= min_gap)
                legs = [{"from": s, "to": t, "rate": rate[(s, t)], "vol_h": vol_h[frozenset((s, t))]}
                        for s, t in edges]
                min_leg = min(leg["vol_h"] for leg in legs)
                persist = held / len(hour_gaps) if hour_gaps else 0
                found.append({
                    "cycle": cycle,
                    "gap": gap,
                    "hour_gaps": hour_gaps,
                    "held": held,
                    "hours": len(hour_gaps),
                    "persist": persist,
                    "legs": legs,
                    "min_vol_h": min_leg,
                    "score": gap * persist * math.sqrt(min_leg),
                })
    found.sort(key=lambda t: t["score"], reverse=True)
    return found[:limit]


def pair_history(rows, hi_item: str, val: dict):
    """Hourly series for one pair, oriented as price of hi_item in the other item."""
    out = []
    for r in rows:
        flip = r["a"] == hi_item

        def o(x):
            return (1 / x if flip else x) if x else None

        lo, hi = o(r["lo_rate"]), o(r["hi_rate"])
        if lo and hi and lo > hi:
            lo, hi = hi, lo
        out.append({
            "hour": r["hour"],
            "avg": o(r["vol_a"] / r["vol_b"]),
            "lo": lo,
            "hi": hi,
            "vol": (r["vol_a"] * val.get(r["a"], 0) + r["vol_b"] * val.get(r["b"], 0)) / 2,
        })
    return out


def _comparison_hour(hours, newest: int, ago: int):
    """End of the period to compare the newest one with: the stored hour closest to `ago` hours back.
    Hours can be missing (the dashboard wasn't running), so periods that are at least half there win.
    None if there's nothing older than the newest period."""
    stored = set(hours)
    span = lambda end: sum(end - k * HOUR in stored for k in range(PERIOD))
    ends = [h for h in stored if h <= newest - PERIOD * HOUR]
    # The oldest stored hours have no full period behind them, so "as far back as possible" isn't one of them.
    target = max(newest - ago * HOUR, min(stored) + (PERIOD - 1) * HOUR)
    return min(ends, key=lambda h: (span(h) < PERIOD / 2, abs(h - target)), default=None)


def inflation(rows, newest: int, ago: int, min_price: float = 1.0):
    """How prices in Divine Orbs changed, for every item now worth more than min_price div.

    Compares the average price over the newest PERIOD hours with that over PERIOD hours ending about
    `ago` hours earlier. An item that didn't trade in the newest period keeps its price of the last 24 h,
    without a change. `thin` marks prices resting on fewer than THIN_UNITS items traded."""
    by_hour = defaultdict(list)
    for r in rows:
        by_hour[r["hour"]].append(r)
    if newest not in by_hour:
        return {"rows": [], "now": None, "before": None, "hubs": {}}

    def period(end, hours=PERIOD):
        found = [h for h in range(end - (hours - 1) * HOUR, end + 1, HOUR) if h in by_hour]
        pairs = _aggregate(r for h in found for r in by_hour[h])
        return [found[0], found[-1] + HOUR], len(found), pairs, *value_items_vol(pairs)

    span, n_hours, pairs, val, vol = period(newest)
    day = period(newest, 24)[3]
    end = _comparison_hour(by_hour, newest, ago)
    old_span, _n, _p, old_val, old_vol = period(end) if end is not None else (None, 0, {}, {}, {})

    def units_traded(pairs):  # item -> units traded, all markets
        out = defaultdict(float)
        for (a, b), rs in pairs.items():
            out[a] += sum(r["vol_a"] for r in rs)
            out[b] += sum(r["vol_b"] for r in rs)
        return out

    traded = units_traded(pairs)

    price = {**day, **val}
    ids = [i for i, v in price.items() if v > min_price and i not in HUBS]
    series = {i: [] for i in ids}
    for h in sorted(by_hour):
        if old_span and h < old_span[0]:
            continue
        hour_pairs = _aggregate(by_hour[h])
        hv, hvol = value_items_vol(hour_pairs)
        n = units_traded(hour_pairs)
        for i in ids:
            if i in hv:  # [hour, price, div traded, enough sold to trust the price]
                series[i].append([h, hv[i], n[i] * hv[i], hvol[i] / hv[i] >= SERIES_UNITS])

    units = lambda i, va, vo: vo[i] / va[i] if i in va else 0.0
    change = lambda i: val[i] / old_val[i] - 1 if i in val and i in old_val else None
    return {
        "rows": [{
            "id": i,
            "now": price[i],
            "before": old_val.get(i),
            "change": change(i),
            "vol_h": traded[i] * price[i] / n_hours,
            "thin": units(i, val, vol) < THIN_UNITS or (end is not None and units(i, old_val, old_vol) < THIN_UNITS),
            "series": series[i],
        } for i in ids],
        "now": span,
        "before": old_span,
        # What one Divine Orb buys: tells dearer items apart from a weaker Divine.
        "hubs": {h: {"now": 1 / val[h], "before": 1 / old_val[h] if h in old_val else None}
                 for h in HUBS if h != DIVINE and h in val},
    }
