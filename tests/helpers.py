"""Shared fixtures: item ids and market rows shaped like the `markets` table."""

from marketanalysis.sources import CHAOS, DIVINE, EXALTED

DIV, EX, C = DIVINE, EXALTED, CHAOS
# Sorted ids: EX < DIV < C < anything under Metadata/Items/Test/.
assert EX < DIV < C


def row(a, b, hour, vol_a, vol_b, lo=None, hi=None, stock_a=None, stock_b=None):
    """One pair-hour, rates as "a per b" like the store keeps them."""
    assert a < b, "the store keeps pairs sorted"
    return {"a": a, "b": b, "hour": hour, "vol_a": vol_a, "vol_b": vol_b,
            "lo_rate": lo, "hi_rate": hi, "stock_lo_a": stock_a, "stock_lo_b": stock_b}


def div_ex(hour, ex_per_div=300, div=10, **kw):
    """1 div = ex_per_div ex, `div` divine traded."""
    return row(EX, DIV, hour, ex_per_div * div, div, **kw)


def div_chaos(hour, chaos_per_div=400, div=10, **kw):
    """1 div = chaos_per_div chaos; the pair is (DIV, C) so rates are div per chaos."""
    return row(DIV, C, hour, div, chaos_per_div * div, **kw)
