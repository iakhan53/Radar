"""Centralized configuration loader for InnovateRadar AI.

Reads settings from environment variables (.env) with safe local defaults.
No paid APIs or external AI keys are required.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")


def _env_bool(key: str, default: bool = False) -> bool:
    raw = os.getenv(key)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _env_int(key: str, default: int) -> int:
    try:
        return int(os.getenv(key, str(default)))
    except ValueError:
        return default


def _env_float(key: str, default: float) -> float:
    try:
        return float(os.getenv(key, str(default)))
    except ValueError:
        return default


SUPPORTED_INDUSTRIES: list[dict[str, str]] = [
    {"slug": "electrical-electronics", "name": "Electrical and Electronics Engineering"},
    {"slug": "mechanical-manufacturing", "name": "Mechanical Engineering and Manufacturing"},
    {"slug": "civil-construction", "name": "Civil Engineering and Construction"},
    {"slug": "software-it", "name": "Software Engineering and Information Technology"},
    {"slug": "ai-robotics", "name": "Artificial Intelligence and Robotics"},
    {"slug": "agriculture-agritech", "name": "Agriculture and AgriTech"},
    {"slug": "energy-renewables", "name": "Energy and Renewable Energy"},
    {"slug": "environmental-tech", "name": "Environmental Technology"},
    {"slug": "healthcare-tech", "name": "Healthcare Technology"},
    {"slug": "telecommunications", "name": "Telecommunications"},
    {"slug": "automotive-aerospace", "name": "Automotive and Aerospace"},
    {"slug": "emerging-other", "name": "Emerging Cross-Industry Technologies"},
]

DEFAULT_RSS_SOURCES: list[dict[str, str]] = [
    {
        "name": "IEEE Spectrum",
        "url": "https://spectrum.ieee.org/feeds/feed.rss",
        "industry_slug": "electrical-electronics",
        "source_type": "rss",
    },
    {
        "name": "Tech Xplore",
        "url": "https://techxplore.com/rss-feed/",
        "industry_slug": "emerging-other",
        "source_type": "rss",
    },
    {
        "name": "MIT Technology Review",
        "url": "https://www.technologyreview.com/feed/",
        "industry_slug": "ai-robotics",
        "source_type": "rss",
    },
    {
        "name": "TechCrunch",
        "url": "https://techcrunch.com/feed/",
        "industry_slug": "software-it",
        "source_type": "rss",
    },
    {
        "name": "Hacker News",
        "url": "https://news.ycombinator.com/rss",
        "industry_slug": "software-it",
        "source_type": "rss",
    },
    {
        "name": "NIST News",
        "url": "https://www.nist.gov/news-events/news/rss.xml",
        "industry_slug": "mechanical-manufacturing",
        "source_type": "rss",
    },
    {
        "name": "FAO Newsroom",
        "url": "https://www.fao.org/newsroom/en/rss/",
        "industry_slug": "agriculture-agritech",
        "source_type": "rss",
    },
    {
        "name": "arXiv Robotics",
        "url": "https://rss.arxiv.org/rss/cs.RO",
        "industry_slug": "ai-robotics",
        "source_type": "rss",
    },
    {
        "name": "arXiv Energy & Physics",
        "url": "https://rss.arxiv.org/rss/physics.app-ph",
        "industry_slug": "energy-renewables",
        "source_type": "rss",
    },
    {
        "name": "GitHub Trending (Web Fallback)",
        "url": "https://github.com/trending",
        "industry_slug": "software-it",
        "source_type": "scrape",
    },
]


@dataclass
class Settings:
    """Application runtime configuration."""

    base_dir: Path = field(default_factory=lambda: BASE_DIR)
    data_dir: Path = field(default_factory=lambda: BASE_DIR / "data")
    logs_dir: Path = field(default_factory=lambda: BASE_DIR / "logs")
    templates_dir: Path = field(default_factory=lambda: BASE_DIR / "templates")
    output_dir: Path = field(default_factory=lambda: BASE_DIR / "output")

    database_path: Path = field(
        default_factory=lambda: BASE_DIR / os.getenv("DATABASE_PATH", "data/innovateradar.db")
    )
    demo_mode: bool = field(default_factory=lambda: _env_bool("DEMO_MODE", True))
    log_level: str = field(default_factory=lambda: os.getenv("LOG_LEVEL", "INFO"))

    # Local Ollama LLM
    ollama_base_url: str = field(
        default_factory=lambda: os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
    )
    ollama_model: str = field(default_factory=lambda: os.getenv("OLLAMA_MODEL", "llama3.2:3b"))

    # Gmail SMTP
    smtp_host: str = field(default_factory=lambda: os.getenv("SMTP_HOST", "smtp.gmail.com"))
    smtp_port: int = field(default_factory=lambda: _env_int("SMTP_PORT", 587))
    smtp_username: str = field(default_factory=lambda: os.getenv("SMTP_USERNAME", ""))
    smtp_app_password: str = field(default_factory=lambda: os.getenv("SMTP_APP_PASSWORD", ""))
    sender_name: str = field(default_factory=lambda: os.getenv("SENDER_NAME", "InnovateRadar AI"))
    sender_email: str = field(default_factory=lambda: os.getenv("SENDER_EMAIL", ""))

    live_email_enabled: bool = field(
        default_factory=lambda: _env_bool("LIVE_EMAIL_ENABLED", False)
    )
    email_rate_limit_seconds: float = field(
        default_factory=lambda: _env_float("EMAIL_RATE_LIMIT_SECONDS", 2.0)
    )
    max_emails_per_run: int = field(default_factory=lambda: _env_int("MAX_EMAILS_PER_RUN", 100))

    app_base_url: str = field(
        default_factory=lambda: os.getenv("APP_BASE_URL", "http://localhost:8501")
    )

    max_articles_per_industry: int = field(
        default_factory=lambda: _env_int("MAX_ARTICLES_PER_INDUSTRY", 5)
    )
    min_innovation_score: float = field(
        default_factory=lambda: _env_float("MIN_INNOVATION_SCORE", 6.0)
    )
    top_innovations_count: int = field(
        default_factory=lambda: _env_int("TOP_INNOVATIONS_COUNT", 8)
    )
    newsletter_frequency: str = field(
        default_factory=lambda: os.getenv("NEWSLETTER_FREQUENCY", "daily")
    )
    schedule_hour: int = field(default_factory=lambda: _env_int("SCHEDULE_HOUR", 8))
    schedule_minute: int = field(default_factory=lambda: _env_int("SCHEDULE_MINUTE", 0))
    request_timeout_seconds: int = field(
        default_factory=lambda: _env_int("REQUEST_TIMEOUT_SECONDS", 12)
    )
    user_agent: str = field(
        default_factory=lambda: os.getenv(
            "USER_AGENT",
            "InnovateRadarAI/1.0 (Educational Research Aggregator; respects robots.txt)",
        )
    )

    def ensure_directories(self) -> None:
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.logs_dir.mkdir(parents=True, exist_ok=True)
        self.templates_dir.mkdir(parents=True, exist_ok=True)
        self.output_dir.mkdir(parents=True, exist_ok=True)
        self.database_path.parent.mkdir(parents=True, exist_ok=True)

    @property
    def smtp_configured(self) -> bool:
        return bool(
            self.smtp_username
            and self.smtp_app_password
            and self.sender_email
            and "xxxx" not in self.smtp_app_password.lower()
        )


settings = Settings()
settings.ensure_directories()
