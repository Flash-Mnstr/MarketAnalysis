import math
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

from marketanalysis import server
from marketanalysis.store import Store

from .helpers import C, DIV, EX


class AmountTest(unittest.TestCase):
    def test_accepts_numbers_and_numeric_text(self):
        self.assertEqual(server._amount(5, "qty"), 5.0)
        self.assertEqual(server._amount("2.5", "qty"), 2.5)
        self.assertEqual(server._amount(0, "received", allow_zero=True), 0.0)

    def test_rejects(self):
        for bad in (0, -1, "abc", None, True, math.inf, math.nan, "inf", server.MAX_AMOUNT * 2):
            with self.subTest(bad=bad), self.assertRaisesRegex(ValueError, "^qty must be"):
                server._amount(bad, "qty")
        with self.assertRaisesRegex(ValueError, "non-negative"):
            server._amount(-1, "received", allow_zero=True)


class QueryParamTest(unittest.TestCase):
    def test_int(self):
        self.assertEqual(server._int({"h": ["12"]}, "h", 24, 1, 72), 12)
        self.assertEqual(server._int({"h": ["500"]}, "h", 24, 1, 72), 72)
        self.assertEqual(server._int({"h": ["0"]}, "h", 24, 1, 72), 1)
        self.assertEqual(server._int({"h": ["x"]}, "h", 24, 1, 72), 24)
        self.assertEqual(server._int({}, "h", 24, 1, 72), 24)

    def test_float(self):
        self.assertEqual(server._float({"v": ["1.5"]}, "v", 0.0), 1.5)
        self.assertEqual(server._float({"v": ["-3"]}, "v", 0.5), 0.0)
        self.assertEqual(server._float({"v": ["nan"]}, "v", 0.5), 0.5)
        self.assertEqual(server._float({"v": ["inf"]}, "v", 0.5), 0.5)
        self.assertEqual(server._float({"v": ["x"]}, "v", 0.5), 0.5)
        self.assertEqual(server._float({}, "v", 0.5), 0.5)


class LoopbackTest(unittest.TestCase):
    def test_cases(self):
        for host in ("localhost", "127.0.0.1", "127.1.2.3", "::1", "[::1]"):
            self.assertTrue(server._is_loopback(host), host)
        for host in ("192.168.1.5", "0.0.0.0", "example.com", ""):
            self.assertFalse(server._is_loopback(host), host)


class NameHelpersTest(unittest.TestCase):
    names = {
        DIV: {"name": "Divine Orb", "gold": 100, "cat": None},
        EX: {"name": "Exalted Orb", "gold": 30, "cat": "currency"},
        "Metadata/Items/Ess/E": {"name": "Essence", "gold": 10, "cat": "essences"},
        "Metadata/Items/Rune/R": {"name": "Rune", "cat": "runes"},
    }

    def test_name_falls_back_to_the_id_tail(self):
        self.assertEqual(server._name(self.names, DIV), "Divine Orb")
        self.assertEqual(server._name(self.names, "Metadata/Items/Foo/Bar"), "Bar")

    def test_items(self):
        out = server._items(self.names, {DIV, "Metadata/Items/Foo/Bar"}, {DIV: 1.0})
        self.assertEqual(out[DIV], {"name": "Divine Orb", "icon": None, "div": 1.0, "cat": None, "gold": 100})
        self.assertEqual(out["Metadata/Items/Foo/Bar"]["name"], "Bar")
        self.assertIsNone(out["Metadata/Items/Foo/Bar"]["div"])

    def test_round_trip_gold(self):
        val = {DIV: 1.0, EX: 1 / 300}
        self.assertAlmostEqual(server._round_trip_gold(self.names, val, [DIV, EX]), 100 + 30 * 300)
        self.assertIsNone(server._round_trip_gold(self.names, val, [DIV, C]))  # no gold known for chaos
        self.assertIsNone(server._round_trip_gold(self.names, {DIV: 1.0}, [DIV, EX]))  # no value for ex

    def test_pair_categories(self):
        e, r = "Metadata/Items/Ess/E", "Metadata/Items/Rune/R"
        cats = lambda a, b: server._pair_categories(self.names, a, b)
        self.assertEqual(cats(DIV, EX), {"currency"})  # hubs count as currency without a category
        self.assertEqual(cats(e, EX), {"essences"})
        self.assertEqual(cats(DIV, e), {"essences"})
        self.assertEqual(cats(e, r), {"essences", "runes"})
        self.assertEqual(cats(e, "Metadata/Items/Foo/Bar"), {"essences"})


class StaticFilesTest(unittest.TestCase):
    def test_pictures_have_an_image_type(self):
        for f in ("icon.ico", "icon.png", "stonks.webp"):
            with self.subTest(f=f):
                self.assertTrue((server.STATIC / f).is_file())
                self.assertTrue(server.CONTENT_TYPES[Path(f).suffix].startswith("image/"))


class PairsEndpointTest(unittest.TestCase):
    N = 600

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.store = Store(Path(self._tmp.name) / "t.db")
        self.app = server.App(self.store, SimpleNamespace(league="L"))
        rate = 1 / 10
        self.store.save_hour("L", 3600, [
            (DIV, f"Metadata/Items/Test/{i:03}", 10 + i, (10 + i) / rate, rate / 1.1, rate * 1.2, None, None, None, None)
            for i in range(self.N)
        ])

    def tearDown(self):
        self.store._conn.close()
        self._tmp.cleanup()

    def test_every_matching_pair_is_sent(self):
        self.assertEqual(len(self.app.pairs({"hours": ["1"]})["pairs"]), self.N)

    def test_best_score_ignores_the_search(self):
        everything = self.app.pairs({"hours": ["1"]})
        self.assertAlmostEqual(everything["best_score"], max(p["score"] for p in everything["pairs"]))
        one = self.app.pairs({"hours": ["1"], "q": ["000"]})
        self.assertEqual(len(one["pairs"]), 1)
        self.assertEqual(one["best_score"], everything["best_score"])
        self.assertLess(one["pairs"][0]["score"], one["best_score"])

    def test_inflation(self):
        empty = server.App(self.store, SimpleNamespace(league="none")).inflation({})
        self.assertEqual((empty["rows"], empty["items"]), ([], {}))
        # Everything here costs 1/10 div; one item at 5 div is listed.
        dear = "Metadata/Items/Test/Dear"
        self.store.save_hour("L", 7200, [(DIV, dear, 50, 10, 5, 5, None, None, None, None)])
        res = self.app.inflation({"ago": ["24"]})
        self.assertEqual([r["id"] for r in res["rows"]], [dear])
        self.assertAlmostEqual(res["items"][dear]["div"], 5)


class FlipEndpointsTest(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.store = Store(Path(self._tmp.name) / "t.db")
        self.app = server.App(self.store, SimpleNamespace(league="L"))

    def tearDown(self):
        self.store._conn.close()
        self._tmp.cleanup()

    def add(self, **body):
        return self.app.add_flip({"base": "base", "target": "target", **body})["id"]

    def flip(self, fid):
        return next(f for f in self.app.flips({})["flips"] if f["id"] == fid)

    def test_add_requires_the_amounts(self):
        for missing in ("spent", "qty"):
            body = {"spent": 10, "qty": 90}
            del body[missing]
            with self.subTest(missing=missing), self.assertRaisesRegex(ValueError, f"missing {missing}"):
                self.add(**body)
        with self.assertRaisesRegex(ValueError, "missing qty"):
            self.add(spent=10, qty="")

    def test_add_with_received_is_a_finished_flip(self):
        fid = self.add(spent=10, qty=90, received=12)
        f = self.flip(fid)
        self.assertEqual((f["sold_qty"], f["left"]), (90, 0.0))
        self.assertIsNotNone(f["closed_at"])
        self.assertAlmostEqual(f["realised"], 2)

    def test_partial_sale_profit_counts_only_what_was_sold(self):
        # The example from App.flips: buy 90 for 10, sell 70 of them for 10.
        fid = self.add(spent=10, qty=90)
        self.app.sell_flip(fid, {"qty": 70, "received": 10})
        f = self.flip(fid)
        self.assertEqual((f["sold_qty"], f["left"]), (70, 20))
        self.assertAlmostEqual(f["realised"], 10 - 10 * 70 / 90)
        self.assertIsNone(f["unrealised"])  # no prices stored for these items
        self.assertIsNone(f["closed_at"])

    def test_split_keeps_the_fill_and_relists_the_rest_at_the_flip_ratio(self):
        # The exchange closed a buy of 100 Z for 200 X after 33 Z for 66 X.
        fid = self.add(spent=200, qty=100, note="n")
        s = self.app.split_flip(fid, {"qty": 33})
        self.assertEqual((s["qty"], s["spent"], s["rest_qty"], s["rest_spent"]), (33, 66, 67, 134))
        f, rest = self.flip(fid), self.flip(s["new_id"])
        self.assertEqual((f["qty"], f["spent"], f["left"]), (33, 66, 33))
        self.assertEqual((rest["qty"], rest["spent"], rest["left"], rest["note"]), (67, 134, 67, "n"))
        self.assertEqual((rest["base"], rest["target"]), ("base", "target"))

    def test_split_at_a_new_ratio_rounds_to_whole_currency(self):
        fid = self.add(spent=200, qty=100)
        s = self.app.split_flip(fid, {"qty": 33, "spent": 65, "ratio": 2.1})
        self.assertEqual((s["spent"], s["rest_spent"]), (65, 141))  # 67 * 2.1 = 140.7
        s = self.app.split_flip(s["new_id"], {"qty": 7, "rest_qty": 60, "rest_spent": 150})
        self.assertEqual(self.flip(s["new_id"])["spent"], 150)

    def test_split_amounts(self):
        self.assertEqual(server.split_amounts(100, 200, 33),
                         {"qty": 33, "spent": 66, "rest_qty": 67, "rest_spent": 134})
        self.assertEqual(server.split_amounts(90, 1, 87)["rest_spent"], 3 / 90)  # under 1: not rounded to 0
        for bad in (0, 100, 150):
            with self.subTest(qty=bad), self.assertRaisesRegex(ValueError, "filled part"):
                server.split_amounts(100, 200, bad)

    def test_split_keeps_sales_on_the_filled_part(self):
        fid = self.add(spent=200, qty=100)
        self.app.sell_flip(fid, {"qty": 20, "received": 50})
        with self.assertRaisesRegex(ValueError, "already sold"):
            self.app.split_flip(fid, {"qty": 10})
        s = self.app.split_flip(fid, {"qty": 20})  # all of the fill is sold: that part closes
        f = self.flip(fid)
        self.assertEqual((f["sold_qty"], f["left"]), (20, 0.0))
        self.assertIsNotNone(f["closed_at"])
        self.assertAlmostEqual(f["realised"], 50 - 40)
        self.assertEqual(self.flip(s["new_id"])["left"], 80)

    def test_split_refuses_a_sold_out_or_missing_flip(self):
        fid = self.add(spent=10, qty=90, received=12)
        with self.assertRaisesRegex(ValueError, "fully sold"):
            self.app.split_flip(fid, {"qty": 10})
        with self.assertRaisesRegex(ValueError, "no longer exists"):
            self.app.split_flip(999, {"qty": 10})
        with self.assertRaisesRegex(ValueError, "missing qty"):
            self.app.split_flip(self.add(spent=10, qty=90), {})

    def test_split_with_no_rest_only_shrinks_the_flip(self):
        fid = self.add(spent=200, qty=100)
        s = self.app.split_flip(fid, {"qty": 33, "rest_qty": 0})
        self.assertIsNone(s["new_id"])
        self.assertEqual(len(self.app.flips({})["flips"]), 1)

    def test_open_flip_has_no_realised_profit(self):
        f = self.flip(self.add(spent=10, qty=90))
        self.assertEqual(f["sold_qty"], 0)
        self.assertIsNone(f["realised"])

    def test_sell_requires_received(self):
        fid = self.add(spent=10, qty=90)
        with self.assertRaisesRegex(ValueError, "missing received"):
            self.app.sell_flip(fid, {"qty": 5})
        self.app.sell_flip(fid, {"qty": "", "received": 0})  # empty qty sells all, zero received is allowed
        self.assertEqual(self.flip(fid)["left"], 0.0)

    def test_gold_needs_both_fees(self):
        self.store.save_items([("base", "Base Orb", None), ("target", "Target Orb", None)])
        self.store.save_gold({"Base Orb": 2, "Target Orb": 5})
        fid = self.add(spent=10, qty=90, received=12)
        self.assertEqual(self.flip(fid)["gold"], 5 * 90 + 2 * 12)

    def test_flips_list_only_the_current_league(self):
        self.add(spent=1, qty=1)
        self.app.collector.league = "Other"
        self.assertEqual(self.app.flips({})["flips"], [])

    def test_delete(self):
        fid = self.add(spent=1, qty=1)
        self.app.delete_flip(fid)
        self.assertEqual(self.app.flips({})["flips"], [])


if __name__ == "__main__":
    unittest.main()
