"""Respectful public HTML scraper fallback with robots.txt verification."""

from __future__ import annotations

import time
from urllib.parse import urljoin, urlparse
from urllib.robotparser import RobotFileParser

import requests
from bs4 import BeautifulSoup

from config import settings
from utils.helpers import is_valid_http_url, normalize_text, utc_now_iso
from utils.logger import get_logger

logger = get_logger("innovateradar.scraper")


def is_scraping_allowed(target_url: str) -> bool:
    """Verify robots.txt permits fetching this URL for our User-Agent."""
    parsed = urlparse(target_url)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        return False

    robots_url = f"{parsed.scheme}://{parsed.netloc}/robots.txt"
    rp = RobotFileParser()
    try:
        resp = requests.get(
            robots_url,
            headers={"User-Agent": settings.user_agent},
            timeout=settings.request_timeout_seconds,
        )
        if resp.status_code == 200:
            rp.parse(resp.text.splitlines())
            return rp.can_fetch(settings.user_agent, target_url)
        # If robots.txt returns 404, scraping is generally not disallowed
        return resp.status_code == 404
    except Exception as exc:
        logger.warning("Could not read robots.txt for %s: %s", parsed.netloc, exc)
        return False


def scrape_github_trending(limit: int = 8) -> list[dict[str, str]]:
    """Optional public HTML fallback for GitHub Trending repositories."""
    url = "https://github.com/trending"
    if not is_scraping_allowed(url):
        logger.info("Skipping GitHub Trending scrape (robots.txt check).")
        return []

    time.sleep(1.0)
    resp = requests.get(
        url,
        headers={"User-Agent": settings.user_agent},
        timeout=settings.request_timeout_seconds,
    )
    resp.raise_for_status()
    soup = BeautifulSoup(resp.text, "lxml")

    results: list[dict[str, str]] = []
    for row in soup.select("article.Box-row")[:limit]:
        anchor = row.select_one("h2 a")
        if not anchor or not anchor.get("href"):
            continue
        repo_path = anchor["href"].strip()
        repo_name = normalize_text(anchor.get_text(" "))
        repo_url = urljoin("https://github.com", repo_path)
        desc_el = row.select_one("p")
        desc = normalize_text(desc_el.get_text(" ")) if desc_el else ""
        if is_valid_http_url(repo_url):
            results.append(
                {
                    "title": f"Open-Source Trend: {repo_name}",
                    "url": repo_url,
                    "author": "GitHub Community",
                    "source_name": "GitHub Trending",
                    "industry_slug": "software-it",
                    "published_at": utc_now_iso(),
                    "raw_content": desc or f"Trending open-source repository {repo_name}.",
                }
            )
    return results
