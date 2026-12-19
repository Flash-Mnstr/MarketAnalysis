import sqlite3
import tempfile
import unittest
from pathlib import Path

from marketanalysis.store import Store, flip_sold


class StoreTestCase(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.path = Path(self._tmp.name) / "sub" / "test.db"

    def tearDown(self):
        if hasattr(self, "store"):
            self.store._conn.close()  # Windows can't delete an open database
        self._tmp.cleanup()

    def open(self):
        self.store = Store(self.path)
        return self.store


class SchemaTest(StoreTestCase):
    def test_creates_the_folder_and_tables(self):
        s = self.open()
        self.assertTrue(self.path.exists())
        tables = {r["name"] for r in s.query("SELECT name FROM sqlite_master WHERE type='table'")}
        self.assertLessEqual({"meta", "hours", "markets", "items", "flips"}, tables)

    def test_adds_missing_columns_to_old_databases(self):
        self.path.parent.mkdir(parents=True)
        old = sqlite3.connect(self.path)
        old.executescript("""
            CREATE TABLE items (id TEXT PRIMARY KEY, name TEXT NOT NULL, item_class TEXT, icon TEXT);
            CREATE TABLE flips (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at INTEGER NOT NULL,
                league TEXT NOT NULL, base TEXT NOT NULL, target TEXT NOT NULL, spent REAL NOT NULL,
                qty REAL NOT NULL, received REAL, closed_at INTEGER, note TEXT);
            INSERT INTO items VALUES ('i1', 'Old Orb', 'Currency', NULL);
        """)
        old.close()
        s = self.open()
        cols = lambda t: {r[1] for r in s.query(f"PRAGMA table_info({t})")}
        self.assertLessEqual({"category", "gold"}, cols("items"))
        self.assertIn("sold_qty", cols("flips"))
        self.assertEqual(s.items()["i1"]["name"], "Old Orb")

    def test_reopening_keeps_data(self):
        self.open().set_meta("league", "Test")
        self.store._conn.close()
        self.assertEqual(self.open().get_meta("league"), "Test")


class MetaTest(StoreTestCase):
    def test_get_and_set(self):
        s = self.open()
        self.assertEqual(s.get_meta("x", "default"), "default")
        s.set_meta("x", 5)
        self.assertEqual(s.get_meta("x"), "5")  # stored as text
        s.set_meta("x", 6)
        self.assertEqual(s.get_meta("x"), "6")


class HoursTest(StoreTestCase):
    def market(self, a="A", b="B", va=10, vb=20):
        return (a, b, va, vb, 0.4, 0.6, 1, 2, 3, 4)

    def test_save_and_read(self):
        s = self.open()
        s.save_hour("L", 7200, [self.market()])
        s.save_hour("L", 3600, [self.market(), self.market("A", "C")])
        s.save_hour("Other", 0, [self.market()])
        self.assertTrue(s.has_hour("L", 3600))
        self.assertFalse(s.has_hour("L", 0))
        self.assertEqual(s.hours("L"), [3600, 7200])
        rows = s.markets_since("L", 3600)
        self.assertEqual([r["hour"] for r in rows], [3600, 3600, 7200])
        self.assertEqual(dict(rows[-1]), {
            "league": "L", "hour": 7200, "a": "A", "b": "B", "vol_a": 10, "vol_b": 20, "lo_rate": 0.4,
            "hi_rate": 0.6, "stock_lo_a": 1, "stock_lo_b": 2, "stock_hi_a": 3, "stock_hi_b": 4})
        self.assertEqual([r["hour"] for r in s.pair_history("L", "A", "B", 0)], [3600, 7200])
        self.assertEqual(len(s.markets_since("L", 7200)), 1)

    def test_saving_an_hour_again_replaces_its_rows(self):
        s = self.open()
        s.save_hour("L", 0, [self.market(va=10)])
        s.save_hour("L", 0, [self.market(va=99)])
        rows = s.markets_since("L", 0)
        self.assertEqual([r["vol_a"] for r in rows], [99])

    def test_prune_only_touches_older_hours_of_that_league(self):
        s = self.open()
        for h in (0, 3600, 7200):
            s.save_hour("L", h, [self.market()])
        s.save_hour("Other", 0, [self.market()])
        s.prune("L", 3600)
        self.assertEqual(s.hours("L"), [3600, 7200])
        self.assertEqual([r["hour"] for r in s.markets_since("L", 0)], [3600, 7200])
        self.assertEqual(s.hours("Other"), [0])


class ItemsTest(StoreTestCase):
    def test_items_and_their_extras(self):
        s = self.open()
        s.save_items([("i1", "Chaos Orb", "Currency"), ("i2", "Rune", None)])
        s.save_items([("i1", "Chaos Orb", "Stackable Currency")])  # upsert
        s.save_icons({"Chaos Orb": "https://example.invalid/c.png", "Missing": "x"})
        s.save_categories({"Chaos Orb": "currency", "Rune": "runes"})
        s.save_gold({"Rune": 30})
        self.assertEqual(s.items(), {
            "i1": {"name": "Chaos Orb", "cls": "Stackable Currency", "icon": "https://example.invalid/c.png",
                   "cat": "currency", "gold": None},
            "i2": {"name": "Rune", "cls": None, "icon": None, "cat": "runes", "gold": 30},
        })


class FlipsTest(StoreTestCase):
    def add(self, qty=90.0, spent=10.0, received=None, sold_qty=None):
        return self.store.execute(
            "INSERT INTO flips (created_at, league, base, target, spent, qty, received, sold_qty) "
            "VALUES (0, 'L', 'base', 'target', ?, ?, ?, ?)", (spent, qty, received, sold_qty))

    def get(self, fid):
        return self.store.query("SELECT * FROM flips WHERE id=?", (fid,))[0]

    def setUp(self):
        super().setUp()
        self.open()

    def test_partial_sales_add_up_and_close_the_flip(self):
        fid = self.add(qty=90)
        self.store.sell_flip(fid, 70, 10)
        r = self.get(fid)
        self.assertEqual((r["sold_qty"], r["received"], r["closed_at"]), (70, 10, None))
        self.store.sell_flip(fid, 20, 3)
        r = self.get(fid)
        self.assertEqual((r["sold_qty"], r["received"]), (90, 13))
        self.assertIsNotNone(r["closed_at"])

    def test_none_sells_everything_left(self):
        fid = self.add(qty=90)
        self.store.sell_flip(fid, 30, 4)
        self.store.sell_flip(fid, None, 9)
        r = self.get(fid)
        self.assertEqual((r["sold_qty"], r["received"]), (90, 13))
        self.assertIsNotNone(r["closed_at"])

    def test_rounding_dust_still_closes(self):
        fid = self.add(qty=0.3)
        self.store.sell_flip(fid, 0.1, 1)
        self.store.sell_flip(fid, 0.2, 1)  # 0.1 + 0.2 != 0.3 in floats
        self.assertIsNotNone(self.get(fid)["closed_at"])

    def test_cannot_sell_more_than_is_left(self):
        fid = self.add(qty=90)
        self.store.sell_flip(fid, 50, 5)
        with self.assertRaisesRegex(ValueError, "only 40 left to sell"):
            self.store.sell_flip(fid, 41, 5)
        self.assertEqual(self.get(fid)["sold_qty"], 50)

    def test_cannot_sell_a_sold_out_flip(self):
        fid = self.add(qty=90)
        self.store.sell_flip(fid, None, 12)
        with self.assertRaisesRegex(ValueError, "already fully sold"):
            self.store.sell_flip(fid, 1, 1)

    def test_old_flips_with_received_count_as_sold_out(self):
        fid = self.add(qty=90, received=12)
        with self.assertRaisesRegex(ValueError, "already fully sold"):
            self.store.sell_flip(fid, None, 1)

    def test_missing_flip(self):
        with self.assertRaisesRegex(ValueError, "no longer exists"):
            self.store.sell_flip(12345, 1, 1)


class FlipSoldTest(unittest.TestCase):
    def test_cases(self):
        row = lambda qty, sold, received: {"qty": qty, "sold_qty": sold, "received": received}
        self.assertEqual(flip_sold(row(90, None, None)), 0.0)
        self.assertEqual(flip_sold(row(90, None, 12)), 90)  # saved before partial sales
        self.assertEqual(flip_sold(row(90, 30, 4)), 30)
        self.assertEqual(flip_sold(row(90, 95, 4)), 90)  # never more than was bought


if __name__ == "__main__":
    unittest.main()
