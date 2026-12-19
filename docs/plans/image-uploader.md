# Plan: screenshot upload that fills the My flips form

Status: **design agreed in principle, nothing built yet.** Waiting on a sample screenshot (see Open questions).
Branch: `feature/image-uploader`, up to date with `main` as of 2026-12-19 (`main` at `f55922f`).

## Goal
In the "Log a flip for this pair" card on the Opportunities tab, and on the **My flips** tab, pick or drop a PoE2 screenshot. The tool reads the trade from it and pre-fills the
form (`spent`, `base`, `qty`, `target`, optionally `received`). The user always reviews the values
and presses **Add** themselves. Nothing is saved automatically: a misread "1,500" stored as "150" would quietly
corrupt profit numbers.

## Where things stand
Everything below is on `main` and already merged into this branch:
- **Redesign** (`155aac9`): the dashboard is a split view in a dark palette. **Opportunities** has a pair list on
  the left and a detail panel on the right: charts, key numbers, loops through the pair, and a quick
  "Log a flip for this pair" form (`#pd-form` in `index.html`, which logs with base = the pair's `lo`
  and target = `hi`). The old Price history tab is folded into it. The other tabs are **Trade loops** and
  **My flips** (full form `#fl-form` with item pickers, plus the flips table). `README.md` has a screenshot.
- **Security hardening** (`6cb1108`): Host/Origin checks, JSON-only bodies, amount validation (`_amount()`),
  a 64 KB body cap, refresh debounce, cached league lookup, upstream size caps. A security audit found nothing
  critical or high, and all its findings are fixed.
- **Permissions** (`f229409`): `.claude/settings.json` asks before `git fetch` and denies risky git options.
- The design mockups are on a private design canvas (claude.ai artifact "MarketAnalysis: 3 design directions").
  Artboard **D** is what was built. It shows a dashed "drop a trade screenshot here" zone under the quick form.

Only this plan file is specific to this branch. No uploader code exists yet.

## Decision so far
The recommended approach is **Claude's image API, called from the Python server, and optional.**
- If no API key is configured (env var, e.g. `ANTHROPIC_API_KEY`), the upload control is hidden and the tool
  works exactly as today.
- Implement the HTTP call with `urllib` (stdlib only: CLAUDE.md forbids third-party packages).
- Check the current model IDs, pricing and image-input limits in the official Claude API docs at
  implementation time. Don't rely on memory.
- Alternatives that were considered and set aside for now:
  - Tesseract.js in the browser: offline and free, but about 10 MB vendored, shaky on game fonts, and
    can't identify icon-only currencies. It's a possible later fallback.
  - System Tesseract: installing it on SteamOS is awkward, which goes against CLAUDE.md. Rejected.

**The key difficulty:** the exchange UI shows currencies mostly as **icons plus numbers**. A vision model can
identify the icons. Plain OCR can't, unless we template-match against the poe.ninja icons the collector
already downloads (store table with icons). That costs 1–2 extra days and breaks easily with screen size.

## Implementation sketch
1. **Server** (`marketanalysis/server.py`)
   - Add `POST /api/flips/extract` with a JSON body `{"image": "<base64>", "media_type": "image/png|jpeg|webp"}`.
     Keep JSON rather than multipart: the Content-Type check in `_body()` is part of the CSRF defence.
   - `_body()` caps bodies at `MAX_BODY = 64 KB`. Give this route its own larger cap (e.g. 8 MB) and don't
     raise the global one. Validate `media_type` against an allow-list.
   - `GET /api/status` (or a new field) reports whether extraction is enabled, so the UI can hide the control.
2. **Extractor** (new `marketanalysis/vision.py`)
   - Send the image to the Claude Messages API with a prompt that asks for strict JSON:
     `{"spent": number, "base": "<item name>", "qty": number, "target": "<item name>", "received": number|null, "confidence": "high|low", "notes": "..."}`.
   - Include the list of known currency names (from `store.items()`) so the model answers with exact names
     that map through the front end's existing `NAME_TO_ID`.
   - Validate the reply on the server: parse with `allow_nan=False`-style checks, and reuse `_amount()` from
     `server.py` for the numbers.
   - Respect the CLAUDE.md politeness rule: one request per upload, no retries in a loop.
3. **Front end** (`marketanalysis/static/index.html`, `app.js`, `style.css`)
   - **Quick form** (`#pd-form`, Opportunities tab): add the dashed drop zone and a "choose screenshot" button
     under it, as on artboard D. The pair is already known there, so use the extraction mainly for the amounts,
     and warn if the screenshot shows different items than the chosen pair.
   - **My flips** (`#fl-form`): the same control above the form. There the extracted item names fill
     `base`/`target` too, mapped through `NAME_TO_ID`.
   - Read the file as base64 and send it through the existing `api()` helper, which already adds the JSON
     Content-Type. Fill the fields and highlight what was filled, and show low-confidence results as a warning.
     Never save automatically.
   - Hide both controls when `/api/status` says extraction is off.
   - Put all new wording in the `TEXT` object at the top of `app.js`, in the same friendly tone. Style with the
     existing CSS variables (`--accent`, `--panel`, `--border-strong` and so on in `style.css`).
   - Escape everything with `esc()` before `innerHTML`, as the rest of the file does.
4. **Optional extra:** list recent PoE2 screenshots from the Steam Deck folder
   `~/.local/share/Steam/userdata/<id>/760/remote/<game-id>/screenshots`, so the user can pick one instead of
   uploading. If built, restrict reads to that folder (resolve the path and check its parents, like static
   file serving does).
5. **Docs:** mention the feature and the API key in `README.md`. Note that screenshots are sent to Anthropic
   when the feature is used.

## Testing notes
- Node.js isn't installed on the Steam Deck, so a JS syntax check needs a browser. What worked: run a second
  copy on another port against a **copy** of the database (`python3 -m marketanalysis --port 18766 --db <copy>
  --league "<league>"`), then screenshot it with headless Brave
  (`flatpak run com.brave.Browser --headless=new --screenshot=… --window-size=1280,800 URL`).
- The Steam Deck screen is 1280×800, so check layouts at that size.

## Constraints to keep (from CLAUDE.md and the security review)
- Stdlib only. Commit on feature branches, not `main`.
- This is a read-only advisory tool. The user takes and chooses each screenshot, and nothing reads the game
  or automates trades.
- Keep the Host/Origin checks and the JSON-only bodies. Never log the API key or echo it to the browser.
- Don't send internal exception text to the client. The generic error handler already covers this.

## Open questions for the user
1. What do the screenshots show: the exchange window before confirming, a filled order, or something else?
   A sample screenshot decides the prompt and whether `received` can be filled at all.
2. Is the user OK with screenshots going to the Claude API, and with a small cost per upload?
3. Should the Steam screenshot-folder picker be part of the first version?

## Estimate
- Upload, preview and form-filling UI: a few hours.
- Claude API extraction with validation: about a day in total.
- Offline OCR plus icon matching instead: 3–6 days, with lower accuracy.
