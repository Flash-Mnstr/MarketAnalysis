"use strict";
// The Inflation tab: how prices in div changed for everything worth more than 1 div.

{
  const I = TEXT.inflation;
  const EXALTED = HUB_IDS.find((id) => HUB_TOK[id] === "ex"), CHAOS = HUB_IDS.find((id) => HUB_TOK[id] === "c");
  const sort = { k: "change", dir: -1 };
  let data = null;
  let picked = null; // id of the item in the detail panel
  let shown = []; // rows in the order they're listed
  let request = 0; // only the newest answer is shown

  $("#in-ago").innerHTML = Object.entries(I.agoHours)
    .map(([h, label]) => `<option value="${h}"${h === "24" ? " selected" : ""}>${esc(label)}</option>`).join("");

  const change = (x) => `<span class="${cls(x)}">${signed(x, pct)}</span>`;

  function median(xs) {
    if (!xs.length) return null;
    const s = [...xs].sort((a, b) => a - b), mid = s.length >> 1;
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }

  // Hourly prices as a small line; every row covers the same hours, so they can be compared.
  function spark(row) {
    const pts = row.series.filter(([, , , solid]) => solid);
    if (pts.length < 2) return "";
    const W = 150, H = 26, pad = 3;
    const t0 = (data.before ?? data.now)[0], t1 = data.now[1] - 3600;
    const vals = pts.map(([, v]) => v).concat(row.before ?? []);
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const x = (t) => (pad + ((t - t0) / Math.max(1, t1 - t0)) * (W - 2 * pad)).toFixed(1);
    const y = (v) => (hi > lo ? pad + (1 - (v - lo) / (hi - lo)) * (H - 2 * pad) : H / 2).toFixed(1);
    const base = row.before ? `<line class="grid" x1="0" x2="${W}" y1="${y(row.before)}" y2="${y(row.before)}"/>` : "";
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" aria-hidden="true">${base}` +
      `<path class="line" d="M${pts.map(([t, v]) => `${x(t)},${y(v)}`).join("L")}"/></svg>`;
  }

  const rowHtml = (r) =>
    `<tr data-id="${esc(r.id)}" aria-selected="${r.id === picked}"${r.thin ? ` class="thin"` : ""}><td class="l">${itemHtml(r.id)}</td><td>${num(r.before)}</td><td>${num(r.now)}</td>` +
    `<td>${change(r.change)}</td><td class="l">${spark(r)}</td><td>${num(r.vol_h)}</td></tr>`;

  function sorted(rows) {
    const { k, dir } = sort;
    return [...rows].sort((a, b) => {
      const x = a[k], y = b[k];
      if (typeof x === "string") return dir * x.localeCompare(y);
      if (x == null || y == null) return (x == null) - (y == null); // unknown last, either way
      return dir * (x - y);
    });
  }

  function showCategories() {
    const sel = $("#in-cat"), chosen = sel.value;
    const has = new Set(data.rows.map((r) => r.cat));
    sel.innerHTML = [["", TEXT.spreads.allCategories], ...TEXT.spreads.categories.filter(([k]) => has.has(k) || k === chosen)]
      .map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("");
    sel.value = chosen;
  }

  const hubHtml = (h) => (h ? `${num(h.now)}<span class="tile-sub">${change(h.before ? h.now / h.before - 1 : null)}</span>` : "–");
  const periodText = ([from, to]) => I.period(hourLabel(from), timeLabel(to));

  function render() {
    if (!data) return;
    const cat = $("#in-cat").value;
    const rows = data.rows.filter((r) => !cat || r.cat === cat);
    const solid = rows.filter((r) => !r.thin), thin = rows.filter((r) => r.thin);
    const changes = solid.map((r) => r.change).filter((x) => x != null);

    $("#in-count").textContent = I.count(rows.length);
    $("#in-median").innerHTML = change(median(changes));
    $("#in-updown").innerHTML = changes.length
      ? `<span class="pos">${changes.filter((x) => x > 0).length}</span> / <span class="neg">${changes.filter((x) => x < 0).length}</span>`
      : "–";
    $("#in-ex").innerHTML = hubHtml(data.hubs[EXALTED]);
    $("#in-c").innerHTML = hubHtml(data.hubs[CHAOS]);
    $("#in-periods").textContent = data.now
      ? I.versus(periodText(data.now), data.before ? periodText(data.before) : I.noBefore)
      : TEXT.status.noData;

    document.querySelectorAll("#in-table th[data-k]").forEach((th) => {
      if (th.dataset.k === sort.k) th.setAttribute("aria-sort", sort.dir > 0 ? "ascending" : "descending");
      else th.removeAttribute("aria-sort");
    });
    shown = [...sorted(solid), ...sorted(thin)];
    if (!shown.some((r) => r.id === picked)) picked = shown[0]?.id ?? null;
    renderDetail();
    $("#in-table tbody").innerHTML =
      sorted(solid).map(rowHtml).join("") +
      (thin.length ? `<tr class="group-row"><td colspan="6">${esc(I.thin)}</td></tr>` + sorted(thin).map(rowHtml).join("") : "") ||
      `<tr><td colspan="6" class="l muted">${esc(I.none)}</td></tr>`;
  }

  // ---- detail panel ----
  function renderDetail() {
    const r = shown.find((x) => x.id === picked);
    $("#in-pick").hidden = !!r;
    $("#in-detail").hidden = !r;
    $("#in-tip").hidden = true;
    if (!r) return;
    const cat = TEXT.spreads.categories.find(([k]) => k === r.cat)?.[1];
    $("#in-title").innerHTML = itemHtml(r.id);
    $("#in-price").textContent = `${num(r.now)} div`;
    $("#in-change").innerHTML = r.change == null ? "" : `<b class="trend ${cls(r.change)}">${signed(r.change, pct)}</b>`;
    $("#in-sub").innerHTML =
      `<span>${esc(r.change == null ? I.noChange : I.fromTo(num(r.before), num(r.now)))}</span>` +
      (cat ? `<span>· ${esc(cat)}</span>` : "") + (r.thin ? `<span class="warn">${esc(I.thin)}</span>` : "");
    $("#in-legend").innerHTML =
      `<span><i class="sw now"></i>${esc(I.legendPrice)}</span>` +
      (r.before ? `<span><i class="sw dash before"></i>${esc(I.legendBefore)}</span>` : "") +
      `<span><i class="sw period"></i>${esc(I.legendPeriods)}</span>` +
      (r.series.some((p) => !p[3]) ? `<span><i class="sw few"></i>${esc(I.legendFew)}</span>` : "");

    const prices = r.series.filter((p) => p[3]).map((p) => p[1]);
    // The price change as seen from another currency: div's own change against it is in there too.
    const inHub = (id) => {
      const h = data.hubs[id];
      return r.change != null && h?.before ? ((1 + r.change) * h.now) / h.before - 1 : null;
    };
    const facts = {
      low: prices.length ? `${num(Math.min(...prices))} div` : "–",
      high: prices.length ? `${num(Math.max(...prices))} div` : "–",
      vol: `${num(r.vol_h)} div`,
      ex: change(inHub(EXALTED)),
      c: change(inHub(CHAOS)),
      hours: num(r.series.length),
    };
    $("#in-facts").innerHTML = Object.entries(facts)
      .map(([k, v]) => `<div title="${esc(I.factTips[k] ?? "")}"><dt>${esc(I.facts[k])}</dt><dd>${v}</dd></div>`).join("");
    $("#in-data tbody").innerHTML = [...r.series].reverse()
      .map(([t, v, vol, solid]) =>
        `<tr${solid ? "" : ` class="thin" title="${esc(I.legendFew)}"`}><td class="l">${esc(hourLabel(t))}</td><td>${num(v)}</td>` +
        `<td>${change(r.before ? v / r.before - 1 : null)}</td><td>${num(vol)}</td></tr>`).join("");
    drawDetail(r);
  }

  function drawDetail(r) {
    const svgP = $("#in-chart"), svgV = $("#in-vol"), tip = $("#in-tip");
    const W = svgP.clientWidth || 460, HP = 240, HV = 80, m = { l: 52, r: 10, t: 10, b: 20 };
    svgP.setAttribute("viewBox", `0 0 ${W} ${HP}`);
    svgV.setAttribute("viewBox", `0 0 ${W} ${HV}`);
    svgP.setAttribute("aria-label", I.ariaPrice);
    svgV.setAttribute("aria-label", I.ariaVol);
    const pts = r.series.map(([t, v, vol, solid]) => ({ t, v, vol, solid }));
    const solid = pts.filter((p) => p.solid);
    svgP.onmousemove = svgV.onmousemove = svgP.onmouseleave = svgV.onmouseleave = null;
    if (!pts.length) {
      svgP.innerHTML = svgV.innerHTML = "";
      return;
    }
    // Scaled to the trusted prices: one odd sale would flatten the rest, so those sit on the edge instead.
    const vals = (solid.length ? solid : pts).map((p) => p.v).concat(r.before ?? [], r.now);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const room = (hi - lo) * 0.08 || hi * 0.05;
    lo = Math.max(0, lo - room);
    hi += room;
    const t0 = (data.before ?? data.now)[0], t1 = data.now[1] - 3600;
    const right = W - m.r, slot = (right - m.l) / ((t1 - t0) / 3600 + 1);
    const x = (t) => m.l + ((t - t0) / 3600 + 0.5) * slot; // the middle of that hour
    const y = (v) => m.t + (1 - (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (HP - m.t - m.b);

    const grid = (ticks, yy) => ticks.map((v) =>
      `<line class="grid" x1="${m.l}" x2="${right}" y1="${yy(v)}" y2="${yy(v)}"/><text x="${m.l - 6}" y="${yy(v) + 4}" text-anchor="end">${num(v)}</text>`).join("");
    const hours = Math.round((t1 - t0) / 3600), n = Math.max(1, Math.min(4, Math.floor(hours / 4)));
    const times = Array.from({ length: n }, (_, i) => t0 + Math.round(((i + 0.5) * hours) / n) * 3600)
      .map((t) => `<text x="${x(t)}" y="${HP - 5}" text-anchor="middle">${esc(hourLabel(t))}</text>`).join("");
    const shade = [data.before, data.now].filter(Boolean)
      .map(([from, to]) => `<rect class="period" x="${x(from) - slot / 2}" width="${((to - from) / 3600) * slot}" y="${m.t}" height="${HP - m.t - m.b}"/>`).join("");
    const base = r.before ? `<line class="before" x1="${m.l}" x2="${right}" y1="${y(r.before)}" y2="${y(r.before)}"/>` : "";
    // A longer stretch without prices is left open, not bridged as if they were known.
    const line = solid.map((p, i) => `${i && p.t - solid[i - 1].t <= 3 * 3600 ? "L" : "M"}${x(p.t)},${y(p.v)}`).join("");
    const radius = slot >= 9 ? 3 : 2;
    const near = (p, q) => q && Math.abs(p.t - q.t) <= 3 * 3600;
    const alone = new Set(solid.filter((p, i) => !near(p, solid[i - 1]) && !near(p, solid[i + 1]))); // no line reaches these
    const dots = pts.filter((p) => !p.solid || slot >= 5 || alone.has(p))
      .map((p) => `<circle class="pt${p.solid ? "" : " few"}" r="${radius}" cx="${x(p.t)}" cy="${y(p.v)}"/>`).join("");
    svgP.innerHTML = shade + grid(niceTicks(lo, hi, 4), y) + times + base + `<path class="line" d="${line}"/>` + dots + `<g class="hover"></g>`;

    const vMax = Math.max(...pts.map((p) => p.vol)) || 1;
    const yv = (v) => m.t + (1 - v / vMax) * (HV - 2 * m.t);
    const bw = Math.max(1, slot - 2);
    svgV.innerHTML = grid(niceTicks(0, vMax, 2), yv) +
      pts.map((p) => `<rect class="bar" x="${x(p.t) - bw / 2}" width="${bw}" y="${yv(p.vol)}" height="${yv(0) - yv(p.vol)}"/>`).join("") +
      `<g class="hover"></g>`;

    const move = (ev) => {
      const box = svgP.getBoundingClientRect(), root = svgP.parentElement.getBoundingClientRect();
      const sx = ((ev.clientX - box.left) / box.width) * W;
      const p = pts.reduce((a, b) => (Math.abs(x(b.t) - sx) < Math.abs(x(a.t) - sx) ? b : a));
      const cross = (h) => `<line class="cross" x1="${x(p.t)}" x2="${x(p.t)}" y1="${m.t}" y2="${h}"/>`;
      $(".hover", svgP).innerHTML = cross(HP - m.b) + `<circle class="dot" r="4.5" cx="${x(p.t)}" cy="${y(p.v)}"/>`;
      $(".hover", svgV).innerHTML = cross(HV - m.t);
      tip.innerHTML = `<b>${esc(hourLabel(p.t))}</b><br>${esc(I.tipPrice)}: ${num(p.v)} div` +
        (r.before ? `<br>${esc(I.tipChange)}: ${change(p.v / r.before - 1)}` : "") +
        `<br>${esc(I.tipVol)}: ${num(p.vol)} div` + (p.solid ? "" : `<br><span class="muted">${esc(I.legendFew)}</span>`);
      tip.hidden = false;
      const left = ev.clientX - root.left + 14;
      tip.style.left = `${left + 230 > root.width ? Math.max(0, left - 254) : left}px`;
      tip.style.top = `${ev.clientY - root.top + 10}px`;
    };
    const leave = () => {
      tip.hidden = true;
      $(".hover", svgP).innerHTML = $(".hover", svgV).innerHTML = "";
    };
    for (const svg of [svgP, svgV]) {
      svg.onmousemove = move;
      svg.onmouseleave = leave;
    }
  }

  function pick(id) {
    picked = id;
    document.querySelectorAll("#in-table tr[data-id]").forEach((tr) => tr.setAttribute("aria-selected", tr.dataset.id === id));
    renderDetail();
  }

  loaders.inflation = async () => {
    const mine = ++request;
    try {
      const j = await api(`/api/inflation?ago=${$("#in-ago").value}`);
      if (mine !== request) return;
      Object.assign(ITEMS, j.items);
      data = { ...j, rows: j.rows.map((r) => ({ ...r, name: itemName(r.id), cat: ITEMS[r.id]?.cat })) };
      showCategories();
      render();
    } catch (e) {
      if (mine !== request) return;
      data = null; // no old numbers under a new choice
      shown = [];
      renderDetail();
      $("#in-count").textContent = "";
      for (const id of ["median", "updown", "ex", "c", "periods"]) $(`#in-${id}`).textContent = "–";
      $("#in-table tbody").innerHTML = `<tr><td colspan="6" class="l error">${esc(TEXT.status.error(e.message))}</td></tr>`;
    }
  };

  $("#in-ago").addEventListener("change", () => loaders.inflation());
  $("#in-cat").addEventListener("change", render);
  $("#in-table tbody").addEventListener("click", (ev) => {
    const tr = ev.target.closest("tr[data-id]");
    if (tr) pick(tr.dataset.id);
  });
  // J/K or arrows step through the items, as in Opportunities.
  document.addEventListener("keydown", (ev) => {
    if (activeTab !== "inflation" || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName)) return;
    const step = { j: 1, ArrowDown: 1, k: -1, ArrowUp: -1 }[ev.key.length === 1 ? ev.key.toLowerCase() : ev.key];
    if (!step || !shown.length) return;
    ev.preventDefault();
    const i = shown.findIndex((r) => r.id === picked) + step;
    pick(shown[Math.max(0, Math.min(shown.length - 1, i))].id);
    $('#in-table tr[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  });
  let resizing;
  window.addEventListener("resize", () => {
    clearTimeout(resizing);
    resizing = setTimeout(() => {
      const r = shown.find((x) => x.id === picked);
      if (activeTab === "inflation" && r) drawDetail(r);
    }, 200);
  });
  $("#in-table thead").addEventListener("click", (ev) => {
    const k = ev.target.closest("th[data-k]")?.dataset.k;
    if (!k) return;
    if (sort.k === k) sort.dir = -sort.dir;
    else Object.assign(sort, { k, dir: k === "name" ? 1 : -1 });
    render();
  });
  if (activeTab === "inflation") loaders.inflation(); // opened directly, before this file was loaded
}
