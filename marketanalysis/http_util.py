"""Small, polite HTTP helper (stdlib only)."""

import gzip
import json
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

from . import __version__

USER_AGENT = (
    f"MarketAnalysis/{__version__} "
    "(personal PoE2 exchange tool; https://github.com/Flash-Mnstr/MarketAnalysis)"
)

# Minimum seconds between requests to the same host.
_MIN_INTERVAL = 1.0
_last_request: dict[str, float] = {}
_lock = threading.Lock()


class HttpError(Exception):
    def __init__(self, status: int, url: str):
        super().__init__(f"HTTP {status} for {url}")
        self.status = status
        self.url = url


def _throttle(host: str) -> None:
    with _lock:
        wait = _last_request.get(host, 0) + _MIN_INTERVAL - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        _last_request[host] = time.monotonic()


def get_json(url: str, timeout: float = 30):
    host = urllib.parse.urlsplit(url).hostname or ""
    _throttle(host)
    req = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT, "Accept-Encoding": "gzip", "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read()
            if resp.headers.get("Content-Encoding") == "gzip":
                raw = gzip.decompress(raw)
    except urllib.error.HTTPError as e:
        raise HttpError(e.code, url) from None
    return json.loads(raw)
