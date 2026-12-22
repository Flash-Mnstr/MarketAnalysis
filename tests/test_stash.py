"""Stash screenshot reading (png + stash modules) and the stash endpoints.

The reading tests use two real screenshots of the same currency tab at slightly different scales, with every
stack size written down: tests/fixtures/stash_N.png and stash_N.json. They show someone's stash, so they are
kept out of git (.gitignore); the tests that need them are skipped where they're missing.
"""

import json
import struct
import tempfile
import unittest
import zlib
from pathlib import Path
from types import SimpleNamespace

from marketanalysis import png, server, stash
from marketanalysis.store import Store

from .helpers import C, DIV, EX, div_chaos, div_ex

FIXTURES = Path(__file__).parent / "fixtures"


HAVE_SCREENSHOTS = all((FIXTURES / f"stash_{n}.{ext}").is_file() for n in (1, 2) for ext in ("png", "json"))
needs_screenshots = unittest.skipUnless(HAVE_SCREENSHOTS, "stash screenshots not present (kept out of git)")


def fixture(n):
    return (FIXTURES / f"stash_{n}.png").read_bytes(), json.loads((FIXTURES / f"stash_{n}.json").read_text())


def make_png(width, height, pixels, ctype=2, filt=0):
    """A PNG of RGB pixels (rows of (r, g, b)), every row with the given filter type (0 or 1: Sub)."""
    raw = bytearray()
    for row in pixels:
        line = bytes(c for p in row for c in (p if ctype == 2 else (*p, 255)))
        ch = 3 if ctype == 2 else 4
        if filt == 1:
            line = bytes((line[i] - (line[i - ch] if i >= ch else 0)) & 255 for i in range(len(line)))
        raw += bytes([filt]) + line

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    return (png.SIGNATURE + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, ctype, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(bytes(raw))) + chunk(b"IEND", b""))


class PngTest(unittest.TestCase):
    pixels = [[(10, 20, 30), (200, 100, 50)], [(0, 0, 0), (255, 255, 255)]]

    def test_rgb_and_rgba_with_filters(self):
        for ctype in (2, 6):
            for filt in (0, 1):
                with self.subTest(ctype=ctype, filt=filt):
                    im = png.read(make_png(2, 2, self.pixels, ctype, filt))
                    self.assertEqual((im.width, im.height), (2, 2))
                    self.assertEqual([[im.px(x, y) for x in range(2)] for y in range(2)], self.pixels)

    @needs_screenshots
    def test_real_screenshot_decodes(self):
        im = png.read(fixture(1)[0])
        self.assertEqual((im.width, im.height), (605, 608))
        self.assertEqual(im.px(30, 40)[2] > im.px(30, 40)[0], True)  # inside the first slot: navy

    def test_rejects(self):
        with self.assertRaisesRegex(ValueError, "not a PNG"):
            png.read(b"GIF89a....")
        with self.assertRaisesRegex(ValueError, "8-bit"):
            data = bytearray(make_png(2, 2, self.pixels))
            data[24] = 16  # bit depth
            png.read(bytes(data))


class LayoutTest(unittest.TestCase):
    def test_ids_are_unique(self):
        ids = [s["id"] for s in stash.LAYOUT]
        self.assertEqual(len(ids), len(set(ids)))

    @needs_screenshots
    def test_ids_match_the_fixtures(self):
        ids = [s["id"] for s in stash.LAYOUT]
        for n in (1, 2):
            self.assertEqual(set(fixture(n)[1]), set(ids))

    @needs_screenshots
    def test_fit_finds_scale_and_offset(self):
        for n, scale in ((1, 1.0), (2, 0.985)):
            with self.subTest(n=n):
                s, ox, oy = stash.fit(stash.navy_boxes(png.read(fixture(n)[0])))
                self.assertAlmostEqual(s, scale, delta=0.005)
        s, ox, oy = stash.fit(stash.navy_boxes(png.read(fixture(1)[0])))
        self.assertLess(abs(ox) + abs(oy), 1.0)  # the reference screenshot is the layout itself

    def test_no_tab_in_the_image(self):
        blank = make_png(60, 60, [[(40, 40, 40)] * 60] * 60)
        with self.assertRaisesRegex(ValueError, "no currency tab"):
            stash.read_stash(blank)


@needs_screenshots
class ReadTest(unittest.TestCase):
    """The stored digit pictures come from these screenshots, so this checks they still read them; the
    held-out case is LearnTest."""

    @classmethod
    def setUpClass(cls):
        cls.results = {n: (stash.read_stash(fixture(n)[0]), fixture(n)[1]) for n in (1, 2)}

    def test_reads_nearly_every_stack(self):
        for n, at_least in ((1, 50), (2, 47)):
            res, labels = self.results[n]
            right = sum(s["qty"] == labels[s["id"]] for s in res["slots"])
            self.assertGreaterEqual(right, at_least, f"screenshot {n}")

    def test_every_misread_is_marked_for_checking(self):
        for n in (1, 2):
            res, labels = self.results[n]
            for s in res["slots"]:
                if s["qty"] is not None and s["qty"] != labels[s["id"]]:
                    self.assertTrue(s["check"], f"screenshot {n}, slot {s['id']}: read {s['qty']}, is {labels[s['id']]}")

    def test_the_big_stacks(self):
        res, _ = self.results[2]
        got = {s["id"]: s["qty"] for s in res["slots"]}
        self.assertEqual((got["chaos"], got["exalted"], got["divine"]), (2156, 816, 3))

    def test_empty_slots_read_as_nothing(self):
        res, labels = self.results[1]
        for s in res["slots"]:
            if labels[s["id"]] is None and s["id"] in ("exalted-perfect", "chaos-perfect", "mid-1", "shard-1"):
                self.assertIsNone(s["qty"], s["id"])


class BlankTest(unittest.TestCase):
    def test_blank_patch(self):
        blank = [[0.0] * stash.PATCH_W for _ in range(stash.PATCH_H)]
        self.assertEqual(stash.read_number(blank, stash.load_digits()), (None, 0.0))

    def test_stored_digits_cover_0_to_9(self):
        self.assertEqual(set(stash.load_digits()), set("0123456789"))


@needs_screenshots
class LearnTest(unittest.TestCase):
    def test_digits_learned_from_one_screenshot_read_the_other(self):
        """Held out: pictures from one screenshot, read the other one (a different scale)."""
        for train, test, at_least in ((1, 2, 46), (2, 1, 49)):
            with self.subTest(train=train):
                digits = stash.learn([fixture(train)])
                self.assertEqual(set(digits), set("0123456789"))
                res = stash.read_stash(fixture(test)[0], digits)
                labels = fixture(test)[1]
                right = sum(s["qty"] == labels[s["id"]] for s in res["slots"])
                self.assertGreaterEqual(right, at_least)
                silent = [s["id"] for s in res["slots"] if s["qty"] not in (None, labels[s["id"]]) and not s["check"]]
                self.assertEqual(silent, [])

    def test_save_and_load_round_trip(self):
        digits = stash.learn([fixture(1)])
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "digits.json"
            stash.save_digits(digits, path)
            self.assertEqual(stash.load_digits(path), digits)
            self.assertRegex(path.read_text(), r'"[.#]*#[.#]*"')  # readable rows of # and .

    def test_learning_needs_every_digit(self):
        data, labels = fixture(1)
        only_ones = {k: (v if v == 1 else None) for k, v in labels.items()}
        with self.assertRaisesRegex(ValueError, "no clean example"):
            stash.learn([(data, only_ones)])


class StashEndpointsTest(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.store = Store(Path(self._tmp.name) / "t.db")
        self.app = server.App(self.store, SimpleNamespace(league="L"))

    def tearDown(self):
        self.store._conn.close()
        self._tmp.cleanup()

    @staticmethod
    def flat(r):
        return (r["a"], r["b"], r["vol_a"], r["vol_b"], r["lo_rate"], r["hi_rate"], None, None, None, None)

    def test_prices_come_from_the_last_hour(self):
        # Hour 1: 1 div = 300 ex and 400 c. Hour 2 (the newest): ex moved to 200, chaos didn't trade.
        self.store.save_hour("L", 3600, [self.flat(div_ex(3600, 300)), self.flat(div_chaos(3600, 400))])
        self.store.save_hour("L", 7200, [self.flat(div_ex(7200, 200))])
        p = self.app.stash_prices({})
        self.assertEqual(p["hour"], 7200)
        self.assertAlmostEqual(p["items"][EX]["div"], 1 / 200)  # last hour only, not the 24 h average
        self.assertEqual(p["basis"][EX], "1h")
        self.assertAlmostEqual(p["items"][C]["div"], 1 / 400)  # not traded last hour: 24 h fallback
        self.assertEqual(p["basis"][C], "24h")
        self.assertEqual(p["items"][DIV]["div"], 1.0)
        self.assertEqual((p["chaos"], p["divine"]), (C, DIV))

    def test_barely_traded_last_hour_uses_the_24h_price(self):
        self.store.save_hour("L", 3600, [self.flat(div_ex(3600, 300))])
        self.store.save_hour("L", 7200, [self.flat(div_ex(7200, 20, div=1))])  # 1 div traded, way off
        p = self.app.stash_prices({})
        self.assertAlmostEqual(p["items"][EX]["div"], 11 / 3020)
        self.assertEqual(p["basis"][EX], "24h")

    def test_prices_without_data(self):
        self.assertEqual(self.app.stash_prices({})["items"], {})

    @needs_screenshots
    def test_read_stash_attaches_item_ids(self):
        self.store.save_items([(C, "Chaos Orb", None), (DIV, "Divine Orb", None)])
        res = self.app.read_stash(fixture(2)[0])
        slots = {s["id"]: s for s in res["slots"]}
        self.assertEqual(slots["chaos"]["item"], C)
        self.assertEqual(slots["divine"]["item"], DIV)
        self.assertIsNone(slots["vaal"]["item"])  # no such item in this store
        self.assertIsNone(slots["shard-2"]["item"])  # unidentified slot

    def test_read_stash_rejects_non_png(self):
        with self.assertRaises(ValueError):
            self.app.read_stash(b"not an image")


if __name__ == "__main__":
    unittest.main()
