"""Packs the drawings in tools/icon (one PNG per size) into marketanalysis/static/icon.ico and icon.png.

The small sizes are simpler pictures on purpose: the full one from 64 px, the orb at 24-48 px, an arrow at 16 px.
"""

import struct
from pathlib import Path

SOURCE = Path(__file__).resolve().parent / "icon"
STATIC = Path(__file__).resolve().parent.parent / "marketanalysis" / "static"
SIZES = (16, 24, 32, 48, 64, 128, 256)


def main() -> None:
    images = [(SOURCE / f"{s}.png").read_bytes() for s in SIZES]
    head, at = struct.pack("<HHH", 0, 1, len(SIZES)), 6 + 16 * len(SIZES)
    for s, img in zip(SIZES, images):
        if struct.unpack(">II", img[16:24]) != (s, s):
            raise SystemExit(f"tools/icon/{s}.png is not {s} x {s}")
        head += struct.pack("<BBBBHHII", s % 256, s % 256, 0, 0, 1, 32, len(img), at)
        at += len(img)
    (STATIC / "icon.ico").write_bytes(head + b"".join(images))
    (STATIC / "icon.png").write_bytes(images[-1])


if __name__ == "__main__":
    main()
