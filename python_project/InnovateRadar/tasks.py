"""CrewAI task definitions for discovery screening, analysis, and briefing synthesis."""

from __future__ import annotations

import json
from typing import Any


def create_analysis_task(analysis_agent: Any, article: dict[str, Any], industries_list: list[str]) -> Any:
    """Create a structured JSON analysis task for a single candidate article."""
    from crewai import Task

    return Task(
        description=(
            "Analyze the following article strictly from the provided source text. "
            "Do NOT invent facts, metrics, or URLs. If the technology is early research, "
            "mark maturity_stage as 'research'.\n\n"
            f"Title: {article['title']}\n"
            f"Source: {article['source_name']}\n"
            f"URL: {article['url']}\n"
            f"Published: {article.get('published_at', '')}\n"
            f"Content:\n{article.get('raw_content', '')}\n\n"
            f"Allowed industry_slug values: {', '.join(industries_list)}\n"
            "Return ONLY a valid JSON object with keys:\n"
            "industry_slug, subcategory, summary (100-150 words), what_it_is, "
            "problem_solved, how_it_works, industry_impact, applications, "
            "maturity_stage (one of: research, prototype, pilot, commercial), "
            "score_novelty (1-10), score_significance (1-10), score_impact (1-10), "
            "score_applicability (1-10), score_recency (1-10)."
        ),
        expected_output="A single valid JSON object describing the analyzed innovation.",
        agent=analysis_agent,
    )


def create_executive_summary_task(newsletter_agent: Any, innovations: list[dict[str, Any]]) -> Any:
    """Create a task to write the opening executive summary and closing trend note."""
    from crewai import Task

    digest = [
        {
            "title": item["title"],
            "industry": item.get("industry_name") or item["industry_slug"],
            "score": item["innovation_score"],
            "maturity": item["maturity_stage"],
        }
        for item in innovations[:10]
    ]
    return Task(
        description=(
            "Write a concise newsletter executive summary (2-3 sentences) and a closing "
            "emerging trends note (2 sentences) based strictly on these top innovations:\n"
            f"{json.dumps(digest, indent=2)}\n\n"
            "Return ONLY a JSON object with keys: executive_summary, closing_trends."
        ),
        expected_output="A valid JSON object with executive_summary and closing_trends.",
        agent=newsletter_agent,
    )
