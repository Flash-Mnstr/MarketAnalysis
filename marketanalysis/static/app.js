"use strict";

// =====================================================================
// All visible wording. Change text here; the HTML only holds structure.
// Strings marked (html) may contain markup.
// =====================================================================
const TEXT = {
  refresh: "Check now",
  refreshTip: "Prices update once an hour; this checks right away.",
  how: "How is this calculated?",
  notNumber: "Type a number, like 2.5",
  footer:
    "Prices: Grinding Gear Games' public currency exchange data, updated hourly. Item names: RePoE. Icons: poe.ninja. " +
    "Gold fees: poe2db. This tool only reads public data. It never touches the game.",

  tabs: { spreads: "Opportunities", triangles: "Trade loops", flips: "My flips", stash: "Stash value", inflation: "Inflation" },
  tabKeys: { spreads: "1", triangles: "2", flips: "3", stash: "4", inflation: "5" },

  status: {
    league: (lg) => `${lg} league`,
    noData: "No prices yet",
    upTo: (time, ago) => `Prices up to ${time} (${ago})`,
    next: (time) => `next update around ${time}`,
    late: "waiting for newer prices",
    loading: (msg) => `loading history ${msg}…`,
    firstLoad: (msg) => `Downloading price history (${msg})… The tables fill in as it arrives.`,
    names: "downloading item names…",
    icons: "downloading icons…",
    gold: "downloading gold fees…",
    error: (msg) => `Problem fetching prices: ${msg}`,
    offline: (msg) => `Can't reach the dashboard server (${msg}). Is "python3 -m marketanalysis" still running?`,
    justNow: "just now",
    minAgo: (m) => `${m} min ago`,
    hAgo: (h, m) => `${h} h ${m} min ago`,
  },

  confidence: {
    strong: { label: "Strong", tip: "Steady over many hours with plenty of trading." },
    check: { label: "Worth checking", tip: "Looks interesting, but it comes and goes or trading is thin. Check in game." },
    noise: { label: "Probably noise", tip: "Seen only briefly or barely traded. Likely not a real opportunity." },
  },

  spreads: {
    window: "Last",
    search: "Find an item",
    searchPlaceholder: "Find an item",
    minVolShort: "Min",
    perHour: "div/h",
    category: "Category",
    budget: "Gold budget",
    budgetUnit: "k per div",
    budgetTip: "Most gold you want to pay in exchange fees per Divine Orb of profit. Pairs above it stay in the list, faded. Leave empty for no budget.",
    // The three hub currencies (server: sources.HUBS).
    hubs: [
      ["Metadata/Items/Currency/CurrencyModValues", "Divine Orb"],
      ["Metadata/Items/Currency/CurrencyRerollRare", "Chaos Orb"],
      ["Metadata/Items/Currency/CurrencyAddModToRare", "Exalted Orb"],
    ],
    // Starting points for flipping with one currency, from what the market looks like: busy pairs whose
    // margin is worth the gold. Divine pairs cost far less gold per profit, so their gold budget is tighter.
    // A preset only sets the fields it lists.
    presets: {
      divine: {
        label: "Flip with div",
        tip: "Pairs traded against Divine Orbs, at least 50 div traded per hour, gold budget 20k per div of profit, best opportunities first.",
        pay: "Metadata/Items/Currency/CurrencyModValues", minvol: 50, budget: 20,
      },
      chaos: {
        label: "Flip with c",
        tip: "Pairs traded against Chaos Orbs, at least 20 div traded per hour, gold budget 50k per div of profit, best opportunities first.",
        pay: "Metadata/Items/Currency/CurrencyRerollRare", minvol: 20, budget: 50,
      },
      exalted: {
        label: "Flip with ex",
        tip: "Only pairs traded against Exalted Orbs.",
        pay: "Metadata/Items/Currency/CurrencyAddModToRare",
      },
      any: { label: "Everything", tip: "Pairs traded against any currency.", pay: "" },
    },
    allCategories: "All",
    // The in-game exchange tabs, in the game's order. Keys match sources.CATEGORIES on the server.
    categories: [
      ["currency", "Currency"], ["essences", "Essences"], ["delirium", "Delirium"], ["breach", "Breach"],
      ["abyss", "Abyss"], ["temple", "Atziri's Temple"], ["fragments", "Fragments"], ["runes", "Runes"],
      ["ritual", "Ritual"], ["soulcores", "Soul Cores"], ["idols", "Idols"], ["uncutgems", "Uncut Gems"],
      ["expedition", "Expedition"], ["gems", "Gems"], ["conquerors", "Conquerors"],
    ],
    categoryCount: (label, n) => `${label} (${n})`,
    categoryTip: "Like the tabs of the in-game exchange. A pair belongs to the category of the item traded against Divine, Exalted or Chaos.",
    pairIn: "in",
    count: (n, ok, shown) => `${n} pairs` + (shown ? `, first ${shown} shown` : "") + (ok == null ? "" : `, ${ok} within your gold budget`),
    paysFrom: (n, unit) => `from ${n} ${unit}`,
    paysNever: "none",
    noProfitTip: "Whole-number orders eat the profit at about 5 div. It starts to pay from this amount.",
    keys: "move",
    keysSearch: "search",
    keysLog: "log the flip",
    overBudget: "Faded rows cost more gold than your budget.",
    how: // (html)
      "<p>GGG publishes one summary per pair per hour: how much traded, and the cheapest and most expensive trade. " +
      "There is no live order book, so everything here is about the last completed hours.</p>" +
      "<ul>" +
      "<li><b>Room to flip</b>: how far from the average price trades happened, on the closer side. " +
      "The far side is often a misclick (like 1 div sold for 25 ex), so it's ignored. Median over the hours you picked.</li>" +
      "<li><b>Hourly move</b>: how much the average price typically changes from one hour to the next.</li>" +
      "<li><b>Opportunity</b>: room to flip × √(amount traded), shown from 0 to 100, where 100 is the best pair at this window and minimum.</li>" +
      "<li><b>Profit at ~5 div</b>: what the order ticket's opening prices make with about 5 div, after rounding both orders to whole numbers. " +
      "Rounding can eat all of it; then the list shows the amount from which it pays.</li>" +
      "<li>Orders use whole-number ratios, so on cheap pairs (1:1 vs 2:1) the room to flip looks bigger than it really is.</li>" +
      "<li><b>Gold</b>: every exchange order costs gold for each unit of the item you <i>want</i> (fees from poe2db). " +
      "A flip pays twice: buying the item, then buying your currency back. <b>Gold per div profit</b> is that gold for " +
      "a round trip, divided by the room to flip: cheap items with a small margin can cost far more gold than they earn.</li>" +
      "<li><b>Round trip</b>: the buy and sell prices start half the room to flip either side of the last hour's average. " +
      "They are a starting point from hourly data, not a promise: check the exchange before you place an order.</li>" +
      "</ul>",
    empty: "Nothing to show yet. Either the price history is still downloading, or the filters are too strict. Try lowering the minimum per hour.",
  },

  // Table columns of the pair list; k is the sort key.
  spreadCols: [
    { k: "name", label: "Pair", cls: "l", tip: "Click a row to open its order ticket." },
    { k: "score", label: "Opportunity", tip: "Room to flip combined with how much trades. 100 = the best pair right now." },
    { k: "edge", label: "Room to flip", tip: "How far from the average price trades happened (closer side). Roughly the margin a flip can make." },
    { k: "profit", label: "Profit at ~5 div", tip: "What the ticket's opening prices make with a stake of about 5 div, in whole numbers." },
    { k: "vol_h", label: "Traded/h", tip: "Average amount traded per hour, valued in Divine Orbs." },
    { k: "swing", label: "Move/h", cls: "col-move", tip: "How much the price typically changes from one hour to the next." },
    { k: "depth", label: "Waiting", cls: "col-wait", tip: "Value of the orders listed on the thinner side of the book, in Divine Orbs. More = easier to fill big orders." },
    { k: "gold_per_div", label: "Gold/div profit", tip: "Gold fees paid for each Divine Orb of profit, if a flip makes the room to flip. Lower is better." },
  ],
  facts: {
    edge: "Room to flip", swing: "Hourly move", vol_h: "Traded per hour", depth: "Orders waiting",
    score: "Opportunity", trend: "Last hour", gold_rt: "Gold per round trip", gold_per_div: "Gold per div profit",
    goldRtTip: "Gold fees to buy 1 div's worth of one side and sell it back for the other.",
  },

  loops: {
    window: "Last",
    minVol: "Each step at least (div/h)",
    minGap: "Pays at least (%)",
    maxGap: "Hide above (%), usually bad data",
    stake: "Start with",
    count: (n) => `${n} loops. Hourly averages: check each step in game before you start.`,
    how: // (html)
      "<p>For every three currencies that trade with each other, this multiplies the average prices around the loop. " +
      "Above 1 means you'd end up with more than you started.</p>" +
      "<ul>" +
      "<li><b>Seen in X of Y hours</b>: in how many separate hours the loop paid in the same direction. " +
      "A loop that pays hour after hour is a real lead. A one-off is usually timing noise inside the hourly average.</li>" +
      "<li>Much of the gain often comes from whole-number ratios: 1 c for 15 ex vs 16 ex is already a 7% step. " +
      "Open a loop to see the three orders for your stake, rounded to whole numbers.</li>" +
      "<li>The prices are hourly averages, so check the real prices in game before you trade.</li>" +
      "</ul>",
    empty: "No loops pay right now. That's normal for a busy market. Try a lower minimum gain or a lower amount per hour.",
    seen: (held, hours) => `seen in ${held} of ${hours} hour${hours === 1 ? "" : "s"}`,
    hourly: (list) => `Per hour: ${list}`,
    stepHead: (i, from, to) => `Step ${i}: ${from} for ${to}`,
    tooSmall: "The stake is too small for whole-number orders. Start with more.",
    tooSmallShort: "stake too small",
    tryStake: (n, unit) => `Try ${n} ${unit}`,
    miniTip: (avg) => `In whole numbers, for the stake set under Trade loops. ${avg} at the average prices.`,
    sum: (end, real, avg) => `You end with ${end}: ${real} with whole numbers (${avg} at the average prices).`,
    sumGold: (g) => ` Gold for the three orders: about ${g}.`,
  },
  loopCols: [
    { label: "Your gain", tip: "What you end up with for the stake above, with every order rounded to whole numbers. Anything a step leaves over counts too." },
    { label: "At average prices", tip: "The gain without rounding, at the average prices of the hours you picked." },
    { label: "Confidence", cls: "l", tip: "A full dot is strong: it paid in every hour, with plenty of trading." },
    { label: "Route", cls: "l" },
    { label: "Held in", cls: "l", tip: "In how many of the hours the loop paid. Hover for the gain per hour." },
    { label: "Weakest step", tip: "Div per hour traded on the thinnest of the three steps." },
    { label: "Gold per div looped", cls: "col-looped", tip: "Exchange fees: each step pays gold per unit of the item it buys." },
    { label: "Gold per div profit" },
  ],

  calc: {
    // What the amount box means: the most you spend, or how many you want. The rest is worked out.
    modes: { pay: "Spend up to", want: "Buy" },
    modeTip: "Start from the most you want to spend, or from how many you want to buy.",
    unspent: (n, unit) => `${n} ${unit} of your budget isn't needed`,
    buyAt: "Buy at",
    sellAt: "Sell at",
    priceTip: "A price like the chart's. Your two orders on the chart move as you type.",
    unit: (lo, hi) => `${lo} per ${hi}`,
    reset: "Back to market",
    resetTip: "Start again from the last hour's average, half the room to flip either side.",
    swap: "⇄",
    swapTip: (paid, bought) => `Swap: pay with ${paid} for ${bought}`,
    buy: (item) => `Buy ${item}`,
    sell: (item) => `Sell it back for ${item}`,
    orderAt: (ratio) => `order at ${ratio}`,
    want: "I want",
    have: "I have",
    copy: "Copy",
    copied: "Copied",
    copyTip: (n) => `Copy ${n} to paste into the exchange`,
    zero: (item) => `Not enough for 1 ${item} at this price.`,
    zeroSell: (item) => `Not enough to get 1 ${item} back at this price.`,
    keep: "You keep",
    worth: "Worth",
    gold: "Gold fees",
    nothing: "nothing",
    noProfit: "No profit in whole numbers",
    tryAmount: (n, unit) => `Try ${n} ${unit}`,
    tryTip: "The next amount that does make a profit at these prices.",
    moved: (was, now) => `The market moved: the average was ${was} when you set these prices, and is ${now} now.`,
    within: (g) => `${g} gold per div, within budget`,
    over: (g) => `${g} gold per div, over budget`,
    perDiv: (g) => `${g} gold per div profit`,
    goldUnknown: "Profit, gold fee unknown",
  },

  easy: {
    label: "Easy to fill",
    tip: "The exchange closes an order once what's left can't trade at its exact ratio, and gives the rest back. " +
      "This picks a simpler ratio near your price, so the order fills in small lots and little can come back.",
    within: "within",
    limitTip: "How far the ratio may move from your price, in either direction.",
    lots: (g, want, have, back) => `Fills in ${g} lots of ${want} for ${have}. At most ${back} can come back.`,
    unitLots: (want, have) => `Fills in lots of ${want} for ${have}. Nothing can get stuck.`,
    oneLot: (back) => `This ratio only fits the whole order: after a partial fill, up to ${back} can come back.`,
    none: (p) => `No easier ratio within ${p}% of your price.`,
    notListed: (n) => `${n} not listed.`,
    fewer: (n) => `${n} fewer than you asked for.`,
    leftOut: (n) => `${n} left out of the new flip.`,
    versus: (d) => `${d} div compared with your exact prices.`,
    use: (qty, got) => `Use ${qty} for ${got}`,
    useTip: "Fill in this order's amounts as the sale.",
  },

  pair: {
    pick: "Pick a pair from the list to open its order ticket.",
    window: "Chart window",
    log: "Log as a flip",
    priceCaption: (hi, lo) => `Price of 1 ${hi} in ${lo}, per hour`,
    legendAvg: "Average traded price",
    legendBand: "Usual price range",
    legendNow: "Latest price",
    legendBuy: "Your buy",
    legendSell: "Your sell",
    tagBuy: (v) => `you buy ${v}`,
    tagSell: (v) => `you sell ${v}`,
    tableView: "Show the hours as a table",
    none: "No trades for this pair in this period.",
    ariaPrice: "Hourly price chart",
    ariaVol: "Hourly trade volume chart",
    tipAvg: "Average",
    tipRange: "Cheapest – most expensive",
    tipVol: "Traded",
    now: (hi, last, lo) => `1 ${hi} = ${last} ${lo}`,
    avg: (avg, hours) => `last hour · average ${avg} over ${hours} h`,
    sub: (seen, hours) => `traded in ${seen} of ${hours} hours`,
    loopsTitle: "Loops through this pair",
    noLoops: "No paying loops go through this pair right now.",
    allLoops: "See all trade loops",
    saved: "Saved. You'll find it under My flips.",
  },
  pairCols: [{ label: "Hour", cls: "l" }, "Average price", "Cheapest trade", "Most expensive trade", "Traded (div)"],

  flips: {
    real: "Profit from what you sold",
    unreal: "Still held, at today's prices",
    open: "Open flips",
    gold: "Gold paid in fees",
    goldPerProfit: (g) => `${g} per div profit`,
    f1: "I paid",
    f2: "for",
    f3short: "sold back for",
    notePlaceholder: "note (optional)",
    add: "Save flip",
    listMissing: "The currency list hasn't loaded yet; prices may still be downloading. Try again in a minute.",
    notFound: (what) => `No currency called "${what}". Type its name, like Divine Orb, or a short name, like div.`,
    ambiguous: (what, names) => `"${what}" fits several currencies (${names}). Type a bit more of the name.`,
    emptyTitle: "No flips yet",
    empty: "Add one with the bar above, or log one from an order ticket.",
    openGroup: (n) => `Open (${n})`,
    closedGroup: (n) => `Sold (${n})`,
    sold: "Sell",
    del: "Delete",
    open_: "not sold yet",
    estimate: "(estimate)",
    partSold: (sold, qty, got, base) => `${sold} of ${qty} for ${got} ${base}`,
    left: (n, item) => `${n} ${item} left`,
    onRest: "on the rest",
    sellLabel: "Sold",
    sellOf: (left, item) => `of ${left} ${item}`,
    sellFor: "for",
    sellSave: "Save sale",
    cancel: "Cancel",
    sellQtyTip: "How many you sold. Less than you hold keeps the rest open.",
    sellGotTip: "How much you got for them",
    sellRatio: "Sell ratio",
    sellRatioTip: "The ratio to sell at: items you give : currency you get, the same order as “Bought at”. Starts at today's price.",
    sellNone: (item) => `Not enough ${item} for 1 at this ratio.`,
    boughtAt: (r) => `You bought at ${r}.`,
    split: "Split",
    splitTip: "The exchange filled only part of the order: keep what filled here and make the rest a new flip.",
    splitFilled: "Filled",
    splitQtyTip: "How many of the item the order actually bought before the exchange closed it.",
    splitSpentTip: "What those cost. Starts at the flip's ratio.",
    splitRatio: "Rest at",
    splitRatioTip: "The ratio to re-list the rest at: items you buy : currency you pay, the same order as “Bought at”. Starts at the flip's ratio.",
    splitRest: "Rest",
    splitRestTip: "What the new order for the rest pays. Follows the ratio until you type here.",
    splitOrder: (r) => `New buy order for the rest, at ${r}:`,
    splitSave: "Split flip",
    delConfirm: "Delete this flip?",
  },
  shot: {
    drop: "Drop a trade screenshot here, paste it, or",
    choose: "choose a screenshot",
    loading: "Getting the screenshot reader ready…",
    reading: (pct) => `Reading the screenshot… ${pct}%`,
    none: "No orders found. Crop the screenshot to the trade window and try again.",
    foundOne: "Found 1 order. Its amounts are filled in: check them, then save.",
    found: (n) => `Found ${n} orders. Click one to fill in the form.`,
    order: (o) => `${o.bought} for ${o.spent}` + (o.ratio ? ` · 1 : ${o.ratio.toFixed(2)}` : ""),
    completed: "completed",
    unreadable: "couldn't read the amounts",
    unchecked: "numbers don't match the ratio: check them",
    checkPair: "Filled in from the screenshot. Check the currencies match this pair, then save.",
    notImage: "That isn't a PNG, JPEG or WebP image.",
    loadFailed: "The screenshot reader couldn't load.",
    failed: "Couldn't read that screenshot.",
  },
  stash: {
    totalChaos: "Stash value",
    totalDiv: "In divine",
    pricesAt: "Prices from the hour",
    toCheck: "Amounts to check",
    drop: "Drop a screenshot of your currency stash tab here (PNG), paste it, or",
    choose: "choose a screenshot",
    reading: "Reading the screenshot…",
    read: (n, check) => `Read ${n} stacks.` + (check ? ` ${check} marked amounts may be misread: check them against the game.` : " Check the amounts against the game."),
    failed: "Couldn't read that screenshot.",
    notPng: "That isn't a PNG image. Save the screenshot as PNG (JPEG blurs the numbers).",
    emptyTitle: "See what your currency tab is worth",
    steps: [ // (html)
      "Open your <b>currency stash tab</b> in the game.",
      "Take a screenshot with the whole tab in view. On Windows: <kbd>Win</kbd> <kbd>Shift</kbd> <kbd>S</kbd>, then drag around the tab.",
      "Come back here and press <kbd>Ctrl</kbd> <kbd>V</kbd>, or drop a PNG file above.",
    ],
    exampleCaption: "Example: keep every slot and its number in view",
    chaosUnit: (x) => `${x} c`,
    divUnit: (x) => `${x} div`,
    noPrices: "no prices yet",
    hourOf: (from, to, ago) => `${from}–${to} (${ago})`,
    unknownSlot: (id) => `Unidentified slot (${id})`,
    pickItem: "pick the item…",
    pickTip: "Which item is in this slot? Your choice is remembered for this slot.",
    checkTip: "This amount may be misread. Compare it with the game and correct it here.",
    dayPrice: "24 h",
    dayPriceTip: "Hardly traded in the last hour: priced at its 24 h average instead.",
    noPrice: "no price",
    emptyGroup: "Empty or unread slots: type an amount if the slot isn't empty",
    how:
      "The screenshot is read on this computer, by comparing the stack numbers with stored pictures of the digits 0–9. " +
      "Which item is in which slot comes from the tab's fixed layout, not from the icons. " +
      "Amounts that fit less well are marked: check those against the game, and correct any amount by typing in it. " +
      "Each item is valued at the average price it traded at in the newest hour of exchange data; items that hardly traded " +
      "that hour use their 24 h average. Chaos and divine totals use the same hour's rate. " +
      "This is what the stash would fetch at those average prices; selling it all would take time, gold and some margin.",
  },
  stashCols: [
    { label: "Item", cls: "l" },
    { label: "Amount", tip: "As read from the screenshot. Type to correct it." },
    { label: "Price (c)", tip: "One item's price in chaos, from the last hour's trades." },
    { label: "Value (c)" },
    { label: "Value (div)" },
    { label: "Share", tip: "Part of the total value." },
  ],
  inflation: {
    ago: "Compare with",
    agoHours: { 12: "12 h ago", 24: "24 h ago", 48: "48 h ago", 168: "as far back as stored" },
    category: "Category",
    median: "Typical price change",
    upDown: "Went up / down",
    divEx: "1 div buys (ex)",
    divC: "1 div buys (c)",
    periods: "Compared periods",
    period: (from, to) => `${from}–${to}`,
    versus: (now, before) => `${now} vs ${before}`,
    noBefore: "not enough history yet",
    count: (n) => `${n} items above 1 div`,
    none: "Nothing worth more than 1 div here.",
    pick: "Pick an item to see how its price moved.",
    fromTo: (before, now) => `from ${before} to ${now} div`,
    noChange: "no earlier price to compare with",
    legendPrice: "Hourly price (div)",
    legendBefore: "Price before",
    legendPeriods: "Compared periods",
    legendFew: "Hardly any sales that hour",
    chartVol: "Traded per hour (div)",
    ariaPrice: "Hourly price in Divine Orbs",
    ariaVol: "Amount traded per hour in Divine Orbs",
    tipPrice: "Price",
    tipChange: "Against before",
    tipVol: "Traded",
    facts: { low: "Lowest hour", high: "Highest hour", vol: "Traded per hour", ex: "Change in ex", c: "Change in c", hours: "Hours traded" },
    factTips: {
      low: "Lowest hourly average, leaving out hours with hardly any sales.",
      high: "Highest hourly average, leaving out hours with hardly any sales.",
      ex: "The same price change, measured in Exalted Orbs instead of div.",
      c: "The same price change, measured in Chaos Orbs instead of div.",
      hours: "Stored hours in which it traded at all.",
    },
    points: "Data points",
    thin: "Hardly traded: too few sales to trust the change, so not counted above",
    how:
      "Lists every item on the currency exchange that now costs more than 1 Divine Orb, with its price in div. " +
      "Each price is the average over 6 hours of trades: the newest 6 hours, against 6 hours ending the chosen time earlier " +
      "(or the closest hours stored). <b>Typical price change</b> is the median: half the listed items changed more, half less. " +
      "It follows the category filter and leaves out items of which fewer than 10 were traded in either period. " +
      "If most items go up while 1 div buys less ex and c, the Divine Orb itself is losing value; " +
      "if 1 div still buys as much, the items really got dearer. " +
      "Items that dropped below 1 div are no longer listed, which makes the typical change look slightly higher.",
  },
  inflationCols: [
    { label: "Item", k: "name", cls: "l" },
    { label: "Before (div)", k: "before", tip: "Average price over the earlier 6 hours." },
    { label: "Now (div)", k: "now", tip: "Average price over the newest 6 hours, or the last 24 h if it didn't trade in those." },
    { label: "Change", k: "change", tip: "Price now against before." },
    { label: "Price per hour", cls: "l", tip: "Hourly average price between the two periods. The dashed line is the price before." },
    { label: "Traded per hour (div)", k: "vol_h", tip: "Average over the newest 6 hours, valued in Divine Orbs." },
  ],
  inflationPointCols: [
    { label: "Hour", cls: "l" }, "Price (div)", { label: "Against before", tip: "This hour's price against the price before." }, "Traded (div)",
  ],
  flipCols: [
    { label: "Date", cls: "l" }, { label: "Trade", cls: "l" },
    { label: "Bought at", tip: "Ratio you bought at, as the exchange shows it: items bought : currency paid." },
    { label: "Sold", cls: "l" }, "Profit", "Profit (div)",
    { label: "Gold", tip: "Exchange fees paid: per unit of the item bought, then per unit of currency received when selling." },
    { label: "Note", cls: "l" }, "",
  ],
};

// Short names players use. Anything missing uses the full item name.
const SHORT = {
  "Divine Orb": "div", "Exalted Orb": "ex", "Chaos Orb": "c", "Orb of Annulment": "annul",
  "Orb of Alchemy": "alch", "Vaal Orb": "vaal", "Regal Orb": "regal", "Orb of Augmentation": "aug",
  "Orb of Transmutation": "transmute", "Orb of Chance": "chance", "Mirror of Kalandra": "mirror",
  "Greater Exalted Orb": "greater ex", "Perfect Exalted Orb": "perfect ex",
  "Greater Chaos Orb": "greater c", "Perfect Chaos Orb": "perfect c",
  "Gemcutter's Prism": "gcp", "Glassblower's Bauble": "bauble", "Fracturing Orb": "fracturing",
};
const HUB_IDS = TEXT.spreads.hubs.map(([id]) => id);
const HUB_TOK = { [HUB_IDS[0]]: "div", [HUB_IDS[1]]: "c", [HUB_IDS[2]]: "ex" };

// ---------- helpers ---------------------------------------------------
const $ = (s, root = document) => root.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function api(path, opts) {
  if (opts?.body) opts = { ...opts, headers: { "Content-Type": "application/json", ...opts.headers } };
  const r = await fetch(path, opts);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  return j;
}

// One way of writing numbers everywhere, like the game: 12,102.5. Browsers draw number inputs in the
// system's own style (2,445 for 2.445 on a Dutch PC), so amounts that can have decimals are text inputs
// (class "dec"), read with nval().
const NUM = "en-US";
function num(x, digits = 3) {
  if (x == null || !isFinite(x)) return "–";
  const a = Math.abs(x);
  if (a >= 1000) return x.toLocaleString(NUM, { maximumFractionDigits: 0 });
  if (a >= 100) return x.toLocaleString(NUM, { maximumFractionDigits: 1 });
  if (a >= 1) return x.toLocaleString(NUM, { maximumFractionDigits: 2 });
  return x.toLocaleString(NUM, { maximumSignificantDigits: digits });
}
// Typed number: "2.5" and "2,5" are both two and a half, "1,234.5" and "1.234,5" both 1234.5. NaN if it isn't one.
function parseNum(text) {
  let s = String(text).replace(/\s/g, "");
  const c = s.lastIndexOf(","), d = s.lastIndexOf(".");
  if (c >= 0 && d >= 0) s = c > d ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (s.split(",").length > 2) s = s.replace(/,/g, "");
  else if (s.split(".").length > 2) s = s.replace(/\./g, "");
  else s = s.replace(",", ".");
  return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s) ? +s : NaN;
}
const nval = (el) => (el.value.trim() === "" ? 0 : parseNum(el.value)); // an input's number; empty is 0
const nbody = (el) => (el.value.trim() === "" ? "" : parseNum(el.value)); // the same for a request; empty stays empty
const isDec = (el) => el.matches?.("input.dec");
document.addEventListener("input", (ev) => {
  if (!isDec(ev.target)) return;
  const v = nval(ev.target);
  ev.target.setCustomValidity(v >= 0 ? "" : TEXT.notNumber);
}, true);
document.addEventListener("change", (ev) => {
  if (isDec(ev.target) && ev.target.value.includes(",") && nval(ev.target) >= 0) ev.target.value = nval(ev.target);
}, true);
// Arrow keys step the value, as in a number input.
document.addEventListener("keydown", (ev) => {
  if (!isDec(ev.target) || !/^Arrow(Up|Down)$/.test(ev.key)) return;
  ev.preventDefault();
  const step = (+ev.target.dataset.step || 1) * (ev.key === "ArrowUp" ? 1 : -1);
  ev.target.value = Math.max(0, +((nval(ev.target) || 0) + step).toPrecision(12));
  ev.target.dispatchEvent(new Event("input", { bubbles: true }));
});
// Gold amounts get large: 8,800 / 85k / 1.2M.
function goldText(x) {
  if (x == null || !isFinite(x)) return "–";
  if (x >= 1e6) return `${(x / 1e6).toLocaleString(NUM, { maximumFractionDigits: 1 })}M`;
  if (x >= 1e4) return `${Math.round(x / 1e3).toLocaleString(NUM)}k`;
  return Math.round(x).toLocaleString(NUM);
}
const r3 = (x) => x.toLocaleString(NUM, { maximumFractionDigits: 3 }); // enough to see a small change
// A ratio as the exchange writes it, bought : paid, with the smaller side at 1 ("9 : 1", "1 : 3.5").
const ratioText = (bought, paid) =>
  !(bought > 0 && paid > 0) ? "–" : bought >= paid ? `${r3(bought / paid)} : 1` : `1 : ${r3(paid / bought)}`;
const pct = (x, d = 1) => (x == null || !isFinite(x) ? "–" : `${(x * 100).toFixed(d)}%`);
const signed = (x, f = num) => (x == null ? "–" : `${x > 0 ? "+" : ""}${f(x)}`);
const cls = (x) => (x == null ? "muted" : x > 0 ? "pos" : x < 0 ? "neg" : "");
const hourLabel = (t) => new Date(t * 1000).toLocaleString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" });
const timeLabel = (t) => new Date(t * 1000).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
const EPS = 1e-9;

let ITEMS = {}; // id -> {name, icon, div, cat, gold}, merged from every response
const itemName = (id) => ITEMS[id]?.name ?? id.split("/").pop();
const short = (id) => SHORT[itemName(id)] ?? itemName(id);
function iconHtml(id) {
  const icon = ITEMS[id]?.icon;
  return icon && /^https:\/\//.test(icon) ? `<img src="${esc(icon)}" alt="" loading="lazy">` : "";
}
const itemHtml = (id) => `<span class="item">${iconHtml(id)}${esc(itemName(id))}</span>`;
// Hub currencies as small coloured tokens (div, c, ex); anything else by name.
const tok = (id) => `<span class="tok ${HUB_TOK[id] || "other"}" title="${esc(itemName(id))}">${esc(short(id))}</span>`;
// "Chaos Orb in [div]": the item, and the currency it's traded against as a token.
function pairHtml(hi, lo) {
  const hub = HUB_TOK[hi] ? hi : HUB_TOK[lo] ? lo : null;
  const icon = (id) => iconHtml(id) || `<i class="noicon"></i>`; // keeps the names in line
  const name = (id) => `<span class="nm" title="${esc(itemName(id))}">${esc(itemName(id))}</span>`;
  if (!hub) return `<span class="pair two">${icon(hi)}${name(hi)}<span class="sep">↔</span>${iconHtml(lo)}${name(lo)}</span>`;
  const other = hub === hi ? lo : hi;
  return `<span class="pair">${icon(other)}${name(other)} <span class="in">${esc(TEXT.spreads.pairIn)}</span> ${tok(hub)}</span>`;
}

function badge(level) {
  const c = TEXT.confidence[level];
  return `<span class="badge badge-${level}" title="${esc(c.tip)}"><span class="dot-ind dot-${level}" aria-hidden="true"></span>${esc(c.label)}</span>`;
}

// Opportunity score, 0–100, as a bar and a number.
function scoreHtml(points) {
  const n = Math.round(points);
  return `<span class="score"><span class="meter" aria-hidden="true"><b style="width:${Math.min(100, Math.max(2, n))}%"></b></span>${n || "<1"}</span>`;
}

// Columns are plain strings or {label, k (sort key), cls, tip}.
function headerRow(tr, cols) {
  tr.innerHTML = cols
    .map((c) => {
      if (typeof c === "string") return `<th>${esc(c)}</th>`;
      const k = c.k ? ` data-k="${c.k}"` : "";
      const tip = c.tip ? ` title="${esc(c.tip)}"` : "";
      return `<th${k} class="${c.cls || ""}"${tip}>${c.k ? `<button type="button">${esc(c.label)}</button>` : esc(c.label)}</th>`;
    })
    .join("");
}

function applyText() {
  document.querySelectorAll("[data-text]").forEach((el) => {
    const v = el.dataset.text.split(".").reduce((o, k) => o?.[k], TEXT);
    if (typeof v === "string") el.innerHTML = v; // own static strings only
  });
  document.querySelectorAll(".tabs button").forEach((b) => {
    b.innerHTML = `${esc(TEXT.tabs[b.dataset.tab])}<kbd>${TEXT.tabKeys[b.dataset.tab]}</kbd>`;
  });
  $("#refresh").textContent = TEXT.refresh;
  $("#refresh").title = TEXT.refreshTip;
  $("#sp-q").placeholder = TEXT.spreads.searchPlaceholder;
  $("#sp-cat").innerHTML = [["", TEXT.spreads.allCategories], ...TEXT.spreads.categories]
    .map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("");
  $("#sp-cat").title = TEXT.spreads.categoryTip;
  $("#sp-presets").innerHTML = Object.entries(TEXT.spreads.presets)
    .map(([k, p]) => `<button type="button" data-preset="${k}" title="${esc(p.tip)}" aria-pressed="false">${esc(p.label)}</button>`)
    .join("");
  $("#sp-budget").title = TEXT.spreads.budgetTip;
  const C = TEXT.calc, c = $("#pd-calc");
  c.mode.innerHTML = Object.entries(C.modes).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("");
  c.mode.title = C.modeTip;
  c.buy.title = c.sell.title = C.priceTip;
  $("#pd-calc-reset").title = C.resetTip;
  $("#pd-calc-swap").textContent = $("#pd-swap").textContent = C.swap;
  $("#sp-legend").innerHTML = ["strong", "check", "noise"]
    .map((l) => `<span title="${esc(TEXT.confidence[l].tip)}"><span class="dot-ind dot-${l}"></span>${esc(TEXT.confidence[l].label)}</span>`)
    .join("") +
    `<span>${esc(TEXT.spreads.overBudget)}</span>` +
    `<span><kbd>J</kbd><kbd>K</kbd> ${esc(TEXT.spreads.keys)} <kbd>/</kbd> ${esc(TEXT.spreads.keysSearch)} <kbd>L</kbd> ${esc(TEXT.spreads.keysLog)}</span>`;
  $("#pd-hours-group").setAttribute("aria-label", TEXT.pair.window);
  $("#pd-price").setAttribute("aria-label", TEXT.pair.ariaPrice);
  $("#pd-vol").setAttribute("aria-label", TEXT.pair.ariaVol);
  $("#fl-form").note.placeholder = TEXT.flips.notePlaceholder;
  headerRow($("#sp-table thead tr"), TEXT.spreadCols);
  headerRow($("#tr-table thead tr"), TEXT.loopCols);
  headerRow($("#pd-table thead tr"), TEXT.pairCols);
  headerRow($("#fl-table thead tr"), TEXT.flipCols);
  headerRow($("#st-table thead tr"), TEXT.stashCols);
  headerRow($("#in-table thead tr"), TEXT.inflationCols);
  headerRow($("#in-data thead tr"), TEXT.inflationPointCols);
}

// ---------- tabs ------------------------------------------------------
const loaders = {};
const TAB_HASH = { spreads: "opportunities", triangles: "loops", flips: "flips", stash: "stash", inflation: "inflation" };
const OLD_HASH = { history: "spreads" }; // the old Price history tab now lives in Opportunities
let activeTab = "spreads";
const tabFromHash = () => {
  const h = location.hash.slice(1);
  return Object.keys(TAB_HASH).find((k) => TAB_HASH[k] === h) || OLD_HASH[h];
};
function showTab(name, first = false) {
  activeTab = name;
  // Each tab gets its own history entry, so Back returns to the previous one.
  if (location.hash !== `#${TAB_HASH[name]}`) history[first ? "replaceState" : "pushState"](null, "", `#${TAB_HASH[name]}`);
  document.querySelectorAll(".tabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === name));
  document.querySelectorAll(".tab").forEach((s) => (s.hidden = s.id !== `tab-${name}`));
  loaders[name]?.();
}
document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
window.addEventListener("hashchange", () => {
  const name = tabFromHash();
  if (name && name !== activeTab) showTab(name, true);
});

// ---------- status ----------------------------------------------------
function agoText(seconds) {
  const m = Math.max(0, Math.round(seconds / 60));
  if (m < 2) return TEXT.status.justNow;
  if (m < 60) return TEXT.status.minAgo(m);
  return TEXT.status.hAgo(Math.floor(m / 60), m % 60);
}

const isOld = (seconds) => seconds > 2 * 3600; // an update or more was missed

let lastHourSeen = null;
async function loadStatus() {
  const T = TEXT.status;
  try {
    const s = await api("/api/status");
    const c = s.collector;
    const parts = [];
    let old = false;
    if (s.last_hour) {
      const upTo = s.last_hour + 3600, next = upTo + 3600 + 300;
      old = isOld(s.now - upTo);
      parts.push(T.upTo(timeLabel(upTo), agoText(s.now - upTo)));
      parts.push(next > s.now ? T.next(timeLabel(next)) : T.late);
      if (c.state === "syncing") parts.push(T.loading(c.message));
    } else if (c.state === "syncing") {
      parts.push(T.firstLoad(c.message));
    } else {
      parts.push(T.noData);
    }
    if (c.state === "items") parts.push(T.names);
    if (c.state === "icons") parts.push(T.icons);
    if (c.state === "gold") parts.push(T.gold);
    if (c.state === "error") parts.push(T.error(c.message));
    if (s.league) parts.push(T.league(s.league));
    // The age comes first, so a narrow window cuts off the league instead; amber once prices are old.
    $("#status").innerHTML = parts.map((p, i) => (i === 0 && old ? `<span class="warn">${esc(p)}</span>` : esc(p))).join(" · ");
    $("#status").title = parts.join(" · ");
    if (s.last_hour !== lastHourSeen) {
      const first = lastHourSeen === null;
      lastHourSeen = s.last_hour;
      if (!first || s.last_hour) loaders[activeTab]?.();
    }
  } catch (e) {
    $("#status").textContent = T.offline(e.message);
  }
}
$("#refresh").addEventListener("click", async () => {
  await api("/api/refresh", { method: "POST" });
  setTimeout(loadStatus, 1500);
});
setInterval(loadStatus, 15000);

// ---------- opportunities: the pair table ----------------------------
let spRows = [];
const spSort = { k: "score", dir: -1 };
const pairName = (hi, lo) => (HUB_TOK[hi] && !HUB_TOK[lo] ? `${itemName(lo)} ${itemName(hi)}` : `${itemName(hi)} ${itemName(lo)}`); // as shown
const ASCENDING_FIRST = new Set(["name", "gold_per_div"]); // A–Z, least gold first

function pairConfidence(p, windowHours) {
  const coverage = p.hours / windowHours;
  if (coverage >= 0.9 && p.vol_h >= 100 && p.edge != null) return "strong";
  if (coverage >= 0.5 && p.vol_h >= 10) return "check";
  return "noise";
}

// Gold budget in gold per div of profit, or 0 for none.
const budget = () => (nval($("#sp-budget")) || 0) * 1000;
const overBudget = (p) => budget() > 0 && (p.gold_per_div == null || p.gold_per_div > budget());

const MAX_ROWS = 500; // rows drawn; sorting covers every matching pair
let spLoad = 0; // number of the latest /api/pairs request
loaders.spreads = async () => {
  const load = ++spLoad;
  const hours = +$("#sp-hours").value;
  markPreset();
  // The gold budget isn't sent: pairs over it stay in the list, faded.
  const q = new URLSearchParams({
    hours, min_vol: nval($("#sp-minvol")) || 0, q: $("#sp-q").value, cat: $("#sp-cat").value, pay: $("#sp-pay").value,
  });
  try {
    const j = await api(`/api/pairs?${q}`);
    if (load !== spLoad) return; // the filters changed meanwhile
    Object.assign(ITEMS, j.items);
    showCategoryCounts(j.categories || {});
    spRows = j.pairs.map((p) => ({
      ...p,
      key: `${p.a}|${p.b}`,
      name: pairName(p.hi, p.lo),
      level: pairConfidence(p, hours),
      window: hours,
      points: j.best_score ? (p.score / j.best_score) * 100 : 0,
      profit: openingTrip(p)?.profit ?? null,
    }));
    renderSpreads();
    const cur = currentPair && spRows.find((p) => p.key === currentPair.key);
    if (cur) {
      showPairStats(cur);
      loaders.pair(); // the chart and the ticket's prices follow the same data as the list
    } else if (spRows.length) selectPair(sortedRows()[0]);
    else loaders.pair();
  } catch (e) {
    if (load !== spLoad) return;
    $("#sp-list").innerHTML = `<tr><td colspan="8" class="l error">${esc(TEXT.status.error(e.message))}</td></tr>`;
  }
};

// How many pairs each category has with the current window, minimum and search; empty ones are greyed.
function showCategoryCounts(counts) {
  const labels = Object.fromEntries(TEXT.spreads.categories);
  for (const opt of $("#sp-cat").options) {
    if (!opt.value) continue;
    const n = counts[opt.value] ?? 0;
    opt.textContent = TEXT.spreads.categoryCount(labels[opt.value], n);
    opt.disabled = n === 0 && !opt.selected;
  }
}

function sortedRows() {
  const { k, dir } = spSort;
  return [...spRows].sort((a, b) => {
    const x = a[k], y = b[k];
    if (typeof x === "string") return dir * x.localeCompare(y);
    if (x == null || y == null) return (x == null) - (y == null); // unknown last, either way
    return dir * (x - y);
  });
}

// Profit at the ticket's opening stake; when rounding eats it, the amount it starts to pay from.
function profitCell(p) {
  const S = TEXT.spreads;
  if (p.profit == null) return `<span class="muted">–</span>`;
  if (p.profit > EPS) return `<span class="pos">+${num(p.profit)} div</span>`;
  if (p.paysFrom === undefined) {
    const t = openingTrip(p);
    const a = amountThatPays(t.info, "pay", t.buy, t.sell, t.amount);
    p.paysFrom = a ? S.paysFrom(num(a), short(t.info.paid)) : S.paysNever;
  }
  return `<span class="muted" title="${esc(S.noProfitTip)}">${esc(p.paysFrom)}</span>`;
}

function renderSpreads() {
  document.querySelectorAll("#sp-table th[data-k]").forEach((th) => {
    if (th.dataset.k === spSort.k) th.setAttribute("aria-sort", spSort.dir > 0 ? "ascending" : "descending");
    else th.removeAttribute("aria-sort");
  });
  const all = sortedRows(), rows = all.slice(0, MAX_ROWS);
  const list = $("#sp-list");
  const B = budget();
  $("#sp-count").textContent = TEXT.spreads.count(num(all.length), B ? num(all.filter((p) => !overBudget(p)).length) : null, all.length > rows.length ? rows.length : null);
  if (!rows.length) {
    list.innerHTML = `<tr><td colspan="8" class="l muted">${esc(TEXT.spreads.empty)}</td></tr>`;
    return;
  }
  const vMax = Math.max(...rows.map((p) => p.vol_h || 0)) || 1;
  list.innerHTML = rows
    .map((p, i) => {
      const cur = currentPair?.key === p.key;
      const bar = Math.max(2, Math.round(Math.sqrt((p.vol_h || 0) / vMax) * 32));
      return `<tr data-i="${i}" aria-selected="${cur}" class="${overBudget(p) ? "over" : ""}" title="${esc(TEXT.confidence[p.level].label)}">
        <td class="l"><span class="dot-ind dot-${p.level}" aria-hidden="true"></span> ${pairHtml(p.hi, p.lo)}</td>
        <td>${scoreHtml(p.points)}</td>
        <td>${pct(p.edge)}</td>
        <td>${profitCell(p)}</td>
        <td><span class="vbar" style="width:${bar}px"></span>${num(p.vol_h)} div</td>
        <td class="col-move">${pct(p.swing)}</td>
        <td class="col-wait">${num(p.depth)} div</td>
        <td class="goldcell gold">${goldText(p.gold_per_div)}</td>
      </tr>`;
    })
    .join("");
  list.querySelectorAll("tr[data-i]").forEach((tr) => tr.addEventListener("click", () => selectPair(rows[+tr.dataset.i])));
}

document.querySelectorAll("#sp-table thead").forEach((th) =>
  th.addEventListener("click", (ev) => {
    const k = ev.target.closest("th[data-k]")?.dataset.k;
    if (!k) return;
    if (spSort.k === k) spSort.dir = -spSort.dir;
    else Object.assign(spSort, { k, dir: ASCENDING_FIRST.has(k) ? 1 : -1 });
    renderSpreads();
  })
);

let spTimer;
["#sp-hours", "#sp-minvol", "#sp-q"].forEach((s) =>
  $(s).addEventListener("input", () => {
    clearTimeout(spTimer);
    spTimer = setTimeout(loaders.spreads, 300);
  })
);
$("#sp-cat").addEventListener("input", () => loaders.spreads());
// The budget only fades rows and changes the ticket's verdict: no reload needed.
$("#sp-budget").addEventListener("input", () => {
  markPreset();
  renderSpreads();
  calcRatio();
});

// Presets fill in the filters they list and sort by opportunity; a preset shows as pressed while its
// currency is the one picked.
$("#sp-presets").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-preset]");
  if (!b) return;
  const p = TEXT.spreads.presets[b.dataset.preset];
  $("#sp-pay").value = p.pay;
  if (p.minvol != null) $("#sp-minvol").value = p.minvol;
  if (p.budget != null) $("#sp-budget").value = p.budget;
  Object.assign(spSort, { k: "score", dir: -1 });
  loaders.spreads();
});
function markPreset() {
  document.querySelectorAll("[data-preset]").forEach((b) => {
    b.setAttribute("aria-pressed", $("#sp-pay").value === TEXT.spreads.presets[b.dataset.preset].pay);
  });
}

// ---------- opportunities: the order ticket ---------------------------
let currentPair = null; // {a, b, key, edge}
let pairHours = 72;

function selectPair(p) {
  currentPair = { a: p.a, b: p.b, key: p.key };
  const rows = sortedRows();
  const i = rows.findIndex((r) => r.key === p.key);
  document.querySelectorAll("#sp-list tr[data-i]").forEach((tr) => tr.setAttribute("aria-selected", +tr.dataset.i === i));
  document.querySelector(`#sp-list tr[data-i="${i}"]`)?.scrollIntoView({ block: "nearest" });
  showPairStats(p);
  loaders.pair();
}

function showPairStats(p) {
  const F = TEXT.facts;
  currentPair.edge = p.edge;
  currentPair.row = p;
  const fact = (k, v, tip) => `<div${tip ? ` title="${esc(tip)}"` : ""}><dt>${esc(F[k])}</dt><dd>${v}</dd></div>`;
  $("#pd-sub").innerHTML = `${badge(p.level)} <span>${esc(TEXT.pair.sub(p.hours, p.window))}</span>`;
  $("#pd-stats").innerHTML =
    fact("edge", pct(p.edge)) +
    fact("swing", pct(p.swing)) +
    fact("vol_h", `${num(p.vol_h)} div`) +
    fact("depth", `${num(p.depth)} div`) +
    fact("score", scoreHtml(p.points)) +
    fact("trend", `<span class="${cls(p.trend)}">${signed(p.trend, (x) => pct(x))}</span>`) +
    fact("gold_rt", `<span class="gold">${goldText(p.gold_rt)}</span>`, F.goldRtTip) +
    fact("gold_per_div", `<span class="gold">${goldText(p.gold_per_div)}</span>`);
  $("#pd-now").innerHTML = esc(TEXT.pair.now(short(p.hi), num(p.last), short(p.lo)));
  $("#pd-avg").textContent = TEXT.pair.avg(num(p.price), p.window);
}

document.querySelectorAll("#pd-hours-group button").forEach((b) =>
  b.addEventListener("click", () => {
    pairHours = +b.dataset.h;
    document.querySelectorAll("#pd-hours-group button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    loaders.pair();
  })
);

// The pair on screen: which side you pay with, its prices (lo per hi, like the chart) and the hours drawn.
let pairInfo = null; // {key, paid, bought, hi, lo, avg, hist}

// Which side of a pair you pay with by default: the hub currency (ex for Chance Shards), else currency for
// anything else (Chaos for Essences), else the more valuable item for the cheaper one. ⇄ swaps it.
function defaultPaid(hi, lo) {
  if (HUB_TOK[lo] && !HUB_TOK[hi]) return { paid: lo, bought: hi };
  if (HUB_TOK[hi] && !HUB_TOK[lo]) return { paid: hi, bought: lo };
  const isCur = (id) => ITEMS[id]?.cat === "currency";
  if (isCur(lo) && !isCur(hi)) return { paid: lo, bought: hi };
  return { paid: hi, bought: lo };
}

// A starting stake worth about 5 div, in round numbers of the currency you pay with.
function defaultStake(id) {
  const v = ITEMS[id]?.div;
  if (!v) return 10;
  const n = 5 / v;
  if (n < 20) return Math.max(1, Math.round(n));
  const mag = 10 ** Math.floor(Math.log10(n));
  return Math.round(n / mag) * mag;
}

// Buy and sell start half the room to flip either side of the last hour's average, on the side
// that's good for you: buying the cheap side (lo) you want more lo per hi, selling it back fewer.
function marketPrices(avg, edge, payHi) {
  const half = 1 + Math.min(0.5, Math.max(0.002, (edge ?? 0.02) / 2));
  return (payHi ? [avg * half, avg / half] : [avg / half, avg * half]).map((v) => +v.toPrecision(4));
}
function setMarketRatio() {
  const c = $("#pd-calc");
  if (pairInfo) pairInfo.own = false;
  if (!pairInfo?.avg) c.buy.value = c.sell.value = "";
  else [c.buy.value, c.sell.value] = marketPrices(pairInfo.avg, currentPair?.edge, pairInfo.paid === pairInfo.hi);
  calcRatio();
}

// Prices you typed yourself stay when a new hour comes in; say so when the market has moved since.
function showMoved() {
  const el = $("#pd-calc-moved"), p = pairInfo;
  el.hidden = !(p?.own && p.avg && p.ownAvg && Math.abs(p.avg / p.ownAvg - 1) > 0.0005);
  if (!el.hidden) el.textContent = TEXT.calc.moved(num(p.ownAvg), num(p.avg));
}

function showQuickDirection() {
  const C = TEXT.calc, f = $("#pd-form"), c = $("#pd-calc");
  $("#pd-form-base").textContent = short(pairInfo.paid);
  $("#pd-form-target").textContent = short(pairInfo.bought);
  f.spent.setAttribute("aria-label", `${itemName(pairInfo.paid)} paid`);
  f.qty.setAttribute("aria-label", `${itemName(pairInfo.bought)} bought`);
  const tip = C.swapTip(short(pairInfo.paid === pairInfo.hi ? pairInfo.lo : pairInfo.hi), short(pairInfo.paid));
  for (const s of ["#pd-swap", "#pd-calc-swap"]) {
    $(s).title = tip;
    $(s).setAttribute("aria-label", tip);
  }
  $("#pd-calc-unit").textContent = C.unit(short(pairInfo.lo), short(pairInfo.hi));
  c.buy.setAttribute("aria-label", `buy price, ${C.unit(itemName(pairInfo.lo), itemName(pairInfo.hi))}`);
  c.sell.setAttribute("aria-label", `sell price, ${C.unit(itemName(pairInfo.lo), itemName(pairInfo.hi))}`);
  calcModeLabels();
}

function calcModeLabels() {
  const c = $("#pd-calc"), want = c.mode.value === "want";
  const id = want ? pairInfo.bought : pairInfo.paid;
  $("#pd-calc-amount-unit").textContent = short(id);
  c.amount.setAttribute("aria-label", want ? `${itemName(id)} to buy` : `${itemName(id)} to put in`);
}

// ---------- easy-to-fill orders ----------
// An order trades in lots: both sides divided by their greatest common divisor. When a partial fill leaves
// less than one lot, the exchange closes the order and gives that rest back. So a small lot leaves little.
const easy = { on: false, limit: 1 }; // the option, shared by the ticket and the My flips forms; limit in %
const easyLimit = () => (easy.on ? easy.limit / 100 : null);
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

// An order of up to `max` of one side, at about `rate` of the other side per 1 of it, that leaves the least
// untraded: what isn't listed plus the most that can come back (one less than a lot). Its price stays within
// `limit` (0.01 = 1%) of `rate`. Returns [this side, other side], or null when `plain`, the order without
// this option, is at least as good.
function easyOrder(max, rate, limit, plain) {
  if (limit == null || !(max >= 2 && rate > 0)) return null;
  // Least untraded = most sure to trade: every lot but the last, (lots - 1) * lot.
  let sure = plain.every(Number.isInteger) ? plain[0] - plain[0] / gcd(...plain) : 0;
  let best = null, bestOff = Infinity;
  const from = Math.max(1, Math.floor(1 / (rate * (1 + limit))));
  // A lot of h leaves at most max - h sure to trade, so stop once that can't win. The 5000 keeps typing quick.
  for (let h = from; h <= max / 2 && h < from + 5000 && max - h >= sure; h++) {
    const w = Math.round(h * rate), off = Math.abs(w / h / rate - 1);
    if (w < 1 || off > limit + EPS) continue;
    const lots = Math.floor(max / h), s = (lots - 1) * h;
    if (s > sure || (best && s === sure && off < bestOff - EPS)) [sure, best, bestOff] = [s, [lots * h, lots * w], off];
  }
  return best;
}

// How an order fills, in words. searched: the option looked for an easier ratio for it.
function lotNote(want, wantId, have, haveId, searched = easy.on) {
  if (!(Number.isInteger(want) && Number.isInteger(have) && want > 0 && have > 0)) return "";
  const E = TEXT.easy, g = gcd(want, have), h = have / g;
  const of = (n, id) => `${num(n)} ${short(id)}`;
  if (h === 1) return E.unitLots(of(want / g, wantId), of(1, haveId));
  if (g > 1) return E.lots(num(g), of(want / g, wantId), of(h, haveId), of(h - 1, haveId));
  return E.oneLot(of(h - 1, haveId)) + (searched ? ` ${E.none(easy.limit)}` : "");
}

// The option's controls, for the ticket and the My flips forms.
const easyControls = () =>
  `<div class="easy"><label title="${esc(TEXT.easy.tip)}"><input type="checkbox" data-easy="on"${easy.on ? " checked" : ""}> ${esc(TEXT.easy.label)}</label>` +
  `<label title="${esc(TEXT.easy.limitTip)}">${esc(TEXT.easy.within)} <input type="text" inputmode="decimal" class="dec" data-easy="limit" data-step="0.5" value="${easy.limit}"> %</label></div>`;
$("#pd-calc-easy").innerHTML = easyControls();
document.addEventListener("input", (ev) => {
  const k = ev.target.dataset?.easy;
  if (!k) return;
  if (k === "on") easy.on = ev.target.checked;
  else {
    const v = nval(ev.target);
    if (!(v >= 0)) return;
    easy.limit = Math.min(v, 50);
  }
  document.querySelectorAll("[data-easy]").forEach((el) => {
    if (el === ev.target) return;
    if (el.dataset.easy === "on") el.checked = easy.on;
    else el.value = easy.limit;
  });
  calcRatio();
  document.querySelectorAll(".sell-form").forEach((f) => f.recalc?.());
});

// The round trip, in whole numbers on both sides of both orders:
//   leg 1: I want q (bought)  / I have n (paid)
//   leg 2: I want m (paid)    / I have s (bought), s <= q; what's left of q you keep.
function roundTrip() {
  const c = $("#pd-calc");
  return trip(pairInfo, c.mode.value, nval(c.buy), nval(c.sell), +c.amount.value, easyLimit());
}
// limit: make both orders easy to fill, within this much of their prices (null: keep the exact prices).
function trip({ paid, bought, hi }, mode, buy, sell, amount, limit = null) {
  amount = Math.floor(amount + EPS);
  if (!(buy > 0 && sell > 0 && amount > 0)) return null;
  const r1 = paid === hi ? buy : 1 / buy;   // bought per paid, leg 1
  const r2 = paid === hi ? 1 / sell : sell; // paid per bought, leg 2
  let n, q;
  if (mode === "want") {
    // Round what you pay up, so the order is at least as good for sellers as the price asked.
    q = amount;
    n = Math.max(1, Math.ceil(q / r1 - EPS));
  } else {
    // The amount is a budget: pay only what the whole items cost at the price asked, and keep the rest.
    q = Math.floor(amount * r1 + EPS);
    n = q > 0 ? Math.min(amount, Math.max(1, Math.ceil(q / r1 - EPS))) : amount;
  }
  if (q > 0) {
    if (mode === "want") [q, n] = easyOrder(amount, 1 / r1, limit, [q, n]) ?? [q, n];
    else [n, q] = easyOrder(amount, r1, limit, [n, q]) ?? [n, q];
  }
  let m = q > 0 ? Math.floor(q * r2 + EPS) : 0;
  let s = m > 0 ? Math.min(q, Math.ceil(m / r2 - EPS)) : 0;
  if (m > 0) [s, m] = easyOrder(q, r2, limit, [s, m]) ?? [s, m];
  const keep = q - s;
  const vp = ITEMS[paid]?.div, vb = ITEMS[bought]?.div;
  // What you keep counts for no more than this pair would pay for it: in thin pairs an item's general
  // value can be far above that.
  const profitDiv = vp != null && vb != null ? (m - n) * vp + keep * Math.min(vb, r2 * vp) : null;
  const gp = ITEMS[paid]?.gold, gb = ITEMS[bought]?.gold;
  const gold = gp != null && gb != null ? gb * q + gp * m : null;
  return { n, q, m, s, keep, profitDiv, gold, unspent: mode === "want" ? 0 : amount - n, fewer: mode === "want" ? amount - q : 0 };
}

// The smallest amount above `from` (up to 20 times it) whose round trip still makes a profit in whole numbers, or null.
function amountThatPays(info, mode, buy, sell, from, limit = null) {
  from = Math.max(1, Math.floor(from));
  const to = Math.max(50, from * 20), step = Math.max(1, Math.floor((to - from) / 2000));
  for (let a = from + 1; a <= to; a += step) {
    const t = trip(info, mode, buy, sell, a, limit);
    if (!t) return null;
    if (t.m >= 1 && t.profitDiv > EPS) return a;
  }
  return null;
}

// The ticket a pair opens with, worked out for the list: its profit in div at the default stake.
function openingTrip(p) {
  const info = { ...defaultPaid(p.hi, p.lo), hi: p.hi };
  if (!p.recent) return null;
  const [buy, sell] = marketPrices(p.recent, p.edge, info.paid === info.hi);
  const amount = defaultStake(info.paid);
  const t = trip(info, "pay", buy, sell, amount);
  if (!t || t.profitDiv == null) return null;
  return { info, buy, sell, amount, profit: t.m >= 1 ? t.profitDiv : 0 };
}

function calcRatio() {
  const C = TEXT.calc, out = $("#pd-calc-out");
  if (!pairInfo) return (out.innerHTML = "");
  const t = roundTrip();
  drawOrders();
  showMoved();
  if (!t) return (out.innerHTML = "");
  const { paid, bought } = pairInfo;
  // No profit at this amount: offer the next one that has it.
  const tryButton = () => {
    const c = $("#pd-calc"), mode = c.mode.value;
    const a = amountThatPays(pairInfo, mode, nval(c.buy), nval(c.sell), +c.amount.value, easyLimit());
    return a ? ` <button type="button" class="btn small" data-try="${a}" title="${esc(C.tryTip)}">${esc(C.tryAmount(num(a), short(mode === "want" ? bought : paid)))}</button>` : "";
  };
  if (t.q < 1) return (out.innerHTML = `<p class="legs-note">${esc(C.zero(short(bought)))}${tryButton()}</p>`);
  const leg = (i, kind, head, ratio, boxes, note = "") =>
    `<div class="leg ${kind}"><span class="n">${i}</span><div><div class="leg-top"><span class="side">${esc(head)}</span>` +
    `<span>${esc(C.orderAt(ratio))}</span></div>${boxes}${note && `<div class="muted small">${esc(note)}</div>`}</div></div>`;
  let html = leg(1, "buy", C.buy(itemName(bought)), ratioText(t.q, t.n), tradeBoxes(t.q, bought, t.n, paid),
    [
      lotNote(t.q, bought, t.n, paid),
      t.unspent ? `${C.unspent(num(t.unspent), short(paid))}.` : "",
      t.fewer ? TEXT.easy.fewer(`${num(t.fewer)} ${short(bought)}`) : "",
    ].filter(Boolean).join(" "));
  if (t.m < 1) {
    html += `<p class="legs-note">${esc(C.zeroSell(short(paid)))}${tryButton()}</p>`;
  } else {
    html += leg(2, "sell", C.sell(itemName(paid)), ratioText(t.m, t.s), tradeBoxes(t.m, paid, t.s, bought),
      [lotNote(t.m, paid, t.s, bought), t.keep ? TEXT.easy.notListed(`${num(t.keep)} ${short(bought)}`) : ""].filter(Boolean).join(" "));
    if (easy.on && t.profitDiv != null) {
      const c = $("#pd-calc"), exact = trip(pairInfo, c.mode.value, nval(c.buy), nval(c.sell), +c.amount.value);
      const diff = t.profitDiv - exact.profitDiv;
      if (Math.abs(diff) >= 0.0005) html += `<p class="legs-note">${esc(TEXT.easy.versus(signed(diff, (x) => num(x, 3))))}</p>`;
    }
    const kept = [];
    if (t.m !== t.n) kept.push(`<span class="${cls(t.m - t.n)}">${signed(t.m - t.n)} ${esc(short(paid))}</span>`);
    if (t.keep) kept.push(`<span class="pos">+${num(t.keep)} ${esc(short(bought))}</span>`);
    const B = budget();
    const perDiv = t.profitDiv > 0 && t.gold != null ? t.gold / t.profitDiv : null;
    let verdict;
    if (t.profitDiv != null && t.profitDiv <= 0) verdict = `<span class="verdict neg">${esc(C.noProfit)}</span>${tryButton()}`;
    else if (perDiv == null) verdict = `<span class="verdict muted">${esc(C.goldUnknown)}</span>`;
    else if (B && perDiv > B) verdict = `<span class="verdict neg">${esc(C.over(goldText(perDiv)))}</span>`;
    else verdict = `<span class="verdict pos">${esc(B ? C.within(goldText(perDiv)) : C.perDiv(goldText(perDiv)))}</span>`;
    html +=
      `<dl class="result">` +
      `<div><dt>${esc(C.keep)}</dt><dd>${kept.join(" ") || `<span class="muted">${esc(C.nothing)}</span>`}</dd></div>` +
      `<div><dt>${esc(C.worth)}</dt><dd class="${cls(t.profitDiv)}">${t.profitDiv == null ? "–" : `${signed(t.profitDiv, (x) => num(x, 3))} div`}</dd></div>` +
      `<div><dt>${esc(C.gold)}</dt><dd class="gold">${goldText(t.gold)}</dd></div>` +
      verdict +
      `</dl>`;
  }
  out.innerHTML = html;
  bindCopy(out);
  fillLogForm(t.n, t.q);
}

// The log bar takes leg 1's numbers until you type your own (or a screenshot fills them in).
let autoLog = { spent: "", qty: "" };
function fillLogForm(spent, qty) {
  const f = $("#pd-form");
  for (const [k, v] of [["spent", spent], ["qty", qty]]) {
    if (f[k].value === "" || f[k].value === String(autoLog[k])) f[k].value = v;
    autoLog[k] = v;
  }
}

// The exchange's two order boxes, each with a Copy button: I want (n of an item) and I have.
function tradeBoxes(wantN, wantId, haveN, haveId) {
  const C = TEXT.calc;
  const row = (label, n, id) =>
    `<span class="lab">${esc(label)}</span><span class="val">${num(n)}${itemHtml(id)}</span>` +
    `<button type="button" class="copy" data-copy="${n}" title="${esc(C.copyTip(n))}">${esc(C.copy)}</button>`;
  return `<div class="boxes">${row(C.want, wantN, wantId)}${row(C.have, haveN, haveId)}</div>`;
}
const bindCopy = (el) => el.querySelectorAll("[data-copy]").forEach((b) => (b.onclick = () => copyText(b)));

// Copy a button's number, then show "Copied" on it for a moment.
async function copyText(button) {
  const text = button.dataset.copy;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // The clipboard API needs a secure page; opened by LAN address (e.g. from a Steam Deck) it is not.
    const t = document.createElement("textarea");
    t.value = text;
    t.style.position = "fixed";
    t.style.opacity = "0";
    document.body.append(t);
    t.select();
    document.execCommand("copy");
    t.remove();
  }
  button.textContent = TEXT.calc.copied;
  button.classList.add("done");
  clearTimeout(button._t);
  button._t = setTimeout(() => {
    button.textContent = TEXT.calc.copy;
    button.classList.remove("done");
  }, 1200);
}
$("#pd-calc").addEventListener("input", (ev) => {
  if (ev.target.name === "mode") calcModeLabels();
  if (pairInfo && /^(buy|sell)$/.test(ev.target.name)) Object.assign(pairInfo, { own: true, ownAvg: pairInfo.avg });
  calcRatio();
});
$("#pd-calc").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-try]");
  if (!b) return;
  $("#pd-calc").amount.value = b.dataset.try;
  calcRatio();
  $("#pd-calc").amount.focus();
});
$("#pd-calc").addEventListener("submit", (ev) => ev.preventDefault());
$("#pd-calc-swap").addEventListener("click", () => $("#pd-swap").click());
$("#pd-calc-reset").addEventListener("click", () => setMarketRatio());

let pairLoad = 0; // number of the latest /api/pair request
loaders.pair = async () => {
  const load = ++pairLoad;
  const has = !!currentPair;
  $("#pd-empty").hidden = has;
  $("#pd-body").hidden = !has;
  if (!has) return;
  const P = TEXT.pair;
  const q = new URLSearchParams({ a: currentPair.a, b: currentPair.b, hours: pairHours });
  const j = await api(`/api/pair?${q}`);
  if (load !== pairLoad) return; // another pair or chart window was picked meanwhile; its own answer fills the ticket
  Object.assign(ITEMS, j.items);
  // Keep a swapped direction and typed prices while the same pair is on screen (e.g. a new chart window).
  const fresh = pairInfo?.key !== currentPair.key;
  if (fresh) pairInfo = { key: currentPair.key, ...defaultPaid(j.hi, j.lo) };
  pairInfo.hi = j.hi;
  pairInfo.lo = j.lo;
  pairInfo.hist = j.history;
  pairInfo.unit = short(j.lo);
  pairInfo.avg = j.history.length ? j.history[j.history.length - 1].avg : null; // lo per hi, latest hour
  $("#pd-title").innerHTML = pairHtml(j.hi, j.lo);
  $("#pd-cap-price").textContent = P.priceCaption(short(j.hi), short(j.lo));
  $("#pd-legend").innerHTML =
    `<span><span class="sw" style="background:var(--series-1)"></span>${esc(P.legendAvg)}</span>` +
    `<span><span class="sw" style="background:var(--series-1-band)"></span>${esc(P.legendBand)}</span>` +
    `<span><span class="sw now"></span>${esc(P.legendNow)}</span>` +
    `<span><span class="sw dash"></span>${esc(P.legendBuy)}</span>` +
    `<span><span class="sw dash sell"></span>${esc(P.legendSell)}</span>`;
  if (fresh) {
    $("#pd-calc").amount.value = defaultStake($("#pd-calc").mode.value === "want" ? pairInfo.bought : pairInfo.paid);
    const f = $("#pd-form");
    f.spent.value = f.qty.value = "";
    $("#pd-form-msg").textContent = "";
  }
  showQuickDirection();
  drawPair(j.history, short(j.lo));
  // New prices reach the ticket too, unless you typed your own.
  if (fresh || !pairInfo.own) setMarketRatio();
  else calcRatio();
  $("#pd-table tbody").innerHTML = [...j.history]
    .reverse()
    .map((h) => `<tr><td class="l">${hourLabel(h.hour)}</td><td>${num(h.avg)}</td><td>${num(h.lo)}</td><td>${num(h.hi)}</td><td>${num(h.vol)}</td></tr>`)
    .join("");
  showPairLoops(j.hi, j.lo);
};

// Loops through the chosen pair, from the Trade loops defaults; refetched when a new hour arrives.
let loopCache = { hour: undefined, list: [] };
async function showPairLoops(a, b) {
  const box = $("#pd-loops");
  try {
    if (loopCache.hour !== lastHourSeen) {
      const j = await api("/api/triangles");
      Object.assign(ITEMS, j.items);
      loopCache = { hour: lastHourSeen, list: j.triangles };
    }
    const mine = loopCache.list.filter((t) => t.cycle.includes(a) && t.cycle.includes(b)).slice(0, 3);
    const L = TEXT.loops;
    box.innerHTML =
      (mine.length
        ? mine
            .map((t) => {
              const chain = [...t.cycle, t.cycle[0]].map((id) => esc(short(id))).join(" → ");
              return `<div class="mini-loop"><span>${chain} <span class="muted small">${esc(L.seen(t.held, t.hours))}</span></span><span title="${esc(L.miniTip(signed(t.gap, (x) => pct(x))))}">${loopGain(loopRun(t, loopStart(t)))}</span></div>`;
            })
            .join("")
        : `<p class="muted small">${esc(TEXT.pair.noLoops)}</p>`) +
      `<p class="small"><a href="#loops" id="pd-all-loops">${esc(TEXT.pair.allLoops)}</a></p>`;
    $("#pd-all-loops").addEventListener("click", (ev) => {
      ev.preventDefault();
      showTab("triangles");
    });
  } catch (e) {
    box.innerHTML = `<p class="error">${esc(TEXT.status.error(e.message))}</p>`;
  }
}

$("#pd-swap").addEventListener("click", () => {
  if (!pairInfo) return;
  [pairInfo.paid, pairInfo.bought] = [pairInfo.bought, pairInfo.paid];
  const c = $("#pd-calc");
  c.amount.value = defaultStake(c.mode.value === "want" ? pairInfo.bought : pairInfo.paid);
  const f = $("#pd-form");
  f.spent.value = f.qty.value = "";
  showQuickDirection();
  setMarketRatio();
});

$("#pd-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const f = ev.target;
  const msg = $("#pd-form-msg");
  msg.className = "small";
  try {
    await api("/api/flips", {
      method: "POST",
      body: JSON.stringify({ base: pairInfo.paid, target: pairInfo.bought, spent: nbody(f.spent), qty: nbody(f.qty) }),
    });
    msg.textContent = TEXT.pair.saved;
    msg.classList.add("pos");
  } catch (e) {
    msg.className = "small error";
    msg.textContent = e.message;
  }
});

// ---------- trade loops -----------------------------------------------
function loopConfidence(t) {
  if (t.hours >= 3 && t.held === t.hours && t.min_vol_h >= 100) return "strong";
  if (t.persist >= 0.5 && t.min_vol_h >= 20) return "check";
  return "noise";
}

let trList = [];
let trOpen = null; // cycle key of the opened loop
const loopKey = (t) => t.cycle.join("|");

loaders.triangles = async () => {
  const L = TEXT.loops;
  const q = new URLSearchParams({
    hours: $("#tr-hours").value, min_vol: nval($("#tr-minvol")) || 0,
    min_gap: nval($("#tr-mingap")) || 0, max_gap: nval($("#tr-maxgap")) || 50,
  });
  const list = $("#tr-list");
  try {
    const j = await api(`/api/triangles?${q}`);
    Object.assign(ITEMS, j.items);
    trList = j.triangles;
    $("#tr-count").textContent = trList.length ? L.count(trList.length) : "";
    if (!trList.length) {
      list.innerHTML = `<tr><td colspan="8" class="l muted">${esc(L.empty)}</td></tr>`;
      return;
    }
    if (!trList.some((t) => loopKey(t) === trOpen)) trOpen = loopKey(trList[0]);
    renderLoops();
  } catch (e) {
    list.innerHTML = `<tr><td colspan="8" class="l error">${esc(TEXT.status.error(e.message))}</td></tr>`;
  }
};

function renderLoops() {
  const L = TEXT.loops;
  const list = $("#tr-list");
  list.innerHTML = trList
    .map((t, i) => {
      const key = loopKey(t);
      const route = [...t.cycle, t.cycle[0]].map((id) => (HUB_TOK[id] ? tok(id) : itemHtml(id))).join("<i>→</i>");
      const pips = Array.from({ length: t.hours }, (_, h) => `<b class="${h < t.held ? "on" : ""}"></b>`).join("");
      const perHour = t.hour_gaps.map((g) => signed(g, (x) => pct(x))).join(", ");
      const open = key === trOpen;
      return `<tr class="loop-row" data-i="${i}" aria-expanded="${open}" tabindex="0">
          <td>${loopGain(loopRun(t, loopStart(t)))}</td>
          <td class="muted">${esc(signed(t.gap, (x) => pct(x)))}</td>
          <td class="l">${loopDot(loopConfidence(t))}</td>
          <td class="l"><span class="route">${route}</span></td>
          <td class="l" title="${esc(L.hourly(perHour))}"><span class="pips" aria-hidden="true">${pips}</span><span class="${t.held === t.hours ? "sr-only" : "muted small"}">${esc(L.seen(t.held, t.hours))}</span></td>
          <td>${num(t.min_vol_h)} div/h</td>
          <td class="gold col-looped">${goldText(t.gold_rt)}</td>
          <td class="gold">${goldText(t.gold_per_div)}</td>
        </tr>` + (open ? `<tr class="loop-detail"><td colspan="8">${loopSteps(t)}</td></tr>` : "");
    })
    .join("");
  list.querySelectorAll(".loop-row").forEach((tr) => {
    const toggle = () => {
      const key = loopKey(trList[+tr.dataset.i]);
      trOpen = trOpen === key ? null : key;
      renderLoops();
    };
    tr.addEventListener("click", toggle);
    tr.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        toggle();
      }
    });
  });
  bindCopy(list);
}

// The stake (in div) as a whole number of the loop's first currency.
function loopStart(t) {
  const stake = nval($("#tr-stake")) || 0;
  return Math.max(1, Math.round(stake / (ITEMS[t.cycle[0]]?.div || 1)));
}
// The three orders from `start`, in whole numbers; null if one comes to 0. Each order pays only what its items
// cost at the average price. What that leaves of a step is kept, and counts for what the loop would pay for it
// or its general value, whichever is lower.
function loopRun(t, start) {
  let have = start, gold = 0, leftDiv = 0;
  const steps = [], left = [];
  for (const [i, leg] of t.legs.entries()) {
    const want = Math.floor(have * leg.rate + EPS);
    if (want < 1) return null;
    const pay = Math.min(have, Math.max(1, Math.ceil(want / leg.rate - EPS)));
    if (i > 0 && have > pay) {
      left.push({ id: leg.from, n: have - pay });
      leftDiv += (have - pay) * Math.min(ITEMS[leg.from]?.div || 0, leg.rate * (ITEMS[leg.to]?.div || 0));
    }
    steps.push({ leg, want, have: pay });
    const g = ITEMS[leg.to]?.gold;
    gold = g == null || gold == null ? null : gold + g * want;
    have = want;
  }
  const v0 = ITEMS[t.cycle[0]]?.div;
  return { steps, left, end: have, gold, real: (have + (v0 ? leftDiv / v0 : 0)) / steps[0].have - 1 };
}
function loopGain(run) {
  const x = run?.real;
  return run ? `<span class="${x > EPS ? "pos" : x < -EPS ? "neg" : "muted"}">${esc(signed(x, (v) => pct(v)))}</span>` : `<span class="muted">${esc(TEXT.loops.tooSmallShort)}</span>`;
}
// Most rows are strong, so only the others spell out their label.
function loopDot(level) {
  const c = TEXT.confidence[level];
  return level === "strong"
    ? `<span class="badge" title="${esc(`${c.label}. ${c.tip}`)}"><span class="dot-ind dot-strong" aria-hidden="true"></span><span class="sr-only">${esc(c.label)}</span></span>`
    : badge(level);
}

function loopSteps(t) {
  const L = TEXT.loops;
  const first = t.cycle[0], start = loopStart(t), run = loopRun(t, start);
  // No gain in whole numbers: offer the next stake that has one.
  let more = "";
  if (!run || run.real <= EPS) {
    const to = Math.max(50, start * 20), step = Math.max(1, Math.floor((to - start) / 2000));
    let n = start + 1;
    while (n <= to && !(loopRun(t, n)?.real > EPS)) n += step;
    const v = ITEMS[first]?.div || 1;
    if (n <= to) more = ` <button type="button" class="btn small" data-stake="${+(n * v).toPrecision(6)}">${esc(L.tryStake(num(n), short(first)))}</button>`;
  }
  if (!run) return `<p class="loop-sum">${esc(L.tooSmall)}${more}</p>`;
  const steps = run.steps.map(({ leg, want, have }, i) =>
    `<div class="step"><div class="h">${esc(L.stepHead(i + 1, short(leg.from), short(leg.to)))} · ${esc(ratioText(want, have))}</div>${tradeBoxes(want, leg.to, have, leg.from)}</div>`);
  return `<div class="steps">${steps.join("")}</div>` +
    `<p class="loop-sum">${esc(L.sum([`${num(run.end)} ${short(first)}`, ...run.left.map((x) => `${num(x.n)} ${short(x.id)}`)].join(" + "), signed(run.real, (x) => pct(x)), signed(t.gap, (x) => pct(x))))}` +
    `${run.gold == null ? "" : esc(L.sumGold(goldText(run.gold)))}${more}</p>`;
}
$("#tr-list").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-stake]");
  if (!b) return;
  $("#tr-stake").value = b.dataset.stake;
  renderLoops();
});

let trTimer;
["#tr-hours", "#tr-minvol", "#tr-mingap", "#tr-maxgap"].forEach((s) =>
  $(s).addEventListener("input", () => {
    clearTimeout(trTimer);
    trTimer = setTimeout(loaders.triangles, 300);
  })
);
$("#tr-stake").addEventListener("input", () => trList.length && renderLoops());

// ---------- chart drawing -------------------------------------------
function niceTicks(lo, hi, n = 5) {
  const span = hi - lo || Math.abs(hi) || 1;
  const step0 = span / n;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0);
  const ticks = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) ticks.push(v);
  return ticks;
}

let chartY = null; // {y, yMin, yMax, W, m} of the price chart, for the order lines

function drawPair(hist, unit) {
  const P = TEXT.pair;
  const svgP = $("#pd-price"), svgV = $("#pd-vol");
  const W = svgP.clientWidth || 460, HP = 200, HV = 70;
  const m = { l: 52, r: 8, t: 8, b: 20 };
  svgP.setAttribute("viewBox", `0 0 ${W} ${HP}`);
  svgV.setAttribute("viewBox", `0 0 ${W} ${HV}`);
  chartY = null;
  if (!hist.length) {
    svgP.innerHTML = svgV.innerHTML = `<text x="${W / 2}" y="40" text-anchor="middle">${esc(P.none)}</text>`;
    return;
  }
  // The band reaches as far from the average as the closer extreme of each hour, the same measure as room to
  // flip: the far one is often a misclick and would fill the whole chart. The tooltip has the real extremes.
  hist = hist.map((h) => {
    if (!h.avg || !h.lo || !h.hi) return { ...h, near: null };
    return { ...h, near: 1 + Math.max(0, Math.min(h.avg / h.lo, h.hi / h.avg) - 1) };
  });
  const bandLo = (h) => (h.near ? h.avg / h.near : null), bandHi = (h) => (h.near ? h.avg * h.near : null);
  const avgs = hist.map((h) => h.avg).filter(Boolean).sort((a, b) => a - b);
  const med = avgs[Math.floor(avgs.length / 2)];
  const clampLo = med / 1.5, clampHi = med * 1.5;
  const clip = (v) => (v == null ? null : Math.min(clampHi, Math.max(clampLo, v)));
  const vals = hist.flatMap((h) => [h.avg, clip(bandLo(h)), clip(bandHi(h))]).filter((v) => v != null);
  let yMin = Math.min(...vals), yMax = Math.max(...vals);
  const pad = (yMax - yMin) * 0.08 || yMax * 0.05;
  yMin -= pad; yMax += pad;

  const t0 = hist[0].hour, t1 = hist[hist.length - 1].hour;
  const x = (t) => m.l + ((t - t0) / Math.max(1, t1 - t0)) * (W - m.l - m.r);
  const y = (v) => m.t + (1 - (v - yMin) / (yMax - yMin)) * (HP - m.t - m.b);

  const yt = niceTicks(yMin, yMax, 4);
  const xTickEvery = Math.max(1, Math.round(hist.length / 4));
  const xTicks = hist.filter((_, i) => i % xTickEvery === 0);
  let g = yt.map((v) => `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${m.l - 6}" y="${y(v) + 4}" text-anchor="end">${num(v)}</text>`).join("");
  g += xTicks.map((h) => `<text x="${x(h.hour)}" y="${HP - 5}" text-anchor="middle">${hourLabel(h.hour)}</text>`).join("");

  const bandPts = hist.filter((h) => h.near);
  const band = bandPts.length
    ? `<path class="band" d="M${bandPts.map((h) => `${x(h.hour)},${y(clip(bandHi(h)))}`).join("L")}L${[...bandPts].reverse().map((h) => `${x(h.hour)},${y(clip(bandLo(h)))}`).join("L")}Z"/>`
    : "";
  const line = `<path class="line" d="M${hist.filter((h) => h.avg).map((h) => `${x(h.hour)},${y(h.avg)}`).join("L")}"/>`;
  const last = hist.filter((h) => h.avg).at(-1);
  const now = last ? `<circle class="dot now" r="4" cx="${x(last.hour)}" cy="${y(last.avg)}"/>` : "";
  svgP.innerHTML = g + band + line + now + `<g class="orders"></g><g class="hover"></g><rect x="${m.l}" y="0" width="${W - m.l - m.r}" height="${HP}" fill="transparent"/>`;
  chartY = { yMin, yMax, W, HP, m };

  // Volume bars: separate chart, same x scale (no dual axis).
  const vMax = Math.max(...hist.map((h) => h.vol)) || 1;
  const yv = (v) => m.t + (1 - v / vMax) * (HV - m.t - m.b);
  const bw = Math.max(2, (W - m.l - m.r) / hist.length - 2);
  const vt = niceTicks(0, vMax, 2);
  let gv = vt.map((v) => `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${yv(v)}" y2="${yv(v)}"/><text x="${m.l - 6}" y="${yv(v) + 4}" text-anchor="end">${num(v)}</text>`).join("");
  gv += hist
    .map((h) => {
      const top = yv(h.vol), base = yv(0), hgt = Math.max(0, base - top);
      const r = Math.min(3, bw / 2, hgt);
      const xl = x(h.hour) - bw / 2;
      return `<path class="bar" d="M${xl},${base}V${top + r}Q${xl},${top} ${xl + r},${top}H${xl + bw - r}Q${xl + bw},${top} ${xl + bw},${top + r}V${base}Z"/>`;
    })
    .join("");
  svgV.innerHTML = gv + `<g class="hover"></g><rect x="${m.l}" y="0" width="${W - m.l - m.r}" height="${HV}" fill="transparent"/>`;

  // Shared crosshair + tooltip on both charts.
  const tip = $("#tooltip");
  const root = $(".viz-root");
  const onMove = (ev, svg) => {
    const pt = svg.getBoundingClientRect();
    const sx = ((ev.clientX - pt.left) / pt.width) * W;
    let best = hist[0];
    for (const h of hist) if (Math.abs(x(h.hour) - sx) < Math.abs(x(best.hour) - sx)) best = h;
    const cx = x(best.hour);
    $("#pd-price .hover").innerHTML = `<line class="cross" x1="${cx}" x2="${cx}" y1="${m.t}" y2="${HP - m.b}"/>` + (best.avg ? `<circle class="dot" r="4.5" cx="${cx}" cy="${y(best.avg)}"/>` : "");
    $("#pd-vol .hover").innerHTML = `<line class="cross" x1="${cx}" x2="${cx}" y1="${m.t}" y2="${HV - m.b}"/>`;
    tip.innerHTML =
      `<b>${esc(hourLabel(best.hour))}</b><br>${esc(P.tipAvg)}: ${num(best.avg)} ${esc(unit)}` +
      `<br>${esc(P.tipRange)}: ${num(best.lo)} – ${num(best.hi)}<br>${esc(P.tipVol)}: ${num(best.vol)} div`;
    tip.hidden = false;
    const rr = root.getBoundingClientRect();
    let left = ev.clientX - rr.left + 14;
    if (left + 230 > rr.width) left -= 254;
    tip.style.left = `${left}px`;
    tip.style.top = `${ev.clientY - rr.top + 10}px`;
  };
  const onLeave = () => {
    tip.hidden = true;
    document.querySelectorAll(".viz-root .hover").forEach((h) => (h.innerHTML = ""));
  };
  for (const svg of [svgP, svgV]) {
    svg.onmousemove = (e) => onMove(e, svg);
    svg.onmouseleave = onLeave;
  }
}

// Your buy and sell prices as dashed lines on the price chart. A price off the chart sits on its edge.
function drawOrders() {
  const g = $("#pd-price .orders");
  if (!g || !chartY) return;
  const { yMin, yMax, W, HP, m } = chartY;
  const c = $("#pd-calc"), P = TEXT.pair;
  const lines = [["buy", nval(c.buy), P.tagBuy], ["sell", nval(c.sell), P.tagSell]].filter(([, v]) => v > 0);
  // Keep the two tags from covering each other.
  const ys = lines.map(([, v]) => m.t + (1 - (Math.min(yMax, Math.max(yMin, v)) - yMin) / (yMax - yMin)) * (HP - m.t - m.b));
  if (ys.length === 2 && Math.abs(ys[0] - ys[1]) < 16) {
    const mid = (ys[0] + ys[1]) / 2, up = ys[0] <= ys[1] ? -1 : 1;
    ys[0] = mid + up * 8;
    ys[1] = mid - up * 8;
  }
  g.innerHTML = lines
    .map(([kind, v, tag], i) => {
      const yy = ys[i], label = tag(num(v)), w = label.length * 5.6 + 10;
      return `<line class="order ${kind}" x1="${m.l}" x2="${W - m.r}" y1="${yy}" y2="${yy}"/>` +
        `<g class="order-tag ${kind}"><rect x="${W - m.r - w}" y="${yy - 8}" width="${w}" height="16" rx="3"/>` +
        `<text x="${W - m.r - w / 2}" y="${yy + 4}" text-anchor="middle">${esc(label)}</text></g>`;
    })
    .join("");
}

let resizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (activeTab === "spreads" && pairInfo?.hist) {
      drawPair(pairInfo.hist, pairInfo.unit);
      drawOrders();
    }
  }, 200);
});

// ---------- my flips --------------------------------------------------
let NAME_TO_ID = {};
async function loadItemList() {
  const j = await api("/api/items");
  Object.assign(ITEMS, j.items);
  NAME_TO_ID = {};
  const names = Object.entries(j.items).map(([id, it]) => {
    NAME_TO_ID[it.name.toLowerCase()] = id;
    return it.name;
  });
  names.sort();
  $("#item-list").innerHTML = names.map((n) => `<option value="${esc(n)}">`).join("");
}

// Typed currency → item id. The suggestion list doesn't show on every device (touch screens, the Steam
// on-screen keyboard), so also accept short names ("div"), any capitalisation, and a part of the name
// that fits only one currency ("divine"). Returns { id, name } or { error }.
function findItem(text) {
  const F = TEXT.flips;
  const t = text.trim().toLowerCase();
  const names = Object.keys(NAME_TO_ID);
  if (!names.length) return { error: F.listMissing };
  if (NAME_TO_ID[t]) return { id: NAME_TO_ID[t] };
  const byShort = Object.keys(SHORT).find((n) => SHORT[n].toLowerCase() === t && NAME_TO_ID[n.toLowerCase()]);
  if (byShort) return { id: NAME_TO_ID[byShort.toLowerCase()], name: byShort };
  const starts = names.filter((n) => n.startsWith(t));
  const hits = starts.length ? starts : names.filter((n) => n.includes(t));
  const label = (n) => ITEMS[NAME_TO_ID[n]]?.name ?? n;
  if (hits.length === 1) return { id: NAME_TO_ID[hits[0]], name: label(hits[0]) };
  if (!hits.length) return { error: F.notFound(text.trim()) };
  return { error: F.ambiguous(text.trim(), hits.slice(0, 4).map(label).join(", ") + (hits.length > 4 ? ", …" : "")) };
}

loaders.flips = async () => {
  const F = TEXT.flips;
  try {
    await loadItemList();
    const j = await api("/api/flips");
    Object.assign(ITEMS, j.items);
    let real = 0, unreal = 0, open = 0, gold = 0;
    for (const f of j.flips) {
      real += f.realised_div ?? 0;
      unreal += f.unrealised_div ?? 0;
      gold += f.gold ?? 0;
      if (f.left > 0) open++;
    }
    $("#fl-gold").innerHTML = `${goldText(gold)}` +
      (real > 0 ? `<span class="tile-sub">${esc(F.goldPerProfit(goldText(gold / real)))}</span>` : "");
    $("#fl-real").innerHTML = `<span class="${cls(real)}">${signed(real)} div</span>`;
    $("#fl-unreal").innerHTML = `<span class="${cls(unreal)}">${signed(unreal)} div</span>`;
    $("#fl-open").textContent = open;
    const tbody = $("#fl-table tbody");
    if (!j.flips.length) {
      tbody.innerHTML = `<tr class="fl-empty"><td colspan="9"><figure>
        <img src="/stonks.webp" alt="" width="1040" height="779">
        <figcaption><strong>${esc(F.emptyTitle)}</strong>${esc(F.empty)}</figcaption></figure></td></tr>`;
      return;
    }
    // Sold: nothing yet, everything ("10 c"), or part of it with a bar ("50 of 70 for 9 c · 20 X left").
    const soldCell = (f) => {
      const bar = `<span class="prog"><b style="width:${Math.round(((f.sold_qty || 0) / f.qty) * 100)}%"></b></span>`;
      if (!f.sold_qty) return `${bar}<span class="muted">${esc(F.open_)}</span>`;
      if (!f.left) return `${num(f.received)} ${esc(short(f.base))}`;
      return `${bar}${esc(F.partSold(num(f.sold_qty), num(f.qty), num(f.received), short(f.base)))}<br><span class="muted">${esc(F.left(num(f.left), short(f.target)))}</span>`;
    };
    // Profit: what the sales made, plus an estimate for what is still held (marked as such).
    const profitCell = (made, rest, unit) => {
      const parts = [];
      if (made != null) parts.push(`<span class="${cls(made)}">${signed(made)}${unit}</span>`);
      if (rest != null)
        parts.push(`<span class="${cls(rest)}">${signed(rest)}${unit}</span> <span class="est">${esc(made != null ? `${F.onRest} ${F.estimate}` : F.estimate)}</span>`);
      return parts.join("<br>") || "–";
    };
    const row = (f) => `<tr>
        <td class="l">${new Date(f.created_at * 1000).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" })}</td>
        <td class="l"><span class="trade"><span class="q">${num(f.spent)}</span>${itemHtml(f.base)}<i>→</i><span class="q">${num(f.qty)}</span>${itemHtml(f.target)}</span></td>
        <td>${ratioText(f.qty, f.spent)}</td>
        <td class="l">${soldCell(f)}</td>
        <td>${profitCell(f.realised, f.unrealised, ` ${esc(short(f.base))}`)}</td>
        <td>${profitCell(f.realised_div, f.unrealised_div, "")}</td>
        <td class="gold">${goldText(f.gold)}</td>
        <td class="l muted">${esc(f.note)}</td>
        <td><div class="row-actions">${f.left > 0 ? `<button type="button" data-sell="${f.id}">${esc(F.sold)}</button><button type="button" data-split="${f.id}" title="${esc(F.splitTip)}">${esc(F.split)}</button>` : ""}<button type="button" data-del="${f.id}">${esc(F.del)}</button></div></td>
      </tr>`;
    // Open flips first: they're the ones that still need a sell order.
    const opened = j.flips.filter((f) => f.left > 0), closed = j.flips.filter((f) => !(f.left > 0));
    const group = (label, list) => (list.length ? `<tr class="group-row"><td colspan="9">${esc(label)}</td></tr>` + list.map(row).join("") : "");
    tbody.innerHTML = group(F.openGroup(opened.length), opened) + group(F.closedGroup(closed.length), closed);
    const byId = Object.fromEntries(j.flips.map((f) => [f.id, f]));
    tbody.querySelectorAll("[data-sell]").forEach((b) => b.addEventListener("click", () => openSellRow(b, byId[b.dataset.sell])));
    tbody.querySelectorAll("[data-split]").forEach((b) => b.addEventListener("click", () => openSplitRow(b, byId[b.dataset.split])));
    tbody.querySelectorAll("[data-del]").forEach((b) =>
      b.addEventListener("click", async () => {
        if (!confirm(F.delConfirm)) return;
        await api(`/api/flips/${b.dataset.del}`, { method: "DELETE" });
        loaders.flips();
      })
    );
  } catch (e) {
    $("#fl-error").textContent = TEXT.status.error(e.message);
  }
};

// A sale form in its own row under the flip: how many were sold (default: all still held) and for how much,
// with the order boxes for the sell ratio next to it.
// The form row under a flip, for selling or splitting it: an open one of the same kind is focused, one of the
// other kind is replaced. Returns the new row, or null when one was already open.
function formRow(button, kind) {
  const row = button.closest("tr"), next = row.nextElementSibling;
  if (next?.classList.contains("sell-row")) {
    if (next.dataset.kind === kind) return next.querySelector("input").focus(), null;
    next.remove();
  }
  const tr = document.createElement("tr");
  tr.className = "sell-row";
  tr.dataset.kind = kind;
  row.after(tr);
  return tr;
}

function openSellRow(button, f) {
  const F = TEXT.flips;
  const tr = formRow(button, "sell");
  if (!tr) return;
  tr.innerHTML = `<td colspan="9"><form class="sell-form" autocomplete="off">
      <div class="sellin">
        <span>${esc(F.sellLabel)}</span>
        <input name="qty" type="text" class="dec" inputmode="decimal" value="${f.left}" required title="${esc(F.sellQtyTip)}">
        <span>${esc(F.sellOf(num(f.left), short(f.target)))}</span>
        <span>${esc(F.sellFor)}</span>
        <input name="received" type="text" class="dec" inputmode="decimal" required title="${esc(F.sellGotTip)}">
        <span>${esc(short(f.base))}</span>
        <span title="${esc(F.sellRatioTip)}">${esc(F.sellRatio)}</span>
        <span><input name="rh" type="text" class="dec" inputmode="decimal" title="${esc(F.sellRatioTip)}" aria-label="ratio: ${esc(itemName(f.target))} given"> ${esc(short(f.target))}</span>
        <span>: <input name="rw" type="text" class="dec" inputmode="decimal" title="${esc(F.sellRatioTip)}" aria-label="ratio: ${esc(itemName(f.base))} wanted"> ${esc(short(f.base))}</span>
        ${easyControls()}
        <div class="acts">
          <button type="submit" class="btn primary">${esc(F.sellSave)}</button>
          <button type="button" class="btn" data-cancel>${esc(F.cancel)}</button>
          <span class="error" role="alert"></span>
        </div>
      </div>
      <div class="sell-calc"><div class="calc-out"></div><p class="muted">${esc(F.boughtAt(ratioText(f.qty, f.spent)))}</p></div>
    </form></td>`;
  const form = $("form", tr);
  // Sell ratio, items : currency like "Bought at": start at today's price, smaller side 1.
  const bv = ITEMS[f.base]?.div, tv = ITEMS[f.target]?.div;
  if (bv && tv) {
    const per = tv / bv; // base per target
    if (per >= 1) [form.rw.value, form.rh.value] = [+per.toPrecision(3), 1];
    else [form.rw.value, form.rh.value] = [1, +(1 / per).toPrecision(3)];
  }
  // Fills "received" until you type in it yourself.
  let ownReceived = false, ownQty = false;
  form.qty.addEventListener("input", () => (ownQty = true));
  form.received.addEventListener("input", () => (ownReceived = form.received.value !== ""));
  const calc = () => {
    const out = $(".sell-calc .calc-out", tr);
    const have = Math.floor((ownQty ? nval(form.qty) : f.left) + EPS), rw = nval(form.rw), rh = nval(form.rh);
    if (!(have > 0 && rw > 0 && rh > 0)) return (out.innerHTML = "");
    const want = Math.floor((have * rw) / rh + EPS); // whole currency, rounded down
    if (want < 1) return (out.innerHTML = `<span class="muted">${esc(F.sellNone(short(f.target)))}</span>`);
    const picked = easyOrder(have, rw / rh, easyLimit(), [have, want]);
    const [give, get] = picked ?? [have, want];
    // The sale follows the order, but amounts you typed yourself stay: a button offers the order's instead.
    if (!ownQty) form.qty.value = picked ? give : f.left;
    if (!ownReceived) form.received.value = ownQty ? want : get;
    const differs = picked && (nval(form.qty) !== give || nval(form.received) !== get);
    const notes = [lotNote(get, f.base, give, f.target), give < have ? TEXT.easy.notListed(`${num(have - give)} ${short(f.target)}`) : ""];
    out.innerHTML = tradeBoxes(get, f.base, give, f.target) + `<p class="muted">${esc(notes.filter(Boolean).join(" "))}</p>` +
      (differs ? `<button type="button" class="btn small" data-use title="${esc(TEXT.easy.useTip)}">${esc(TEXT.easy.use(num(give), num(get)))}</button>` : "");
    bindCopy(out);
    const use = $("[data-use]", out);
    if (use) use.onclick = () => {
      [form.qty.value, form.received.value] = [give, get];
      ownQty = ownReceived = true;
      use.remove();
    };
  };
  form.recalc = calc;
  for (const n of ["qty", "received", "rw", "rh"]) form[n].addEventListener("input", calc);
  calc();
  form.received.focus();
  $("[data-cancel]", tr).onclick = () => tr.remove();
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    try {
      await api(`/api/flips/${f.id}/sell`, { method: "POST", body: JSON.stringify({ qty: nbody(form.qty), received: nbody(form.received) }) });
      loaders.flips();
    } catch (e) {
      $(".error", tr).textContent = e.message;
    }
  });
}

// Exchange orders take whole numbers: round to one, unless that would make it 0 (same as the server).
const whole = (x) => (Math.floor(x + 0.5) >= 1 ? Math.floor(x + 0.5) : x);

// Split a buy order that only partly filled (the exchange closes it after some of it trades): the flip keeps
// what filled, and the rest becomes a new open flip priced at the ratio you want to re-list it at.
function openSplitRow(button, f) {
  const F = TEXT.flips;
  const tr = formRow(button, "split");
  if (!tr) return;
  const own = f.spent / f.qty; // base per item
  const filled0 = Math.max(f.sold_qty || 0, Math.floor(f.qty / 2));
  tr.innerHTML = `<td colspan="9"><form class="sell-form" autocomplete="off">
      <div class="sellin">
        <span>${esc(F.splitFilled)}</span>
        <input name="qty" type="text" class="dec" inputmode="decimal" value="${filled0}" required title="${esc(F.splitQtyTip)}">
        <span>${esc(F.sellOf(num(f.qty), short(f.target)))}</span>
        <span>${esc(F.sellFor)}</span>
        <input name="spent" type="text" class="dec" inputmode="decimal" required title="${esc(F.splitSpentTip)}">
        <span>${esc(short(f.base))}</span>
        <span title="${esc(F.splitRatioTip)}">${esc(F.splitRatio)}</span>
        <span><input name="rh" type="text" class="dec" inputmode="decimal" title="${esc(F.splitRatioTip)}" aria-label="ratio: ${esc(itemName(f.target))} bought"> ${esc(short(f.target))}</span>
        <span>: <input name="rw" type="text" class="dec" inputmode="decimal" title="${esc(F.splitRatioTip)}" aria-label="ratio: ${esc(itemName(f.base))} paid"> ${esc(short(f.base))}</span>
        <span>${esc(F.splitRest)}</span>
        <span class="rest-qty"></span>
        <span><input name="rest_spent" type="text" class="dec" inputmode="decimal" required title="${esc(F.splitRestTip)}"> ${esc(short(f.base))}</span>
        ${easyControls()}
        <div class="acts">
          <button type="submit" class="btn primary">${esc(F.splitSave)}</button>
          <button type="button" class="btn" data-cancel>${esc(F.cancel)}</button>
          <span class="error" role="alert"></span>
        </div>
      </div>
      <div class="sell-calc"><div class="calc-out"></div><p class="muted">${esc(F.boughtAt(ratioText(f.qty, f.spent)))}</p></div>
    </form></td>`;
  const form = $("form", tr);
  // Re-list ratio, items : currency like "Bought at": starts at the flip's own ratio, smaller side 1.
  if (own >= 1) [form.rw.value, form.rh.value] = [+own.toPrecision(4), 1];
  else [form.rw.value, form.rh.value] = [1, +(1 / own).toPrecision(4)];
  // The amounts follow the inputs until you type in them yourself.
  const typed = { spent: false, rest_spent: false };
  let restQty = 0; // what the new flip buys: the rest, or a bit less to make it easy to fill
  for (const k of Object.keys(typed)) form[k].addEventListener("input", () => (typed[k] = form[k].value !== ""));
  const calc = () => {
    const out = $(".sell-calc .calc-out", tr);
    const filled = nval(form.qty), rw = nval(form.rw), rh = nval(form.rh);
    const rest = (restQty = f.qty - filled);
    const showRest = () => ($(".rest-qty", tr).textContent = rest > 0 ? `${num(restQty)} ${short(f.target)} ${F.sellFor}` : "–");
    showRest();
    if (!typed.spent) form.spent.value = filled > 0 ? whole(filled * own) : "";
    if (!(filled > 0 && rest > 0)) return (out.innerHTML = "");
    if (!typed.rest_spent && rw > 0 && rh > 0) {
      const spent = whole((rest * rw) / rh);
      [restQty, form.rest_spent.value] = easyOrder(Math.floor(rest + EPS), rw / rh, easyLimit(), [rest, spent]) ?? [rest, spent];
      showRest();
    }
    const restSpent = nval(form.rest_spent);
    // The new buy order: I want the rest of the item, I have the currency for it.
    out.innerHTML = restSpent > 0
      ? `<p class="muted">${esc(F.splitOrder(ratioText(restQty, restSpent)))}</p>${tradeBoxes(restQty, f.target, restSpent, f.base)}` +
        `<p class="muted">${esc([lotNote(restQty, f.target, restSpent, f.base, easy.on && !typed.rest_spent), restQty < rest ? TEXT.easy.leftOut(`${num(rest - restQty)} ${short(f.target)}`) : ""].filter(Boolean).join(" "))}</p>`
      : "";
    bindCopy(out);
  };
  form.recalc = calc;
  for (const n of ["qty", "rw", "rh", "rest_spent"]) form[n].addEventListener("input", calc);
  calc();
  form.qty.focus();
  form.qty.select();
  $("[data-cancel]", tr).onclick = () => tr.remove();
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    try {
      await api(`/api/flips/${f.id}/split`, {
        method: "POST",
        body: JSON.stringify({ qty: nbody(form.qty), spent: nbody(form.spent), rest_qty: restQty, rest_spent: nbody(form.rest_spent) }),
      });
      loaders.flips();
    } catch (e) {
      $(".error", tr).textContent = e.message;
    }
  });
}

$("#fl-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const f = ev.target;
  const err = $("#fl-error");
  err.textContent = "";
  // The list may have failed to load earlier (no price data yet); try once more before giving up.
  if (!Object.keys(NAME_TO_ID).length) await loadItemList().catch(() => {});
  const picked = {};
  for (const field of ["base", "target"]) {
    const r = findItem(f[field].value);
    if (r.error) {
      err.textContent = r.error;
      f[field].focus();
      return;
    }
    if (r.name) f[field].value = r.name;
    picked[field] = r.id;
  }
  const { base, target } = picked;
  try {
    await api("/api/flips", {
      method: "POST",
      body: JSON.stringify({ base, target, spent: nbody(f.spent), qty: nbody(f.qty), received: nbody(f.received), note: f.note.value }),
    });
    f.reset();
    loaders.flips();
  } catch (e) {
    err.textContent = e.message;
  }
});

// ---------- keyboard ----------------------------------------------------
// 1–5 tabs, / search, J/K or arrows through the pairs, L logs the ticket's flip. Not while typing.
document.addEventListener("keydown", (ev) => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const el = document.activeElement;
  const typing = el && (el.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName));
  if (typing) {
    if (ev.key === "Escape") el.blur();
    return;
  }
  const tab = { 1: "spreads", 2: "triangles", 3: "flips", 4: "stash", 5: "inflation" }[ev.key];
  if (tab) return showTab(tab);
  if (activeTab !== "spreads") return;
  if (ev.key === "/") {
    ev.preventDefault();
    $("#sp-q").focus();
  } else if (/^(j|k|ArrowDown|ArrowUp)$/i.test(ev.key)) {
    const rows = sortedRows().slice(0, MAX_ROWS);
    if (!rows.length) return;
    ev.preventDefault();
    const i = rows.findIndex((r) => r.key === currentPair?.key);
    const step = /^(j|ArrowDown)$/i.test(ev.key) ? 1 : -1;
    selectPair(rows[Math.min(rows.length - 1, Math.max(0, i + step))]);
  } else if (ev.key.toLowerCase() === "l" && pairInfo) {
    ev.preventDefault();
    $("#pd-form").requestSubmit();
  }
});

// ---------- boot ------------------------------------------------------
applyText();
loadStatus();
showTab(tabFromHash() || "spreads", true);
