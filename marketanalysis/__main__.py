"""Run with:  python3 -m marketanalysis  then open http://127.0.0.1:8765"""

import argparse
import logging
from pathlib import Path

from .collector import Collector
from .server import serve
from .store import Store


def main() -> None:
    p = argparse.ArgumentParser(prog="marketanalysis", description="PoE2 currency exchange dashboard")
    p.add_argument("--league", help="league id (default: current challenge league from poe.ninja)")
    p.add_argument("--hours", type=int, default=72, help="hours of history to keep (default 72)")
    p.add_argument("--host", default="127.0.0.1", help="bind address (default 127.0.0.1, local only)")
    p.add_argument("--port", type=int, default=8765)
    p.add_argument("--db", type=Path, default=Path(__file__).resolve().parent.parent / "data" / "market.db")
    p.add_argument("-v", "--verbose", action="store_true")
    args = p.parse_args()

    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    store = Store(args.db)
    collector = Collector(store, args.league, max(1, min(args.hours, 168)))
    collector.start()
    try:
        serve(store, collector, args.host, args.port)
    except KeyboardInterrupt:
        pass
    finally:
        collector.stop()


if __name__ == "__main__":
    main()
