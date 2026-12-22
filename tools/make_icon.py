"""Draws the app icon (a rising price line between a buy and a sell line) into marketanalysis/static."""

import struct
import zlib
from pathlib import Path

STATIC = Path(__file__).resolve().parent.parent / "marketanalysis" / "static"
SIZES = (16, 24, 32, 48, 64, 128, 256)
INK, RULE, GAIN, LOSS, LINE = (20, 18, 14), (88, 77, 60), (116, 199, 160), (226, 118, 107), (159, 203, 234)
PRICE = [(0.16, 0.66), (0.36, 0.50), (0.54, 0.60), (0.80, 0.33)]


def _segment(px, py, a, b):
    """Distance from a point to a line piece."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    t = max(0.0, min(1.0, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy)))
    return ((px - a[0] - t * dx) ** 2 + (py - a[1] - t * dy) ** 2) ** 0.5


def _colour(x, y, size):
    """Colour at a point in the unit square, or None outside the rounded tile."""
    r = 0.2
    qx, qy = abs(x - 0.5) - (0.5 - r), abs(y - 0.5) - (0.5 - r)
    edge = (max(qx, 0) ** 2 + max(qy, 0) ** 2) ** 0.5 + min(max(qx, qy), 0) - r
    if edge > 0:
        return None
    thick = max(0.05, 1.1 / size)
    if ((x - PRICE[-1][0]) ** 2 + (y - PRICE[-1][1]) ** 2) ** 0.5 < thick * 1.9:
        return LINE
    if min(_segment(x, y, a, b) for a, b in zip(PRICE, PRICE[1:])) < thick:
        return LINE
    if 0.14 < x < 0.86:
        if abs(y - 0.18) < thick * 0.55:
            return LOSS
        if abs(y - 0.82) < thick * 0.55:
            return GAIN
    if edge > -max(0.03, 0.8 / size):
        return RULE
    return INK


def png(size: int) -> bytes:
    n = 4  # samples per side of a pixel
    raw = bytearray()
    for py in range(size):
        raw.append(0)
        for px in range(size):
            hits = [c for j in range(n) for i in range(n)
                    if (c := _colour((px + (i + 0.5) / n) / size, (py + (j + 0.5) / n) / size, size))]
            k = len(hits) or 1
            raw += bytes(round(sum(c[i] for c in hits) / k) for i in range(3))
            raw.append(round(255 * len(hits) / (n * n)))

    def chunk(kind, body):
        return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))

    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b""))


def main() -> None:
    images = [png(s) for s in SIZES]
    head, at = struct.pack("<HHH", 0, 1, len(SIZES)), 6 + 16 * len(SIZES)
    for s, img in zip(SIZES, images):
        head += struct.pack("<BBBBHHII", s % 256, s % 256, 0, 0, 1, 32, len(img), at)
        at += len(img)
    (STATIC / "icon.ico").write_bytes(head + b"".join(images))
    (STATIC / "icon.png").write_bytes(images[-1])


if __name__ == "__main__":
    main()
