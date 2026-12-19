# Plan: screenshot upload that fills the My flips form

Status: **design agreed in principle, nothing built yet.** Waiting on a sample screenshot (see Open questions).
Branch: `feature/image-uploader` (from `feature/friendly-wording` at `f229409`).

## Goal
On the **My flips** tab, pick or drop a PoE2 screenshot. The tool reads the trade from it and pre-fills the
existing form (`spent`, `base`, `qty`, `target`, optionally `received`). The user always reviews the values
and presses **Add** themselves. Nothing is saved automatically: a misread "1,500" stored as "150" would quietly
corrupt profit numbers.

## Do this first: the dashboard redesign
Branch `feature/redesign` (commit `155aac9`) replaces the dashboard layout with design D from the design canvas:
a pair list on the left and a detail panel on the right, in a dark palette. It touches only
`marketanalysis/static/*` and `README.md`, and leaves the server alone.
- Merge `feature/redesign` into `main` first, then bring this branch up to date: `git merge main` or
  `git rebase main`. This branch only holds this plan file, so that can't conflict.
- Build the uploader's front end into the **new** layout, not the old one described in "Implementation sketch".
  Put a drop zone and upload button in the "Log a flip for this pair" card (`#pd-form` in `index.html`) and on
  the My flips tab (`#fl-form`). The design canvas already shows a dashed "drop a trade screenshot here" zone
  under the quick form.
- The server side (`server.py` endpoint and the new `vision.py`) doesn't overlap with the redesign, so it can be
  built at any time.

## Where things stand
- `feature/friendly-wording` holds the player-friendly wording and two security commits:
  - `6cb1108` hardens the server: Host/Origin checks, JSON-only bodies, amount validation, 64 KB body cap,
    refresh debounce, cached league lookup, upstream size caps.
  - `f229409` tightens `.claude/settings.json` git permissions.
  Both are pushed. No pull request into `main` yet.
- A security audit found nothing critical or high, and all its findings are fixed.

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
   - Add a file input and a drop zone above `#fl-form`, plus a thumbnail preview.
   - Read the file as base64 and send it through the existing `api()` helper, which already adds the JSON
     Content-Type. Fill the form fields and highlight what was filled. Show low-confidence results as a warning.
   - Put all new wording in the `TEXT` object at the top of `app.js`, in the same friendly tone.
   - Escape everything with `esc()` before `innerHTML`, as the rest of the file does.
4. **Optional extra:** list recent PoE2 screenshots from the Steam Deck folder
   `~/.local/share/Steam/userdata/<id>/760/remote/<game-id>/screenshots`, so the user can pick one instead of
   uploading. If built, restrict reads to that folder (resolve the path and check its parents, like static
   file serving does).
5. **Docs:** mention the feature and the API key in `README.md`. Note that screenshots are sent to Anthropic
   when the feature is used.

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
