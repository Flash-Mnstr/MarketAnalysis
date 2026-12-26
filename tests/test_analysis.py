import math
import unittest

from marketanalysis import analysis

from .helpers import C, DIV, EX, div_chaos, div_ex, row

H = 3600
Y = "Metadata/Items/Test/Y"
LONELY_A, LONELY_B = "Metadata/Items/Test/A", "Metadata/Items/Test/B"


class ValueItemsTest(unittest.TestCase):
    def value(self, rows):
        return analysis.value_items(analysis._aggregate(rows))

    def test_divine_is_one(self):
        self.assertEqual(self.value([]), {DIV: 1.0})

    def test_values_from_the_divine_pairs(self):
        val = self.value([div_ex(0), div_chaos(0)])
        self.assertAlmostEqual(val[EX], 1 / 300)
        self.assertAlmostEqual(val[C], 1 / 400)

    def test_second_step_uses_the_most_traded_known_pair(self):
        rows = [
            div_ex(0), div_chaos(0),
            row(EX, Y, 0, 600, 20),  # 2 div traded: 1 Y = 30 ex = 0.1 div
            row(C, Y, 0, 40, 2),     # 0.1 div traded: 1 Y = 20 chaos = 0.05 div
        ]
        self.assertAlmostEqual(self.value(rows)[Y], 0.1)

    def test_a_few_overpaid_divine_trades_do_not_set_the_price(self):
        rows = [
            div_ex(0), div_chaos(0),
            row(DIV, Y, 0, 5, 5),    # five sold for a whole div each: 5 div traded
            row(EX, Y, 0, 600, 200),  # the real market, 2 div traded: 1 Y = 3 ex = 0.01 div
        ]
        val, vol = analysis.value_items_vol(analysis._aggregate(rows))
        self.assertAlmostEqual(val[Y], 0.01)
        self.assertAlmostEqual(vol[Y], 2)

    def test_hub_markets_go_before_other_items(self):
        rows = [
            div_ex(0), row(DIV, LONELY_A, 0, 1, 1),
            row(LONELY_A, Y, 0, 50, 5000),  # many units, but against an item that isn't a hub
            row(EX, Y, 0, 300, 100),
        ]
        self.assertAlmostEqual(self.value(rows)[Y], 0.01)

    def test_items_no_hub_trades_with_are_valued_through_others(self):
        val = self.value([div_ex(0), row(DIV, LONELY_A, 0, 1, 2), row(LONELY_A, Y, 0, 10, 50)])
        self.assertAlmostEqual(val[Y], 0.1)  # 5 Y = 1 A = 0.5 div

    def test_hub_without_a_divine_market_is_valued_through_the_other(self):
        val = self.value([div_ex(0), row(EX, C, 0, 30, 40)])
        self.assertAlmostEqual(val[C], 0.75 / 300)

    def test_items_without_a_path_to_divine_are_left_out(self):
        val = self.value([div_ex(0), row(LONELY_A, LONELY_B, 0, 5, 5)])
        self.assertNotIn(LONELY_A, val)
        self.assertNotIn(LONELY_B, val)


class PairStatsTest(unittest.TestCase):
    def test_empty(self):
        self.assertEqual(analysis.pair_stats([], 24), ([], {DIV: 1.0}))

    def test_metrics_for_one_pair(self):
        rows = [
            div_ex(0, 300, lo=290, hi=315),
            div_ex(H, 310, lo=305, hi=320),
        ]
        out, val = analysis.pair_stats(rows, 2)
        self.assertEqual(len(out), 1)
        p = out[0]
        self.assertEqual((p["hi"], p["lo"]), (DIV, EX))
        self.assertAlmostEqual(p["price"], 305)  # 6100 ex for 20 div
        self.assertAlmostEqual(p["last"], 310)
        self.assertAlmostEqual(p["trend"], 310 / 305 - 1)
        # Per hour: distance from the average to the nearer extreme.
        e0 = min(300 / 290 - 1, 315 / 300 - 1)
        e1 = min(310 / 305 - 1, 320 / 310 - 1)
        self.assertAlmostEqual(p["edge"], (e0 + e1) / 2)
        self.assertAlmostEqual(p["swing"], 310 / 300 - 1)
        self.assertAlmostEqual(p["vol_h"], 10)  # 20 div each side over 2 hours
        self.assertEqual(p["hours"], 2)
        self.assertIsNone(p["depth"])
        self.assertAlmostEqual(p["score"], p["edge"] * math.sqrt(10))

    def test_recent_is_the_last_hour_the_pair_traded_in(self):
        rows = [div_ex(0, 300), div_chaos(0), div_chaos(H)]  # ex didn't trade in the newest hour
        out, _ = analysis.pair_stats(rows, 2)
        p = next(p for p in out if p["lo"] == EX)
        self.assertIsNone(p["last"])
        self.assertAlmostEqual(p["recent"], 300)

    def test_price_is_oriented_when_the_valuable_item_is_a(self):
        out, _ = analysis.pair_stats([div_chaos(0, 400)], 1)
        p = out[0]
        self.assertEqual((p["a"], p["hi"], p["lo"]), (DIV, DIV, C))
        self.assertAlmostEqual(p["price"], 400)  # chaos per div, not div per chaos

    def test_far_extremes_give_no_edge(self):
        # Both sides more than 100% away: no usable edge, so no score either.
        out, _ = analysis.pair_stats([div_ex(0, 300, lo=100, hi=700)], 1)
        self.assertIsNone(out[0]["edge"])
        self.assertEqual(out[0]["score"], 0)

    def test_fat_finger_on_one_side_uses_the_nearer_one(self):
        out, _ = analysis.pair_stats([div_ex(0, 300, lo=25, hi=303)], 1)
        self.assertAlmostEqual(out[0]["edge"], 0.01)

    def test_last_is_none_when_the_pair_missed_the_latest_hour(self):
        out, _ = analysis.pair_stats([div_ex(0), div_chaos(0), div_chaos(H)], 2)
        ex = next(p for p in out if p["lo"] == EX)
        self.assertIsNone(ex["last"])
        self.assertIsNone(ex["trend"])

    def test_depth_is_the_thinner_side_in_divine(self):
        out, _ = analysis.pair_stats([div_ex(0, stock_a=1500, stock_b=8)], 1)
        self.assertAlmostEqual(out[0]["depth"], 5)  # 1500 ex = 5 div < 8 div

    def test_min_vol_and_unvalued_pairs_are_dropped(self):
        rows = [div_ex(0, div=10), div_chaos(0, div=1), row(LONELY_A, LONELY_B, 0, 5, 5)]
        out, _ = analysis.pair_stats(rows, 1, min_vol=5)
        self.assertEqual([p["lo"] for p in out], [EX])

    def test_sorted_by_score(self):
        rows = [div_ex(0, 300, lo=297, hi=303), div_chaos(0, 400, lo=1 / 420, hi=1 / 380)]
        out, _ = analysis.pair_stats(rows, 1)
        self.assertEqual([p["lo"] for p in out], [C, EX])
        self.assertGreater(out[0]["score"], out[1]["score"])


class TrianglesTest(unittest.TestCase):
    def setUp(self):
        # Hour 0: 1 ex = 1.4 chaos, so div -> 300 ex -> 420 chaos -> 1.05 div.
        # Hour 1: 1 ex = 4/3 chaos, no gap.
        self.rows = [
            div_ex(0), div_chaos(0), row(EX, C, 0, 1000, 1400),
            div_ex(H), div_chaos(H), row(EX, C, H, 300, 400),
        ]
        self.val = analysis.value_items(analysis._aggregate(self.rows))

    def find(self, **kw):
        args = {"min_vol": 0.0, "min_gap": 0.01}
        args.update(kw)
        return analysis.triangles(self.rows, 2, val=self.val, **args)

    def test_finds_the_loop_starting_at_divine(self):
        found = self.find()
        self.assertEqual(len(found), 1)
        t = found[0]
        self.assertEqual(t["cycle"], [DIV, EX, C])
        gap = 300 * (1800 / 1300) / 400 - 1  # window average ex->chaos rate
        self.assertAlmostEqual(t["gap"], gap)
        self.assertEqual(t["hours"], 2)
        self.assertAlmostEqual(t["hour_gaps"][0], 0.05)
        self.assertAlmostEqual(t["hour_gaps"][1], 0.0)
        self.assertEqual(t["held"], 1)
        self.assertAlmostEqual(t["persist"], 0.5)
        self.assertEqual([(l["from"], l["to"]) for l in t["legs"]], [(DIV, EX), (EX, C), (C, DIV)])
        self.assertAlmostEqual(t["score"], gap * 0.5 * math.sqrt(t["min_vol_h"]))

    def test_gap_limits(self):
        self.assertEqual(self.find(min_gap=0.1), [])
        self.assertEqual(self.find(max_gap=0.01), [])

    def test_min_vol(self):
        self.assertEqual(self.find(min_vol=1000), [])

    def test_limit(self):
        self.assertEqual(analysis.triangles(self.rows, 2, 0.0, 0.01, self.val, limit=0), [])


class PairHistoryTest(unittest.TestCase):
    def test_oriented_and_sorted_range(self):
        val = {DIV: 1.0, C: 1 / 400}
        rows = [div_chaos(0, 400, lo=10 / 4100, hi=10 / 3900), div_chaos(H, 400)]
        h = analysis.pair_history(rows, DIV, val)
        self.assertEqual([x["hour"] for x in h], [0, H])
        self.assertAlmostEqual(h[0]["avg"], 400)
        self.assertAlmostEqual(h[0]["lo"], 390)
        self.assertAlmostEqual(h[0]["hi"], 410)
        self.assertAlmostEqual(h[0]["vol"], 10)
        self.assertIsNone(h[1]["lo"])
        self.assertIsNone(h[1]["hi"])

    def test_unvalued_items_count_as_zero_volume(self):
        h = analysis.pair_history([div_ex(0)], DIV, {DIV: 1.0})
        self.assertAlmostEqual(h[0]["vol"], 5)  # only the divine side, halved


class InflationTest(unittest.TestCase):
    def hour(self, h, price, units=10):
        return [div_ex(h * H), div_chaos(h * H), row(DIV, Y, h * H, price * units, units)]

    def run_hours(self, prices, ago=24, **kw):
        rows = [r for h, p in prices.items() for r in self.hour(h, p, **kw)]
        return analysis.inflation(rows, max(prices) * H, ago)

    def test_compares_six_hour_averages(self):
        res = self.run_hours({h: 2 if h < 15 else 3 for h in range(30)})
        self.assertEqual((res["before"], res["now"]), ([0, 6 * H], [24 * H, 30 * H]))
        [r] = res["rows"]
        self.assertEqual(r["id"], Y)
        self.assertAlmostEqual(r["change"], 0.5)
        self.assertAlmostEqual(r["vol_h"], 30)
        self.assertFalse(r["thin"])
        self.assertEqual(len(r["series"]), 30)
        self.assertEqual(r["series"][0], [0, 2, 20, True])
        self.assertAlmostEqual(res["hubs"][EX]["now"], 300)
        self.assertAlmostEqual(res["hubs"][C]["before"], 400)

    def test_only_items_above_one_div(self):
        self.assertEqual(self.run_hours({h: 1 for h in range(30)})["rows"], [])

    def test_missing_hours_use_the_closest_period(self):
        prices = {h: 2 for h in [*range(10), *range(40, 60)]}
        self.assertEqual(self.run_hours(prices, ago=48)["before"], [4 * H, 10 * H])
        # 24 h back is hour 35, in the gap: hour 42 is the closest with at least half its period stored.
        self.assertEqual(self.run_hours(prices, ago=24)["before"], [40 * H, 43 * H])

    def test_further_back_than_stored_uses_the_oldest_period(self):
        self.assertEqual(self.run_hours({h: 2 for h in range(20)}, ago=168)["before"], [0, 6 * H])

    def test_too_little_history(self):
        res = self.run_hours({h: 2 for h in range(4)})
        self.assertIsNone(res["before"])
        self.assertIsNone(res["rows"][0]["change"])
        self.assertFalse(res["rows"][0]["thin"])
        self.assertEqual(analysis.inflation([], 0, 24)["rows"], [])

    def test_few_sales_are_marked(self):
        [r] = self.run_hours({h: 2 for h in range(30)}, units=1)["rows"]
        self.assertTrue(r["thin"])
        self.assertEqual(r["series"][0], [0, 2, 2, False])

    def test_not_traded_lately_keeps_the_day_price_without_a_change(self):
        rows = [r for h in range(30) for r in (self.hour(h, 2) if h < 20 else [div_ex(h * H)])]
        [r] = analysis.inflation(rows, 29 * H, 24)["rows"]
        self.assertAlmostEqual(r["now"], 2)
        self.assertIsNone(r["change"])
        self.assertTrue(r["thin"])


if __name__ == "__main__":
    unittest.main()
