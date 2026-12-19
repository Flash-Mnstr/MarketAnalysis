# MarketAnalysis: PoE2 currency exchange dashboard

A local browser dashboard for flipping on the Path of Exile 2 currency exchange.
Pure Python standard library, so there's nothing to install beyond Python 3.10+.

```
python3 -m marketanalysis
```
Then open <http://127.0.0.1:8765>. On the first run it downloads 72 hours of history (about 1–2 minutes).

## What it shows

| Tab | What it's for |
|---|---|
| **Spreads** | Every traded pair, ranked by *edge × √volume*. Edge is how far from the hourly average real trades happened (nearer side, because the far side is often a fat-finger fill). Swing is the typical hour-to-hour price move. |
| **Triangles** | Three-currency loops (e.g. Chaos → Exalted → Divine → Chaos) whose average rates multiply to more than 1, plus **held**: in how many hours the gap appeared. |
| **Pair detail** | Hourly chart of the average rate with the low–high band, plus volume, and a table view. |
| **Flip log** | Record your flips; realised and unrealised profit in Divine Orbs. |

## Data sources

* **GGG public currency-exchange API**: `https://web.poecdn.com/api/currency-exchange/poe2/<hour>`.
  Hourly digests per pair: volume per side, lowest and highest ratio, order-book stock.
  There is **no live order book**: the newest data is always the last *completed* hour.
* **RePoE** (`repoe-fork.github.io/poe2`): item names for the `Metadata/...` ids.
* **poe.ninja**: the current league name and item icons.

All requests are throttled (at most 1 per second per host), use gzip, and send a descriptive User-Agent.

## Options

```
--league "Standard"   league id (default: current challenge league)
--hours 72            hours of history to keep (max 168)
--port 8765           port; binds to 127.0.0.1 only unless --host is given
--db data/market.db   SQLite file (history + flip log)
```

## Limits, read before trading

* Hourly averages blend trades from different moments in the hour, so triangle gaps and edges are **leads to
  verify in game**, not guaranteed profit.
* Orders use whole-number ratios; on cheap pairs (1 : 1 vs 2 : 1) that makes edges look large.
* This tool is read-only. It never reads or automates the game client, in line with GGG's terms of use.
