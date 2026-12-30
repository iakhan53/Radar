"""CrewAI orchestration workflow connecting Discovery, Analysis, and Newsletter agents."""

from __future__ import annotations

from typing import Any

from agents import build_ollama_llm, check_ollama_available, create_agents
from analyzer import analyze_article_with_fallback
from config import settings
from database import Database
from email_service import EmailService
from newsletter import generate_newsletter_digest
from rss_manager import collect_from_all_sources
from scraper import scrape_github_trending
from utils.logger import get_logger

logger = get_logger("innovateradar.crew")


def run_pipeline(
    db: Database,
    demo_mode: bool | None = None,
    send_emails: bool = False,
    include_scraper_fallback: bool = False,
) -> dict[str, Any]:
    """Execute the complete InnovateRadar AI end-to-end pipeline."""
    use_demo = settings.demo_mode if demo_mode is None else demo_mode
    log_id = db.start_scheduler_log("innovateradar_pipeline")

    articles_fetched = 0
    innovations_created = 0
    emails_sent = 0
    errors: list[str] = []

    try:
        # 1. Collection
        if use_demo:
            articles_fetched = db.seed_demo_articles()
            logger.info("Demo mode enabled: seeded %d sample articles.", articles_fetched)
        else:
            rss_stats = collect_from_all_sources(db)
            articles_fetched = rss_stats["stored_new"]
            if include_scraper_fallback:
                try:
                    scraped = scrape_github_trending(limit=5)
                    for item in scraped:
                        if db.insert_article(item):
                            articles_fetched += 1
                except Exception as exc:
                    errors.append(f"Scraper fallback warning: {exc}")

        # 2. Initialize CrewAI + Ollama when available
        ollama_ready = check_ollama_available()
        agents = None
        if ollama_ready:
            try:
                llm = build_ollama_llm()
                agents = create_agents(llm)
                logger.info("Connected to local Ollama model: %s", settings.ollama_model)
            except Exception as exc:
                logger.warning("CrewAI/Ollama initialization failed, using local analyzer: %s", exc)
                errors.append(f"Ollama fallback active: {exc}")
        else:
            logger.info("Ollama server not reachable at %s; using deterministic local analyzer.", settings.ollama_base_url)

        # 3. Deduplicate & Analyze unprocessed articles
        unprocessed = db.get_unprocessed_articles(limit=25)
        seen_titles = db.get_recent_article_titles(limit=250)

        for article in unprocessed:
            result = analyze_article_with_fallback(
                article=article,
                seen_titles=seen_titles,
                analysis_agent=agents["analysis"] if agents else None,
            )
            if result is None:
                db.mark_article_processed(article["id"], is_duplicate=True)
                continue

            db.insert_innovation(result)
            db.mark_article_processed(article["id"], is_duplicate=False)
            seen_titles.append(article["title"])
            innovations_created += 1

        # 4. Generate All-Industries HTML Newsletter
        top_innovations = db.get_innovations(
            min_score=settings.min_innovation_score,
            limit=settings.top_innovations_count,
        )
        newsletter_id = None
        if top_innovations:
            newsletter = generate_newsletter_digest(
                db=db,
                innovations=top_innovations,
                industry_scope="all",
                newsletter_agent=agents["newsletter"] if agents else None,
            )
            newsletter_id = newsletter["id"]

        # 5. Dispatch Emails (only when explicitly requested AND live flag enabled)
        if send_emails and newsletter_id:
            emailer = EmailService(db)
            dispatch = emailer.send_newsletter_to_eligible_subscribers(newsletter_id)
            emails_sent = dispatch.get("sent", 0)
            if dispatch.get("errors"):
                errors.extend(dispatch["errors"])

        status = "completed_with_warnings" if errors else "completed"
        summary = (
            f"Fetched {articles_fetched} new articles, created {innovations_created} innovations, "
            f"sent {emails_sent} emails. Ollama active: {ollama_ready}."
        )
        db.finish_scheduler_log(
            log_id,
            status=status,
            articles_fetched=articles_fetched,
            innovations_created=innovations_created,
            emails_sent=emails_sent,
            details=summary + (f" Warnings: {'; '.join(errors)}" if errors else ""),
        )
        return {
            "status": status,
            "articles_fetched": articles_fetched,
            "innovations_created": innovations_created,
            "emails_sent": emails_sent,
            "newsletter_id": newsletter_id,
            "ollama_used": bool(agents),
            "warnings": errors,
        }

    except Exception as exc:
        logger.exception("Pipeline run failed: %s", exc)
        db.finish_scheduler_log(
            log_id,
            status="failed",
            articles_fetched=articles_fetched,
            innovations_created=innovations_created,
            emails_sent=emails_sent,
            details=str(exc),
        )
        return {"status": "failed", "error": str(exc)}
