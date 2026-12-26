# MarketAnalysis: PoE2 currency exchange dashboard

A dashboard for flipping on the Path of Exile 2 currency exchange. It runs on your own PC.

## Download for Windows

### [⬇ Download MarketAnalysis](https://github.com/Flash-Mnstr/MarketAnalysis/releases/latest/download/MarketAnalysis-windows.zip)

1. Right-click the downloaded zip and choose **Extract All**.
2. Open the extracted folder and double-click **MarketAnalysis**.

There's nothing to install or build. It needs 64-bit Windows 10 or 11, and the first start takes a few minutes to
download prices. If Windows says it "protected your PC" (the program isn't signed), click **More info**, then
**Run anyway**. The "Source code" files on the releases page are for developers; you don't need them.

![The Opportunities tab: a sortable table of currency pairs under a filter strip; on the right the order ticket for Chaos Orb in div, with the buy and sell orders to type into the exchange, the profit and gold, and the price chart with both orders drawn on it](docs/opportunities.png)

## Run from source

For Linux, Steam Deck, or working on the code. It needs Python 3.10+ and nothing else.

```
python3 -m marketanalysis
```
Then open <http://127.0.0.1:8765>. On the first run it downloads 72 hours of history (about 1–2 minutes).

### Build the Windows app

`pythonw -m marketanalysis.desktop` opens the dashboard in its own window (Edge or Chrome in app mode) without a
console, and stops when you close that window. To share it with people who don't have Python:

```
python tools/build_windows.py
```
This makes `dist/MarketAnalysis-windows.zip`, the file to attach to a GitHub release (keep the name: the download
link above depends on it). Unzip it, double-click **MarketAnalysis**. It includes the
official Python from python.org (downloaded once, checked against its checksum) and only files that git tracks, so
your database, flips and stash screenshots stay out. The folder keeps its own data in `data/`; to update, replace
everything else. The program isn't signed, so Windows may warn the first time.

## What it shows

| Tab | What it's for |
|---|---|
| **Opportunities** | A sortable table of currency pairs where prices move enough to buy low and sell high: room to flip, amount traded, hourly move, orders waiting and gold per div of profit. Filter by the in-game exchange categories (Currency, Essences, Runes, …); **Flip with div / c / ex** keeps the pairs traded against that currency (the div and c buttons also set a busy-market minimum and a gold budget). Pairs that cost more gold than your **gold budget** stay in the list, faded. Pick one to open its **order ticket**: the round trip in whole numbers (buy order, then sell it back, as the I want / I have numbers to copy into the exchange), what you keep, its worth in div, the gold for both orders and whether that fits your budget. Your buy and sell prices are drawn on the hourly price chart, next to the trade loops through the pair; **Easy to fill** (off by default) picks simpler ratios near your prices, so that less comes back unsold when the exchange closes a partly filled order (see [Orders that close early](#orders-that-close-early)). **Log as a flip** writes it down. Keys: J/K move through the pairs, / searches, L logs, 1–5 switch tabs. |
| **Trade loops** | Chains of three trades (e.g. div → ex → Perfect Orb of Augmentation → div) that end with more than you started with, one row each. Open a loop to see the three orders for the stake you pick, rounded to whole numbers like the exchange does, and what that really gains. |
| **My flips** | Write down your flips to see what you actually earn, in Divine Orbs. Open flips come first, with a bar for how much is sold. Sell all or part of a flip, in as many sales as you like: what you sold counts as profit made, and what you still hold is estimated at today's prices. Each flip shows the ratio it was bought at, and the Sell form shows the order boxes for your sell ratio. When the exchange closes a buy order after only part of it filled, **Split** keeps what filled on the flip and turns the rest into a new open flip, priced at the ratio you want to re-list it at (the order boxes for that new buy order are shown, in whole numbers). Both forms have the **Easy to fill** option too. |
| **Stash value** | What your currency stash tab is worth. Drop, paste or pick a PNG screenshot of the currency stash tab: the stack sizes are read, each item is priced at its average price in the **newest hour** of exchange data (the 24 h average if less than 2 div of it traded that hour), and the total is shown in chaos and divine. Amounts that may be misread are marked: check them against the game and correct any amount by typing in it. Slots whose item isn't known yet get a picker, and your choice is remembered. The amounts are kept in your browser and re-priced every hour. |
| **Inflation** | How prices moved for everything on the exchange that costs more than 1 Divine Orb. Compares the average price of the newest 6 hours with 6 hours ending 12, 24 or 48 hours earlier, or as far back as is stored. On top: the typical (median) price change, how many items went up or down, and what 1 div buys in ex and c, which shows whether items got dearer or the Divine Orb got weaker. Filter by exchange category and sort by any column. Click an item for a large hourly price chart with the two compared periods marked, the amount traded, its change measured in ex and c, and every hourly data point. Items with hardly any sales are listed apart and don't count towards the typical change. |

<table>
  <tr>
    <td><img src="docs/loops.png" alt="The Trade loops tab: one row per loop with its gain, confidence, route, hours held and gold; the first loop is open with its three orders for a 5 div stake"></td>
    <td><img src="docs/flips.png" alt="The My flips tab: a line of totals, the add-a-flip bar, and the flips table with open flips first; one flip has its Sell form open"></td>
  </tr>
  <tr>
    <td align="center"><b>Trade loops</b></td>
    <td align="center"><b>My flips</b></td>
  </tr>
</table>

**Gold fees.** Every exchange order costs gold per unit of the item you want, so a flip pays twice (buying the
item, then buying your currency back). Opportunities and Trade loops show the gold per Divine Orb of profit,
and you can sort by it or set a gold budget; the order ticket adds up the gold of both orders. My flips shows the gold each flip cost. Cheap items with a
small margin often cost more gold than they are worth.

**Screenshot reading.** Under the order ticket's log bar and under the My flips add bar you can drop, paste or pick a
screenshot of the exchange window, cropped to the order(s). The amounts are read from it and filled in;
with several orders in one screenshot, click the one to use. You always check the values and save
yourself. Only the numbers are read: the game shows the currencies as icons, so pick those yourself.
The reading happens entirely in your browser with a vendored copy of
[Tesseract.js](https://github.com/naptha/tesseract.js) (Apache-2.0, `marketanalysis/static/vendor/tesseract/`):
screenshots are not uploaded anywhere, and the reader is only loaded when you use it.
So far it knows completed orders only.

**Reading the stash screenshot** works without OCR or machine learning, in plain Python on the dashboard server
(`marketanalysis/stash.py`). Which item sits in which slot comes from the tab's fixed layout, so icons are never
recognised. The slots' navy background gives the screenshot's scale and position, so crops and small size
differences don't matter. The stack numbers are drawn in pure grey (white on a black outline), unlike the
coloured icons; they are cut into digits and each digit is compared pixel by pixel with stored pictures of 0–9
(`marketanalysis/stash_digits.json`). On the two test screenshots it reads 50 and 47 of 51 slots right, and every
misread is among the amounts it marks for checking. The screenshot is read on your own machine and not stored.
It also works from the command line:

```
python3 -m marketanalysis.stash SCREENSHOT.png
```

If you change your resolution or UI scale and the numbers stop reading well, relearn the digit pictures from a
screenshot whose stack sizes you write down in a JSON file, slot id → amount (`null` for an empty slot), e.g.
`{"chaos": 2156, "exalted": 816, "divine": 3, ...}`; the slot ids are in `LAYOUT` in `stash.py`:

```
python3 -m marketanalysis.stash --learn SCREENSHOT.png AMOUNTS.json
```

Each tab can be opened directly: `#opportunities`, `#loops`, `#flips`, `#stash`, `#inflation` (old `#history` links open Opportunities).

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
| **Opportunity** | Room to flip × √(traded per hour), shown from 0 to 100: 100 is the best pair at the window and minimum you picked. |
| **Profit at ~5 div** | What the order ticket's opening prices make with a stake of about 5 div, after rounding both orders to whole numbers. "from 7 div" means it only pays from that amount. |
| **Your gain** | For a trade loop: what you end up with for your stake, with every order rounded to whole numbers. |
| **Seen in X of Y hours** | For a trade loop: in how many separate hours it paid in the same direction. |
| **Short names** | div = Divine Orb, ex = Exalted Orb, c = Chaos Orb, annul = Orb of Annulment, and so on (list in `app.js`). |

All dashboard wording lives in the `TEXT` object at the top of `marketanalysis/static/app.js`.

### Orders that close early
The exchange trades an order at its exact ratio, in whole numbers. Selling 399 for 65 only fits the whole order,
because 399 and 65 share no divisor: after someone buys part of it, the rest can't trade any more, and the
exchange closes the order and gives that rest back. 387 for 63 is almost the same price, but fills in lots of
43 for 7, so at most 42 can come back.

Every order on the ticket and in the Sell and Split forms says how it fills. **Easy to fill** looks for a ratio
within the limit you set (1% to start with, in either direction) that leaves the least untraded, counting both
what isn't listed and what can come back. Moving the price can cost profit; the ticket shows how much. Trade
loops don't use it. This is based on how players describe the PoE1 exchange, assuming PoE2's works the same.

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

## Tests

```
python3 -m unittest
```
Runs offline with the standard library only; each test uses its own throwaway database.

## Limits, read before trading

* Hourly averages blend trades from different moments in the hour, so triangle gaps and edges are **leads to
  verify in game**, not guaranteed profit.
* Orders use whole-number ratios; on cheap pairs (1 : 1 vs 2 : 1) that makes edges look large.
* This tool is read-only. It never reads or automates the game client, in line with GGG's terms of use.
