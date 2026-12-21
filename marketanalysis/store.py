"""SQLite storage for hourly exchange digests, item names and the flip log."""

import sqlite3
import threading
import time
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);

CREATE TABLE IF NOT EXISTS hours (
    league TEXT NOT NULL,
    hour INTEGER NOT NULL,          -- unix timestamp of the hour start (UTC)
    fetched_at INTEGER NOT NULL,
    PRIMARY KEY (league, hour)
);

-- One row per traded pair per hour. a < b (sorted ids).
-- Rates are expressed as "a per b" = qty_a / qty_b.
CREATE TABLE IF NOT EXISTS markets (
    league TEXT NOT NULL,
    hour INTEGER NOT NULL,
    a TEXT NOT NULL,
    b TEXT NOT NULL,
    vol_a INTEGER NOT NULL,
    vol_b INTEGER NOT NULL,
    lo_rate REAL,                  -- lowest observed a/b in the hour
    hi_rate REAL,                  -- highest observed a/b in the hour
    stock_lo_a INTEGER, stock_lo_b INTEGER,
    stock_hi_a INTEGER, stock_hi_b INTEGER,
    PRIMARY KEY (league, hour, a, b)
);
CREATE INDEX IF NOT EXISTS markets_pair ON markets (league, a, b, hour);

CREATE TABLE IF NOT EXISTS items (
    id TEXT PRIMARY KEY,           -- Metadata/Items/... path
    name TEXT NOT NULL,
    item_class TEXT,
    icon TEXT,
    category TEXT,                 -- exchange tab, a key of sources.CATEGORIES
    gold INTEGER                   -- gold fee per unit when bought on the exchange
);

CREATE TABLE IF NOT EXISTS flips (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at INTEGER NOT NULL,
    league TEXT NOT NULL,
    base TEXT NOT NULL,            -- item id you paid with and want back
    target TEXT NOT NULL,          -- item id you bought
    spent REAL NOT NULL,           -- base spent
    qty REAL NOT NULL,             -- target received
    received REAL,                 -- base received from sales so far (NULL = nothing sold)
    sold_qty REAL,                 -- target sold so far (NULL with received set = all of it)
    closed_at INTEGER,             -- set once everything is sold
    note TEXT
);
"""


class Store:
    def __init__(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self._conn = sqlite3.connect(path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._lock = threading.RLock()
        with self._lock:
            self._conn.executescript(SCHEMA)
            cols = {r[1] for r in self._conn.execute("PRAGMA table_info(items)")}
            if "category" not in cols:  # databases made before categories existed
                self._conn.execute("ALTER TABLE items ADD COLUMN category TEXT")
            if "gold" not in cols:  # databases made before gold fees were tracked
                self._conn.execute("ALTER TABLE items ADD COLUMN gold INTEGER")
            cols = {r[1] for r in self._conn.execute("PRAGMA table_info(flips)")}
            if "sold_qty" not in cols:  # databases made before partial sales existed
                self._conn.execute("ALTER TABLE flips ADD COLUMN sold_qty REAL")
            self._conn.commit()

    # ---- generic -------------------------------------------------------
    def query(self, sql: str, params=()) -> list[sqlite3.Row]:
        with self._lock:
            return self._conn.execute(sql, params).fetchall()

    def execute(self, sql: str, params=()) -> int:
        with self._lock:
            cur = self._conn.execute(sql, params)
            self._conn.commit()
            return cur.lastrowid

    def sell_flip(self, fid: int, qty, received: float) -> None:
        """Record a sale of `qty` of a flip's item (None = all that is left) for `received` base.
        Several sales add up; the flip closes once everything is sold."""
        with self._lock:
            row = self._conn.execute("SELECT qty, sold_qty, received FROM flips WHERE id=?", (fid,)).fetchone()
            if row is None:
                raise ValueError("this flip no longer exists")
            total = row["qty"]
            left = total - flip_sold(row)
            if left <= total * 1e-9:
                raise ValueError("this flip is already fully sold")
            if qty is None:
                qty = left
            if qty > left * (1 + 1e-9):
                raise ValueError(f"only {left:g} left to sell")
            sold = flip_sold(row) + qty
            done = total - sold <= total * 1e-9
            self._conn.execute(
                "UPDATE flips SET sold_qty=?, received=?, closed_at=? WHERE id=?",
                (total if done else sold, (row["received"] or 0.0) + received, int(time.time()) if done else None, fid),
            )
            self._conn.commit()

    def split_flip(self, fid: int, qty: float, spent: float, rest_qty: float, rest_spent: float):
        """Split a flip whose buy order only partly filled: it keeps `qty` of the item for `spent` base,
        and the rest becomes a new open flip of `rest_qty` for `rest_spent` (none if rest_qty is 0).
        Sales already recorded stay on the original, so it must keep at least what was sold.
        Returns the new flip's id, or None."""
        with self._lock:
            row = self._conn.execute("SELECT * FROM flips WHERE id=?", (fid,)).fetchone()
            if row is None:
                raise ValueError("this flip no longer exists")
            total, sold = row["qty"], flip_sold(row)
            if total - sold <= total * 1e-9:
                raise ValueError("this flip is already fully sold")
            if qty >= total * (1 - 1e-9):
                raise ValueError(f"the filled part must be less than the {total:g} of the flip")
            if qty < sold * (1 - 1e-9):
                raise ValueError(f"{sold:g} of this flip are already sold; the filled part can't be less")
            now = int(time.time())
            done = qty - sold <= qty * 1e-9  # everything filled is already sold: the original closes
            self._conn.execute(
                "UPDATE flips SET qty=?, spent=?, sold_qty=?, closed_at=? WHERE id=?",
                (qty, spent, qty if done else row["sold_qty"], now if done else None, fid),
            )
            new_id = None
            if rest_qty > 0:
                new_id = self._conn.execute(
                    "INSERT INTO flips (created_at, league, base, target, spent, qty, received, sold_qty, closed_at, note) "
                    "VALUES (?,?,?,?,?,?,NULL,NULL,NULL,?)",
                    (now, row["league"], row["base"], row["target"], rest_spent, rest_qty, row["note"]),
                ).lastrowid
            self._conn.commit()
            return new_id

    def get_meta(self, key: str, default=None):
        rows = self.query("SELECT value FROM meta WHERE key=?", (key,))
        return rows[0]["value"] if rows else default

    def set_meta(self, key: str, value) -> None:
        self.execute("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)", (key, str(value)))

    # ---- hours / markets ----------------------------------------------
    def has_hour(self, league: str, hour: int) -> bool:
        return bool(self.query("SELECT 1 FROM hours WHERE league=? AND hour=?", (league, hour)))

    def save_hour(self, league: str, hour: int, rows: list[tuple]) -> None:
        with self._lock:
            self._conn.executemany(
                "INSERT OR REPLACE INTO markets VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                [(league, hour, *r) for r in rows],
            )
            self._conn.execute(
                "INSERT OR REPLACE INTO hours VALUES (?,?,?)", (league, hour, int(time.time()))
            )
            self._conn.commit()

    def hours(self, league: str) -> list[int]:
        return [r["hour"] for r in self.query("SELECT hour FROM hours WHERE league=? ORDER BY hour", (league,))]

    def markets_since(self, league: str, since_hour: int) -> list[sqlite3.Row]:
        return self.query(
            "SELECT * FROM markets WHERE league=? AND hour>=? ORDER BY hour", (league, since_hour)
        )

    def pair_history(self, league: str, a: str, b: str, since_hour: int) -> list[sqlite3.Row]:
        return self.query(
            "SELECT * FROM markets WHERE league=? AND a=? AND b=? AND hour>=? ORDER BY hour",
            (league, a, b, since_hour),
        )

    def prune(self, league: str, before_hour: int) -> None:
        with self._lock:
            self._conn.execute("DELETE FROM markets WHERE league=? AND hour<?", (league, before_hour))
            self._conn.execute("DELETE FROM hours WHERE league=? AND hour<?", (league, before_hour))
            self._conn.commit()

    # ---- items ---------------------------------------------------------
    def save_items(self, items: list[tuple]) -> None:
        with self._lock:
            self._conn.executemany(
                "INSERT INTO items (id, name, item_class) VALUES (?,?,?) "
                "ON CONFLICT(id) DO UPDATE SET name=excluded.name, item_class=excluded.item_class",
                items,
            )
            self._conn.commit()

    def save_icons(self, icons: dict[str, str]) -> None:
        with self._lock:
            self._conn.executemany(
                "UPDATE items SET icon=? WHERE name=?", [(url, name) for name, url in icons.items()]
            )
            self._conn.commit()

    def save_categories(self, cats: dict[str, str]) -> None:
        with self._lock:
            self._conn.executemany(
                "UPDATE items SET category=? WHERE name=?", [(key, name) for name, key in cats.items()]
            )
            self._conn.commit()

    def save_gold(self, fees: dict[str, int]) -> None:
        with self._lock:
            self._conn.executemany("UPDATE items SET gold=? WHERE name=?", [(g, n) for n, g in fees.items()])
            self._conn.commit()

    def items(self) -> dict[str, dict]:
        return {
            r["id"]: {"name": r["name"], "cls": r["item_class"], "icon": r["icon"], "cat": r["category"], "gold": r["gold"]}
            for r in self.query("SELECT * FROM items")
        }


def flip_sold(row) -> float:
    """How much of a flip's item has been sold. Flips saved before partial sales existed have no
    sold_qty: a received amount there means everything was sold."""
    if row["sold_qty"] is not None:
        return min(row["sold_qty"], row["qty"])
    return row["qty"] if row["received"] is not None else 0.0
