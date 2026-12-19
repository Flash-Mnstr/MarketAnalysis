"""Background collector: keeps the last N hours of exchange digests in SQLite."""

import logging
import threading
import time

from . import sources
from .store import Store

log = logging.getLogger(__name__)

HOUR = 3600
ITEM_REFRESH = 7 * 24 * HOUR
ICON_REFRESH = 6 * HOUR
GOLD_REFRESH = 24 * HOUR
CHECK_EVERY = 5 * 60
LEAGUE_REFRESH = 6 * HOUR  # the challenge league changes a few times a year
PUBLISH_DELAY = 5 * 60  # don't ask for an hour until a few minutes after it ends


def latest_complete_hour(now: float | None = None) -> int:
    now = time.time() if now is None else now
    return int((now - PUBLISH_DELAY) // HOUR) * HOUR - HOUR


class Collector:
    def __init__(self, store: Store, league: str | None, history_hours: int):
        self.store = store
        self.history_hours = history_hours
        self._league_arg = league
        self.league: str | None = league
        self.status = {"state": "starting", "message": "", "fetched": 0, "missing": 0}
        self._stop = threading.Event()
        self._wake = threading.Event()
        self._league_at = 0.0

    # ---- public --------------------------------------------------------
    def start(self) -> None:
        threading.Thread(target=self._run, name="collector", daemon=True).start()

    def stop(self) -> None:
        self._stop.set()
        self._wake.set()

    def refresh_now(self) -> None:
        self._wake.set()

    # ---- internals -----------------------------------------------------
    def _set(self, state: str, message: str = "", **kw) -> None:
        self.status.update(state=state, message=message, **kw)
        log.info("%s %s", state, message)

    def _resolve_league(self) -> None:
        if self._league_arg:
            self.league = self._league_arg
            return
        if self.league and time.monotonic() - self._league_at < LEAGUE_REFRESH:
            return
        try:
            leagues = sources.fetch_leagues()
            # poe.ninja lists the current challenge league first.
            if leagues:
                self.league = leagues[0]
                self.store.set_meta("league", self.league)
                self._league_at = time.monotonic()
                return
        except Exception as e:  # network trouble: fall back to last known
            log.warning("league lookup failed: %s", e)
        self.league = self.store.get_meta("league")

    def _refresh_items(self) -> None:
        now = time.time()
        if now - float(self.store.get_meta("items_at", 0)) > ITEM_REFRESH:
            self._set("items", "downloading item names (RePoE)")
            try:
                self.store.save_items(sources.fetch_item_names())
                self.store.set_meta("items_at", now)
            except Exception as e:
                log.warning("item names failed: %s", e)
        # "catalog_at" replaced "icons_at" when categories were added, so older databases fetch both once.
        if self.league and now - float(self.store.get_meta("catalog_at", 0)) > ICON_REFRESH:
            self._set("icons", "downloading icons and categories (poe.ninja, GGG)")
            try:
                icons, ninja_cats = sources.fetch_ninja(self.league)
                try:
                    trade_cats = sources.fetch_trade_categories()
                except Exception as e:  # poe.ninja alone still covers nearly everything
                    log.warning("trade categories failed: %s", e)
                    trade_cats = {}
                self.store.save_icons(icons)
                self.store.save_categories(sources.categorize(ninja_cats, trade_cats))
                self.store.set_meta("catalog_at", now)
            except Exception as e:
                log.warning("icons and categories failed: %s", e)
        # Gold fees rarely change (patches); once a day is plenty. Only after item names exist.
        if now - float(self.store.get_meta("gold_at", 0)) > GOLD_REFRESH and self.store.get_meta("items_at"):
            self._set("gold", "downloading gold fees (poe2db)")
            try:
                self.store.save_gold(sources.fetch_gold_fees())
                self.store.set_meta("gold_at", now)
            except Exception as e:
                log.warning("gold fees failed: %s", e)

    def _sync_hours(self) -> None:
        latest = latest_complete_hour()
        oldest = latest - (self.history_hours - 1) * HOUR
        wanted = [h for h in range(latest, oldest - 1, -HOUR) if not self.store.has_hour(self.league, h)]
        missing = 0
        for i, h in enumerate(wanted):  # newest first, so the dashboard is useful early
            if self._stop.is_set():
                return
            self._set("syncing", f"{i + 1} of {len(wanted)} hours", missing=missing)
            try:
                res = sources.fetch_hour(h)
            except Exception as e:
                log.warning("hour %s failed: %s", h, e)
                missing += 1
                continue
            if res is None:
                missing += 1
                continue
            markets, _next = res
            self.store.save_hour(self.league, h, sources.compact_markets(markets, self.league))
            self.status["fetched"] += 1
        self.store.prune(self.league, oldest)
        self.status["missing"] = missing

    def _run(self) -> None:
        while not self._stop.is_set():
            try:
                self._resolve_league()
                if not self.league:
                    self._set("error", "could not determine league; pass --league")
                else:
                    self._refresh_items()
                    self._sync_hours()
                    self._set("idle", "up to date", last_sync=int(time.time()))
            except Exception as e:
                log.exception("collector error")
                self._set("error", str(e))
            self._wake.wait(CHECK_EVERY)
            self._wake.clear()
