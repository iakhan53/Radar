"""CLI entry point for InnovateRadar AI.

Examples:
  python main.py --demo
  python main.py --once
  python main.py --once --send
  python main.py --schedule
"""

from __future__ import annotations

import argparse
import json

from crew import run_pipeline
from database import Database
from scheduler import start_scheduler


def main() -> None:
    parser = argparse.ArgumentParser(description="InnovateRadar AI CLI Runner")
    parser.add_argument("--demo", action="store_true", help="Run pipeline using sample demo articles.")
    parser.add_argument("--once", action="store_true", help="Execute a single discovery & newsletter cycle.")
    parser.add_argument("--send", action="store_true", help="Attempt email delivery (requires LIVE_EMAIL_ENABLED=true).")
    parser.add_argument("--scrape", action="store_true", help="Include robots.txt-checked HTML fallback.")
    parser.add_argument("--schedule", action="store_true", help="Start the standalone APScheduler daemon.")
    args = parser.parse_args()

    db = Database()
    if args.schedule:
        start_scheduler()
        return

    demo_mode = True if args.demo else False if args.once else None
    result = run_pipeline(
        db=db,
        demo_mode=demo_mode,
        send_emails=args.send,
        include_scraper_fallback=args.scrape,
    )
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
