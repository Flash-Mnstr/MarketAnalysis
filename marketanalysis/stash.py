"""Read stack sizes from a screenshot of the PoE2 currency stash tab, without OCR or machine learning.

How it works:

1. Which item sits in which slot is fixed by the tab's layout (LAYOUT, below), so items are never
   recognised from their icons.
2. Filled slots have a flat navy background. Finding those navy squares gives the screenshot's scale and
   offset relative to the reference layout, so crops and small size differences don't matter.
3. Each slot's stack size is drawn in its top-left corner in the game's font: exactly grey pixels (white
   with a black outline), which sets them apart from the coloured icon art. The number is cut into
   digits at its empty columns and each digit is compared, pixel by pixel, with stored pictures of the
   digits 0-9 (stash_digits.json, cut from labelled screenshots).
4. A reading whose digits fit less well is marked `check`, so the dashboard asks to verify it.

Coordinates in LAYOUT are pixels of the reference screenshot (tests/fixtures/stash_1.png, kept locally and
out of git because it shows a real stash), whose slots are 51 px wide and 59 px apart.

Command line:
    python3 -m marketanalysis.stash SCREENSHOT.png
    python3 -m marketanalysis.stash --learn SCREENSHOT.png LABELS.json [SCREENSHOT.png LABELS.json ...]
The second form relearns the digit pictures (after changing resolution or UI scale) from screenshots and
JSON files that give each slot id's stack size ({"chaos": 2156, "divine": 3, ...}; null for an empty slot).
"""

import json
import sys
from pathlib import Path

from . import png

DIGITS_FILE = Path(__file__).parent / "stash_digits.json"
SLOT = 51  # reference slot width

# Reference slot positions (top-left of the navy interior) and the exchange item in each.
# None: a slot whose item hasn't been identified yet; it is still read, and listed as unidentified.
_ROWS = [("transmutation", "Orb of Transmutation", 13), ("augmentation", "Orb of Augmentation", 79),
         ("regal", "Regal Orb", 145), ("exalted", "Exalted Orb", 210), ("chaos", "Chaos Orb", 276)]
LAYOUT: list[dict] = []
for _key, _name, _y in _ROWS:
    for _x, _tier in ((3, ""), (62, "Greater"), (121, "Perfect")):
        LAYOUT.append({"id": f"{_key}-{_tier.lower()}" if _tier else _key, "x": _x, "y": _y,
                       "name": f"{_tier} {_name}" if _tier else _name})
LAYOUT += [
    {"id": "alchemy", "x": 200, "y": 13, "name": "Orb of Alchemy"},
    {"id": "vaal", "x": 265, "y": 13, "name": "Vaal Orb"},
    {"id": "annul", "x": 331, "y": 13, "name": "Orb of Annulment"},
    {"id": "mid-1", "x": 200, "y": 79, "name": None},
    {"id": "fracturing", "x": 265, "y": 79, "name": "Fracturing Orb"},
    {"id": "divine", "x": 331, "y": 79, "name": "Divine Orb"},
    {"id": "mid-2", "x": 232, "y": 145, "name": None},
    {"id": "mid-3", "x": 298, "y": 145, "name": None},
    {"id": "jeweller-1", "x": 410, "y": 13, "name": "Lesser Jeweller's Orb"},
    {"id": "jeweller-2", "x": 469, "y": 13, "name": "Greater Jeweller's Orb"},
    {"id": "jeweller-3", "x": 528, "y": 13, "name": "Perfect Jeweller's Orb"},
    {"id": "artificer", "x": 528, "y": 79, "name": "Artificer's Orb"},
    {"id": "etcher", "x": 396, "y": 164, "name": "Arcanist's Etcher"},
    {"id": "scrap", "x": 462, "y": 164, "name": "Armourer's Scrap"},
    {"id": "whetstone", "x": 528, "y": 164, "name": "Blacksmith's Whetstone"},
    {"id": "gemcutter", "x": 462, "y": 230, "name": "Gemcutter's Prism"},
    {"id": "bauble", "x": 528, "y": 230, "name": "Glassblower's Bauble"},
    {"id": "wisdom", "x": 528, "y": 315, "name": "Scroll of Wisdom"},
]
LAYOUT += [{"id": f"shard-{i + 1}", "x": 168 + 65.3 * i, "y": 400, "name": None} for i in range(4)]
LAYOUT += [{"id": f"bottom-{r + 1}-{c + 1}", "x": 88 + 59 * c, "y": 472 + 59 * r, "name": None}
           for r in range(2) for c in range(7)]


class StashError(ValueError):
    pass


# ---- pixels -------------------------------------------------------------------------------------------
def _white(r, g, b):
    """How much a pixel looks like the stack-size font: bright and nearly grey (0..1)."""
    lo, hi = min(r, g, b), max(r, g, b)
    if hi - lo > 4:
        return 0.0
    return max(0.0, min(1.0, (lo - 100) / 120))


def navy_boxes(im: png.Image) -> list[tuple[int, int, int, int]]:
    """Bounding boxes (x0, y0, x1, y1) of connected areas of the navy slot background, big enough to be
    part of a slot."""
    w, h, rgb = im.width, im.height, im.rgb
    mask = bytearray(w * h)
    for i in range(w * h):
        r, g, b = rgb[3 * i], rgb[3 * i + 1], rgb[3 * i + 2]
        if r < 24 and g < 24 and b - r >= 16 and b < 60:
            mask[i] = 1
    out = []
    for start in range(w * h):
        if mask[start] != 1:
            continue
        mask[start] = 2
        stack, n = [start], 0
        x0 = y0 = 1 << 30
        x1 = y1 = -1
        while stack:
            j = stack.pop()
            n += 1
            x, y = j % w, j // w
            x0, x1, y0, y1 = min(x0, x), max(x1, x), min(y0, y), max(y1, y)
            if x > 0 and mask[j - 1] == 1:
                mask[j - 1] = 2
                stack.append(j - 1)
            if x < w - 1 and mask[j + 1] == 1:
                mask[j + 1] = 2
                stack.append(j + 1)
            if y > 0 and mask[j - w] == 1:
                mask[j - w] = 2
                stack.append(j - w)
            if y < h - 1 and mask[j + w] == 1:
                mask[j + w] = 2
                stack.append(j + w)
        if n >= 150:
            out.append((x0, y0, x1, y1))
    return out


# ---- fitting the layout -------------------------------------------------------------------------------
def fit(boxes) -> tuple[float, float, float]:
    """Scale and offset (s, ox, oy) that map reference coordinates onto the screenshot:
    screen = s * ref + offset. Uses the navy boxes that are whole slots."""
    sq = [b for b in boxes if 0.85 <= (b[2] - b[0] + 1) / (b[3] - b[1] + 1) <= 1.18 and b[2] - b[0] >= 20]
    if len(sq) < 3:
        raise StashError("no currency tab found: crop the screenshot to the currency stash tab")
    widths = sorted(b[2] - b[0] + 1 for b in sq)
    s0 = widths[len(widths) // 2] / SLOT
    whole = [b for b in sq if abs((b[2] - b[0] + 1) / s0 - SLOT) <= 4]
    # Vote for an offset: each whole box against each reference slot.
    votes: dict[tuple[int, int], int] = {}
    for b in whole:
        for c in LAYOUT:
            key = (round((b[0] - s0 * c["x"]) / 4), round((b[1] - s0 * c["y"]) / 4))
            votes[key] = votes.get(key, 0) + 1
    (kx, ky), n = max(votes.items(), key=lambda kv: kv[1])
    if n < 3:
        raise StashError("the slots don't match the currency tab layout")
    ox, oy = kx * 4, ky * 4
    pairs = []
    for b in whole:
        for c in LAYOUT:
            if abs(b[0] - (s0 * c["x"] + ox)) <= 6 and abs(b[1] - (s0 * c["y"] + oy)) <= 6:
                pairs.append((c, b))
    if len(pairs) < 3:
        raise StashError("the slots don't match the currency tab layout")
    # Least squares on both corners of every matched slot: x' = s x + ox, y' = s y + oy.
    pts = []
    for c, b in pairs:
        pts += [(c["x"], c["y"], b[0], b[1]), (c["x"] + SLOT - 1, c["y"] + SLOT, b[2], b[3])]
    n = len(pts)
    mx, my = sum(p[0] for p in pts) / n, sum(p[1] for p in pts) / n
    mu, mv = sum(p[2] for p in pts) / n, sum(p[3] for p in pts) / n
    num = sum((p[0] - mx) * (p[2] - mu) + (p[1] - my) * (p[3] - mv) for p in pts)
    den = sum((p[0] - mx) ** 2 + (p[1] - my) ** 2 for p in pts)
    s = num / den if den else s0
    return s, mu - s * mx, mv - s * my


# ---- digit pictures ------------------------------------------------------------------------------------
PATCH_W, PATCH_H = 40, 18  # reference pixels read from each slot's top-left corner


def slot_patch(im: png.Image, slot, s: float, ox: float, oy: float) -> list[list[float]] | None:
    """Whiteness of a slot's number corner, resampled to reference scale (bilinear). None if off-image."""
    x0, y0 = s * slot["x"] + ox, s * slot["y"] + oy
    if x0 < 0 or y0 < 0 or x0 + s * PATCH_W >= im.width - 1 or y0 + s * PATCH_H >= im.height - 1:
        return None
    out = []
    for v in range(PATCH_H):
        row = []
        fy = y0 + v * s
        iy, ty = int(fy), fy - int(fy)
        for u in range(PATCH_W):
            fx = x0 + u * s
            ix, tx = int(fx), fx - int(fx)
            a, b = _white(*im.px(ix, iy)), _white(*im.px(ix + 1, iy))
            c, d = _white(*im.px(ix, iy + 1)), _white(*im.px(ix + 1, iy + 1))
            row.append((a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty)
        out.append(row)
    return out


INK = 0.4  # whiteness from which a pixel counts as part of a digit
FAINT = 0.3  # whiteness of a digit's anti-aliased edge, for finding where digits are
STRONG = 0.55  # whiteness that is surely part of a digit stroke, for finding a digit's top
BAND = range(3, 15)  # reference rows of a slot that hold the stack size
DIGIT_H = 12  # rows in a digit picture: one row of margin above, the digit, margin below
MATCH_MIN = 0.75  # how well a piece must fit a digit picture (both ways) to count as that digit
CHECK_BELOW = 0.85  # a reading whose weakest digit fits less well than this is marked for checking
MAYBE_DIGIT = 0.6  # a piece this alike a digit, after a number, may be one
MAX_GAP = 5  # empty columns between two digits of one number, at most
KEEP = 3  # digit pictures kept per digit


def load_digits(path: Path = DIGITS_FILE) -> dict[str, list[list[list[bool]]]]:
    """Digit pictures: per digit, a few pictures, each a list of rows of '#' (ink) and '.'."""
    data = json.loads(path.read_text())
    return {d: [[[c == "#" for c in row] for row in pic] for pic in pics] for d, pics in data["digits"].items()}


def _dist(m, j, i):
    """0 if m has ink at (j, i), 1 if only one of its 8 neighbours has, else 2."""
    if 0 <= j < len(m) and 0 <= i < len(m[0]) and m[j][i]:
        return 0
    for jj in (j - 1, j, j + 1):
        if 0 <= jj < len(m):
            row = m[jj]
            for ii in (i - 1, i, i + 1):
                if 0 <= ii < len(row) and row[ii]:
                    return 1
    return 2


def _fit(ink, t, x, y, width=None) -> tuple[float, int]:
    """How well digit picture t, placed at (x, y), fits the ink of the patch under it, both ways (1 = every
    pixel of each has a pixel of the other in the same place). A pixel one place off counts half: that
    copes with blur and resized screenshots, while the digit that fits exactly still wins. Checking both
    ways tells a 1 from a 4 and rejects icon art. `width` widens the window beyond the picture, so ink
    the picture lacks counts against it. Second value: exact overlap, to break ties."""
    tw, th = len(t[0]), len(t)
    width = max(width or tw, tw)
    win = [[ink[y + j][x + i] if 0 <= x + i < len(ink[0]) else False for i in range(width)] for j in range(th)]
    tpad = [row + [False] * (width - tw) for row in t]
    t_n = p_n = cost = exact = 0
    for j in range(th):
        for i in range(width):
            if tpad[j][i]:
                t_n += 1
                cost += _dist(win, j, i)
                exact += win[j][i]
            if win[j][i]:
                p_n += 1
                cost += _dist(tpad, j, i)
    if not t_n or not p_n:
        return 0.0, 0
    return 1 - cost / (2 * (t_n + p_n)), exact


def _classify(ink, patch, a, b, digits, whole=True):
    """The digit in columns a..b: (score, digit, picture width). Only ink inside those columns counts, so a
    neighbour can't help a wrong digit fit. whole=False compares only one digit's width from the left
    edge, for a piece where digits touch each other or the icon art."""
    th = DIGIT_H
    right = b if whole else min(b, a + 5)
    rows = [v for v in BAND if any(patch[v][u] >= STRONG for u in range(a, right + 1))]
    gy = (rows[0] if rows else BAND[0]) - 1
    best = (0.0, 0, "", 0)
    for d, ts in digits.items():
        for t in ts:
            tw = len(t[0])
            hi = b if whole else min(b, a + tw - 3)
            masked = [[ink[v][u] if a <= u <= hi else False for u in range(PATCH_W)] for v in range(PATCH_H)]
            for dy in (-1, 0, 1):
                y = gy + dy
                if y < 0 or y + th > PATCH_H:
                    continue
                for dx in (-1, 0, 1):
                    sc, ex = _fit(masked, t, a - 1 + dx, y, hi - a + 3)
                    if (sc, ex) > best[:2]:
                        best = (sc, ex, d, tw)
    return best[0], best[2], best[3]


def _ink_columns(patch):
    """Per column, how many rows of the number band are bright enough to be part of a digit."""
    return [sum(1 for v in BAND if patch[v][u] >= FAINT) for u in range(PATCH_W)]


def _speck(cols, a, b):
    """A piece too small to be a digit: a single column that doesn't span most of the digit height."""
    return b == a and cols[a] < 6


def _pieces(cols):
    """Column ranges of separate pieces of ink, from the slot's left edge. Specks are kept: one can be the
    thin stroke of a digit (the top of a 5), so only reading decides to skip one."""
    out, u = [], 3
    while u < PATCH_W:
        if cols[u] >= 2:
            start = u
            while u < PATCH_W and cols[u] >= 2:
                u += 1
            out.append((start, u - 1))
        u += 1
    return out


MAX_W = 8  # widest digit, in reference pixels
SPLIT_GAP = 2  # a hollow digit (0, 4, 9) can look like two pieces this far apart


def _groups(pieces, i):
    """Ways to take the next digit from pieces[i:]: one piece, or two or three that together are no wider
    than a digit (a hollow digit seen as separate pieces). Yields (a, b, pieces used)."""
    a = pieces[i][0]
    for k in range(1, 4):
        if i + k > len(pieces):
            return
        if k > 1 and pieces[i + k - 1][0] - pieces[i + k - 2][1] - 1 > SPLIT_GAP:
            return
        b = pieces[i + k - 1][1]
        if k > 1 and b - a + 1 > MAX_W:
            return
        yield a, b, k


def read_number(patch, digits) -> tuple[int | None, float]:
    """The stack size in a slot patch and the weakest digit's fit (0..1). (None, 0) if there's none."""
    ink = [[v >= INK for v in row] for row in patch]
    cols = _ink_columns(patch)
    pieces = _pieces(cols)
    text, conf, last_end, i = "", 1.0, None, 0
    while i < len(pieces) and len(text) < 6:
        a, b = pieces[i]
        if last_end is None and a > 13:  # the number starts at the slot's left edge
            break
        if last_end is not None and a - last_end - 1 > MAX_GAP:
            break
        if b - a + 1 > MAX_W:
            # Wider than a digit: digits touching each other or the icon art. Read digit after digit from
            # the left edge, each one's picture width further on, until nothing fits.
            while b - a >= 2 and len(text) < 6:
                sc, d, w = _classify(ink, patch, a, b, digits, whole=False)
                if sc < MATCH_MIN:
                    if text and sc >= MAYBE_DIGIT:  # perhaps a digit lost in the icon art: ask for a check
                        conf = min(conf, sc)
                    return (int(text), conf) if text else (None, 0.0)
                text, conf = text + d, min(conf, sc)
                a += w - 2
                while a <= b and cols[a] < 2:
                    a += 1
            break  # what follows a run into the icon art is icon art
        best = max(((*_classify(ink, patch, ga, gb, digits)[:2], k, gb) for ga, gb, k in _groups(pieces, i)),
                   key=lambda c: (c[0], c[2]))
        sc, d, k, gb = best
        if sc < MATCH_MIN:
            if _speck(cols, a, b):  # a speck of icon art between or before digits
                i += 1
                continue
            if text and sc >= MAYBE_DIGIT:  # right after the number, something half like a digit:
                conf = min(conf, sc)        # perhaps a digit lost in the icon art, so ask for a check
            break
        text, conf, last_end, i = text + d, min(conf, sc), gb, i + k
    return (int(text), conf) if text else (None, 0.0)


def _glyph_columns(patch, text):
    """Column ranges of the digits of a known number: pieces grouped so that every digit but 1 is at
    least 3 columns wide (a narrower piece is half of a hollow digit). None when that doesn't work out."""
    cols = _ink_columns(patch)
    pieces = _pieces(cols)

    def walk(i, k):
        if k == len(text):
            return []
        if i >= len(pieces):
            return None
        if _speck(cols, *pieces[i]):
            skipped = walk(i + 1, k)
            if skipped is not None:
                return skipped
        for a, b, used in _groups(pieces, i):
            w = b - a + 1
            if w > MAX_W or (text[k] != "1" and w < 3) or (text[k] == "1" and w > 3):
                continue
            rest = walk(i + used, k + 1)
            if rest is not None:
                return [(a, b)] + rest
        return None

    runs = walk(0, 0)
    if not runs or runs[0][0] > 13:
        return None
    return runs


def learn(examples) -> dict[str, list[list[list[bool]]]]:
    """Digit pictures from labelled screenshots: examples = [(png bytes, {slot id: qty or None})].
    Keeps the KEEP most typical distinct clean examples of each digit."""
    acc: dict[str, list] = {}
    for data, labels in examples:
        im = png.read(data)
        s, ox, oy = fit(navy_boxes(im))
        for slot in LAYOUT:
            qty = labels.get(slot["id"])
            if qty is None:
                continue
            patch = slot_patch(im, slot, s, ox, oy)
            text = str(qty)
            runs = _glyph_columns(patch, text) if patch else None
            if not runs:
                continue
            for d, (a, b) in zip(text, runs):
                # Each digit is aligned on its own top edge: all digits share the font's height.
                rows = [v for v in BAND if any(patch[v][u] >= STRONG for u in range(a, b + 1))]
                if not rows:
                    continue
                y0, w = rows[0] - 1, b - a + 3
                if y0 < 0 or y0 + DIGIT_H > PATCH_H or a - 1 + w > PATCH_W:
                    continue
                acc.setdefault(d, []).append([[patch[y0 + j][a - 1 + i] >= INK and a <= a - 1 + i <= b
                                               for i in range(w)] for j in range(DIGIT_H)])
    digits = {}
    for d, pics in sorted(acc.items()):
        def typical(p):  # how well this example fits the others of its digit
            others = [q for q in pics if q is not p]
            return sum(_fit(q, p, 0, 0, len(q[0]))[0] for q in others) / len(others) if others else 0.0
        kept = []
        for p in sorted(pics, key=typical, reverse=True):
            if p not in kept:  # the same picture twice adds nothing
                kept.append(p)
        digits[d] = kept[:KEEP]
    missing = set("0123456789") - set(digits)
    if missing:
        raise StashError(f"no clean example of the digit(s) {', '.join(sorted(missing))}")
    return digits


def save_digits(digits, path: Path = DIGITS_FILE) -> None:
    out = {d: [["".join("#" if v else "." for v in row) for row in pic] for pic in pics]
           for d, pics in sorted(digits.items())}
    path.write_text(json.dumps({"digits": out}, indent=1) + "\n")


# ---- whole screenshot ---------------------------------------------------------------------------------
def read_stash(data: bytes, digits=None) -> dict:
    """Read every slot of a currency-tab screenshot: [{id, name, qty, conf, check}], plus the fitted
    scale. qty is None for an empty slot (or one whose number couldn't be read)."""
    im = png.read(data)
    s, ox, oy = fit(navy_boxes(im))
    digits = digits or load_digits()
    slots = []
    for slot in LAYOUT:
        patch = slot_patch(im, slot, s, ox, oy)
        qty, conf = read_number(patch, digits) if patch else (None, 0.0)
        slots.append({"id": slot["id"], "name": slot["name"], "qty": qty, "conf": round(conf, 3),
                      "check": qty is not None and conf < CHECK_BELOW})
    return {"scale": round(s, 4), "slots": slots}


def main(argv=None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    try:
        if argv[:1] == ["--learn"] and len(argv) >= 3 and len(argv) % 2 == 1:
            pairs = zip(argv[1::2], argv[2::2])
            digits = learn([(Path(i).read_bytes(), json.loads(Path(j).read_text())) for i, j in pairs])
            save_digits(digits)
            print(f"saved digit pictures to {DIGITS_FILE}")
            return 0
        if len(argv) != 1 or argv[0].startswith("-"):
            print("usage: python3 -m marketanalysis.stash SCREENSHOT.png\n"
                  "       python3 -m marketanalysis.stash --learn SCREENSHOT.png LABELS.json [...]", file=sys.stderr)
            return 2
        res = read_stash(Path(argv[0]).read_bytes())
    except (OSError, ValueError) as e:
        print(f"error: {e}", file=sys.stderr)
        return 1
    for sl in res["slots"]:
        if sl["qty"] is not None:
            name = sl["name"] or f"(unidentified slot {sl['id']})"
            print(f"{sl['qty']:>7}  {name}{'   <- check this one' if sl['check'] else ''}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
