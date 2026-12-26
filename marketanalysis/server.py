"""Local HTTP server: JSON API + static dashboard (stdlib only)."""

import ipaddress
import json
import logging
import math
import os
import re
import time
from functools import lru_cache
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from . import analysis, sources, stash
from .collector import Collector
from .store import Store, flip_sold

log = logging.getLogger(__name__)
STATIC = Path(__file__).parent / "static"
CONTENT_TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css",
                 ".ico": "image/x-icon", ".png": "image/png", ".webp": "image/webp"}
HOUR = 3600
MAX_AMOUNT = 1e9  # far beyond any real trade; rejects inf/typos
MAX_BODY = 64 * 1024
MAX_IMAGE = 32 * 1024 * 1024  # a screenshot upload, PNG
STASH_MIN_VOL = 2.0  # div traded in the newest hour below which an item's 24 h price is the better guess
REFRESH_MIN_GAP = 60  # seconds between dashboard-triggered refreshes


class App:
    def __init__(self, store: Store, collector: Collector):
        self.store = store
        self.collector = collector

    # Results are cached per (league, newest stored hour, hour count, params);
    # a new hour changes the key, so stale results simply age out.
    def _key(self):
        lg = self.collector.league
        hours = self.store.hours(lg) if lg else []
        return lg, (hours[-1] if hours else 0), len(hours)

    def _rows(self, league, newest, hours):
        return self.store.markets_since(league, newest - (hours - 1) * HOUR)

    @lru_cache(maxsize=32)
    def _pairs(self, key, hours, min_vol):
        league, newest, _n = key
        return analysis.pair_stats(self._rows(league, newest, hours), hours, min_vol)

    @lru_cache(maxsize=32)
    def _tri(self, key, hours, min_vol, min_gap, max_gap):
        league, newest, _n = key
        _p, val = self._pairs(key, 24, 0.0)  # value items on a stable 24h basis
        return analysis.triangles(self._rows(league, newest, hours), hours, min_vol, min_gap, val, max_gap)

    @lru_cache(maxsize=8)
    def _inflation(self, key, ago):
        league, newest, _n = key
        return analysis.inflation(self._rows(league, newest, ago + analysis.PERIOD), newest, ago)

    def names(self):
        return self.store.items()

    # ---- endpoints -----------------------------------------------------
    def status(self, _q):
        lg = self.collector.league
        hours = self.store.hours(lg) if lg else []
        return {
            "league": lg,
            "collector": self.collector.status,
            "hours": len(hours),
            "first_hour": hours[0] if hours else None,
            "last_hour": hours[-1] if hours else None,
            "history_hours": self.collector.history_hours,
            "now": int(time.time()),
        }

    def pairs(self, q):
        hours = _int(q, "hours", 24, 1, 168)
        min_vol = _float(q, "min_vol", 1.0)
        max_gold = _float(q, "max_gold", 0.0)  # most gold per div of profit; 0 = no limit
        key = self._key()
        if not key[0] or not key[1]:
            return {"pairs": [], "items": {}}
        stats, val = self._pairs(key, hours, min_vol)
        search = q.get("q", [""])[0].strip().lower()
        cat = q.get("cat", [""])[0]
        if cat and cat not in sources.CATEGORY_KEYS:
            raise ValueError("unknown category")
        pay = q.get("pay", [""])[0]  # only pairs traded against this hub currency
        if pay and pay not in sources.HUBS:
            raise ValueError("pay must be Divine, Exalted or Chaos")
        names = self.names()
        res = []
        counts = dict.fromkeys(sources.CATEGORY_KEYS, 0)
        for p in stats:
            hn, ln = _name(names, p["hi"]), _name(names, p["lo"])
            if search and search not in hn.lower() and search not in ln.lower():
                continue
            if pay and pay not in (p["hi"], p["lo"]):
                continue
            rt = _round_trip_gold(names, val, [p["hi"], p["lo"]])
            p = {**p, "gold_rt": rt, "gold_per_div": rt / p["edge"] if rt is not None and p["edge"] else None}
            if max_gold and (p["gold_per_div"] is None or p["gold_per_div"] > max_gold):
                continue
            cats = _pair_categories(names, p["hi"], p["lo"])
            for c in cats:
                counts[c] += 1
            if cat and cat not in cats:
                continue
            res.append(p)
        used = {i for p in res for i in (p["hi"], p["lo"])}
        # The best score at this window and minimum, whatever the other filters: the top of the 0-100 scale.
        best = max((p["score"] for p in stats), default=0)
        return {"pairs": res, "items": _items(names, used, val), "categories": counts, "best_score": best}

    def triangles(self, q):
        hours = _int(q, "hours", 6, 1, 24)
        min_vol = _float(q, "min_vol", 20.0)
        min_gap = _float(q, "min_gap", 1.0) / 100
        max_gap = _float(q, "max_gap", 50.0) / 100
        key = self._key()
        if not key[0] or not key[1]:
            return {"triangles": [], "items": {}}
        tri = self._tri(key, hours, min_vol, min_gap, max_gap)
        _p, val = self._pairs(key, 24, 0.0)
        names = self.names()
        out = []
        for t in tri:
            rt = _round_trip_gold(names, val, t["cycle"])
            out.append({**t, "gold_rt": rt, "gold_per_div": rt / t["gap"] if rt is not None and t["gap"] else None})
        used = {i for t in out for i in t["cycle"]}
        return {"triangles": out, "items": _items(names, used, val)}

    def pair(self, q):
        a, b = sorted([q.get("a", [""])[0], q.get("b", [""])[0]])
        hours = _int(q, "hours", 72, 1, 168)
        key = self._key()
        if not key[0] or not key[1]:
            return {"history": []}
        league, newest, _n = key
        _p, val = self._pairs(key, 24, 0.0)
        hi_item = a if val.get(a, 0) >= val.get(b, 0) else b
        lo_item = b if hi_item == a else a
        rows = self.store.pair_history(league, a, b, newest - (hours - 1) * HOUR)
        return {
            "hi": hi_item, "lo": lo_item,
            "history": analysis.pair_history(rows, hi_item, val),
            "items": _items(self.names(), {a, b}, val),
        }

    def items(self, _q):
        key = self._key()
        if not key[0] or not key[1]:
            return {"items": {}}
        _p, val = self._pairs(key, 24, 0.0)
        return {"items": _items(self.names(), set(val), val)}

    def inflation(self, q):
        """Price changes in div of everything worth more than 1 div; `ago` = hours back to compare with."""
        ago = _int(q, "ago", 24, analysis.PERIOD, 168)
        key = self._key()
        if not key[0] or not key[1]:
            return {"rows": [], "now": None, "before": None, "hubs": {}, "items": {}}
        res = self._inflation(key, ago)
        val = {r["id"]: r["now"] for r in res["rows"]}
        return {**res, "items": _items(self.names(), set(val), val)}

    # ---- stash value ---------------------------------------------------
    def stash_prices(self, _q):
        """Prices for valuing a stash: every item's value in div from the newest hour's trades alone. An
        item that didn't trade that hour, or barely, falls back to its 24 h value, and is marked so."""
        key = self._key()
        if not key[0] or not key[1]:
            return {"items": {}, "basis": {}, "hour": None, "chaos": sources.CHAOS, "divine": sources.DIVINE}
        last, vol = analysis.value_items_vol(analysis._aggregate(self._rows(key[0], key[1], 1)))
        last = {i: v for i, v in last.items() if vol[i] >= STASH_MIN_VOL}
        day = self._pairs(key, 24, 0.0)[1]
        val = {**day, **last}
        return {
            "items": _items(self.names(), set(val), val),
            "basis": {i: "1h" if i in last else "24h" for i in val},
            "hour": key[1],
            "chaos": sources.CHAOS,
            "divine": sources.DIVINE,
        }

    def read_stash(self, data: bytes):
        """Read a currency-tab screenshot. Each slot gets the exchange id of its item (None if unknown)."""
        res = stash.read_stash(data)
        by_name = {n["name"]: i for i, n in self.names().items() if n.get("name")}
        for sl in res["slots"]:
            sl["item"] = by_name.get(sl["name"]) if sl["name"] else None
        return res

    # ---- flips ---------------------------------------------------------
    def flips(self, _q):
        lg = self.collector.league
        rows = self.store.query("SELECT * FROM flips WHERE league=? ORDER BY created_at DESC", (lg,))
        key = self._key()
        val = self._pairs(key, 24, 0.0)[1] if key[0] and key[1] else {}
        names = self.names()
        out = []
        for r in rows:
            f = dict(r)
            bv, tv = val.get(f["base"]), val.get(f["target"])
            # Each part of the item costs its share of what was paid: buying 90 for 10c and selling
            # 70 of them for 10c makes 10 - 10 * 70/90 = +2.22c, with 20 still held.
            sold = flip_sold(r)
            left = f["qty"] - sold
            if left <= f["qty"] * 1e-9:
                left = 0.0
            cost = f["spent"] / f["qty"]
            f["sold_qty"], f["left"] = sold, left
            f["realised"] = (f["received"] or 0.0) - cost * sold if sold else None
            # Estimate for what is still held: what it is worth now, in base, minus its share of the cost.
            f["unrealised"] = left * tv / bv - cost * left if left and bv and tv else None
            f["realised_div"] = f["realised"] * bv if f["realised"] is not None and bv else None
            f["unrealised_div"] = f["unrealised"] * bv if f["unrealised"] is not None and bv else None
            # Gold: the buy order paid per unit of the item bought, each sale per unit of base received.
            gt, gb = _gold(names, f["target"]), _gold(names, f["base"])
            f["gold"] = gt * f["qty"] + gb * (f["received"] or 0.0) if gt is not None and gb is not None else None
            out.append(f)
        used = {i for f in out for i in (f["base"], f["target"])}
        return {"flips": out, "items": _items(names, used, val)}

    def add_flip(self, body):
        for k in ("base", "target", "spent", "qty"):
            if k not in body or body[k] in ("", None):
                raise ValueError(f"missing {k}")
        spent, qty = _amount(body["spent"], "spent"), _amount(body["qty"], "qty")
        received = body.get("received")
        received = _amount(received, "received", allow_zero=True) if received not in (None, "") else None
        now = int(time.time())
        done = received is not None  # a sale entered with the flip is a sale of all of it
        fid = self.store.execute(
            "INSERT INTO flips (created_at, league, base, target, spent, qty, received, sold_qty, closed_at, note) "
            "VALUES (?,?,?,?,?,?,?,?,?,?)",
            (now, self.collector.league, str(body["base"])[:200], str(body["target"])[:200], spent, qty, received,
             qty if done else None, now if done else None, str(body.get("note", ""))[:500]),
        )
        return {"id": fid}

    def sell_flip(self, fid, body):
        """Record a sale: `qty` of the item (left out = everything still held) for `received` base."""
        qty = body.get("qty")
        qty = _amount(qty, "qty") if qty not in (None, "") else None
        if body.get("received") in (None, ""):
            raise ValueError("missing received")
        received = _amount(body["received"], "received", allow_zero=True)
        self.store.sell_flip(fid, qty, received)
        return {"ok": True}

    def split_flip(self, fid, body):
        """Split a partly filled buy: `qty` of the item filled (for `spent` base, default: the flip's ratio);
        the rest becomes a new flip at `ratio` base per item (default: the flip's ratio), or exactly
        `rest_qty` for `rest_spent` when given."""
        rows = self.store.query("SELECT qty, spent FROM flips WHERE id=?", (fid,))
        if not rows:
            raise ValueError("this flip no longer exists")
        if body.get("qty") in (None, ""):
            raise ValueError("missing qty")
        opt = lambda k, zero=False: _amount(body[k], k, allow_zero=zero) if body.get(k) not in (None, "") else None
        s = split_amounts(rows[0]["qty"], rows[0]["spent"], _amount(body["qty"], "qty"),
                          opt("spent"), opt("ratio"))
        if (rq := opt("rest_qty", True)) is not None:
            s["rest_qty"] = rq
        if (rs := opt("rest_spent", True)) is not None:
            s["rest_spent"] = rs
        if s["rest_qty"] > 0 and not s["rest_spent"] > 0:
            raise ValueError("rest_spent must be a positive number")
        s["new_id"] = self.store.split_flip(fid, s["qty"], s["spent"], s["rest_qty"], s["rest_spent"])
        return s

    def delete_flip(self, fid):
        self.store.execute("DELETE FROM flips WHERE id=?", (fid,))
        return {"ok": True}


def _name(names, item_id):
    n = names.get(item_id)
    return n["name"] if n else item_id.rsplit("/", 1)[-1]


def _items(names, ids, val):
    out = {}
    for i in ids:
        n = names.get(i) or {}
        out[i] = {"name": n.get("name") or i.rsplit("/", 1)[-1], "icon": n.get("icon"), "div": val.get(i),
                  "cat": n.get("cat"), "gold": n.get("gold")}
    return out


def _gold(names, i):
    return (names.get(i) or {}).get("gold")


def _round_trip_gold(names, val, cycle):
    """Gold paid to trade 1 div's worth around a cycle of items and back to the first: a pair
    (buy one side, sell it back) or a three-step loop. Each order pays the gold fee of the item it
    wants, per unit, so a step into item X costs gold(X) / div value of X per div traded."""
    total = 0.0
    for i in cycle:
        g, v = _gold(names, i), val.get(i)
        if g is None or not v:
            return None
        total += g / v
    return total


def _pair_categories(names, a, b):
    """Exchange categories a pair belongs to. Currency is what other items are paid with, so a pair
    with currency on one side belongs to the other side's category: "Essence for Regal Orb" is an
    Essences pair, not also a Currency one. Two currencies make a Currency pair; two other items
    count for both their categories."""
    cat = lambda i: (names.get(i) or {}).get("cat") or ("currency" if i in sources.HUBS else None)
    ca, cb = cat(a), cat(b)
    if ca == "currency" and cb == "currency":
        return {"currency"}
    return {c for c in ([cb] if ca == "currency" else [ca] if cb == "currency" else [ca, cb]) if c}


def _amount(v, name, allow_zero=False):
    """Parse a user-entered amount: finite, non-negative (positive unless allow_zero), bounded."""
    if isinstance(v, bool):
        raise ValueError(f"{name} must be a number")
    try:
        x = float(v)
    except (TypeError, ValueError):
        raise ValueError(f"{name} must be a number") from None
    if not math.isfinite(x) or x > MAX_AMOUNT or x < 0 or (x == 0 and not allow_zero):
        raise ValueError(f"{name} must be a {'non-negative' if allow_zero else 'positive'} number up to {MAX_AMOUNT:g}")
    return x


def _whole(x):
    """Exchange orders take whole numbers: round to one, unless that would make it 0."""
    r = math.floor(x + 0.5)
    return float(r) if r >= 1 else x


def split_amounts(total_qty, total_spent, qty, spent=None, ratio=None):
    """The amounts of a flip split after a partial fill: a buy of `total_qty` item for `total_spent` base
    of which `qty` filled. The filled part costs `spent` (default: its share at the flip's ratio); the
    rest, `total_qty - qty` item, is priced at `ratio` base per item (default: the flip's own ratio).
    Base amounts are rounded to whole numbers, as the exchange wants them.

    100 Z for 200 X, 33 filled: 33 Z for 66 X, and the rest 67 Z for 134 X (or 141 X at ratio 2.1)."""
    if not 0 < qty < total_qty:
        raise ValueError(f"the filled part must be more than 0 and less than {total_qty:g}")
    own = total_spent / total_qty
    rest_qty = total_qty - qty
    return {
        "qty": qty,
        "spent": spent if spent is not None else _whole(qty * own),
        "rest_qty": rest_qty,
        "rest_spent": _whole(rest_qty * (ratio if ratio is not None else own)),
    }


def _is_loopback(host):
    if host == "localhost":
        return True
    try:
        return ipaddress.ip_address(host.strip("[]")).is_loopback
    except ValueError:
        return False


def _int(q, k, default, lo, hi):
    try:
        return max(lo, min(hi, int(q.get(k, [default])[0])))
    except ValueError:
        return default


def _float(q, k, default):
    try:
        x = float(q.get(k, [default])[0])
        return max(0.0, x) if math.isfinite(x) else default
    except ValueError:
        return default


def make_handler(app: App, port: int, local_only: bool):
    # Host names the dashboard answers to on loopback; anything else is DNS rebinding.
    local_hosts = {f"{h}:{port}" for h in ("127.0.0.1", "localhost", "[::1]")}
    last_refresh = [0.0]
    get_routes = {
        "/api/status": app.status,
        "/api/pairs": app.pairs,
        "/api/triangles": app.triangles,
        "/api/pair": app.pair,
        "/api/items": app.items,
        "/api/inflation": app.inflation,
        "/api/flips": app.flips,
        "/api/stash/prices": app.stash_prices,
    }

    class Handler(BaseHTTPRequestHandler):
        server_version = "MarketAnalysis"

        def log_message(self, fmt, *args):
            log.debug(fmt, *args)

        def _send(self, status, body: bytes, ctype="application/json"):
            self.send_response(status)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def _json(self, obj, status=HTTPStatus.OK):
            self._send(status, json.dumps(obj, allow_nan=False).encode())

        def _body(self):
            # Requiring application/json forces a CORS preflight for cross-site requests.
            ctype = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
            if ctype != "application/json":
                raise ValueError("Content-Type must be application/json")
            try:
                n = int(self.headers.get("Content-Length") or 0)
            except ValueError:
                raise ValueError("bad Content-Length") from None
            if n < 0 or n > MAX_BODY:
                raise ValueError("request body too large")
            body = json.loads(self.rfile.read(n) or b"{}") if n else {}
            if not isinstance(body, dict):
                raise ValueError("body must be a JSON object")
            return body

        def _image(self):
            """A PNG upload. Requiring image/png (not a form type) forces a CORS preflight cross-site."""
            ctype = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
            if ctype != "image/png":
                raise ValueError("send the screenshot as a PNG image (Content-Type: image/png)")
            try:
                n = int(self.headers.get("Content-Length") or 0)
            except ValueError:
                raise ValueError("bad Content-Length") from None
            if n <= 0 or n > MAX_IMAGE:
                raise ValueError(f"the screenshot must be a PNG of at most {MAX_IMAGE // (1024 * 1024)} MB")
            return self.rfile.read(n)

        def _allowed(self):
            """Block DNS rebinding (Host) and cross-site requests (Origin)."""
            host = (self.headers.get("Host") or "").lower()
            if local_only and host not in local_hosts:
                self._json({"error": "forbidden host"}, HTTPStatus.FORBIDDEN)
                return False
            # Browsers send Origin on every cross-site request (and on same-site POST/DELETE);
            # a missing Origin means a non-browser client such as curl, which is fine.
            origin = self.headers.get("Origin")
            if origin is not None and origin.lower() != f"http://{host}":
                self._json({"error": "forbidden origin"}, HTTPStatus.FORBIDDEN)
                return False
            return True

        def _guard(self, fn, *a):
            try:
                self._json(fn(*a))
            except (ValueError, KeyError, TypeError) as e:
                self._json({"error": str(e)}, HTTPStatus.BAD_REQUEST)
            except Exception:
                log.exception("request failed")
                self._json({"error": "internal error (see server log)"}, HTTPStatus.INTERNAL_SERVER_ERROR)

        def do_GET(self):
            if not self._allowed():
                return
            u = urlsplit(self.path)
            if u.path in get_routes:
                return self._guard(get_routes[u.path], parse_qs(u.query))
            path = "index.html" if u.path in ("/", "") else u.path.lstrip("/")
            f = (STATIC / path).resolve()
            if STATIC.resolve() not in f.parents or not f.is_file():
                return self._send(HTTPStatus.NOT_FOUND, b"not found", "text/plain")
            self._send(HTTPStatus.OK, f.read_bytes(), CONTENT_TYPES.get(f.suffix, "application/octet-stream"))

        def do_POST(self):
            if not self._allowed():
                return
            path = urlsplit(self.path).path
            if path == "/api/refresh":
                now = time.monotonic()
                if now - last_refresh[0] >= REFRESH_MIN_GAP:
                    last_refresh[0] = now
                    app.collector.refresh_now()
                return self._json({"ok": True})
            if path == "/api/flips":
                return self._guard(lambda: app.add_flip(self._body()))
            if path == "/api/stash":
                return self._guard(lambda: app.read_stash(self._image()))
            m = re.fullmatch(r"/api/flips/(\d+)/(sell|close)", path)  # close: the old name, sells everything left
            if m:
                return self._guard(lambda: app.sell_flip(int(m.group(1)), self._body()))
            m = re.fullmatch(r"/api/flips/(\d+)/split", path)
            if m:
                return self._guard(lambda: app.split_flip(int(m.group(1)), self._body()))
            self._json({"error": "not found"}, HTTPStatus.NOT_FOUND)

        def do_DELETE(self):
            if not self._allowed():
                return
            m = re.fullmatch(r"/api/flips/(\d+)", urlsplit(self.path).path)
            if m:
                return self._guard(app.delete_flip, int(m.group(1)))
            self._json({"error": "not found"}, HTTPStatus.NOT_FOUND)

    return Handler


class Server(ThreadingHTTPServer):
    # On Windows this option lets a second program take a port that is already in use.
    allow_reuse_address = os.name != "nt"


def make_server(store: Store, collector: Collector, host: str, port: int) -> Server:
    app = App(store, collector)
    local_only = _is_loopback(host)
    if not local_only:
        log.warning(
            "binding to %s: the dashboard has no login, so anyone who can reach this address "
            "can read and change your flips", host)
    return Server((host, port), make_handler(app, port, local_only))


def serve(store: Store, collector: Collector, host: str, port: int) -> None:
    httpd = make_server(store, collector, host, port)
    log.info("dashboard on http://%s:%d", host, port)
    try:
        httpd.serve_forever()
    finally:
        httpd.server_close()
