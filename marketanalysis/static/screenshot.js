"use strict";
// Reads amounts from PoE2 exchange-order screenshots, entirely in the browser.
// Tesseract.js is vendored under /vendor/tesseract/ and loaded only when a screenshot is picked;
// nothing is sent anywhere. Items are shown as icons only, so only the numbers are read.
// Loaded after app.js and uses its globals: TEXT, $, esc.
//
// An order card (cropped screenshot, one or more cards in any arrangement):
//   Buying                            Selling
//   [icon 10]  [ 10   ⇄   35 ]  [icon 0]    <- olive bar with the amounts; icons carry count badges
//             ⇄ 1 : 3.50 | ⇄ 1 : 3.50       <- ratio row, small grey text
//                ORDER COMPLETED            <- state, centred under the bar
//
// How it reads: find each olive bar by colour and read fixed parts of the card around it as separate
// small crops. The badges sit outside the bar, so they never get mixed in. Only completed orders have
// been seen so far; if another state colours the bar differently, no bar is found and the user is told
// that no orders were found.

const SHOT = (() => {
  const VENDOR = new URL("/vendor/tesseract/", location.href).href;
  const DIGITS = "0123456789,.";
  const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz ";
  let workerP = null;
  let onProgress = null;

  function loadScript(src) {
    return new Promise((ok, fail) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = ok;
      s.onerror = () => fail(new Error(TEXT.shot.loadFailed));
      document.head.append(s);
    });
  }

  // One worker for the page, created on first use. Every path points at the vendored files so the
  // library never falls back to its default CDN. The core path names the SIMD build directly:
  // given a folder, Tesseract.js would pick a "relaxed SIMD" build that isn't vendored.
  function getWorker() {
    if (!workerP) {
      workerP = (async () => {
        if (!window.Tesseract) await loadScript(VENDOR + "tesseract.min.js");
        return Tesseract.createWorker("eng", 1, {
          workerPath: VENDOR + "worker.min.js",
          corePath: VENDOR + "tesseract-core-simd-lstm.wasm.js",
          langPath: VENDOR.replace(/\/$/, ""),
          gzip: true,
          logger: (m) => onProgress?.(m),
        });
      })();
      workerP.catch(() => { workerP = null; });
    }
    return workerP;
  }

  async function ocr(w, canvas, psm, whitelist) {
    await w.setParameters({ tessedit_pageseg_mode: psm, tessedit_char_whitelist: whitelist });
    const { data } = await w.recognize(canvas);
    return data;
  }

  // ---------- image helpers ----------

  async function toCanvas(file) {
    const bmp = await createImageBitmap(file);
    const c = document.createElement("canvas");
    c.width = bmp.width;
    c.height = bmp.height;
    c.getContext("2d", { willReadFrequently: true }).drawImage(bmp, 0, 0);
    bmp.close?.();
    return c;
  }

  // Light, unsaturated text (white amounts, grey ratio, pale state) becomes black on white; coloured
  // parts (headings, icons, the ⇄ arrows, the bar itself) drop out. For the big white amounts a fixed
  // cut-off works best. For the small grey ratio and state text (`adaptive`) it is picked per crop
  // (Otsu's method), so text that scaling has blurred towards the background survives.
  function inkOnly(c, adaptive) {
    const g = c.getContext("2d", { willReadFrequently: true });
    const img = g.getImageData(0, 0, c.width, c.height);
    const d = img.data;
    const n = d.length / 4;
    const light = new Uint8Array(n), grey = new Uint8Array(n), hist = new Uint32Array(256);
    for (let i = 0, p = 0; p < n; i += 4, p++) {
      const r = d[i], gr = d[i + 1], b = d[i + 2];
      light[p] = (r * 299 + gr * 587 + b * 114) / 1000;
      grey[p] = Math.max(r, gr, b) - Math.min(r, gr, b) < (adaptive ? 80 : 70) ? 1 : 0;
      hist[light[p]]++;
    }
    if (!adaptive) return paint(g, img, light, grey, 150);
    let sum = 0;
    for (let t = 0; t < 256; t++) sum += t * hist[t];
    let wB = 0, sumB = 0, best = 0, cut = 150;
    for (let t = 0; t < 256; t++) {
      wB += hist[t];
      if (!wB || wB === n) continue;
      sumB += t * hist[t];
      const mB = sumB / wB, mF = (sum - sumB) / (n - wB);
      const between = wB * (n - wB) * (mB - mF) ** 2;
      if (between > best) { best = between; cut = t; }
    }
    return paint(g, img, light, grey, Math.min(Math.max(cut, 110), 170));
  }

  function paint(g, img, light, grey, cut) {
    const d = img.data;
    for (let i = 0, p = 0; p < light.length; i += 4, p++) {
      d[i] = d[i + 1] = d[i + 2] = light[p] > cut && grey[p] ? 0 : 255;
      d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return g.canvas;
  }

  // Cut a region out of the screenshot, scale it so it is `targetH` pixels tall, keep only the ink
  // and add a white margin (Tesseract reads better with one).
  function crop(src, x, y, w, h, targetH, adaptive = false) {
    x = Math.max(0, Math.round(x));
    y = Math.max(0, Math.round(y));
    w = Math.max(1, Math.min(src.width - x, Math.round(w)));
    h = Math.max(1, Math.min(src.height - y, Math.round(h)));
    const s = Math.max(1, Math.min(8, targetH / h));
    const c = document.createElement("canvas");
    c.width = Math.round(w * s);
    c.height = Math.round(h * s);
    const g = c.getContext("2d", { willReadFrequently: true });
    g.imageSmoothingQuality = "high";
    g.drawImage(src, x, y, w, h, 0, 0, c.width, c.height);
    inkOnly(c, adaptive);
    const pad = Math.round(targetH * 0.25);
    const out = document.createElement("canvas");
    out.width = c.width + pad * 2;
    out.height = c.height + pad * 2;
    const o = out.getContext("2d");
    o.fillStyle = "#fff";
    o.fillRect(0, 0, out.width, out.height);
    o.drawImage(c, pad, pad);
    return out;
  }

  // The amounts bar: olive, red ≈ green, blue clearly lower, mid brightness.
  const olive = (r, g, b) => Math.abs(r - g) <= 6 && r - b >= 18 && r - b <= 50 && r >= 75 && r <= 140;

  // Find wide olive rectangles. Work on a grid of small cells so the digits inside the bar don't
  // split it, then trim each blob to the rows and columns that are mostly olive.
  function findBars(src) {
    const W = src.width, H = src.height;
    const d = src.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, W, H).data;
    const C = Math.max(2, Math.round(Math.max(W, H) / 500));
    const gw = Math.ceil(W / C), gh = Math.ceil(H / C);
    const count = new Uint32Array(gw * gh);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        if (olive(d[i], d[i + 1], d[i + 2])) count[((y / C) | 0) * gw + ((x / C) | 0)]++;
      }
    const on = new Uint8Array(gw * gh);
    for (let i = 0; i < on.length; i++) on[i] = count[i] >= C * C * 0.4 ? 1 : 0;
    const seen = new Uint8Array(gw * gh);
    const bars = [];
    for (let start = 0; start < on.length; start++) {
      if (!on[start] || seen[start]) continue;
      let x0 = gw, x1 = -1, y0 = gh, y1 = -1;
      const stack = [start];
      seen[start] = 1;
      while (stack.length) {
        const i = stack.pop(), cx = i % gw, cy = (i / gw) | 0;
        x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y0 = Math.min(y0, cy); y1 = Math.max(y1, cy);
        for (const j of [cx > 0 ? i - 1 : -1, cx < gw - 1 ? i + 1 : -1, i - gw, i + gw])
          if (j >= 0 && j < on.length && on[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
      }
      const run = (from, to, full) => {
        let best = null, cur = null;
        for (let k = from; k <= to; k++) {
          if (full(k)) { cur = cur ? [cur[0], k] : [k, k]; if (!best || cur[1] - cur[0] > best[1] - best[0]) best = cur; }
          else cur = null;
        }
        return best;
      };
      const fill = (a0, a1, f) => { let n = 0; for (let k = a0; k <= a1; k++) n += f(k); return n / (a1 - a0 + 1); };
      const ys = run(y0, y1, (y) => fill(x0, x1, (x) => on[y * gw + x]) >= 0.5);
      if (!ys) continue;
      const xs = run(x0, x1, (x) => fill(ys[0], ys[1], (y) => on[y * gw + x]) >= 0.5);
      if (!xs) continue;
      const bar = { x: xs[0] * C, y: ys[0] * C, w: (xs[1] - xs[0] + 1) * C, h: (ys[1] - ys[0] + 1) * C };
      if (bar.h >= 8 && bar.w >= 60 && bar.w >= bar.h * 4) bars.push(bar);
    }
    return bars;
  }

  // ---------- reading ----------

  // "1,500" and "1.500" are thousands; "3.50" or "3,5" are decimals.
  function toNumber(s) {
    s = String(s).replace(/[^\d.,]/g, "");
    if (!/\d/.test(s)) return NaN;
    if (/^\d{1,3}([.,]\d{3})+$/.test(s)) return Number(s.replace(/[.,]/g, ""));
    return Number(s.replace(",", "."));
  }

  // The ratio row reads "1 : 3.50", but small grey text comes back as "113.50" (colon read as 1),
  // "1:350" (point lost) and so on. The ratio only serves to confirm the amounts, so try every
  // reading that the digits allow and keep one that matches spent ÷ bought.
  function ratioTries(text) {
    const t = (text || "").replace(/[^\d.,:]/g, "");
    const after = t.includes(":") ? t.slice(t.lastIndexOf(":") + 1) : t;
    const tries = [];
    for (const s of new Set([after, t])) {
      for (let i = 0; i < s.length; i++) {
        const tail = s.slice(i);
        if (!/^\d/.test(tail)) continue;
        const v = toNumber(tail);
        if (!(v > 0)) continue;
        tries.push(v);
        if (!/[.,]/.test(tail)) tries.push(v / 10, v / 100);
      }
    }
    return tries;
  }

  const COMPLETED = /c\s*o\s*[mn]\s*p|p\s*l\s*e\s*t\s*e\s*d|o\s*m\s*p\s*l/i;

  function makeOrder(boughtText, spentText, ratioText, stateText, x, y) {
    const bought = toNumber(boughtText), spent = toNumber(spentText);
    const valid = Number.isInteger(bought) && Number.isInteger(spent) && bought > 0 && spent > 0;
    const close = (v, r) => Math.abs(v - r) <= Math.max(0.006, r * 0.01);
    const hit = valid ? ratioTries(ratioText).find((r) => close(spent / bought, r) || close(bought / spent, r)) : undefined;
    return {
      bought, spent, ratio: hit ?? null,
      completed: COMPLETED.test(stateText || ""), valid, checked: hit !== undefined, x, y,
    };
  }

  // Fixed parts of the card, relative to the bar (measured on the sample screenshot).
  async function readBars(w, src, bars) {
    const out = [];
    for (const [i, b] of bars.entries()) {
      onProgress?.({ status: "orders", progress: i / bars.length });
      // Amounts: the middle of each half of the bar, clear of its bright edges and the ⇄ in the middle.
      const left = await ocr(w, crop(src, b.x + b.w * 0.04, b.y + b.h * 0.12, b.w * 0.38, b.h * 0.76, 80), "7", DIGITS);
      const right = await ocr(w, crop(src, b.x + b.w * 0.58, b.y + b.h * 0.12, b.w * 0.38, b.h * 0.76, 80), "7", DIGITS);
      // Ratio: left cell under the bar, starting after its ⇄ icon and the frame line.
      const ratio = await ocr(w, crop(src, b.x + b.w * 0.13, b.y + b.h * 1.15, b.w * 0.34, b.h * 0.8, 60, true), "7", DIGITS + ":");
      const state = await ocr(w, crop(src, b.x - b.w * 0.1, b.y + b.h * 2.05, b.w * 1.2, b.h * 1.05, 60, true), "7", LETTERS);
      out.push(makeOrder(left.text.trim(), right.text.trim(), ratio.text, state.text, b.x, b.y));
    }
    return out;
  }

  async function read(file, progress) {
    onProgress = progress;
    try {
      const [w, src] = await Promise.all([getWorker(), toCanvas(file)]);
      const orders = await readBars(w, src, findBars(src));
      return orders.sort((a, b) => a.y - b.y || a.x - b.x);
    } finally {
      onProgress = null;
    }
  }

  const supported = typeof WebAssembly === "object" && typeof createImageBitmap === "function" && typeof Worker === "function";

  // ---------- UI ----------

  // Drop zone + button + result list. onPick(order) fills the form; nothing is ever saved here.
  function attach(host, onPick) {
    if (!supported || !host) return;
    host.innerHTML = `
      <div class="shot-drop" tabindex="0">
        <span>${esc(TEXT.shot.drop)}</span>
        <button type="button" class="ghost">${esc(TEXT.shot.choose)}</button>
        <input type="file" accept="image/png,image/jpeg,image/webp" hidden>
      </div>
      <div class="shot-msg small" role="status"></div>
      <ul class="shot-list"></ul>`;
    const zone = $(".shot-drop", host), input = $("input", host), msg = $(".shot-msg", host), list = $(".shot-list", host);
    let busy = false;

    function say(text, kind = "") {
      msg.className = `shot-msg small ${kind}`;
      msg.textContent = text;
    }

    async function handle(file) {
      if (!file || busy) return;
      if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return say(TEXT.shot.notImage, "error");
      busy = true;
      list.innerHTML = "";
      say(TEXT.shot.loading);
      try {
        const orders = await read(file, (m) => {
          if (m.status === "orders") say(TEXT.shot.reading(Math.round(m.progress * 100)));
        });
        if (!orders.length) return say(TEXT.shot.none, "error");
        say(orders.length === 1 ? TEXT.shot.foundOne : TEXT.shot.found(orders.length));
        list.innerHTML = orders.map((o, i) => `
          <li><button type="button" data-i="${i}" ${o.valid ? "" : "disabled"}>
            <span class="mono">${esc(o.valid ? TEXT.shot.order(o) : TEXT.shot.unreadable)}</span>
            <span class="${o.checked ? "muted" : "warn"}">${esc(o.checked ? (o.completed ? TEXT.shot.completed : "") : TEXT.shot.unchecked)}</span>
          </button></li>`).join("");
        list.onclick = (ev) => {
          const b = ev.target.closest("button[data-i]");
          if (!b) return;
          for (const x of list.querySelectorAll("button")) x.classList.toggle("picked", x === b);
          onPick(orders[Number(b.dataset.i)]);
        };
        if (orders.length === 1 && orders[0].valid) list.querySelector("button").click();
      } catch (e) {
        say(e?.message || TEXT.shot.failed, "error");
      } finally {
        busy = false;
        input.value = "";
      }
    }

    $("button", zone).onclick = () => input.click();
    input.onchange = () => handle(input.files[0]);
    zone.addEventListener("dragover", (ev) => { ev.preventDefault(); zone.classList.add("over"); });
    zone.addEventListener("dragleave", () => zone.classList.remove("over"));
    zone.addEventListener("drop", (ev) => {
      ev.preventDefault();
      zone.classList.remove("over");
      handle(ev.dataTransfer.files[0]);
    });
    zone.addEventListener("paste", (ev) => {
      const f = [...ev.clipboardData.files].find((x) => x.type.startsWith("image/"));
      if (f) { ev.preventDefault(); handle(f); }
    });
  }

  // Fill inputs and mark them so the user sees what came from the screenshot.
  function fill(form, values) {
    for (const [name, v] of Object.entries(values)) {
      const el = form.elements[name];
      if (!el) continue;
      el.value = v;
      el.classList.add("from-shot");
      el.addEventListener("input", () => el.classList.remove("from-shot"), { once: true });
    }
  }

  return { attach, fill, read };
})();

SHOT.attach($("#pd-shot"), (o) => {
  SHOT.fill($("#pd-form"), { spent: o.spent, qty: o.bought });
  const msg = $("#pd-form-msg");
  msg.className = "small warn";
  msg.textContent = TEXT.shot.checkPair;
});

SHOT.attach($("#fl-shot"), (o) => {
  const f = $("#fl-form");
  SHOT.fill(f, { spent: o.spent, qty: o.bought });
  $("#fl-error").textContent = "";
  (f.base.value ? f.qty : f.base).focus();
});
