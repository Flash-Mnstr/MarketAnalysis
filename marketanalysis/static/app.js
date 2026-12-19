"use strict";

// ---------- helpers ---------------------------------------------------
const $ = (s, root = document) => root.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function api(path, opts) {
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

let ITEMS = {}; // id -> {name, icon, div}, merged from every response
const itemName = (id) => ITEMS[id]?.name ?? id.split("/").pop();
function itemHtml(id) {
  const it = ITEMS[id] || {};
  const icon = it.icon && /^https:\/\//.test(it.icon) ? `<img src="${esc(it.icon)}" alt="" loading="lazy">` : "";
  return `<span class="item">${icon}${esc(itemName(id))}</span>`;
}

// ---------- tabs ------------------------------------------------------
const loaders = {};
function showTab(name) {
  document.querySelectorAll(".tabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === name));
  document.querySelectorAll(".tab").forEach((s) => (s.hidden = s.id !== `tab-${name}`));
  loaders[name]?.();
}
document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));

// ---------- status ----------------------------------------------------
let lastHourSeen = null;
async function loadStatus() {
  try {
    const s = await api("/api/status");
    const c = s.collector;
    const range = s.last_hour ? `data through ${hourLabel(s.last_hour + 3600)}` : "no data yet";
    const busy = c.state !== "idle" ? ` · ${c.state} ${c.message}` : "";
    $("#status").textContent = `${s.league ?? "?"} · ${s.hours}/${s.history_hours} h stored · ${range}${busy}`;
    if (s.last_hour !== lastHourSeen) {
      const first = lastHourSeen === null;
      lastHourSeen = s.last_hour;
      if (!first || s.last_hour) refreshVisible();
    }
  } catch (e) {
    $("#status").textContent = `Server unreachable: ${e.message}`;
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

// ---------- spreads ---------------------------------------------------
let spRows = [];
let spSort = { k: "score", dir: -1 };

loaders.spreads = async () => {
  const q = new URLSearchParams({ hours: $("#sp-hours").value, min_vol: $("#sp-minvol").value || 0, q: $("#sp-q").value });
  const tbody = $("#sp-table tbody");
  try {
    const j = await api(`/api/pairs?${q}`);
    Object.assign(ITEMS, j.items);
    spRows = j.pairs.map((p) => ({ ...p, name: `${itemName(p.hi)} ${itemName(p.lo)}` }));
    renderSpreads();
  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="10" class="l error">${esc(e.message)}</td></tr>`;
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
    tbody.innerHTML = `<tr><td colspan="10" class="l muted">No pairs yet. History is still downloading, or the filters are too strict.</td></tr>`;
    return;
  }
  tbody.innerHTML = rows
    .map(
      (p, i) => `<tr class="click" data-i="${i}">
      <td class="l">${itemHtml(p.hi)}<span class="sep">/</span>${itemHtml(p.lo)}</td>
      <td title="${esc(itemName(p.lo))} per ${esc(itemName(p.hi))}">${num(p.price)}</td>
      <td>${num(p.last)}</td>
      <td class="${cls(p.trend)}">${p.trend == null ? "–" : signed(p.trend, (x) => pct(x))}</td>
      <td>${pct(p.edge)}</td>
      <td>${pct(p.swing)}</td>
      <td>${num(p.vol_h)}</td>
      <td>${num(p.depth)}</td>
      <td>${p.hours}</td>
      <td>${num(p.score)}</td>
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

document.querySelectorAll("#sp-table th[data-k]").forEach((th) =>
  th.addEventListener("click", () => {
    const k = th.dataset.k;
    spSort = { k, dir: spSort.k === k ? -spSort.dir : k === "name" ? 1 : -1 };
    document.querySelectorAll("#sp-table th").forEach((t) => t.classList.remove("sorted", "asc", "desc"));
    th.classList.add("sorted", spSort.dir > 0 ? "asc" : "desc");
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

// ---------- triangles -------------------------------------------------
loaders.triangles = async () => {
  const q = new URLSearchParams({
    hours: $("#tr-hours").value, min_vol: $("#tr-minvol").value || 0,
    min_gap: $("#tr-mingap").value || 0, max_gap: $("#tr-maxgap").value || 50,
  });
  const tbody = $("#tr-table tbody");
  try {
    const j = await api(`/api/triangles?${q}`);
    Object.assign(ITEMS, j.items);
    if (!j.triangles.length) {
      tbody.innerHTML = `<tr><td colspan="5" class="l muted">No loops above the gap threshold. That's normal for an efficient market; try a lower gap or volume.</td></tr>`;
      return;
    }
    tbody.innerHTML = j.triangles
      .map((t) => {
        const loop = [...t.cycle, t.cycle[0]].map(itemHtml).join('<span class="sep">→</span>');
        const legs = t.legs.map((l) => `1 ${esc(itemName(l.from))} → ${num(l.rate)} ${esc(itemName(l.to))}`).join("<br>");
        const perHour = t.hour_gaps.map((g) => pct(g, 1)).join(", ");
        return `<tr><td class="l">${loop}</td><td class="pos">${pct(t.gap, 2)}</td>
          <td title="per-hour gaps: ${esc(perHour)}">${t.held}/${t.hours}</td>
          <td>${num(t.min_vol_h)}</td><td class="l muted">${legs}</td></tr>`;
      })
      .join("");
  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="5" class="l error">${esc(e.message)}</td></tr>`;
  }
};
let trTimer;
["#tr-hours", "#tr-minvol", "#tr-mingap", "#tr-maxgap"].forEach((s) =>
  $(s).addEventListener("input", () => {
    clearTimeout(trTimer);
    trTimer = setTimeout(loaders.triangles, 300);
  })
);

// ---------- pair detail -----------------------------------------------
let currentPair = null;
function openPair(a, b) {
  currentPair = { a, b };
  showTab("pair");
}
$("#pd-hours").addEventListener("input", () => loaders.pair());

loaders.pair = async () => {
  if (!currentPair) return;
  const q = new URLSearchParams({ ...currentPair, hours: $("#pd-hours").value });
  const j = await api(`/api/pair?${q}`);
  Object.assign(ITEMS, j.items);
  const hiN = itemName(j.hi), loN = itemName(j.lo);
  $("#pd-title").innerHTML = `${itemHtml(j.hi)}<span class="sep">/</span>${itemHtml(j.lo)}`;
  $("#pd-cap-price").textContent = `Price of 1 ${hiN}, in ${loN} (hourly)`;
  $("#pd-legend").innerHTML =
    `<span><span class="sw" style="background:var(--series-1)"></span>Average traded rate</span>` +
    `<span><span class="sw" style="background:var(--series-1-band)"></span>Low–high range in the hour</span>`;
  const btn = $("#pd-log");
  btn.disabled = false;
  btn.onclick = () => {
    const f = $("#fl-form");
    f.base.value = loN;
    f.target.value = hiN;
    showTab("flips");
    f.spent.focus();
  };
  drawPair(j.history, loN);
  $("#pd-table tbody").innerHTML = [...j.history]
    .reverse()
    .map(
      (h) => `<tr><td class="l">${hourLabel(h.hour)}</td><td>${num(h.avg)}</td><td>${num(h.lo)}</td><td>${num(h.hi)}</td>
        <td>${h.lo && h.hi ? pct(h.hi / h.lo - 1) : "–"}</td><td>${num(h.vol)}</td></tr>`
    )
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
  const svgP = $("#pd-price"), svgV = $("#pd-vol");
  const W = svgP.clientWidth || 900, HP = 280, HV = 120;
  const m = { l: 64, r: 16, t: 8, b: 22 };
  svgP.setAttribute("viewBox", `0 0 ${W} ${HP}`);
  svgV.setAttribute("viewBox", `0 0 ${W} ${HV}`);
  if (!hist.length) {
    svgP.innerHTML = svgV.innerHTML = `<text x="${W / 2}" y="40" text-anchor="middle">No data for this pair in the window.</text>`;
    return;
  }
  // Clip the band to a sane zone so one fat-finger trade doesn't flatten the chart.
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
      // Rounded top, square base.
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
    tip.innerHTML = `<b>${esc(hourLabel(best.hour))}</b><br>Average: ${num(best.avg)} ${esc(unit)}<br>Low–high: ${num(best.lo)} – ${num(best.hi)}<br>Volume: ${num(best.vol)} div`;
    tip.hidden = false;
    const rr = root.getBoundingClientRect();
    let left = ev.clientX - rr.left + 14;
    if (left + 200 > rr.width) left -= 228;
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

// ---------- flips -----------------------------------------------------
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
      tbody.innerHTML = `<tr><td colspan="9" class="l muted">No flips logged yet.</td></tr>`;
      return;
    }
    tbody.innerHTML = j.flips
      .map(
        (f) => `<tr>
        <td class="l">${new Date(f.created_at * 1000).toLocaleString()}</td>
        <td class="l">${itemHtml(f.base)}<span class="sep">→</span>${itemHtml(f.target)}</td>
        <td>${num(f.spent)}</td><td>${num(f.qty)}</td>
        <td>${f.received == null ? '<span class="muted">open</span>' : num(f.received)}</td>
        <td class="${cls(f.profit)}">${signed(f.profit)}${f.unrealised ? ' <span class="muted">(est.)</span>' : ""}</td>
        <td class="${cls(f.profit_div)}">${signed(f.profit_div)}</td>
        <td class="l muted">${esc(f.note)}</td>
        <td class="row-actions">${f.received == null ? `<button data-close="${f.id}">Close</button> ` : ""}<button data-del="${f.id}">Delete</button></td>
      </tr>`
      )
      .join("");
    tbody.querySelectorAll("[data-close]").forEach((b) =>
      b.addEventListener("click", async () => {
        const v = prompt("How much did you sell it back for (in the currency you paid with)?");
        if (v == null || v === "" || isNaN(+v)) return;
        await api(`/api/flips/${b.dataset.close}/close`, { method: "POST", body: JSON.stringify({ received: +v }) });
        loaders.flips();
      })
    );
    tbody.querySelectorAll("[data-del]").forEach((b) =>
      b.addEventListener("click", async () => {
        if (!confirm("Delete this flip?")) return;
        await api(`/api/flips/${b.dataset.del}`, { method: "DELETE" });
        loaders.flips();
      })
    );
  } catch (e) {
    $("#fl-error").textContent = e.message;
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
    err.textContent = "Pick both items from the suggestions list.";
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
loadStatus();
showTab("spreads");
