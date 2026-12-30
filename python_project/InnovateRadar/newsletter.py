"""Responsive HTML newsletter builder supporting all-industry and industry-specific digests."""

from __future__ import annotations

import json
from collections import defaultdict
from datetime import datetime, timezone
from typing import Any

from jinja2 import Environment, FileSystemLoader, select_autoescape

from config import settings
from database import Database
from tasks import create_executive_summary_task
from utils.helpers import extract_json_object
from utils.logger import get_logger

logger = get_logger("innovateradar.newsletter")


def _build_copy(innovations: list[dict[str, Any]], newsletter_agent: Any = None) -> tuple[str, str]:
    industry_names = sorted({item.get("industry_name") or item["industry_slug"] for item in innovations})
    fallback_exec = (
        f"This edition highlights {len(innovations)} vetted engineering and technology developments "
        f"across {len(industry_names)} sectors, ranked transparently on novelty, significance, impact, "
        "applicability, and recency."
    )
    fallback_trends = (
        "Across monitored sources, practical efficiency gains—lower-carbon materials, autonomous "
        "field systems, and localized inference—remain dominant themes moving from lab research toward pilots."
    )

    if newsletter_agent is None or not innovations:
        return fallback_exec, fallback_trends

    try:
        from crewai import Crew, Process

        task = create_executive_summary_task(newsletter_agent, innovations)
        crew = Crew(agents=[newsletter_agent], tasks=[task], process=Process.sequential, verbose=False)
        raw = str(crew.kickoff())
        json_str = extract_json_object(raw)
        if not json_str:
            return fallback_exec, fallback_trends
        parsed = json.loads(json_str)
        return (
            str(parsed.get("executive_summary") or fallback_exec),
            str(parsed.get("closing_trends") or fallback_trends),
        )
    except Exception as exc:
        logger.warning("Newsletter copy fallback triggered: %s", exc)
        return fallback_exec, fallback_trends


def render_newsletter_html(
    innovations: list[dict[str, Any]],
    scope_label: str,
    executive_summary: str,
    closing_trends: str,
    unsubscribe_url: str,
) -> str:
    """Render newsletter HTML with Jinja2 autoescaping enabled."""
    env = Environment(
        loader=FileSystemLoader(str(settings.templates_dir)),
        autoescape=select_autoescape(["html", "xml"]),
    )
    template = env.get_template("newsletter.html")
    grouped: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for item in innovations:
        key = item.get("industry_name") or item["industry_slug"].replace("-", " ").title()
        grouped[key].append(item)

    issue_date = datetime.now(timezone.utc).strftime("%B %d, %Y")
    title = f"InnovateRadar AI — {issue_date}"
    return template.render(
        title=title,
        issue_date=issue_date,
        scope_label=scope_label,
        executive_summary=executive_summary,
        grouped_innovations=dict(grouped),
        closing_trends=closing_trends,
        unsubscribe_url=unsubscribe_url,
    )


def generate_newsletter_digest(
    db: Database,
    innovations: list[dict[str, Any]],
    industry_scope: str = "all",
    newsletter_agent: Any = None,
) -> dict[str, Any]:
    """Generate and persist a newsletter issue in SQLite and output/ directory."""
    if not innovations:
        raise ValueError("Cannot generate newsletter with zero innovations.")

    scope_label = (
        "All Supported Industries"
        if industry_scope == "all"
        else industry_scope.replace("-", " ").title()
    )
    exec_summary, closing_trends = _build_copy(innovations, newsletter_agent)
    placeholder_unsub = f"{settings.app_base_url.rstrip('/')}/?unsubscribe={{UNSUB_TOKEN}}"
    html = render_newsletter_html(
        innovations=innovations,
        scope_label=scope_label,
        executive_summary=exec_summary,
        closing_trends=closing_trends,
        unsubscribe_url=placeholder_unsub,
    )

    issue_date = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    title = f"InnovateRadar AI Briefing ({scope_label}) — {issue_date}"
    newsletter_id = db.save_newsletter(
        title=title,
        industry_scope=industry_scope,
        executive_summary=exec_summary,
        html_content=html,
        innovation_count=len(innovations),
    )

    out_path = settings.output_dir / f"newsletter_{newsletter_id}_{issue_date}.html"
    out_path.write_text(html, encoding="utf-8")
    logger.info("Saved newsletter preview to %s", out_path)

    return {
        "id": newsletter_id,
        "title": title,
        "industry_scope": industry_scope,
        "html_content": html,
        "output_path": str(out_path),
    }
