# MarketAnalysis: PoE2 currency exchange dashboard

A local browser dashboard for flipping on the Path of Exile 2 currency exchange.
Pure Python standard library, so there's nothing to install beyond Python 3.10+.

![The Opportunities tab: currency pairs and filters on the left; on the right Divine Orb ↔ Chaos Orb with its price chart, key numbers, trade loops, the ratio calculator and the quick flip form](docs/opportunities.png)

```
python3 -m marketanalysis
```
Then open <http://127.0.0.1:8765>. On the first run it downloads 72 hours of history (about 1–2 minutes).

## What it shows

| Tab | What it's for |
|---|---|
| **Opportunities** | On the left, currency pairs where prices move enough to buy low and sell high, best first, filterable by the in-game exchange categories (Currency, Essences, Runes, …). A **Pay with** filter keeps only pairs traded against Divine, Chaos or Exalted, and two **Recommended** buttons set up flipping with Divine or with Chaos (busy pairs whose margin is worth the gold). Pick one to see on the right its hourly price chart (average price, cheapest to most expensive trade, amount traded), its key numbers, the trade loops it is part of, a ratio calculator (the I want / I have numbers to type into the exchange for an amount and ratio), and a quick form to write down a flip. |
| **Trade loops** | Chains of three trades (e.g. c → ex → div → c) that end with more than you started with, written out as steps. |
| **My flips** | Write down your flips to see what you actually earn, in Divine Orbs. Sell all or part of a flip, in as many sales as you like: what you sold counts as profit made, and what you still hold is estimated at today's prices. Each flip shows the ratio it was bought at, and the Sell form has a sell ratio calculator. |

<table>
  <tr>
    <td><img src="docs/loops.png" alt="The Trade loops tab: loops of three trades with their gain per loop, how often they held, the gold they cost and the trades written out as steps"></td>
    <td><img src="docs/flips.png" alt="The My flips tab: profit, open flips and gold tiles above a table of flips with their buy ratio, sales, profit and gold"></td>
  </tr>
  <tr>
    <td align="center"><b>Trade loops</b></td>
    <td align="center"><b>My flips</b></td>
  </tr>
</table>

**Gold fees.** Every exchange order costs gold per unit of the item you want, so a flip pays twice (buying the
item, then buying your currency back). Opportunities and Trade loops show the gold per Divine Orb of profit,
and you can sort by it or hide pairs above a limit; My flips shows the gold each flip cost. Cheap items with a
small margin often cost more gold than they are worth.

**Screenshot reading.** Under the quick flip form and above the My flips form you can drop, paste or pick a
screenshot of the exchange window, cropped to the order(s). The amounts are read from it and filled in;
with several orders in one screenshot, click the one to use. You always check the values and save
yourself. Only the numbers are read: the game shows the currencies as icons, so pick those yourself.
The reading happens entirely in your browser with a vendored copy of
[Tesseract.js](https://github.com/naptha/tesseract.js) (Apache-2.0, `marketanalysis/static/vendor/tesseract/`):
screenshots are not uploaded anywhere, and the reader is only loaded when you use it.
So far it knows completed orders only.

Each tab can be opened directly: `#opportunities`, `#loops`, `#flips` (old `#history` links open Opportunities).

## Glossary

| Term | Meaning |
|---|---|
| **Confidence** | How much to trust a row. ● *Strong*: steady over many hours with plenty of trading. ◐ *Worth checking*: comes and goes, or thin trading. ○ *Probably noise*: seen briefly or barely traded. |
| **Average price** | Average traded price over the period you picked, e.g. `1 div = 266.7 ex`. |
| **Last hour** | Average price in the most recent hour, with the change against the period average. |
| **Room to flip** | How far from the average price trades happened, on the closer side (the far side is often a misclick). Roughly the margin a flip can make. |
| **Hourly move** | How much the average price typically changes from one hour to the next. |
| **Traded per hour** | Average amount traded per hour, valued in Divine Orbs. |
| **Orders waiting** | Value of the orders listed on the thinner side of the order book, in Divine Orbs. |
| **Opportunity** | Room to flip × √(traded per hour), shown as 1–5 stars relative to the rest of the list. |
| **Seen in X of Y hours** | For a trade loop: in how many separate hours it paid in the same direction. |
| **Short names** | div = Divine Orb, ex = Exalted Orb, c = Chaos Orb, annul = Orb of Annulment, and so on (list in `app.js`). |

All dashboard wording lives in the `TEXT` object at the top of `marketanalysis/static/app.js`.

## Data sources

* **GGG public currency-exchange API**: `https://web.poecdn.com/api/currency-exchange/poe2/<hour>`.
  Hourly digests per pair: volume per side, lowest and highest ratio, order-book stock.
  There is **no live order book**: the newest data is always the last *completed* hour.
* **RePoE** (`repoe-fork.github.io/poe2`): item names for the `Metadata/...` ids.
* **poe.ninja**: the current league name item icons and exchange categories.
* **GGG trade site** (`pathofexile.com/api/trade2/data/static`): fills in categories poe.ninja lacks,
  and groups the Vaal temple currency as Atziri's Temple.
* **poe2db** (`poe2db.tw/us/Currency_Exchange`): the gold fee of every exchange item, read once a day.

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
