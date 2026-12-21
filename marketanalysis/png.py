"""Minimal PNG reader (stdlib only): 8-bit, non-interlaced grey, grey+alpha, RGB, RGBA and palette images.

Enough for screenshots, which is all the stash reader needs. Returns an Image whose pixels are RGB tuples.
"""

import struct
import zlib

SIGNATURE = b"\x89PNG\r\n\x1a\n"
MAX_PIXELS = 40_000_000  # a 4K screenshot is 8.3 M; refuse anything absurd before decompressing
_CHANNELS = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}


class PngError(ValueError):
    pass


class Image:
    """RGB pixels in rows; `px(x, y)` gives an (r, g, b) tuple."""

    def __init__(self, width: int, height: int, rgb: bytes):
        self.width, self.height, self.rgb = width, height, rgb

    def px(self, x: int, y: int) -> tuple[int, int, int]:
        i = (y * self.width + x) * 3
        return self.rgb[i], self.rgb[i + 1], self.rgb[i + 2]


def read(data: bytes) -> Image:
    if not data.startswith(SIGNATURE):
        raise PngError("not a PNG image")
    pos, ihdr, palette, idat = 8, None, None, []
    while pos + 8 <= len(data):
        length, kind = struct.unpack(">I4s", data[pos:pos + 8])
        chunk = data[pos + 8:pos + 8 + length]
        if len(chunk) != length:
            raise PngError("truncated PNG")
        pos += 12 + length
        if kind == b"IHDR":
            ihdr = struct.unpack(">IIBBBBB", chunk)
        elif kind == b"PLTE":
            palette = chunk
        elif kind == b"IDAT":
            idat.append(chunk)
        elif kind == b"IEND":
            break
    if ihdr is None:
        raise PngError("PNG has no header")
    width, height, depth, ctype, _comp, _filt, interlace = ihdr
    if depth != 8 or ctype not in _CHANNELS or interlace:
        raise PngError("only 8-bit, non-interlaced PNGs are supported (a normal screenshot is)")
    if not 0 < width * height <= MAX_PIXELS:
        raise PngError("image size out of range")
    if ctype == 3 and not palette:
        raise PngError("palette PNG without a palette")
    ch = _CHANNELS[ctype]
    stride = width * ch
    d = zlib.decompressobj()
    raw = d.decompress(b"".join(idat), (stride + 1) * height + 1)
    if len(raw) < (stride + 1) * height:
        raise PngError("truncated image data")
    rows = _unfilter(raw, width, height, ch)
    return Image(width, height, _to_rgb(rows, width, ctype, palette))


def _unfilter(raw: bytes, width: int, height: int, ch: int) -> bytearray:
    stride = width * ch
    out = bytearray(stride * height)
    prev = bytearray(stride)
    for y in range(height):
        f = raw[y * (stride + 1)]
        line = bytearray(raw[y * (stride + 1) + 1:(y + 1) * (stride + 1)])
        if f == 1:  # Sub
            for i in range(ch, stride):
                line[i] = (line[i] + line[i - ch]) & 255
        elif f == 2:  # Up
            line = bytearray((a + b) & 255 for a, b in zip(line, prev))
        elif f == 3:  # Average
            for i in range(stride):
                left = line[i - ch] if i >= ch else 0
                line[i] = (line[i] + ((left + prev[i]) >> 1)) & 255
        elif f == 4:  # Paeth
            for i in range(stride):
                a = line[i - ch] if i >= ch else 0
                b = prev[i]
                c = prev[i - ch] if i >= ch else 0
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                line[i] = (line[i] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        elif f != 0:
            raise PngError(f"bad filter type {f}")
        out[y * stride:(y + 1) * stride] = line
        prev = line
    return out


def _to_rgb(rows: bytearray, width: int, ctype: int, palette: bytes | None) -> bytes:
    if ctype == 2:
        return bytes(rows)
    if ctype == 6:
        rgb = bytearray(len(rows) // 4 * 3)
        rgb[0::3], rgb[1::3], rgb[2::3] = rows[0::4], rows[1::4], rows[2::4]
        return bytes(rgb)
    if ctype in (0, 4):
        grey = rows[0::2] if ctype == 4 else rows
        rgb = bytearray(len(grey) * 3)
        rgb[0::3] = rgb[1::3] = rgb[2::3] = grey
        return bytes(rgb)
    # palette
    rgb = bytearray(len(rows) * 3)
    for i, p in enumerate(rows):
        if 3 * p + 3 > len(palette):
            raise PngError("palette index out of range")
        rgb[3 * i:3 * i + 3] = palette[3 * p:3 * p + 3]
    return bytes(rgb)
