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


def _aggregate(rows):
    """Group rows by pair -> list of per-hour dicts."""
    pairs = defaultdict(list)
    for r in rows:
        pairs[(r["a"], r["b"])].append(r)
    return pairs


def value_items(pairs) -> dict[str, float]:
    """Value every item in Divine Orbs by walking the most-traded pairs from Divine outwards."""
    tot = {k: (sum(r["vol_a"] for r in v), sum(r["vol_b"] for r in v)) for k, v in pairs.items()}
    val = {DIVINE: 1.0}
    for _ in range(6):
        cand: dict[str, tuple[float, float]] = {}
        for (a, b), (va, vb) in tot.items():
            if (a in val) == (b in val):
                continue
            known, other = (a, b) if a in val else (b, a)
            vk, vo = (va, vb) if known == a else (vb, va)
            weight = vk * val[known]  # traded volume, in divine
            price = weight / vo  # divine per unit of `other`
            if other not in cand or weight > cand[other][0]:
                cand[other] = (weight, price)
        if not cand:
            break
        for item, (_w, price) in cand.items():
            val[item] = price
    return val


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
        last_rate = oriented(last["vol_a"] / last["vol_b"]) if last["hour"] == latest_hour else None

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
