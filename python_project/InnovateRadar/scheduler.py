"""Local APScheduler daemon so scheduled runs never depend on an open Streamlit tab."""

from __future__ import annotations

from apscheduler.schedulers.blocking import BlockingScheduler
from apscheduler.triggers.cron import CronTrigger

from config import settings
from crew import run_pipeline
from database import Database
from utils.logger import get_logger

logger = get_logger("innovateradar.scheduler")


def scheduled_job() -> None:
    db = Database()
    logger.info("Starting scheduled InnovateRadar AI pipeline run.")
    result = run_pipeline(
        db=db,
        demo_mode=settings.demo_mode,
        send_emails=settings.live_email_enabled,
    )
    logger.info("Scheduled run finished: %s", result.get("status"))


def start_scheduler() -> None:
    scheduler = BlockingScheduler()
    freq = settings.newsletter_frequency.lower()
    if freq == "weekly":
        trigger = CronTrigger(day_of_week="mon", hour=settings.schedule_hour, minute=settings.schedule_minute)
        desc = f"Weekly on Monday at {settings.schedule_hour:02d}:{settings.schedule_minute:02d}"
    else:
        trigger = CronTrigger(hour=settings.schedule_hour, minute=settings.schedule_minute)
        desc = f"Daily at {settings.schedule_hour:02d}:{settings.schedule_minute:02d}"

    scheduler.add_job(scheduled_job, trigger=trigger, id="innovateradar_digest", replace_existing=True)
    logger.info("Scheduler running (%s). Press Ctrl+C to stop.", desc)
    try:
        scheduler.start()
    except (KeyboardInterrupt, SystemExit):
        logger.info("Scheduler stopped cleanly.")


if __name__ == "__main__":
    start_scheduler()
