"use strict";
// Stash value tab: a screenshot of the currency stash tab is read by the dashboard server
// (marketanalysis/stash.py: slot layout + stored digit pictures, no OCR) and valued at the newest hour's
// prices. The amounts read are kept in this browser (localStorage) and re-priced whenever prices change.
// Loaded after app.js and uses its globals: TEXT, $, esc, api, num, ITEMS, itemHtml, findItem,
// loadItemList, NAME_TO_ID, loaders, activeTab, agoText, hourLabel, timeLabel.

(() => {
  const S = TEXT.stash;
  const READING = "stash.reading"; // {slots: [{id, name, item, qty, check}], at}
  const PICKS = "stash.picks"; // unidentified slot id -> item id, chosen by the user
  const get = (k, d) => {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? d;
    } catch {
      return d;
    }
  };
  const put = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      /* private mode: the reading just isn't remembered */
    }
  };

  let reading = get(READING, null);
  let picks = get(PICKS, {});
  let prices = null; // /api/stash/prices
  let pricesHour;

  const byName = (name) => (name ? NAME_TO_ID[name.toLowerCase()] : undefined);
  const itemOf = (sl) => sl.item || byName(sl.name) || picks[sl.id] || null;
  const divOf = (id) => (id && prices?.items[id]?.div) || null;
  const chaosDiv = () => divOf(prices?.chaos);

  async function loadPrices() {
    if (!Object.keys(NAME_TO_ID).length) await loadItemList().catch(() => {});
    const p = await api("/api/stash/prices");
    Object.assign(ITEMS, p.items);
    prices = p;
    pricesHour = p.hour;
    render();
  }

  // ---------- before the first screenshot ----------
  // A drawn stand-in for the tab, not a real stash: rows of slots with a stack number in each corner.
  function exampleSvg() {
    const amounts = [214, 38, 6, 512, 90, 17, 1240, 5, 73, 26, 3, 148, 41, 9, 660, 12, 84, 2];
    const colours = ["--div", "--chaos", "--ex", "--gain", "--gold", "--loss"];
    const slots = amounts.map((n, i) => {
      const x = 14 + (i % 6) * 48, y = 14 + Math.floor(i / 6) * 48;
      return `<rect class="slot" x="${x}" y="${y}" width="42" height="42" rx="2"/>` +
        `<circle cx="${x + 23}" cy="${y + 25}" r="10" style="fill:var(${colours[(i * 5 + Math.floor(i / 6)) % 6]})"/>` +
        `<text x="${x + 4}" y="${y + 13}">${n}</text>`;
    });
    return `<svg viewBox="0 0 310 166" role="img" aria-label="${esc(S.exampleCaption)}"><rect class="tab-bg" x="1" y="1" width="308" height="164" rx="5"/>${slots.join("")}</svg>`;
  }
  $("#st-empty").innerHTML = `<div><h3>${esc(S.emptyTitle)}</h3><ol>${S.steps.map((t) => `<li>${t}</li>`).join("")}</ol></div>` +
    `<figure>${exampleSvg()}<figcaption>${esc(S.exampleCaption)}</figcaption></figure>`;

  // ---------- table ----------
  function rowHtml(sl) {
    const id = itemOf(sl);
    const item = sl.name
      ? (id ? itemHtml(id) : esc(sl.name))
      : `<input type="text" class="st-pick" list="item-list" data-slot="${esc(sl.id)}" placeholder="${esc(S.pickItem)}"
           title="${esc(S.pickTip)}" value="${esc(id ? ITEMS[id]?.name ?? "" : "")}" aria-label="${esc(S.unknownSlot(sl.id))}">`;
    const qty = sl.qty ?? "";
    const check = sl.check ? ` class="q check" title="${esc(S.checkTip)}"` : ` class="q"`;
    return `<tr data-slot="${esc(sl.id)}">
      <td class="l">${item}</td>
      <td><input type="number" min="0" step="1" value="${esc(qty)}" data-slot="${esc(sl.id)}"${check} aria-label="amount"></td>
      <td class="st-price"></td><td class="st-val"></td><td class="st-div"></td><td class="st-share"></td></tr>`;
  }

  function render() {
    const table = $("#st-table"), empty = $("#st-empty");
    if (!reading) {
      table.hidden = true;
      empty.hidden = false;
      return totals();
    }
    empty.hidden = true;
    table.hidden = false;
    // Filled slots first, most valuable first; then the known slots read as empty, to fill in by hand.
    const worth = (sl) => (sl.qty || 0) * (divOf(itemOf(sl)) || 0);
    const filled = reading.slots.filter((sl) => sl.qty != null).sort((a, b) => worth(b) - worth(a));
    const blank = reading.slots.filter((sl) => sl.qty == null && sl.name);
    $("tbody", table).innerHTML =
      filled.map(rowHtml).join("") +
      (blank.length ? `<tr class="group-row"><td colspan="6">${esc(S.emptyGroup)}</td></tr>` + blank.map(rowHtml).join("") : "");
    reprice();
  }

  // Values per row and the totals, without rebuilding the table (so typing in it isn't interrupted).
  function reprice() {
    const cd = chaosDiv();
    const total = reading.slots.reduce((sum, sl) => sum + (sl.qty || 0) * (divOf(itemOf(sl)) || 0), 0);
    for (const tr of document.querySelectorAll("#st-table tbody tr[data-slot]")) {
      const sl = reading.slots.find((s) => s.id === tr.dataset.slot);
      const id = itemOf(sl), d = divOf(id);
      const basis = id && prices?.basis[id];
      const day = basis === "24h" ? ` <span class="muted small" title="${esc(S.dayPriceTip)}">${esc(S.dayPrice)}</span>` : "";
      $(".st-price", tr).innerHTML = d && cd ? num(d / cd) + day : `<span class="muted">${id ? esc(S.noPrice) : ""}</span>`;
      const v = sl.qty && d ? sl.qty * d : null;
      $(".st-val", tr).textContent = v != null && cd ? num(v / cd) : "";
      $(".st-div", tr).textContent = v != null ? num(v) : "";
      const share = v && total ? v / total : null;
      $(".st-share", tr).innerHTML = share == null ? "" :
        `<span class="score"><span class="meter" aria-hidden="true"><b style="width:${Math.max(1, share * 100).toFixed(1)}%"></b></span>${share < 0.001 ? "<0.1%" : pct(share)}</span>`;
    }
    totals();
  }

  function totals() {
    let div = 0, check = 0;
    for (const sl of reading?.slots ?? []) {
      const d = divOf(itemOf(sl));
      if (sl.qty && d) div += sl.qty * d;
      if (sl.check) check++;
    }
    const cd = chaosDiv();
    $("#st-chaos").textContent = reading && cd ? S.chaosUnit(num(div / cd)) : "–";
    $("#st-div").textContent = reading && prices ? S.divUnit(num(div)) : "–";
    $("#st-check").textContent = reading ? String(check) : "–";
    $("#st-check").className = check ? "warn" : "";
    const age = pricesHour ? Date.now() / 1000 - pricesHour - 3600 : 0;
    $("#st-hour").className = isOld(age) ? "warn" : "";
    $("#st-hour").textContent = pricesHour
      ? S.hourOf(hourLabel(pricesHour), timeLabel(pricesHour + 3600), agoText(age))
      : S.noPrices;
  }

  $("#st-table").addEventListener("input", (ev) => {
    const el = ev.target;
    if (!reading || !el.matches("input[type=number]")) return;
    const sl = reading.slots.find((s) => s.id === el.dataset.slot);
    const v = el.value.trim() === "" ? null : Math.max(0, Math.floor(+el.value));
    sl.qty = Number.isFinite(v) ? v : null;
    sl.check = false; // the user looked at it
    el.classList.remove("check");
    el.removeAttribute("title");
    put(READING, reading);
    reprice();
  });
  $("#st-table").addEventListener("change", (ev) => {
    const el = ev.target;
    if (!el.matches("input.st-pick")) return;
    const r = el.value.trim() ? findItem(el.value) : { id: null };
    if (r.error) {
      el.setCustomValidity(r.error);
      el.reportValidity();
      return;
    }
    el.setCustomValidity("");
    if (r.id) {
      picks[el.dataset.slot] = r.id;
      el.value = ITEMS[r.id]?.name ?? el.value;
    } else delete picks[el.dataset.slot];
    put(PICKS, picks);
    reprice();
  });

  // ---------- screenshot ----------
  const zone = $("#st-drop"), input = $("input", zone), msg = $("#st-msg");
  let busy = false;
  function say(text, kind = "") {
    msg.className = `shot-msg small ${kind}`;
    msg.textContent = text;
  }
  async function handle(file) {
    if (!file || busy) return;
    if (file.type !== "image/png") return say(S.notPng, "error");
    busy = true;
    say(S.reading);
    try {
      const r = await fetch("/api/stash", { method: "POST", headers: { "Content-Type": "image/png" }, body: file });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || S.failed);
      reading = { slots: j.slots.map(({ id, name, item, qty, check }) => ({ id, name, item, qty, check })), at: Date.now() };
      put(READING, reading);
      const n = reading.slots.filter((s) => s.qty != null).length;
      say(S.read(n, reading.slots.filter((s) => s.check).length), "warn");
      if (!prices) await loadPrices();
      else render();
    } catch (e) {
      say(e?.message || S.failed, "error");
    } finally {
      busy = false;
      input.value = "";
    }
  }
  $("button", zone).onclick = () => input.click();
  input.onchange = () => handle(input.files[0]);
  zone.addEventListener("dragover", (ev) => {
    ev.preventDefault();
    zone.classList.add("over");
  });
  zone.addEventListener("dragleave", () => zone.classList.remove("over"));
  zone.addEventListener("drop", (ev) => {
    ev.preventDefault();
    zone.classList.remove("over");
    handle(ev.dataTransfer.files[0]);
  });
  // Paste works anywhere on the tab, not only with the drop zone focused.
  document.addEventListener("paste", (ev) => {
    if ($("#tab-stash").hidden) return;
    const f = [...(ev.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/"));
    if (f) {
      ev.preventDefault();
      handle(f);
    }
  });

  // Prices are fetched when the tab opens, and again when a new hour has come in.
  loaders.stash = () => {
    if (!prices) return loadPrices().catch((e) => say(e.message, "error"));
    render();
    api("/api/status")
      .then((st) => st.last_hour !== pricesHour && loadPrices())
      .catch(() => {});
  };
  // app.js opens the tab named in the address before this script has loaded.
  if (activeTab === "stash") loaders.stash();
})();
