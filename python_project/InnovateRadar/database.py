"""SQLite persistence layer for InnovateRadar AI.

Tables:
- industries
- sources
- articles
- innovations
- subscribers
- newsletters
- email_logs
- scheduler_logs
"""

from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator

from config import DEFAULT_RSS_SOURCES, SUPPORTED_INDUSTRIES, settings
from utils.helpers import content_hash, generate_token, utc_now_iso
from utils.logger import get_logger

logger = get_logger("innovateradar.database")


class Database:
    """Thread-safe SQLite helper using parameterized queries exclusively."""

    def __init__(self, db_path: Path | None = None) -> None:
        self.db_path = Path(db_path or settings.database_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.initialize()

    @contextmanager
    def connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(str(self.db_path), timeout=20.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def initialize(self) -> None:
        with self.connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS industries (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    slug TEXT UNIQUE NOT NULL,
                    name TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS sources (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    url TEXT UNIQUE NOT NULL,
                    industry_slug TEXT NOT NULL,
                    source_type TEXT NOT NULL DEFAULT 'rss',
                    is_enabled INTEGER NOT NULL DEFAULT 1,
                    last_fetched_at TEXT,
                    last_error TEXT,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (industry_slug) REFERENCES industries(slug) ON UPDATE CASCADE
                );

                CREATE TABLE IF NOT EXISTS articles (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    source_id INTEGER,
                    title TEXT NOT NULL,
                    url TEXT UNIQUE NOT NULL,
                    content_hash TEXT UNIQUE NOT NULL,
                    author TEXT,
                    source_name TEXT NOT NULL,
                    industry_slug TEXT,
                    published_at TEXT,
                    raw_content TEXT,
                    is_processed INTEGER NOT NULL DEFAULT 0,
                    is_duplicate INTEGER NOT NULL DEFAULT 0,
                    collected_at TEXT NOT NULL,
                    FOREIGN KEY (source_id) REFERENCES sources(id) ON DELETE SET NULL,
                    FOREIGN KEY (industry_slug) REFERENCES industries(slug) ON DELETE SET NULL
                );

                CREATE TABLE IF NOT EXISTS innovations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    article_id INTEGER UNIQUE NOT NULL,
                    title TEXT NOT NULL,
                    industry_slug TEXT NOT NULL,
                    subcategory TEXT,
                    summary TEXT NOT NULL,
                    what_it_is TEXT,
                    problem_solved TEXT,
                    how_it_works TEXT,
                    industry_impact TEXT,
                    applications TEXT,
                    maturity_stage TEXT NOT NULL DEFAULT 'research',
                    score_novelty REAL NOT NULL DEFAULT 5.0,
                    score_significance REAL NOT NULL DEFAULT 5.0,
                    score_impact REAL NOT NULL DEFAULT 5.0,
                    score_applicability REAL NOT NULL DEFAULT 5.0,
                    score_recency REAL NOT NULL DEFAULT 5.0,
                    innovation_score REAL NOT NULL DEFAULT 5.0,
                    source_name TEXT NOT NULL,
                    source_url TEXT NOT NULL,
                    published_at TEXT,
                    analyzed_at TEXT NOT NULL,
                    FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE,
                    FOREIGN KEY (industry_slug) REFERENCES industries(slug) ON UPDATE CASCADE
                );

                CREATE TABLE IF NOT EXISTS subscribers (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    email TEXT UNIQUE NOT NULL,
                    selected_industries TEXT NOT NULL,
                    subscription_date TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'pending',
                    is_verified INTEGER NOT NULL DEFAULT 0,
                    verification_token TEXT,
                    unsubscribe_token TEXT UNIQUE NOT NULL
                );

                CREATE TABLE IF NOT EXISTS newsletters (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL,
                    industry_scope TEXT NOT NULL,
                    executive_summary TEXT,
                    html_content TEXT NOT NULL,
                    innovation_count INTEGER NOT NULL DEFAULT 0,
                    generated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS email_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    newsletter_id INTEGER,
                    subscriber_id INTEGER,
                    recipient_email TEXT NOT NULL,
                    status TEXT NOT NULL,
                    error_message TEXT,
                    sent_at TEXT NOT NULL,
                    FOREIGN KEY (newsletter_id) REFERENCES newsletters(id) ON DELETE SET NULL,
                    FOREIGN KEY (subscriber_id) REFERENCES subscribers(id) ON DELETE SET NULL
                );

                CREATE TABLE IF NOT EXISTS scheduler_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    job_name TEXT NOT NULL,
                    status TEXT NOT NULL,
                    articles_fetched INTEGER NOT NULL DEFAULT 0,
                    innovations_created INTEGER NOT NULL DEFAULT 0,
                    emails_sent INTEGER NOT NULL DEFAULT 0,
                    details TEXT,
                    started_at TEXT NOT NULL,
                    finished_at TEXT
                );
                """
            )
            now = utc_now_iso()
            for ind in SUPPORTED_INDUSTRIES:
                conn.execute(
                    "INSERT OR IGNORE INTO industries (slug, name, created_at) VALUES (?, ?, ?)",
                    (ind["slug"], ind["name"], now),
                )
            for src in DEFAULT_RSS_SOURCES:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO sources (name, url, industry_slug, source_type, is_enabled, created_at)
                    VALUES (?, ?, ?, ?, 1, ?)
                    """,
                    (src["name"], src["url"], src["industry_slug"], src["source_type"], now),
                )

    def seed_demo_articles(self) -> int:
        """Insert sample articles for offline testing / demo mode."""
        now = utc_now_iso()
        samples = [
            {
                "title": "Solid-State Sodium-Ion Cells Reach 290 Wh/kg in Pilot Production",
                "url": "https://example.org/innovateradar/sodium-solid-state-2026",
                "author": "Energy Materials Lab",
                "source_name": "IEEE Spectrum",
                "industry_slug": "energy-renewables",
                "published_at": now,
                "raw_content": (
                    "Researchers demonstrated a ceramic electrolyte sodium-ion cell achieving 290 Wh/kg "
                    "in a small pilot line without cobalt or lithium. Thermal runaway resistance improves "
                    "grid safety while manufacturing adapts existing roll-to-roll electrode coaters."
                ),
            },
            {
                "title": "Autonomous Micro-Weeder Robots Cut Herbicide Use by 78% in Row Crops",
                "url": "https://example.org/innovateradar/agritech-micro-weeder",
                "author": "AgriRobotics Group",
                "source_name": "FAO Newsroom",
                "industry_slug": "agriculture-agritech",
                "published_at": now,
                "raw_content": (
                    "Solar-assisted field robots equipped with lightweight vision models distinguish "
                    "seedlings from invasive weeds at 4 cm/s, applying targeted laser pulses and "
                    "mechanical tilling to reduce chemical inputs in commercial farm trials."
                ),
            },
            {
                "title": "Low-Carbon Geopolymer Concrete Cures at Ambient Temperature for Bridges",
                "url": "https://example.org/innovateradar/geopolymer-bridge-concrete",
                "author": "Structural Materials Institute",
                "source_name": "Tech Xplore",
                "industry_slug": "civil-construction",
                "published_at": now,
                "raw_content": (
                    "Using industrial fly ash and slag activated with low-alkali binders, engineers "
                    "validated a precast bridge deck slab that lowers embodied CO2 by 62% while "
                    "matching 55 MPa compressive strength requirements."
                ),
            },
            {
                "title": "Sub-100ms Tactile Feedback Prosthetic Hand Controlled via Non-Invasive EMG",
                "url": "https://example.org/innovateradar/emg-prosthetic-hand",
                "author": "Biomedical Engineering Lab",
                "source_name": "MIT Technology Review",
                "industry_slug": "healthcare-tech",
                "published_at": now,
                "raw_content": (
                    "A wearable surface-EMG array paired with an on-device quantization model enables "
                    "individual finger force modulation and vibration-based slip detection during "
                    "clinical prototype testing with 18 participants."
                ),
            },
        ]
        inserted = 0
        for item in samples:
            if self.insert_article(item):
                inserted += 1
        return inserted

    def get_industries(self) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute("SELECT * FROM industries ORDER BY name ASC").fetchall()
            return [dict(r) for r in rows]

    def get_sources(self, enabled_only: bool = False) -> list[dict[str, Any]]:
        with self.connect() as conn:
            query = "SELECT * FROM sources"
            if enabled_only:
                query += " WHERE is_enabled = 1"
            query += " ORDER BY name ASC"
            return [dict(r) for r in conn.execute(query).fetchall()]

    def add_source(self, name: str, url: str, industry_slug: str, source_type: str = "rss") -> int:
        with self.connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO sources (name, url, industry_slug, source_type, is_enabled, created_at)
                VALUES (?, ?, ?, ?, 1, ?)
                """,
                (name.strip(), url.strip(), industry_slug, source_type, utc_now_iso()),
            )
            return int(cur.lastrowid)

    def toggle_source(self, source_id: int, enabled: bool) -> None:
        with self.connect() as conn:
            conn.execute(
                "UPDATE sources SET is_enabled = ? WHERE id = ?",
                (1 if enabled else 0, source_id),
            )

    def update_source_status(self, source_id: int, error: str | None = None) -> None:
        with self.connect() as conn:
            conn.execute(
                "UPDATE sources SET last_fetched_at = ?, last_error = ? WHERE id = ?",
                (utc_now_iso(), error, source_id),
            )

    def insert_article(self, article: dict[str, Any]) -> int | None:
        digest = content_hash(article["title"], article["url"])
        with self.connect() as conn:
            try:
                cur = conn.execute(
                    """
                    INSERT INTO articles (
                        source_id, title, url, content_hash, author, source_name,
                        industry_slug, published_at, raw_content, collected_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        article.get("source_id"),
                        article["title"].strip(),
                        article["url"].strip(),
                        digest,
                        article.get("author", ""),
                        article.get("source_name", "Unknown Source"),
                        article.get("industry_slug"),
                        article.get("published_at") or utc_now_iso(),
                        article.get("raw_content", ""),
                        utc_now_iso(),
                    ),
                )
                return int(cur.lastrowid)
            except sqlite3.IntegrityError:
                return None

    def get_unprocessed_articles(self, limit: int = 30) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                """
                SELECT * FROM articles
                WHERE is_processed = 0 AND is_duplicate = 0
                ORDER BY collected_at DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()
            return [dict(r) for r in rows]

    def get_recent_article_titles(self, limit: int = 200) -> list[str]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT title FROM articles WHERE is_processed = 1 ORDER BY collected_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [str(r["title"]) for r in rows]

    def mark_article_processed(self, article_id: int, is_duplicate: bool = False) -> None:
        with self.connect() as conn:
            conn.execute(
                "UPDATE articles SET is_processed = 1, is_duplicate = ? WHERE id = ?",
                (1 if is_duplicate else 0, article_id),
            )

    def insert_innovation(self, data: dict[str, Any]) -> int | None:
        with self.connect() as conn:
            try:
                cur = conn.execute(
                    """
                    INSERT INTO innovations (
                        article_id, title, industry_slug, subcategory, summary,
                        what_it_is, problem_solved, how_it_works, industry_impact,
                        applications, maturity_stage,
                        score_novelty, score_significance, score_impact,
                        score_applicability, score_recency, innovation_score,
                        source_name, source_url, published_at, analyzed_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        data["article_id"],
                        data["title"],
                        data["industry_slug"],
                        data.get("subcategory", "General"),
                        data["summary"],
                        data.get("what_it_is", ""),
                        data.get("problem_solved", ""),
                        data.get("how_it_works", ""),
                        data.get("industry_impact", ""),
                        data.get("applications", ""),
                        data.get("maturity_stage", "research"),
                        float(data.get("score_novelty", 5.0)),
                        float(data.get("score_significance", 5.0)),
                        float(data.get("score_impact", 5.0)),
                        float(data.get("score_applicability", 5.0)),
                        float(data.get("score_recency", 5.0)),
                        float(data.get("innovation_score", 5.0)),
                        data["source_name"],
                        data["source_url"],
                        data.get("published_at"),
                        utc_now_iso(),
                    ),
                )
                return int(cur.lastrowid)
            except sqlite3.IntegrityError:
                logger.debug("Innovation already stored for article_id=%s", data["article_id"])
                return None

    def get_innovations(
        self,
        industry_slug: str | None = None,
        min_score: float = 0.0,
        search: str = "",
        limit: int = 100,
    ) -> list[dict[str, Any]]:
        clauses = ["i.innovation_score >= ?"]
        params: list[Any] = [min_score]

        if industry_slug and industry_slug != "all":
            clauses.append("i.industry_slug = ?")
            params.append(industry_slug)

        if search.strip():
            like = f"%{search.strip()}%"
            clauses.append("(i.title LIKE ? OR i.summary LIKE ? OR i.source_name LIKE ?)")
            params.extend([like, like, like])

        sql = f"""
            SELECT i.*, ind.name AS industry_name
            FROM innovations i
            LEFT JOIN industries ind ON ind.slug = i.industry_slug
            WHERE {' AND '.join(clauses)}
            ORDER BY i.innovation_score DESC, i.analyzed_at DESC
            LIMIT ?
        """
        params.append(limit)
        with self.connect() as conn:
            return [dict(r) for r in conn.execute(sql, params).fetchall()]

    # -------------------- Subscriber Operations --------------------

    def add_subscriber(
        self, name: str, email: str, industry_slugs: list[str], verified: bool = False
    ) -> dict[str, Any]:
        verify_token = generate_token(18)
        unsub_token = generate_token(18)
        status = "active" if verified else "pending"
        with self.connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO subscribers (
                    name, email, selected_industries, subscription_date,
                    status, is_verified, verification_token, unsubscribe_token
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    name.strip(),
                    email.strip().lower(),
                    json.dumps(industry_slugs),
                    utc_now_iso(),
                    status,
                    1 if verified else 0,
                    None if verified else verify_token,
                    unsub_token,
                ),
            )
            return {
                "id": int(cur.lastrowid),
                "verification_token": verify_token,
                "unsubscribe_token": unsub_token,
            }

    def verify_subscriber(self, token: str) -> bool:
        with self.connect() as conn:
            cur = conn.execute(
                """
                UPDATE subscribers
                SET is_verified = 1, status = 'active', verification_token = NULL
                WHERE verification_token = ?
                """,
                (token,),
            )
            return cur.rowcount > 0

    def unsubscribe_by_token(self, token: str) -> bool:
        with self.connect() as conn:
            cur = conn.execute(
                "UPDATE subscribers SET status = 'unsubscribed' WHERE unsubscribe_token = ?",
                (token,),
            )
            return cur.rowcount > 0

    def update_subscriber_status(self, subscriber_id: int, status: str) -> None:
        if status not in {"active", "inactive", "pending", "unsubscribed"}:
            raise ValueError(f"Invalid subscriber status: {status}")
        with self.connect() as conn:
            conn.execute(
                "UPDATE subscribers SET status = ? WHERE id = ?",
                (status, subscriber_id),
            )

    def get_subscribers(self, eligible_only: bool = False) -> list[dict[str, Any]]:
        with self.connect() as conn:
            sql = "SELECT * FROM subscribers"
            if eligible_only:
                sql += " WHERE status = 'active' AND is_verified = 1"
            sql += " ORDER BY subscription_date DESC"
            rows = conn.execute(sql).fetchall()
            results = []
            for r in rows:
                item = dict(r)
                try:
                    item["selected_industries"] = json.loads(item["selected_industries"])
                except json.JSONDecodeError:
                    item["selected_industries"] = []
                results.append(item)
            return results

    # -------------------- Newsletters & Logs --------------------

    def save_newsletter(
        self,
        title: str,
        industry_scope: str,
        executive_summary: str,
        html_content: str,
        innovation_count: int,
    ) -> int:
        with self.connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO newsletters (
                    title, industry_scope, executive_summary,
                    html_content, innovation_count, generated_at
                ) VALUES (?, ?, ?, ?, ?, ?)
                """,
                (title, industry_scope, executive_summary, html_content, innovation_count, utc_now_iso()),
            )
            return int(cur.lastrowid)

    def get_newsletters(self, limit: int = 20) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM newsletters ORDER BY generated_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [dict(r) for r in rows]

    def log_email_delivery(
        self,
        newsletter_id: int | None,
        subscriber_id: int | None,
        recipient_email: str,
        status: str,
        error_message: str | None = None,
    ) -> None:
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO email_logs (
                    newsletter_id, subscriber_id, recipient_email, status, error_message, sent_at
                ) VALUES (?, ?, ?, ?, ?, ?)
                """,
                (newsletter_id, subscriber_id, recipient_email, status, error_message, utc_now_iso()),
            )

    def get_email_logs(self, limit: int = 50) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM email_logs ORDER BY sent_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [dict(r) for r in rows]

    def was_newsletter_sent_to(self, newsletter_id: int, recipient_email: str) -> bool:
        with self.connect() as conn:
            row = conn.execute(
                """
                SELECT 1 FROM email_logs
                WHERE newsletter_id = ? AND recipient_email = ? AND status = 'sent'
                LIMIT 1
                """,
                (newsletter_id, recipient_email.lower()),
            ).fetchone()
            return row is not None

    def start_scheduler_log(self, job_name: str) -> int:
        with self.connect() as conn:
            cur = conn.execute(
                "INSERT INTO scheduler_logs (job_name, status, started_at) VALUES (?, 'running', ?)",
                (job_name, utc_now_iso()),
            )
            return int(cur.lastrowid)

    def finish_scheduler_log(
        self,
        log_id: int,
        status: str,
        articles_fetched: int = 0,
        innovations_created: int = 0,
        emails_sent: int = 0,
        details: str = "",
    ) -> None:
        with self.connect() as conn:
            conn.execute(
                """
                UPDATE scheduler_logs
                SET status = ?, articles_fetched = ?, innovations_created = ?,
                    emails_sent = ?, details = ?, finished_at = ?
                WHERE id = ?
                """,
                (status, articles_fetched, innovations_created, emails_sent, details, utc_now_iso(), log_id),
            )

    def get_dashboard_stats(self) -> dict[str, Any]:
        with self.connect() as conn:
            return {
                "total_subscribers": conn.execute("SELECT COUNT(*) FROM subscribers").fetchone()[0],
                "active_subscribers": conn.execute(
                    "SELECT COUNT(*) FROM subscribers WHERE status = 'active' AND is_verified = 1"
                ).fetchone()[0],
                "articles_collected": conn.execute("SELECT COUNT(*) FROM articles").fetchone()[0],
                "innovations_identified": conn.execute("SELECT COUNT(*) FROM innovations").fetchone()[0],
                "newsletters_sent": conn.execute(
                    "SELECT COUNT(*) FROM email_logs WHERE status = 'sent'"
                ).fetchone()[0],
                "latest_run": dict(row)
                if (
                    row := conn.execute(
                        "SELECT * FROM scheduler_logs ORDER BY started_at DESC LIMIT 1"
                    ).fetchone()
                )
                else None,
            }
