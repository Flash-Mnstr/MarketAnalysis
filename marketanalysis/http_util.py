"""Small, polite HTTP helper (stdlib only)."""

import gzip
import io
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
# Caps on downloaded and decompressed size, to survive a misbehaving upstream.
MAX_DOWNLOAD = 64 * 1024 * 1024
MAX_DECOMPRESSED = 256 * 1024 * 1024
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


def _gunzip(raw: bytes, url: str) -> bytes:
    with gzip.GzipFile(fileobj=io.BytesIO(raw)) as f:
        out = f.read(MAX_DECOMPRESSED + 1)
    if len(out) > MAX_DECOMPRESSED:
        raise ValueError(f"decompressed response from {url} exceeds {MAX_DECOMPRESSED} bytes")
    return out


def get_json(url: str, timeout: float = 30):
    return json.loads(_get(url, timeout, "application/json"))


def get_text(url: str, timeout: float = 30) -> str:
    return _get(url, timeout, "text/html").decode("utf-8", errors="replace")


def _get(url: str, timeout: float, accept: str) -> bytes:
    host = urllib.parse.urlsplit(url).hostname or ""
    _throttle(host)
    req = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT, "Accept-Encoding": "gzip", "Accept": accept},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read(MAX_DOWNLOAD + 1)
            if len(raw) > MAX_DOWNLOAD:
                raise ValueError(f"response from {url} exceeds {MAX_DOWNLOAD} bytes")
            if resp.headers.get("Content-Encoding") == "gzip":
                raw = _gunzip(raw, url)
    except urllib.error.HTTPError as e:
        raise HttpError(e.code, url) from None
    return raw
