import math
import unittest

from marketanalysis import sources
from marketanalysis.collector import latest_complete_hour

from .helpers import DIV, EX


def market(**kw):
    m = {
        "league": "L",
        "market_pair": [DIV, EX],  # GGG order; the store sorts it to (EX, DIV)
        "volume_traded": {DIV: 10, EX: 3000},
        "lowest_ratio": {DIV: 1, EX: 290},
        "highest_ratio": {DIV: 1, EX: 315},
        "lowest_stock": {DIV: 2, EX: 500},
        "highest_stock": {DIV: 3, EX: 900},
    }
    m.update(kw)
    return m


class CompactMarketsTest(unittest.TestCase):
    def test_sorts_the_pair_and_keeps_rates_as_a_per_b(self):
        self.assertEqual(sources.compact_markets([market()], "L"),
                         [(EX, DIV, 3000, 10, 290.0, 315.0, 500, 2, 900, 3)])

    def test_swaps_an_inverted_range(self):
        rows = sources.compact_markets([market(lowest_ratio={DIV: 1, EX: 315},
                                               highest_ratio={DIV: 1, EX: 290})], "L")
        self.assertEqual(rows[0][4:6], (290.0, 315.0))

    def test_missing_ratios_and_stock_become_none(self):
        rows = sources.compact_markets([market(lowest_ratio=None, highest_ratio={EX: 5},
                                               lowest_stock="junk", highest_stock={})], "L")
        self.assertEqual(rows[0][4:], (None, None, None, None, None, None))

    def test_skips_bad_markets(self):
        bad = [
            "not a dict",
            market(league="Other"),
            market(market_pair=[DIV]),
            market(market_pair=[DIV, 5]),
            market(market_pair="ab"),
            market(volume_traded={DIV: 0, EX: 3000}),
            market(volume_traded={DIV: 10}),
            market(volume_traded=None),
        ]
        self.assertEqual(sources.compact_markets(bad, "L"), [])


class NumTest(unittest.TestCase):
    def test_cases(self):
        self.assertEqual(sources._num(3), 3)
        self.assertEqual(sources._num(0.5), 0.5)
        self.assertEqual(sources._num(0), 0)
        for bad in (-1, math.inf, math.nan, True, "3", None):
            self.assertIsNone(sources._num(bad), bad)


class CategorizeTest(unittest.TestCase):
    def test_merge(self):
        ninja = {"Essence": "essences", "Architect's Orb": "currency", "Divine Orb": "other"}
        trade = {"Essence": "other", "Rune": "runes", "Architect's Orb": "temple"}
        self.assertEqual(sources.categorize(ninja, trade), {
            "Essence": "essences",            # poe.ninja wins
            "Rune": "runes",                  # GGG fills gaps
            "Architect's Orb": "temple",      # temple currency stays in Atziri's Temple
            "Divine Orb": "currency",         # hubs are always currency
            "Exalted Orb": "currency",
            "Chaos Orb": "currency",
        })


class LatestCompleteHourTest(unittest.TestCase):
    def test_waits_for_the_publish_delay(self):
        h = 3600
        self.assertEqual(latest_complete_hour(10 * h + 10 * 60), 9 * h)  # 10:10 -> the 9:00 hour
        self.assertEqual(latest_complete_hour(10 * h + 4 * 60), 8 * h)   # 10:04 -> not yet published
        self.assertEqual(latest_complete_hour(10 * h + 5 * 60), 9 * h)


if __name__ == "__main__":
    unittest.main()
