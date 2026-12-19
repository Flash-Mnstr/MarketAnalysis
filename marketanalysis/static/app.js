"use strict";

// =====================================================================
// All visible wording. Change text here; the HTML only holds structure.
// Strings marked (html) may contain markup.
// =====================================================================
const TEXT = {
  refresh: "Check for new prices",
  refreshTip: "Prices update once an hour; this checks right away.",
  how: "How is this calculated?",
  footer:
    "Prices: Grinding Gear Games' public currency exchange data, updated hourly. Item names: RePoE. Icons: poe.ninja. " +
    "This tool only reads public data. It never touches the game.",

  tabs: { spreads: "Opportunities", triangles: "Trade loops", flips: "My flips" },

  status: {
    league: (lg) => `${lg} league`,
    noData: "No prices yet",
    upTo: (time, ago) => `Prices up to ${time} (${ago})`,
    next: (time) => `next update around ${time}`,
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
    intro: "Currency pairs where prices move enough to buy low and sell high. Best opportunities first.",
    window: "Look at the last",
    minVol: "Only pairs trading at least (div per hour)",
    search: "Find an item",
    searchPlaceholder: "Find an item…",
    minVolShort: "Min div per hour",
    sortBy: "Sort by",
    category: "Category",
    payWith: "Pay with",
    payAny: "Any currency",
    payTip: "Only pairs traded against this currency: the one you buy with and get back when you sell.",
    // The three hub currencies (server: sources.HUBS).
    hubs: [
      ["Metadata/Items/Currency/CurrencyModValues", "Divine Orb"],
      ["Metadata/Items/Currency/CurrencyRerollRare", "Chaos Orb"],
      ["Metadata/Items/Currency/CurrencyAddModToRare", "Exalted Orb"],
    ],
    recommended: "Recommended:",
    // Starting points for flipping with one currency, from what the market looks like: busy pairs whose
    // margin is worth the gold. Divine pairs cost far less gold per profit, so their gold limit is tighter.
    presets: {
      divine: {
        label: "Flip with Divine",
        tip: "Pairs traded against Divine Orbs, at least 50 div traded per hour, at most 20k gold per div of profit, best opportunities first.",
        pay: "Metadata/Items/Currency/CurrencyModValues", minvol: 50, maxgold: 20, sort: "score",
      },
      chaos: {
        label: "Flip with Chaos",
        tip: "Pairs traded against Chaos Orbs, at least 20 div traded per hour, at most 50k gold per div of profit, best opportunities first.",
        pay: "Metadata/Items/Currency/CurrencyRerollRare", minvol: 20, maxgold: 50, sort: "score",
      },
    },
    allCategories: "All categories",
    // The in-game exchange tabs, in the game's order. Keys match sources.CATEGORIES on the server.
    categories: [
      ["currency", "Currency"], ["essences", "Essences"], ["delirium", "Delirium"], ["breach", "Breach"],
      ["abyss", "Abyss"], ["temple", "Atziri's Temple"], ["fragments", "Fragments"], ["runes", "Runes"],
      ["ritual", "Ritual"], ["soulcores", "Soul Cores"], ["idols", "Idols"], ["uncutgems", "Uncut Gems"],
      ["expedition", "Expedition"], ["gems", "Gems"], ["conquerors", "Conquerors"],
    ],
    categoryCount: (label, n) => `${label} (${n})`,
    categoryTip: "Like the tabs of the in-game exchange. A pair belongs to the category of the item traded against Divine, Exalted or Chaos.",
    listPair: "Pair",
    sorts: { score: "Opportunity", edge: "Room to flip", gold_per_div: "Least gold per profit", vol_h: "Traded per hour", trend: "Last hour change", name: "Name" },
    metric: { score: "Room to flip", edge: "Room to flip", gold_per_div: "Gold per div profit", vol_h: "Traded/h", trend: "Last hour", name: "Room to flip" },
    maxGold: "Max gold per div profit",
    maxGoldTip: "Hide pairs where making 1 div of profit costs more gold than this (in exchange fees). Leave empty for no limit.",
    how: // (html)
      "<p>GGG publishes one summary per pair per hour: how much traded, and the cheapest and most expensive trade. " +
      "There is no live order book, so everything here is about the last completed hours.</p>" +
      "<ul>" +
      "<li><b>Room to flip</b>: how far from the average price trades happened, on the closer side. " +
      "The far side is often a misclick (like 1 div sold for 25 ex), so it's ignored. Median over the hours you picked.</li>" +
      "<li><b>Hourly move</b>: how much the average price typically changes from one hour to the next.</li>" +
      "<li><b>Opportunity</b>: room to flip × √(amount traded), shown as stars relative to the other pairs in this list.</li>" +
      "<li>Orders use whole-number ratios, so on cheap pairs (1:1 vs 2:1) the room to flip looks bigger than it really is.</li>" +
      "<li><b>Gold</b>: every exchange order costs gold for each unit of the item you <i>want</i> (fees from poe2db). " +
      "A flip pays twice: buying the item, then buying your currency back. <b>Gold per div profit</b> is that gold for " +
      "a round trip, divided by the room to flip: cheap items with a small margin can cost far more gold than they earn.</li>" +
      "</ul>",
    empty: "Nothing to show yet. Either the price history is still downloading, or the filters are too strict. Try lowering the minimum per hour.",
    priceTip: (lo, hi) => `Average over the period you picked: how many ${lo} for 1 ${hi}. The last-hour column uses the same unit.`,
  },

  spreadCols: [
    { k: "name", label: "Pair", cls: "l", tip: "Click a row to see its price history." },
    { k: "conf", label: "Confidence", cls: "l", tip: "How much to trust this row, based on how many hours it traded and how much." },
    { k: "price", label: "Average price", tip: "Average traded price over the period you picked." },
    { k: "trend", label: "Last hour", tip: "Average price in the most recent hour, and how it compares with the period average." },
    { k: "edge", label: "Room to flip", tip: "How far from the average price trades happened (closer side). Roughly the margin a flip can make." },
    { k: "swing", label: "Hourly move", tip: "How much the price typically changes from one hour to the next." },
    { k: "vol_h", label: "Traded per hour", tip: "Average amount traded per hour, valued in Divine Orbs." },
    { k: "depth", label: "Orders waiting", tip: "Value of the orders listed on the thinner side of the book, in Divine Orbs. More = easier to fill big orders." },
    { k: "score", label: "Opportunity", tip: "Room to flip combined with how much trades. 5 stars = among the best in this list." },
    { k: "gold_rt", label: "Gold per round trip", tip: "Gold fees to buy 1 div's worth of one side and sell it back for the other." },
    { k: "gold_per_div", label: "Gold per div profit", tip: "Gold fees paid for each Divine Orb of profit, if a flip makes the room to flip. Lower is better." },
  ],

  loops: {
    intro: "Chains of three trades that end with more than you started with, if you can get the average prices.",
    window: "Look at the last",
    minVol: "Each step trades at least (div per hour)",
    minGap: "Show loops paying at least (%)",
    maxGap: "Hide loops above (%), usually bad data",
    how: // (html)
      "<p>For every three currencies that trade with each other, this multiplies the average prices around the loop. " +
      "Above 1 means you'd end up with more than you started.</p>" +
      "<ul>" +
      "<li><b>Seen in X of Y hours</b>: in how many separate hours the loop paid in the same direction. " +
      "A loop that pays hour after hour is a real lead. A one-off is usually timing noise inside the hourly average.</li>" +
      "<li>Much of the gain often comes from whole-number ratios: 1 c for 15 ex vs 16 ex is already a 7% step.</li>" +
      "<li>The prices are hourly averages, so check the real prices in game before you trade.</li>" +
      "</ul>",
    empty: "No loops pay right now. That's normal for a busy market. Try a lower minimum gain or a lower amount per hour.",
    gain: (g) => `+${g} per loop`,
    seen: (held, hours) => `seen in ${held} of ${hours} hour${hours === 1 ? "" : "s"}`,
    weakest: (v) => `weakest step trades ${v} div per hour`,
    gold: (perDiv, perProfit) => `${perDiv} gold per div looped · ${perProfit} gold per div profit`,
    goldTip: "Exchange fees: each step pays gold per unit of the item it buys. Per div looped, and per Divine Orb the loop gains.",
    step: (giveQty, give, getQty, get) => `Trade ${giveQty} ${give} for ${getQty} ${get}`,
    hourly: (list) => `Per hour: ${list}`,
  },

  calc: {
    title: "Ratio calculator",
    // What the amount box means: what you pay, or how many you want. The other side is worked out.
    modes: { pay: "I pay", want: "I want" },
    modeTip: "Start from what you pay, or from how many you want to get.",
    ratio: "at a ratio of",
    ratioTip: "As the exchange shows it: items you buy : currency you pay (\"1 : 3.50\" = 3.5 paid for each one bought).",
    want: "I want",
    have: "I have",
    copy: "Copy",
    copied: "Copied",
    copyTip: (n) => `Copy ${n} to paste into the exchange`,
    // Both boxes take whole numbers, so the item count is rounded down.
    rounded: (b, p) => `Rounded to whole items: ratio ${b} : ${p}`,
    zero: (item) => `Not enough for 1 ${item} at this ratio.`,
  },

  pair: {
    pick: "Pick a pair from the list to see its price history.",
    window: "Chart window",
    log: "Log a flip for this pair",
    priceCaption: (hi, lo) => `Price of 1 ${hi} in ${lo}, per hour`,
    legendAvg: "Average traded price",
    legendBand: "Cheapest to most expensive trade",
    volCaption: "Amount traded per hour (in Divine Orbs)",
    tableView: "Show as a table",
    none: "No trades for this pair in this period.",
    ariaPrice: "Hourly price chart",
    ariaVol: "Hourly trade volume chart",
    tipAvg: "Average",
    tipRange: "Cheapest – most expensive",
    tipVol: "Traded",
    nowLabel: (hi) => `1 ${hi}, last hour`,
    sub: (seen, hours, vol) => `traded in ${seen} of ${hours} hours · ${vol} div per hour`,
    loopsTitle: "Loops through this pair",
    noLoops: "No paying loops go through this pair right now.",
    allLoops: "See all trade loops →",
    saved: "Saved. You'll find it under My flips.",
    swap: "⇄",
    swapTip: (paid, bought) => `Swap: I paid ${paid} for ${bought}`,
  },
  pairCols: [{ label: "Hour", cls: "l" }, "Average price", "Cheapest trade", "Most expensive trade", "Traded (div)"],

  flips: {
    intro: "Write down your flips here to see what you actually earn.",
    real: "Profit from what you sold",
    unreal: "What you still hold, if sold at today's prices",
    open: "Open flips",
    gold: "Gold paid in exchange fees",
    goldPerProfit: (g) => `${g} gold per div profit`,
    f1: "I paid",
    f2: "for",
    f3: "and sold it back for (leave empty if not sold yet)",
    notePlaceholder: "note (optional)",
    add: "Save flip",
    listMissing: "The currency list hasn't loaded yet; prices may still be downloading. Try again in a minute.",
    notFound: (what) => `No currency called "${what}". Type its name, like Divine Orb, or a short name, like div.`,
    ambiguous: (what, names) => `"${what}" fits several currencies (${names}). Type a bit more of the name.`,
    empty: "No flips yet. Add one with the form above.",
    sold: "Sell",
    del: "Delete",
    open_: "not sold yet",
    estimate: "(estimate)",
    partSold: (sold, qty, got, base) => `${sold} of ${qty} for ${got} ${base}`,
    left: (n, item) => `${n} ${item} left`,
    onRest: "on the rest",
    sellLabel: "Sold",
    sellOf: (left, item) => `of ${left} ${item} for`,
    sellSave: "Save sale",
    cancel: "Cancel",
    sellQtyTip: "How many you sold. Less than you hold keeps the rest open.",
    sellGotTip: "How much you got for them",
    sellRatio: "Sell ratio",
    sellRatioTip: "The ratio to sell at: items you give : currency you get, the same order as “Bought at”. Starts at today's price.",
    sellNone: (item) => `Not enough ${item} for 1 at this ratio.`,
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
  flipCols: [
    { label: "Date", cls: "l" }, { label: "Trade", cls: "l" },
    { label: "Bought at", tip: "Ratio you bought at, as the exchange shows it: items bought : currency paid." },
    "Sold", "Profit", "Profit (div)",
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

function num(x, digits = 3) {
  if (x == null || !isFinite(x)) return "–";
  const a = Math.abs(x);
  if (a >= 1000) return x.toLocaleString(undefined, { maximumFractionDigits: 0 });
  if (a >= 100) return x.toLocaleString(undefined, { maximumFractionDigits: 1 });
  if (a >= 1) return x.toLocaleString(undefined, { maximumFractionDigits: 2 });
  return x.toLocaleString(undefined, { maximumSignificantDigits: digits });
}
// Gold amounts get large: 8,800 / 85k / 1.2M.
function goldText(x) {
  if (x == null || !isFinite(x)) return "–";
  if (x >= 1e6) return `${(x / 1e6).toLocaleString(undefined, { maximumFractionDigits: 1 })}M`;
  if (x >= 1e4) return `${Math.round(x / 1e3).toLocaleString()}k`;
  return Math.round(x).toLocaleString();
}
const r3 = (x) => x.toLocaleString(undefined, { maximumFractionDigits: 3 }); // enough to see a small change
// A ratio as the exchange writes it, bought : paid, with the smaller side at 1 ("9 : 1", "1 : 3.5").
const ratioText = (bought, paid) =>
  !(bought > 0 && paid > 0) ? "–" : bought >= paid ? `${r3(bought / paid)} : 1` : `1 : ${r3(paid / bought)}`;
const pct = (x, d = 1) => (x == null || !isFinite(x) ? "–" : `${(x * 100).toFixed(d)}%`);
const signed = (x, f = num) => (x == null ? "–" : `${x > 0 ? "+" : ""}${f(x)}`);
const cls = (x) => (x == null ? "muted" : x > 0 ? "pos" : x < 0 ? "neg" : "");
const hourLabel = (t) => new Date(t * 1000).toLocaleString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" });
const timeLabel = (t) => new Date(t * 1000).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

let ITEMS = {}; // id -> {name, icon, div}, merged from every response
const itemName = (id) => ITEMS[id]?.name ?? id.split("/").pop();
const short = (id) => SHORT[itemName(id)] ?? itemName(id);
function itemHtml(id) {
  const it = ITEMS[id] || {};
  const icon = it.icon && /^https:\/\//.test(it.icon) ? `<img src="${esc(it.icon)}" alt="" loading="lazy">` : "";
  return `<span class="item">${icon}${esc(itemName(id))}</span>`;
}
// Price of the first item of the pair in the second, kept short so the table fits a Steam Deck:
// "1 div = 266.7 ex" when both have short names, "2.66 div" when only the second does,
// and the bare number otherwise (the Pair column already names both items).
const unit = (id) => (SHORT[itemName(id)] ? ` ${esc(short(id))}` : "");
const priceText = (hi, lo, price) =>
  SHORT[itemName(hi)] && SHORT[itemName(lo)] ? `1 ${esc(short(hi))} = ${num(price)} ${esc(short(lo))}` : `${num(price)}${unit(lo)}`;

function badge(level) {
  const c = TEXT.confidence[level];
  const icon = { strong: "●", check: "◐", noise: "○" }[level];
  return `<span class="badge badge-${level}" title="${esc(c.tip)}"><span aria-hidden="true">${icon}</span> ${esc(c.label)}</span>`;
}

function stars(n) {
  return `<span class="stars" aria-label="${n} of 5 stars" title="${n} of 5">${"★".repeat(n)}<span class="stars-off">${"★".repeat(5 - n)}</span></span>`;
}

// Columns are plain strings or {label, k (sort key), cls, tip}.
function headerRow(tr, cols) {
  tr.innerHTML = cols
    .map((c) => {
      if (typeof c === "string") return `<th>${esc(c)}</th>`;
      const k = c.k ? ` data-k="${c.k}"` : "";
      const tip = c.tip ? ` title="${esc(c.tip)}"` : "";
      return `<th${k} class="${c.cls || ""}"${tip}>${esc(c.label)}</th>`;
    })
    .join("");
}

function applyText() {
  document.querySelectorAll("[data-text]").forEach((el) => {
    const v = el.dataset.text.split(".").reduce((o, k) => o?.[k], TEXT);
    if (typeof v === "string") el.innerHTML = v; // own static strings only
  });
  document.querySelectorAll(".tabs button").forEach((b) => (b.textContent = TEXT.tabs[b.dataset.tab]));
  $("#refresh").textContent = TEXT.refresh;
  $("#refresh").title = TEXT.refreshTip;
  $("#sp-q").placeholder = TEXT.spreads.searchPlaceholder;
  $("#sp-sort").innerHTML = Object.entries(TEXT.spreads.sorts).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("");
  $("#sp-cat").innerHTML = [["", TEXT.spreads.allCategories], ...TEXT.spreads.categories]
    .map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("");
  $("#sp-cat").title = TEXT.spreads.categoryTip;
  $("#sp-pay").title = TEXT.spreads.payTip;
  $("#pd-calc").bought.title = $("#pd-calc").paid.title = TEXT.calc.ratioTip;
  $("#pd-calc-mode").innerHTML = Object.entries(TEXT.calc.modes).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("");
  $("#pd-calc-mode").title = TEXT.calc.modeTip;
  $("#sp-pay").innerHTML = `<option value="">${esc(TEXT.spreads.payAny)}</option>` +
    TEXT.spreads.hubs.map(([id, name]) => `<option value="${esc(id)}">${esc(name)}</option>`).join("");
  document.querySelectorAll("[data-preset]").forEach((b) => {
    const p = TEXT.spreads.presets[b.dataset.preset];
    b.textContent = p.label;
    b.title = p.tip;
  });
  $("#sp-maxgold").title = TEXT.spreads.maxGoldTip;
  $("#sp-legend").innerHTML = ["strong", "check", "noise"]
    .map((l) => `<span title="${esc(TEXT.confidence[l].tip)}"><span class="dot-ind dot-${l}"></span>${esc(TEXT.confidence[l].label)}</span>`)
    .join("");
  $("#pd-hours-group").setAttribute("aria-label", TEXT.pair.window);
  $("#pd-price").setAttribute("aria-label", TEXT.pair.ariaPrice);
  $("#pd-vol").setAttribute("aria-label", TEXT.pair.ariaVol);
  $("#fl-form").note.placeholder = TEXT.flips.notePlaceholder;
  headerRow($("#pd-table thead tr"), TEXT.pairCols);
  headerRow($("#fl-table thead tr"), TEXT.flipCols);
}

// ---------- tabs ------------------------------------------------------
const loaders = {};
const TAB_HASH = { spreads: "opportunities", triangles: "loops", flips: "flips" };
const OLD_HASH = { history: "spreads" }; // the old Price history tab now lives in Opportunities
function showTab(name) {
  if (location.hash !== `#${TAB_HASH[name]}`) history.replaceState(null, "", `#${TAB_HASH[name]}`);
  document.querySelectorAll(".tabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === name));
  document.querySelectorAll(".tab").forEach((s) => (s.hidden = s.id !== `tab-${name}`));
  loaders[name]?.();
}
document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));

// ---------- status ----------------------------------------------------
function agoText(seconds) {
  const m = Math.max(0, Math.round(seconds / 60));
  if (m < 2) return TEXT.status.justNow;
  if (m < 60) return TEXT.status.minAgo(m);
  return TEXT.status.hAgo(Math.floor(m / 60), m % 60);
}

let lastHourSeen = null;
async function loadStatus() {
  const T = TEXT.status;
  try {
    const s = await api("/api/status");
    const c = s.collector;
    const parts = [];
    if (s.league) parts.push(T.league(s.league));
    if (s.last_hour) {
      const upTo = s.last_hour + 3600;
      parts.push(T.upTo(timeLabel(upTo), agoText(s.now - upTo)));
      parts.push(T.next(timeLabel(upTo + 3600 + 300)));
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
    $("#status").textContent = parts.join(" · ");
    if (s.last_hour !== lastHourSeen) {
      const first = lastHourSeen === null;
      lastHourSeen = s.last_hour;
      if (!first || s.last_hour) refreshVisible();
    }
  } catch (e) {
    $("#status").textContent = T.offline(e.message);
  }
}
function refreshVisible() {
  const tab = document.querySelector('.tabs button[aria-selected="true"]').dataset.tab;
  loaders[tab]?.();
}
$("#refresh").addEventListener("click", async () => {
  await api("/api/refresh", { method: "POST" });
  setTimeout(loadStatus, 1500);
});
setInterval(loadStatus, 15000);

// ---------- flip opportunities ----------------------------------------
let spRows = [];

function pairConfidence(p, windowHours) {
  const coverage = p.hours / windowHours;
  if (coverage >= 0.9 && p.vol_h >= 100 && p.edge != null) return "strong";
  if (coverage >= 0.5 && p.vol_h >= 10) return "check";
  return "noise";
}

loaders.spreads = async () => {
  const hours = +$("#sp-hours").value;
  const maxGold = +$("#sp-maxgold").value || 0;
  markPreset();
  const q = new URLSearchParams({
    hours, min_vol: $("#sp-minvol").value || 0, max_gold: maxGold * 1000,
    q: $("#sp-q").value, cat: $("#sp-cat").value, pay: $("#sp-pay").value,
  });
  try {
    const j = await api(`/api/pairs?${q}`);
    Object.assign(ITEMS, j.items);
    showCategoryCounts(j.categories || {});
    // Stars: rank within this list (top 5% = 5 stars ... bottom 35% = 1 star).
    const sorted = [...j.pairs].sort((a, b) => b.score - a.score);
    const rank = new Map(sorted.map((p, i) => [p, i / Math.max(1, sorted.length)]));
    spRows = j.pairs.map((p) => {
      const r = rank.get(p);
      return {
        ...p,
        key: `${p.a}|${p.b}`,
        name: `${itemName(p.hi)} ${itemName(p.lo)}`,
        level: pairConfidence(p, hours),
        window: hours,
        stars: r < 0.05 ? 5 : r < 0.15 ? 4 : r < 0.35 ? 3 : r < 0.65 ? 2 : 1,
      };
    });
    renderSpreads();
    const cur = currentPair && spRows.find((p) => p.key === currentPair.key);
    if (cur) showPairStats(cur);
    else if (spRows.length) selectPair(sortedRows()[0]);
    else loaders.pair();
  } catch (e) {
    $("#sp-list").innerHTML = `<p class="error">${esc(TEXT.status.error(e.message))}</p>`;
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
  const k = $("#sp-sort").value || "score";
  const dir = k === "name" || k === "gold_per_div" ? 1 : -1; // least gold first
  return [...spRows].sort((a, b) => {
    const x = a[k], y = b[k];
    if (typeof x === "string") return dir * x.localeCompare(y);
    if (x == null || y == null) return (x == null) - (y == null); // unknown last, either way
    return dir * (x - y);
  });
}

function metricText(p, k) {
  if (k === "vol_h") return `${num(p.vol_h)}`;
  if (k === "trend") return p.trend == null ? "–" : signed(p.trend, (x) => pct(x));
  if (k === "gold_per_div") return goldText(p.gold_per_div);
  return pct(p.edge);
}

function renderSpreads() {
  const k = $("#sp-sort").value || "score";
  $("#sp-metric").textContent = TEXT.spreads.metric[k];
  const rows = sortedRows();
  const list = $("#sp-list");
  if (!rows.length) {
    list.innerHTML = `<p class="muted">${esc(TEXT.spreads.empty)}</p>`;
    return;
  }
  list.innerHTML = rows
    .map((p, i) => {
      const label = `${itemName(p.hi)} ↔ ${itemName(p.lo)}`;
      const cur = currentPair?.key === p.key;
      const mcls = k === "trend" ? ` ${cls(p.trend)}` : "";
      return `<button type="button" class="pair-row ${p.level}" data-i="${i}" aria-current="${cur}" title="${esc(label)} · ${esc(TEXT.confidence[p.level].label)}">
        <span class="dot-ind dot-${p.level}" aria-hidden="true"></span>
        <span class="pair-name">${esc(label)}</span>
        <span class="pair-metric${mcls}">${metricText(p, k)}</span>
      </button>`;
    })
    .join("");
  list.querySelectorAll(".pair-row").forEach((b) => b.addEventListener("click", () => selectPair(rows[+b.dataset.i])));
}

let spTimer;
["#sp-hours", "#sp-minvol", "#sp-maxgold", "#sp-q"].forEach((s) =>
  $(s).addEventListener("input", () => {
    clearTimeout(spTimer);
    spTimer = setTimeout(loaders.spreads, 300);
  })
);
$("#sp-sort").addEventListener("input", () => {
  markPreset();
  renderSpreads();
});
$("#sp-cat").addEventListener("input", () => loaders.spreads());
$("#sp-pay").addEventListener("input", () => loaders.spreads());

// Recommended presets fill in the filters; a preset shows as pressed while the filters still match it.
document.querySelectorAll("[data-preset]").forEach((b) =>
  b.addEventListener("click", () => {
    const p = TEXT.spreads.presets[b.dataset.preset];
    $("#sp-pay").value = p.pay;
    $("#sp-minvol").value = p.minvol;
    $("#sp-maxgold").value = p.maxgold;
    $("#sp-sort").value = p.sort;
    loaders.spreads();
  })
);
function markPreset() {
  document.querySelectorAll("[data-preset]").forEach((b) => {
    const p = TEXT.spreads.presets[b.dataset.preset];
    const on = $("#sp-pay").value === p.pay && +$("#sp-minvol").value === p.minvol &&
      +$("#sp-maxgold").value === p.maxgold && $("#sp-sort").value === p.sort;
    b.setAttribute("aria-pressed", on);
  });
}

// ---------- pair details ----------------------------------------------
let currentPair = null; // {a, b, key}
let pairHours = 72;

function selectPair(p) {
  currentPair = { a: p.a, b: p.b, key: p.key };
  document.querySelectorAll(".pair-row").forEach((b) => b.setAttribute("aria-current", "false"));
  const rows = sortedRows();
  const i = rows.findIndex((r) => r.key === p.key);
  const btn = document.querySelector(`.pair-row[data-i="${i}"]`);
  if (btn) btn.setAttribute("aria-current", "true");
  showPairStats(p);
  loaders.pair();
}

function showPairStats(p) {
  const C = Object.fromEntries(TEXT.spreadCols.map((c) => [c.k, c]));
  const stat = (k, v) => `<div title="${esc(C[k].tip)}"><div class="stat-label">${esc(C[k].label)}</div><div class="stat-value">${v}</div></div>`;
  $("#pd-sub").innerHTML = `${badge(p.level)} · ${esc(TEXT.pair.sub(p.hours, p.window, num(p.vol_h)))}`;
  $("#pd-stats").innerHTML =
    stat("price", priceText(p.hi, p.lo, p.price)) +
    stat("edge", pct(p.edge)) +
    stat("swing", pct(p.swing)) +
    stat("vol_h", `${num(p.vol_h)} div`) +
    stat("depth", `${num(p.depth)} div`) +
    stat("score", stars(p.stars)) +
    stat("gold_rt", `${goldText(p.gold_rt)} gold`) +
    stat("gold_per_div", `${goldText(p.gold_per_div)} gold`);
  $("#pd-now-label").textContent = TEXT.pair.nowLabel(itemName(p.hi));
  const trend = p.trend == null ? "" : ` <span class="trend ${cls(p.trend)}">${signed(p.trend, (x) => pct(x))}</span>`;
  $("#pd-now").innerHTML = `${num(p.last)}${unit(p.lo)}${trend}`;
}

document.querySelectorAll("#pd-hours-group button").forEach((b) =>
  b.addEventListener("click", () => {
    pairHours = +b.dataset.h;
    document.querySelectorAll("#pd-hours-group button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    loaders.pair();
  })
);

let pairInfo = null; // {key, paid, bought} of the pair on screen, for the quick form

// Which side of a pair you pay with by default: currency for anything else (Chaos for Essences), else
// the more valuable item for the cheaper one (Chaos for Blacksmith's Whetstones). ⇄ swaps it.
function defaultPaid(hi, lo) {
  const isCur = (id) => ITEMS[id]?.cat === "currency";
  if (isCur(lo) && !isCur(hi)) return { paid: lo, bought: hi };
  return { paid: hi, bought: lo };
}

function showQuickDirection() {
  const f = $("#pd-form");
  $("#pd-form-base").textContent = short(pairInfo.paid);
  $("#pd-form-target").textContent = short(pairInfo.bought);
  f.spent.setAttribute("aria-label", `${itemName(pairInfo.paid)} paid`);
  f.qty.setAttribute("aria-label", `${itemName(pairInfo.bought)} bought`);
  const tip = TEXT.pair.swapTip(short(pairInfo.bought), short(pairInfo.paid));
  for (const s of ["#pd-swap", "#pd-calc-swap"]) {
    $(s).title = tip;
    $(s).setAttribute("aria-label", tip);
  }
  $("#pd-calc-paid-unit").textContent = short(pairInfo.paid);
  $("#pd-calc-bought-unit").textContent = short(pairInfo.bought);
  const c = $("#pd-calc");
  calcModeLabels();
  c.bought.setAttribute("aria-label", `ratio: ${itemName(pairInfo.bought)} bought`);
  c.paid.setAttribute("aria-label", `ratio: ${itemName(pairInfo.paid)} paid`);
  calcRatio();
}

// ---------- ratio calculator ------------------------------------------
// Latest average as the exchange writes a ratio, bought : paid, with the smaller side at 1
// ("1 : 3.50", or "9 : 1" when one currency buys several items).
function setMarketRatio() {
  const c = $("#pd-calc");
  const per = paidPerBought();
  if (!per) {
    c.bought.value = c.paid.value = "";
  } else if (per >= 1) {
    c.bought.value = 1;
    c.paid.value = +per.toPrecision(3);
  } else {
    c.bought.value = +(1 / per).toPrecision(3);
    c.paid.value = 1;
  }
  calcRatio();
}

// Market price of one bought item, counted in the paid currency.
function paidPerBought() {
  const a = pairInfo?.avg;
  if (!a) return null;
  return pairInfo.paid === pairInfo.hi ? 1 / a : a; // avg is lo per hi
}

// The two numbers for the exchange's order boxes: I want (items) and I have (currency), both whole.
// The amount box's unit follows the mode: the paid currency, or the item you want.
function calcModeLabels() {
  const c = $("#pd-calc"), want = c.mode.value === "want";
  const id = want ? pairInfo.bought : pairInfo.paid;
  $("#pd-calc-amount-unit").textContent = short(id);
  c.amount.setAttribute("aria-label", want ? `${itemName(id)} wanted` : `${itemName(id)} to pay`);
}

function calcRatio() {
  const C = TEXT.calc, c = $("#pd-calc"), out = $("#pd-calc-out");
  if (!pairInfo) return (out.innerHTML = "");
  const amount = Math.floor(+c.amount.value + 1e-9), rb = +c.bought.value, rp = +c.paid.value;
  if (!(amount > 0 && rb > 0 && rp > 0)) return (out.innerHTML = "");
  let pay, qty;
  if (c.mode.value === "want") {
    // Round what you pay up, so the order is at least as good for sellers as the ratio asked.
    qty = amount;
    pay = Math.max(1, Math.ceil((qty * rp) / rb - 1e-9));
  } else {
    pay = amount;
    qty = Math.floor((pay * rb) / rp + 1e-9);
  }
  if (qty < 1) return (out.innerHTML = `<span class="muted">${esc(C.zero(short(pairInfo.bought)))}</span>`);
  const exact = Math.abs((qty * rp) / rb - pay) < pay * 1e-9;
  const each = pay / qty;
  const ratio = each >= 1 ? [1, r3(each)] : [r3(1 / each), 1];
  out.innerHTML =
    tradeBoxes(qty, pairInfo.bought, pay, pairInfo.paid) +
    (exact ? "" : `<div class="muted">${esc(C.rounded(ratio[0], ratio[1]))}</div>`);
  bindCopy(out);
}

// The exchange's two order boxes, each with a Copy button: I want (n of an item) and I have.
function tradeBoxes(wantN, wantId, haveN, haveId) {
  const C = TEXT.calc;
  const box = (label, n, id) =>
    `<div class="calc-box"><span>${esc(label)}</span><b>${n}</b> ${esc(itemName(id))}` +
    ` <button type="button" class="copy" data-copy="${n}" title="${esc(C.copyTip(n))}">${esc(C.copy)}</button></div>`;
  return box(C.want, wantN, wantId) + box(C.have, haveN, haveId);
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
  calcRatio();
});
$("#pd-calc").addEventListener("submit", (ev) => ev.preventDefault());
$("#pd-calc-swap").addEventListener("click", () => $("#pd-swap").click());
loaders.pair = async () => {
  const has = !!currentPair;
  $("#pd-empty").hidden = has;
  $("#pd-body").hidden = !has;
  if (!has) return;
  const P = TEXT.pair;
  const q = new URLSearchParams({ a: currentPair.a, b: currentPair.b, hours: pairHours });
  const j = await api(`/api/pair?${q}`);
  Object.assign(ITEMS, j.items);
  // Keep a swapped direction while the same pair is on screen (e.g. when the chart window changes).
  const fresh = pairInfo?.key !== currentPair.key;
  if (fresh) pairInfo = { key: currentPair.key, ...defaultPaid(j.hi, j.lo) };
  pairInfo.hi = j.hi;
  pairInfo.avg = j.history.length ? j.history[j.history.length - 1].avg : null; // lo per hi, latest hour
  $("#pd-title").innerHTML = `${itemHtml(j.hi)}<span class="sep">↔</span>${itemHtml(j.lo)}`;
  $("#pd-cap-price").textContent = P.priceCaption(short(j.hi), short(j.lo));
  $("#pd-legend").innerHTML =
    `<span><span class="sw" style="background:var(--series-1)"></span>${esc(P.legendAvg)}</span>` +
    `<span><span class="sw" style="background:var(--series-1-band)"></span>${esc(P.legendBand)}</span>`;
  showQuickDirection();
  if (fresh) setMarketRatio();
  $("#pd-form-msg").textContent = "";
  drawPair(j.history, short(j.lo));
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
              return `<div class="mini-loop"><span>${chain}<br><span class="muted small">${esc(L.seen(t.held, t.hours))}</span></span><span class="gain">${esc(signed(t.gap, (x) => pct(x)))}</span></div>`;
            })
            .join("")
        : `<p class="muted">${esc(TEXT.pair.noLoops)}</p>`) +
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
      body: JSON.stringify({ base: pairInfo.paid, target: pairInfo.bought, spent: f.spent.value, qty: f.qty.value }),
    });
    f.reset();
    msg.textContent = TEXT.pair.saved;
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

function stepText(leg) {
  const L = TEXT.loops;
  // Phrase each step with a whole "1" on the side that makes the numbers readable.
  return leg.rate >= 1
    ? L.step("1", esc(short(leg.from)), num(leg.rate), esc(short(leg.to)))
    : L.step(num(1 / leg.rate), esc(short(leg.from)), "1", esc(short(leg.to)));
}

loaders.triangles = async () => {
  const L = TEXT.loops;
  const q = new URLSearchParams({
    hours: $("#tr-hours").value, min_vol: $("#tr-minvol").value || 0,
    min_gap: $("#tr-mingap").value || 0, max_gap: $("#tr-maxgap").value || 50,
  });
  const list = $("#tr-list");
  try {
    const j = await api(`/api/triangles?${q}`);
    Object.assign(ITEMS, j.items);
    if (!j.triangles.length) {
      list.innerHTML = `<p class="muted">${esc(L.empty)}</p>`;
      return;
    }
    list.innerHTML = j.triangles
      .map((t) => {
        const chain = [...t.cycle, t.cycle[0]].map(itemHtml).join('<span class="sep">→</span>');
        const steps = t.legs.map((l) => `<li>${stepText(l)}</li>`).join("");
        const perHour = t.hour_gaps.map((g) => signed(g, (x) => pct(x))).join(", ");
        return `<article class="loop-card">
          <div class="loop-head">
            <span class="gain">${esc(L.gain(pct(t.gap, 1)))}</span>
            ${badge(loopConfidence(t))}
            <span class="muted" title="${esc(L.hourly(perHour))}">${esc(L.seen(t.held, t.hours))} · ${esc(L.weakest(num(t.min_vol_h)))}</span>
          </div>
          ${t.gold_rt == null ? "" : `<div class="loop-gold muted" title="${esc(L.goldTip)}">${esc(L.gold(goldText(t.gold_rt), goldText(t.gold_per_div)))}</div>`}
          <div class="loop-chain">${chain}</div>
          <ol class="loop-steps">${steps}</ol>
        </article>`;
      })
      .join("");
  } catch (e) {
    list.innerHTML = `<p class="error">${esc(TEXT.status.error(e.message))}</p>`;
  }
};
let trTimer;
["#tr-hours", "#tr-minvol", "#tr-mingap", "#tr-maxgap"].forEach((s) =>
  $(s).addEventListener("input", () => {
    clearTimeout(trTimer);
    trTimer = setTimeout(loaders.triangles, 300);
  })
);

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

function drawPair(hist, unit) {
  const P = TEXT.pair;
  const svgP = $("#pd-price"), svgV = $("#pd-vol");
  const W = svgP.clientWidth || 900, HP = 240, HV = 100;
  const m = { l: 64, r: 16, t: 8, b: 22 };
  svgP.setAttribute("viewBox", `0 0 ${W} ${HP}`);
  svgV.setAttribute("viewBox", `0 0 ${W} ${HV}`);
  if (!hist.length) {
    svgP.innerHTML = svgV.innerHTML = `<text x="${W / 2}" y="40" text-anchor="middle">${esc(P.none)}</text>`;
    return;
  }
  // Clip the band near the median so one misclick trade doesn't flatten the chart.
  const avgs = hist.map((h) => h.avg).filter(Boolean).sort((a, b) => a - b);
  const med = avgs[Math.floor(avgs.length / 2)];
  const clampLo = med / 1.5, clampHi = med * 1.5;
  const clip = (v) => (v == null ? null : Math.min(clampHi, Math.max(clampLo, v)));
  const vals = hist.flatMap((h) => [h.avg, clip(h.lo), clip(h.hi)]).filter((v) => v != null);
  let yMin = Math.min(...vals), yMax = Math.max(...vals);
  const pad = (yMax - yMin) * 0.08 || yMax * 0.05;
  yMin -= pad; yMax += pad;

  const t0 = hist[0].hour, t1 = hist[hist.length - 1].hour;
  const x = (t) => m.l + ((t - t0) / Math.max(1, t1 - t0)) * (W - m.l - m.r);
  const y = (v) => m.t + (1 - (v - yMin) / (yMax - yMin)) * (HP - m.t - m.b);

  const yt = niceTicks(yMin, yMax);
  const xTickEvery = Math.max(1, Math.round(hist.length / 8));
  const xTicks = hist.filter((_, i) => i % xTickEvery === 0);
  let g = yt.map((v) => `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${m.l - 6}" y="${y(v) + 4}" text-anchor="end">${num(v)}</text>`).join("");
  g += xTicks.map((h) => `<text x="${x(h.hour)}" y="${HP - 6}" text-anchor="middle">${hourLabel(h.hour)}</text>`).join("");

  const bandPts = hist.filter((h) => h.lo && h.hi);
  const band = bandPts.length
    ? `<path class="band" d="M${bandPts.map((h) => `${x(h.hour)},${y(clip(h.hi))}`).join("L")}L${[...bandPts].reverse().map((h) => `${x(h.hour)},${y(clip(h.lo))}`).join("L")}Z"/>`
    : "";
  const line = `<path class="line" d="M${hist.filter((h) => h.avg).map((h) => `${x(h.hour)},${y(h.avg)}`).join("L")}"/>`;
  svgP.innerHTML = g + band + line + `<g class="hover"></g><rect x="${m.l}" y="0" width="${W - m.l - m.r}" height="${HP}" fill="transparent"/>`;

  // Volume bars: separate chart, same x scale (no dual axis).
  const vMax = Math.max(...hist.map((h) => h.vol)) || 1;
  const yv = (v) => m.t + (1 - v / vMax) * (HV - m.t - m.b);
  const bw = Math.max(2, (W - m.l - m.r) / hist.length - 2);
  const vt = niceTicks(0, vMax, 3);
  let gv = vt.map((v) => `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${yv(v)}" y2="${yv(v)}"/><text x="${m.l - 6}" y="${yv(v) + 4}" text-anchor="end">${num(v)}</text>`).join("");
  gv += hist
    .map((h) => {
      const top = yv(h.vol), base = yv(0), hgt = Math.max(0, base - top);
      const r = Math.min(4, bw / 2, hgt);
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
    if (left + 220 > rr.width) left -= 248;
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
let resizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (!$("#tab-spreads").hidden && currentPair) loaders.pair();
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
      (real > 0 ? `<div class="tile-sub">${esc(F.goldPerProfit(goldText(gold / real)))}</div>` : "");
    $("#fl-real").innerHTML = `<span class="${cls(real)}">${signed(real)} div</span>`;
    $("#fl-unreal").innerHTML = `<span class="${cls(unreal)}">${signed(unreal)} div</span>`;
    $("#fl-open").textContent = open;
    const tbody = $("#fl-table tbody");
    if (!j.flips.length) {
      tbody.innerHTML = `<tr><td colspan="9" class="l muted">${esc(F.empty)}</td></tr>`;
      return;
    }
    // Sold: nothing yet, everything ("10 c"), or part of it ("70 of 90 for 10 c · 20 X left").
    const soldCell = (f) => {
      if (!f.sold_qty) return `<span class="muted">${esc(F.open_)}</span>`;
      if (!f.left) return `${num(f.received)} ${esc(short(f.base))}`;
      return `${esc(F.partSold(num(f.sold_qty), num(f.qty), num(f.received), short(f.base)))}<br><span class="muted">${esc(F.left(num(f.left), short(f.target)))}</span>`;
    };
    // Profit: what the sales made, plus an estimate for what is still held (marked as such).
    const profitCell = (made, rest, unit) => {
      const parts = [];
      if (made != null) parts.push(`<span class="${cls(made)}">${signed(made)}${unit}</span>`);
      if (rest != null)
        parts.push(`<span class="${cls(rest)}">${signed(rest)}${unit}</span> <span class="muted">${esc(made != null ? `${F.onRest} ${F.estimate}` : F.estimate)}</span>`);
      return parts.join("<br>") || "–";
    };
    tbody.innerHTML = j.flips
      .map(
        (f) => `<tr>
        <td class="l">${new Date(f.created_at * 1000).toLocaleString()}</td>
        <td class="l">${num(f.spent)} ${itemHtml(f.base)}<span class="sep">→</span>${num(f.qty)} ${itemHtml(f.target)}</td>
        <td>${ratioText(f.qty, f.spent)}</td>
        <td>${soldCell(f)}</td>
        <td>${profitCell(f.realised, f.unrealised, ` ${esc(short(f.base))}`)}</td>
        <td>${profitCell(f.realised_div, f.unrealised_div, "")}</td>
        <td>${goldText(f.gold)}</td>
        <td class="l muted">${esc(f.note)}</td>
        <td class="row-actions">${f.left > 0 ? `<button data-sell="${f.id}">${esc(F.sold)}</button> ` : ""}<button data-del="${f.id}">${esc(F.del)}</button></td>
      </tr>`
      )
      .join("");
    const byId = Object.fromEntries(j.flips.map((f) => [f.id, f]));
    tbody.querySelectorAll("[data-sell]").forEach((b) => b.addEventListener("click", () => openSellRow(b, byId[b.dataset.sell])));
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

// A sale form in its own row under the flip: how many were sold (default: all still held) and for how much.
function openSellRow(button, f) {
  const F = TEXT.flips;
  const row = button.closest("tr");
  if (row.nextElementSibling?.classList.contains("sell-row")) return row.nextElementSibling.querySelector("input").focus();
  const tr = document.createElement("tr");
  tr.className = "sell-row";
  tr.innerHTML = `<td colspan="9" class="l"><form class="sell-form" autocomplete="off">
      <span>${esc(F.sellLabel)}</span>
      <input name="qty" type="number" step="any" min="0" max="${f.left}" value="${f.left}" required class="amt" title="${esc(F.sellQtyTip)}">
      <span>${esc(F.sellOf(num(f.left), short(f.target)))}</span>
      <input name="received" type="number" step="any" min="0" required class="amt" title="${esc(F.sellGotTip)}">
      <span>${esc(short(f.base))}</span>
      <button type="submit" class="primary">${esc(F.sellSave)}</button>
      <button type="button" data-cancel>${esc(F.cancel)}</button>
      <span class="error" role="alert"></span>
      <div class="sell-calc">
        <span title="${esc(F.sellRatioTip)}">${esc(F.sellRatio)}</span>
        <input name="rh" type="number" step="any" min="0" class="amt" title="${esc(F.sellRatioTip)}" aria-label="ratio: ${esc(itemName(f.target))} given"> <span>${esc(short(f.target))}</span>
        <span class="sep">:</span>
        <input name="rw" type="number" step="any" min="0" class="amt" title="${esc(F.sellRatioTip)}" aria-label="ratio: ${esc(itemName(f.base))} wanted"> <span>${esc(short(f.base))}</span>
        <div class="calc-out"></div>
      </div>
    </form></td>`;
  row.after(tr);
  const form = $("form", tr);
  // Sell ratio, items : currency like "Bought at": start at today's price, smaller side 1.
  const bv = ITEMS[f.base]?.div, tv = ITEMS[f.target]?.div;
  if (bv && tv) {
    const per = tv / bv; // base per target
    if (per >= 1) [form.rw.value, form.rh.value] = [+per.toPrecision(3), 1];
    else [form.rw.value, form.rh.value] = [1, +(1 / per).toPrecision(3)];
  }
  // Fills "received" until you type in it yourself.
  let ownReceived = false;
  form.received.addEventListener("input", () => (ownReceived = form.received.value !== ""));
  const calc = () => {
    const out = $(".sell-calc .calc-out", tr);
    const have = Math.floor(+form.qty.value + 1e-9), rw = +form.rw.value, rh = +form.rh.value;
    if (!(have > 0 && rw > 0 && rh > 0)) return (out.innerHTML = "");
    const want = Math.floor((have * rw) / rh + 1e-9); // whole currency, rounded down
    if (want < 1) return (out.innerHTML = `<span class="muted">${esc(F.sellNone(short(f.target)))}</span>`);
    out.innerHTML = tradeBoxes(want, f.base, have, f.target);
    bindCopy(out);
    if (!ownReceived) form.received.value = want;
  };
  for (const n of ["qty", "rw", "rh"]) form[n].addEventListener("input", calc);
  calc();
  form.received.focus();
  $("[data-cancel]", tr).onclick = () => tr.remove();
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    try {
      await api(`/api/flips/${f.id}/sell`, { method: "POST", body: JSON.stringify({ qty: form.qty.value, received: form.received.value }) });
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
      body: JSON.stringify({ base, target, spent: f.spent.value, qty: f.qty.value, received: f.received.value, note: f.note.value }),
    });
    f.reset();
    loaders.flips();
  } catch (e) {
    err.textContent = e.message;
  }
});

// ---------- boot ------------------------------------------------------
applyText();
loadStatus();
const hashName = location.hash.slice(1);
showTab(Object.keys(TAB_HASH).find((k) => TAB_HASH[k] === hashName) || OLD_HASH[hashName] || "spreads");
