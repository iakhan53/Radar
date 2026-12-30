"""Shared helper utilities: URL validation, hashing, text cleaning, and email checks."""

from __future__ import annotations

import hashlib
import re
import secrets
from datetime import datetime, timezone
from urllib.parse import urlparse

EMAIL_REGEX = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")


def is_valid_email(email: str) -> bool:
    if not email:
        return False
    return bool(EMAIL_REGEX.match(email.strip()))


def is_valid_http_url(url: str) -> bool:
    if not url:
        return False
    try:
        parsed = urlparse(url.strip())
        return parsed.scheme in {"http", "https"} and bool(parsed.netloc)
    except ValueError:
        return False


def normalize_text(text: str) -> str:
    if not text:
        return ""
    cleaned = re.sub(r"<[^>]+>", " ", str(text))
    cleaned = re.sub(r"\s+", " ", cleaned)
    return cleaned.strip()


def content_hash(title: str, url: str) -> str:
    """Create a deterministic SHA-256 fingerprint for deduplication."""
    key = f"{normalize_text(title).lower()}|{url.strip().lower()}"
    return hashlib.sha256(key.encode("utf-8")).hexdigest()


def title_similarity(title_a: str, title_b: str) -> float:
    """Compute Jaccard token similarity between two article titles."""
    stop_words = {"the", "a", "an", "of", "for", "and", "to", "in", "on", "with", "by", "new"}
    tokens_a = {t for t in re.findall(r"[a-z0-9]+", title_a.lower()) if t not in stop_words}
    tokens_b = {t for t in re.findall(r"[a-z0-9]+", title_b.lower()) if t not in stop_words}
    if not tokens_a or not tokens_b:
        return 0.0
    intersection = len(tokens_a & tokens_b)
    union = len(tokens_a | tokens_b)
    return intersection / union if union else 0.0


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def generate_token(length: int = 24) -> str:
    return secrets.token_urlsafe(length)


def extract_json_object(text: str) -> str | None:
    """Extract the first balanced JSON object from an LLM response string."""
    start = text.find("{")
    if start == -1:
        return None
    depth = 0
    for idx in range(start, len(text)):
        if text[idx] == "{":
            depth += 1
        elif text[idx] == "}":
            depth -= 1
            if depth == 0:
                return text[start : idx + 1]
    return None
