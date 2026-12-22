"""Run the dashboard as a desktop app: its own window, no console.

The window is Edge (or Chrome) in app mode, with a browser profile of its own. That browser keeps a
"lockfile" in its profile for as long as a window is open, which tells us when to stop the server.
Without either browser the page opens in the default one, and a small message box stops the program.

Run with:  pythonw -m marketanalysis.desktop
"""

import argparse
import logging
import logging.handlers
import os
import subprocess
import sys
import threading
import time
import webbrowser
from pathlib import Path

from .collector import Collector
from .server import make_server
from .store import Store

log = logging.getLogger(__name__)

NAME = "MarketAnalysis"
HOST = "127.0.0.1"
PORTS = range(8765, 8775)  # the first is kept if possible: the page's settings are stored per address
HISTORY_HOURS = 72
WINDOW_START = 30  # seconds the browser gets to open its window
BROWSERS = (
    r"Microsoft\Edge\Application\msedge.exe",
    r"Google\Chrome\Application\chrome.exe",
)


def take_lock(f) -> bool:
    """Lock an open file for as long as this program runs; False if another copy has it."""
    try:
        if os.name == "nt":
            import msvcrt
            msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return True
    except OSError:
        return False


def bind(store: Store, collector: Collector):
    """The server on the first free port."""
    for port in PORTS:
        try:
            return make_server(store, collector, HOST, port), port
        except OSError as e:
            log.info("port %d is not available: %s", port, e)
    raise RuntimeError(f"Ports {PORTS[0]} to {PORTS[-1]} are all in use by other programs.")


def find_browser() -> str | None:
    for rel in BROWSERS:
        for var in ("ProgramFiles(x86)", "ProgramFiles", "LocalAppData"):
            base = os.environ.get(var)
            if base and (exe := Path(base) / rel).is_file():
                return str(exe)
    return None


def browser_args(exe: str, url: str, profile: Path) -> list[str]:
    return [
        exe,
        f"--app={url}",
        f"--user-data-dir={profile}",
        "--window-size=1500,950",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-background-mode",  # else the browser can stay behind after its window closes
        "--disable-sync",
        "--disable-extensions",
    ]


def window_open(profile: Path) -> bool:
    return (profile / "lockfile").exists()


def wait_for_close(profile: Path, start: float = WINDOW_START, poll: float = 1.0) -> bool:
    """Block until the window is closed. False if it never opened."""
    deadline = time.monotonic() + start
    while not window_open(profile):
        if time.monotonic() > deadline:
            return False
        time.sleep(poll / 4)
    while window_open(profile):
        time.sleep(poll)
    return True


def message(text: str, error: bool = False) -> None:
    """A message box; blocks until it is closed."""
    if os.name != "nt":
        print(text, file=sys.stderr)
        return
    import ctypes
    flags = (0x10 if error else 0x40) | 0x10000  # error / information icon, in front
    ctypes.windll.user32.MessageBoxW(None, text, NAME, flags)


def show(url: str, profile: Path) -> bool:
    """Open the window. False if there is no browser that can show one."""
    exe = find_browser()
    if not exe:
        return False
    subprocess.Popen(browser_args(exe, url, profile), close_fds=True)
    return True


def run(data: Path) -> None:
    profile, address = data / "window", data / "address.txt"
    with open(data / "running.lock", "a") as lock:
        deadline = time.monotonic() + 20
        while not take_lock(lock):
            # Started twice: open another window on the copy that is running. No address yet means that
            # copy is still starting, or just stopping; then this one takes over.
            if address.exists():
                url = address.read_text(encoding="ascii")
                log.info("already running on %s", url)
                if not show(url, profile):
                    webbrowser.open(url)
                return
            if time.monotonic() > deadline:
                raise RuntimeError("Another copy is running but does not respond. Restart Windows and try again.")
            time.sleep(0.2)
        address.unlink(missing_ok=True)  # left behind if the program was killed
        try:
            host(data, profile, address)
        finally:
            address.unlink(missing_ok=True)


def host(data: Path, profile: Path, address: Path) -> None:
    store = Store(data / "market.db")
    collector = Collector(store, None, HISTORY_HOURS)
    httpd, port = bind(store, collector)
    threading.Thread(target=httpd.serve_forever, name="server", daemon=True).start()
    collector.start()
    url = f"http://{HOST}:{port}/"
    log.info("dashboard on %s", url)
    try:
        shown = show(url, profile)
        address.write_text(url, encoding="ascii")
        if not shown or not wait_for_close(profile):
            log.warning("no app window, using the default browser")
            webbrowser.open(url)
            message(f"{NAME} is open in your web browser.\n\nClick OK here to stop it.")
    finally:
        log.info("stopping")
        address.unlink(missing_ok=True)
        collector.stop()
        httpd.shutdown()
        httpd.server_close()


def main() -> None:
    p = argparse.ArgumentParser(prog="marketanalysis.desktop", description="PoE2 Market Analysis as a desktop app")
    p.add_argument("--data", type=Path, default=Path(__file__).resolve().parent.parent / "data",
                   help="folder for the database, the log and the window's settings")
    data = p.parse_args().data.resolve()
    log_file = data / "log.txt"
    try:
        data.mkdir(parents=True, exist_ok=True)
        logging.basicConfig(
            level=logging.INFO,
            format="%(asctime)s %(levelname)s %(name)s: %(message)s",
            handlers=[logging.handlers.RotatingFileHandler(log_file, maxBytes=500_000, backupCount=1, encoding="utf-8")],
        )
    except OSError as e:
        message(f"{NAME} can't write to its data folder:\n{data}\n\n{e}\n\n"
                "Move the MarketAnalysis folder somewhere else, such as Documents, and try again.", error=True)
        sys.exit(1)
    try:
        run(data)
    except Exception as e:
        log.exception("could not start")
        message(f"{NAME} could not start.\n\n{e}\n\nDetails are in:\n{log_file}", error=True)
        sys.exit(1)


if __name__ == "__main__":
    main()
