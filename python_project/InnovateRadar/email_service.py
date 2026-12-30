"""Automated Gmail SMTP email delivery service with rate limits and retries."""

from __future__ import annotations

import smtplib
import time
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import Any

from config import settings
from database import Database
from utils.helpers import is_valid_email
from utils.logger import get_logger

logger = get_logger("innovateradar.email")


class EmailService:
    """Handles safe TLS delivery through Gmail SMTP (smtp.gmail.com:587)."""

    def __init__(self, db: Database) -> None:
        self.db = db

    def _send_via_smtp(self, recipient: str, subject: str, html_body: str, text_body: str) -> None:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = f"{settings.sender_name} <{settings.sender_email}>"
        msg["To"] = recipient
        msg.attach(MIMEText(text_body, "plain", "utf-8"))
        msg.attach(MIMEText(html_body, "html", "utf-8"))

        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20) as server:
            server.ehlo()
            server.starttls()
            server.ehlo()
            server.login(settings.smtp_username, settings.smtp_app_password)
            server.sendmail(settings.sender_email, [recipient], msg.as_string())

    def send_single_email(
        self,
        recipient: str,
        subject: str,
        html_body: str,
        newsletter_id: int | None = None,
        subscriber_id: int | None = None,
        max_retries: int = 2,
    ) -> tuple[bool, str | None]:
        if not is_valid_email(recipient):
            return False, "Invalid recipient email address."

        if not settings.live_email_enabled:
            logger.info("Simulated send (LIVE_EMAIL_ENABLED=false) to %s", recipient)
            self.db.log_email_delivery(newsletter_id, subscriber_id, recipient.lower(), "simulated", None)
            return True, None

        if not settings.smtp_configured:
            err = "SMTP credentials are not configured in .env."
            self.db.log_email_delivery(newsletter_id, subscriber_id, recipient.lower(), "failed", err)
            return False, err

        plain_text = "Open this email in an HTML-capable client to read the InnovateRadar AI briefing."
        last_error = None
        for attempt in range(1, max_retries + 1):
            try:
                self._send_via_smtp(recipient, subject, html_body, plain_text)
                self.db.log_email_delivery(newsletter_id, subscriber_id, recipient.lower(), "sent", None)
                return True, None
            except Exception as exc:
                last_error = str(exc)[:300]
                logger.warning("SMTP attempt %d failed for %s: %s", attempt, recipient, last_error)
                time.sleep(1.5 * attempt)

        self.db.log_email_delivery(newsletter_id, subscriber_id, recipient.lower(), "failed", last_error)
        return False, last_error

    def send_newsletter_to_eligible_subscribers(self, newsletter_id: int) -> dict[str, Any]:
        """Deliver a stored newsletter strictly to verified, active subscribers."""
        newsletters = self.db.get_newsletters(limit=50)
        newsletter = next((n for n in newsletters if n["id"] == newsletter_id), None)
        if not newsletter:
            return {"sent": 0, "skipped": 0, "errors": [f"Newsletter id={newsletter_id} not found."]}

        eligible = self.db.get_subscribers(eligible_only=True)
        sent = 0
        skipped = 0
        errors: list[str] = []

        for sub in eligible[: settings.max_emails_per_run]:
            email = sub["email"].lower()
            prefs = sub.get("selected_industries", [])
            scope = newsletter["industry_scope"]
            if scope != "all" and prefs and scope not in prefs:
                skipped += 1
                continue

            if self.db.was_newsletter_sent_to(newsletter_id, email):
                skipped += 1
                continue

            personalized_html = newsletter["html_content"].replace(
                "{UNSUB_TOKEN}", sub["unsubscribe_token"]
            )
            ok, err = self.send_single_email(
                recipient=email,
                subject=newsletter["title"],
                html_body=personalized_html,
                newsletter_id=newsletter_id,
                subscriber_id=sub["id"],
            )
            if ok:
                sent += 1
            elif err:
                errors.append(f"{email}: {err}")

            time.sleep(settings.email_rate_limit_seconds)

        return {"sent": sent, "skipped": skipped, "errors": errors}
