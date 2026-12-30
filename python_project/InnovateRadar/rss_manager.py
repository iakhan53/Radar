"""RSS feed collection manager using feedparser with timeout and error isolation."""

from __future__ import annotations

import time
from datetime import datetime, timezone
from typing import Any

import feedparser
import requests

from config import settings
from database import Database
from utils.helpers import is_valid_http_url, normalize_text, utc_now_iso
from utils.logger import get_logger

logger = get_logger("innovateradar.rss")


def _parse_entry_date(entry: Any) -> str:
    parsed = getattr(entry, "published_parsed", None) or getattr(entry, "updated_parsed", None)
    if parsed:
        try:
            dt = datetime(*parsed[:6], tzinfo=timezone.utc)
            return dt.strftime("%Y-%m-%dT%H:%M:%SZ")
        except (TypeError, ValueError):
            pass
    return utc_now_iso()


def fetch_rss_feed(source: dict[str, Any]) -> list[dict[str, Any]]:
    """Fetch and parse one RSS/Atom source safely."""
    url = source["url"]
    if not is_valid_http_url(url):
        raise ValueError(f"Invalid feed URL: {url}")

    headers = {"User-Agent": settings.user_agent}
    response = requests.get(url, headers=headers, timeout=settings.request_timeout_seconds)
    response.raise_for_status()

    feed = feedparser.parse(response.content)
    articles: list[dict[str, Any]] = []

    for entry in feed.entries[: settings.max_articles_per_industry * 2]:
        title = normalize_text(getattr(entry, "title", ""))
        link = getattr(entry, "link", "").strip()
        if not title or not is_valid_http_url(link):
            continue

        raw_summary = getattr(entry, "summary", "") or getattr(entry, "description", "")
        content_blocks = getattr(entry, "content", [])
        if content_blocks and isinstance(content_blocks, list):
            raw_summary = content_blocks[0].get("value", raw_summary)

        articles.append(
            {
                "source_id": source.get("id"),
                "title": title,
                "url": link,
                "author": normalize_text(getattr(entry, "author", "")) or source["name"],
                "source_name": source["name"],
                "industry_slug": source.get("industry_slug", "emerging-other"),
                "published_at": _parse_entry_date(entry),
                "raw_content": normalize_text(raw_summary)[:1600],
            }
        )
    return articles


def collect_from_all_sources(db: Database) -> dict[str, int]:
    """Iterate enabled RSS sources, store unique articles, and record errors per source."""
    sources = db.get_sources(enabled_only=True)
    fetched_total = 0
    stored_total = 0
    failed_total = 0

    for source in sources:
        if source.get("source_type") != "rss":
            continue
        try:
            items = fetch_rss_feed(source)
            fetched_total += len(items)
            for item in items:
                if db.insert_article(item):
                    stored_total += 1
            db.update_source_status(source["id"], error=None)
            logger.info("RSS OK: %s (%d entries)", source["name"], len(items))
        except Exception as exc:
            failed_total += 1
            err_msg = str(exc)[:300]
            db.update_source_status(source["id"], error=err_msg)
            logger.warning("RSS failed for %s: %s", source["name"], err_msg)
        # Polite delay between external requests
        time.sleep(0.5)

    return {
        "sources_checked": len(sources),
        "fetched": fetched_total,
        "stored_new": stored_total,
        "failed": failed_total,
    }
