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

  tabs: { spreads: "Flip opportunities", triangles: "Trade loops", pair: "Price history", flips: "My flips" },

  status: {
    league: (lg) => `${lg} league`,
    noData: "No prices yet",
    upTo: (time, ago) => `Prices up to ${time} (${ago})`,
    next: (time) => `next update around ${time}`,
    loading: (msg) => `loading history ${msg}…`,
    firstLoad: (msg) => `Downloading price history (${msg})… The tables fill in as it arrives.`,
    names: "downloading item names…",
    icons: "downloading icons…",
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
    searchPlaceholder: "e.g. exalted",
    how: // (html)
      "<p>GGG publishes one summary per pair per hour: how much traded, and the cheapest and most expensive trade. " +
      "There is no live order book, so everything here is about the last completed hours.</p>" +
      "<ul>" +
      "<li><b>Room to flip</b>: how far from the average price trades happened, on the closer side. " +
      "The far side is often a misclick (like 1 div sold for 25 ex), so it's ignored. Median over the hours you picked.</li>" +
      "<li><b>Hourly move</b>: how much the average price typically changes from one hour to the next.</li>" +
      "<li><b>Opportunity</b>: room to flip × √(amount traded), shown as stars relative to the other pairs in this list.</li>" +
      "<li>Orders use whole-number ratios, so on cheap pairs (1:1 vs 2:1) the room to flip looks bigger than it really is.</li>" +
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
    step: (giveQty, give, getQty, get) => `Trade ${giveQty} ${give} for ${getQty} ${get}`,
    hourly: (list) => `Per hour: ${list}`,
  },

  pair: {
    pick: "Pick a pair on the Flip opportunities tab to see its price history.",
    window: "Show the last",
    log: "Add a flip for this pair",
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
  },
  pairCols: [{ label: "Hour", cls: "l" }, "Average price", "Cheapest trade", "Most expensive trade", "Traded (div)"],

  flips: {
    intro: "Write down your flips here to see what you actually earn.",
    real: "Profit from finished flips",
    unreal: "Open flips, if sold at today's prices",
    open: "Open flips",
    f1: "I paid",
    f2: "for",
    f3: "and sold it back for (leave empty if not sold yet)",
    notePlaceholder: "note (optional)",
    add: "Save flip",
    pickItems: "Pick both currencies from the suggestions list.",
    empty: "No flips yet. Add one with the form above.",
    sold: "Mark as sold",
    del: "Delete",
    open_: "not sold yet",
    estimate: "(estimate)",
    soldPrompt: (base) => `How many ${base} did you get back?`,
    delConfirm: "Delete this flip?",
  },
  flipCols: [
    { label: "Date", cls: "l" }, { label: "Trade", cls: "l" }, "Sold back for", "Profit", "Profit (div)",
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
const CONF_RANK = { strong: 2, check: 1, noise: 0 };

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
  $("#pd-title").textContent = TEXT.pair.pick;
  $("#pd-log").textContent = TEXT.pair.log;
  $("#pd-price").setAttribute("aria-label", TEXT.pair.ariaPrice);
  $("#pd-vol").setAttribute("aria-label", TEXT.pair.ariaVol);
  $("#fl-form").note.placeholder = TEXT.flips.notePlaceholder;
  headerRow($("#sp-table thead tr"), TEXT.spreadCols);
  headerRow($("#pd-table thead tr"), TEXT.pairCols);
  headerRow($("#fl-table thead tr"), TEXT.flipCols);
  $('#sp-table th[data-k="score"]').classList.add("sorted", "desc");
}

// ---------- tabs ------------------------------------------------------
const loaders = {};
const TAB_HASH = { spreads: "opportunities", triangles: "loops", pair: "history", flips: "flips" };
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
let spSort = { k: "score", dir: -1 };

function pairConfidence(p, windowHours) {
  const coverage = p.hours / windowHours;
  if (coverage >= 0.9 && p.vol_h >= 100 && p.edge != null) return "strong";
  if (coverage >= 0.5 && p.vol_h >= 10) return "check";
  return "noise";
}

loaders.spreads = async () => {
  const hours = +$("#sp-hours").value;
  const q = new URLSearchParams({ hours, min_vol: $("#sp-minvol").value || 0, q: $("#sp-q").value });
  const tbody = $("#sp-table tbody");
  try {
    const j = await api(`/api/pairs?${q}`);
    Object.assign(ITEMS, j.items);
    // Stars: rank within this list (top 5% = 5 stars ... bottom 35% = 1 star).
    const sorted = [...j.pairs].sort((a, b) => b.score - a.score);
    const rank = new Map(sorted.map((p, i) => [p, i / Math.max(1, sorted.length)]));
    spRows = j.pairs.map((p) => {
      const r = rank.get(p);
      const conf = pairConfidence(p, hours);
      return {
        ...p,
        name: `${itemName(p.hi)} ${itemName(p.lo)}`,
        level: conf,
        conf: CONF_RANK[conf] + p.score / 1e6, // sort by confidence, then score
        stars: r < 0.05 ? 5 : r < 0.15 ? 4 : r < 0.35 ? 3 : r < 0.65 ? 2 : 1,
      };
    });
    renderSpreads();
  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="9" class="l error">${esc(TEXT.status.error(e.message))}</td></tr>`;
  }
};

function renderSpreads() {
  const { k, dir } = spSort;
  const rows = [...spRows].sort((a, b) => {
    const x = a[k], y = b[k];
    if (typeof x === "string") return dir * x.localeCompare(y);
    return dir * ((x ?? -Infinity) - (y ?? -Infinity));
  });
  const tbody = $("#sp-table tbody");
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="9" class="l muted">${esc(TEXT.spreads.empty)}</td></tr>`;
    return;
  }
  tbody.innerHTML = rows
    .map(
      (p, i) => `<tr class="click" data-i="${i}">
      <td class="l">${itemHtml(p.hi)}<span class="sep">/</span>${itemHtml(p.lo)}</td>
      <td class="l">${badge(p.level)}</td>
      <td title="${esc(TEXT.spreads.priceTip(short(p.lo), itemName(p.hi)))}">${priceText(p.hi, p.lo, p.price)}</td>
      <td>${num(p.last)} <span class="${cls(p.trend)}">${p.trend == null ? "" : `(${signed(p.trend, (x) => pct(x))})`}</span></td>
      <td>${pct(p.edge)}</td>
      <td>${pct(p.swing)}</td>
      <td>${num(p.vol_h)} div</td>
      <td>${num(p.depth)} div</td>
      <td>${stars(p.stars)}</td>
    </tr>`
    )
    .join("");
  tbody.querySelectorAll("tr.click").forEach((tr) =>
    tr.addEventListener("click", () => {
      const p = rows[+tr.dataset.i];
      openPair(p.a, p.b);
    })
  );
}

$("#sp-table thead").addEventListener("click", (ev) => {
  const th = ev.target.closest("th[data-k]");
  if (!th) return;
  const k = th.dataset.k;
  spSort = { k, dir: spSort.k === k ? -spSort.dir : k === "name" ? 1 : -1 };
  document.querySelectorAll("#sp-table th").forEach((t) => t.classList.remove("sorted", "asc", "desc"));
  th.classList.add("sorted", spSort.dir > 0 ? "asc" : "desc");
  renderSpreads();
});
let spTimer;
["#sp-hours", "#sp-minvol", "#sp-q"].forEach((s) =>
  $(s).addEventListener("input", () => {
    clearTimeout(spTimer);
    spTimer = setTimeout(loaders.spreads, 300);
  })
);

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

// ---------- price history ---------------------------------------------
let currentPair = null;
function openPair(a, b) {
  currentPair = { a, b };
  showTab("pair");
}
$("#pd-hours").addEventListener("input", () => loaders.pair());

loaders.pair = async () => {
  if (!currentPair) return;
  const P = TEXT.pair;
  const q = new URLSearchParams({ ...currentPair, hours: $("#pd-hours").value });
  const j = await api(`/api/pair?${q}`);
  Object.assign(ITEMS, j.items);
  $("#pd-title").innerHTML = `${itemHtml(j.hi)}<span class="sep">/</span>${itemHtml(j.lo)}`;
  $("#pd-cap-price").textContent = P.priceCaption(short(j.hi), short(j.lo));
  $("#pd-legend").innerHTML =
    `<span><span class="sw" style="background:var(--series-1)"></span>${esc(P.legendAvg)}</span>` +
    `<span><span class="sw" style="background:var(--series-1-band)"></span>${esc(P.legendBand)}</span>`;
  const btn = $("#pd-log");
  btn.disabled = false;
  btn.onclick = () => {
    const f = $("#fl-form");
    f.base.value = itemName(j.lo);
    f.target.value = itemName(j.hi);
    showTab("flips");
    f.spent.focus();
  };
  drawPair(j.history, short(j.lo));
  $("#pd-table tbody").innerHTML = [...j.history]
    .reverse()
    .map((h) => `<tr><td class="l">${hourLabel(h.hour)}</td><td>${num(h.avg)}</td><td>${num(h.lo)}</td><td>${num(h.hi)}</td><td>${num(h.vol)}</td></tr>`)
    .join("");
};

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
  const W = svgP.clientWidth || 900, HP = 280, HV = 120;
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
window.addEventListener("resize", () => {
  if (!$("#tab-pair").hidden) loaders.pair();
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

loaders.flips = async () => {
  const F = TEXT.flips;
  try {
    await loadItemList();
    const j = await api("/api/flips");
    Object.assign(ITEMS, j.items);
    let real = 0, unreal = 0, open = 0;
    for (const f of j.flips) {
      if (f.received != null) real += f.profit_div ?? 0;
      else {
        open++;
        unreal += f.profit_div ?? 0;
      }
    }
    $("#fl-real").innerHTML = `<span class="${cls(real)}">${signed(real)} div</span>`;
    $("#fl-unreal").innerHTML = `<span class="${cls(unreal)}">${signed(unreal)} div</span>`;
    $("#fl-open").textContent = open;
    const tbody = $("#fl-table tbody");
    if (!j.flips.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="l muted">${esc(F.empty)}</td></tr>`;
      return;
    }
    tbody.innerHTML = j.flips
      .map(
        (f) => `<tr>
        <td class="l">${new Date(f.created_at * 1000).toLocaleString()}</td>
        <td class="l">${num(f.spent)} ${itemHtml(f.base)}<span class="sep">→</span>${num(f.qty)} ${itemHtml(f.target)}</td>
        <td>${f.received == null ? `<span class="muted">${esc(F.open_)}</span>` : `${num(f.received)} ${esc(short(f.base))}`}</td>
        <td class="${cls(f.profit)}">${signed(f.profit)} ${esc(short(f.base))}${f.unrealised ? ` <span class="muted">${esc(F.estimate)}</span>` : ""}</td>
        <td class="${cls(f.profit_div)}">${signed(f.profit_div)}</td>
        <td class="l muted">${esc(f.note)}</td>
        <td class="row-actions">${f.received == null ? `<button data-close="${f.id}" data-base="${esc(short(f.base))}">${esc(F.sold)}</button> ` : ""}<button data-del="${f.id}">${esc(F.del)}</button></td>
      </tr>`
      )
      .join("");
    tbody.querySelectorAll("[data-close]").forEach((b) =>
      b.addEventListener("click", async () => {
        const v = prompt(F.soldPrompt(b.dataset.base));
        if (v == null || v === "" || isNaN(+v)) return;
        await api(`/api/flips/${b.dataset.close}/close`, { method: "POST", body: JSON.stringify({ received: +v }) });
        loaders.flips();
      })
    );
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

$("#fl-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const f = ev.target;
  const err = $("#fl-error");
  err.textContent = "";
  const base = NAME_TO_ID[f.base.value.trim().toLowerCase()];
  const target = NAME_TO_ID[f.target.value.trim().toLowerCase()];
  if (!base || !target) {
    err.textContent = TEXT.flips.pickItems;
    return;
  }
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
showTab(Object.keys(TAB_HASH).find((k) => `#${TAB_HASH[k]}` === location.hash) || "spreads");
