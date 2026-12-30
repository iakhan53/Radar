"""Innovation analysis, deduplication, and transparent 5-factor scoring."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any

from config import SUPPORTED_INDUSTRIES
from tasks import create_analysis_task
from utils.helpers import extract_json_object, normalize_text, title_similarity
from utils.logger import get_logger

logger = get_logger("innovateradar.analyzer")

VALID_INDUSTRY_SLUGS = [ind["slug"] for ind in SUPPORTED_INDUSTRIES]
VALID_STAGES = {"research", "prototype", "pilot", "commercial"}

INDUSTRY_KEYWORDS: dict[str, tuple[str, ...]] = {
    "energy-renewables": ("battery", "solar", "sodium", "lithium", "grid", "hydrogen", "wind", "fusion", "energy"),
    "agriculture-agritech": ("crop", "farm", "soil", "herbicide", "agri", "irrigation", "fao", "livestock", "seed"),
    "civil-construction": ("concrete", "bridge", "cement", "geopolymer", "construction", "building", "structural"),
    "healthcare-tech": ("clinical", "prosthetic", "patient", "medical", "diagnostic", "emg", "biomed", "drug", "hospital"),
    "ai-robotics": ("robot", "neural", "transformer", "autonomous", "llm", "vision model", "actuator", "drone"),
    "electrical-electronics": ("chip", "semiconductor", "transistor", "circuit", "sensor", "pcb", "voltage", "photonic"),
    "mechanical-manufacturing": ("3d print", "additive", "cnc", "alloy", "manufacturing", "turbine", "gear", "metrology"),
    "environmental-tech": ("carbon", "emissions", "recycl", "water", "desalination", "plastic", "climate", "waste"),
    "telecommunications": ("5g", "6g", "antenna", "fiber", "satellite", "spectrum", "wireless", "telecom"),
    "automotive-aerospace": ("ev ", "aircraft", "rocket", "propulsion", "vehicle", "avionics", "aerospace", "braking"),
    "software-it": ("open-source", "compiler", "database", "encryption", "kernel", "github", "kubernetes", "software"),
}


def is_duplicate_title(title: str, existing_titles: list[str], threshold: float = 0.72) -> bool:
    for other in existing_titles:
        if title_similarity(title, other) >= threshold:
            return True
    return False


def _clamp_score(value: Any, default: float = 6.0) -> float:
    try:
        num = float(value)
    except (TypeError, ValueError):
        num = default
    return round(max(1.0, min(10.0, num)), 1)


def _compute_weighted_score(scores: dict[str, float]) -> float:
    weighted = (
        scores["score_novelty"] * 0.25
        + scores["score_significance"] * 0.25
        + scores["score_impact"] * 0.20
        + scores["score_applicability"] * 0.20
        + scores["score_recency"] * 0.10
    )
    return round(max(1.0, min(10.0, weighted)), 1)


def _infer_industry(text: str, fallback: str) -> str:
    lowered = text.lower()
    best_slug = fallback if fallback in VALID_INDUSTRY_SLUGS else "emerging-other"
    best_hits = 0
    for slug, keywords in INDUSTRY_KEYWORDS.items():
        hits = sum(1 for kw in keywords if kw in lowered)
        if hits > best_hits:
            best_hits = hits
            best_slug = slug
    return best_slug


def _infer_maturity(text: str) -> str:
    lowered = text.lower()
    if any(k in lowered for k in ("commercial", "deployed", "general availability", "shipping now")):
        return "commercial"
    if any(k in lowered for k in ("pilot", "field trial", "pilot line", "clinical trial")):
        return "pilot"
    if any(k in lowered for k in ("prototype", "benchtop", "demonstrated", "proof of concept")):
        return "prototype"
    return "research"


def _recency_score(published_at: str | None) -> float:
    if not published_at:
        return 7.0
    try:
        dt = datetime.fromisoformat(published_at.replace("Z", "+00:00"))
        age_days = max(0, (datetime.now(timezone.utc) - dt).days)
        if age_days <= 2:
            return 9.5
        if age_days <= 7:
            return 8.5
        if age_days <= 14:
            return 7.2
        if age_days <= 30:
            return 6.0
        return 4.5
    except ValueError:
        return 7.0


def _heuristic_analysis(article: dict[str, Any]) -> dict[str, Any]:
    """Deterministic local analysis used when Ollama is offline."""
    title = normalize_text(article["title"])
    content = normalize_text(article.get("raw_content", ""))
    combined = f"{title} {content}"
    industry = _infer_industry(combined, article.get("industry_slug") or "emerging-other")
    stage = _infer_maturity(combined)

    lowered = combined.lower()
    boost = sum(
        0.5
        for kw in ("breakthrough", "pilot", "efficiency", "reduce", "first", "novel", "autonomous", "solid-state")
        if kw in lowered
    )

    scores = {
        "score_novelty": _clamp_score(6.6 + min(boost, 2.5)),
        "score_significance": _clamp_score(6.8 + min(boost * 0.9, 2.3)),
        "score_impact": _clamp_score(6.5 + min(boost * 0.85, 2.4)),
        "score_applicability": _clamp_score(6.2 + (1.4 if stage in {"pilot", "commercial"} else 0.6)),
        "score_recency": _recency_score(article.get("published_at")),
    }
    snippet = content[:360] if content else f"Reported by {article['source_name']} covering {title}."
    summary = (
        f"{snippet} Classified under {industry.replace('-', ' ').title()} at the {stage} stage, "
        "this development illustrates active engineering progress reported directly by its original source. "
        "Review the linked publication for methodology, benchmark conditions, and deployment readiness."
    )

    return {
        "article_id": article["id"],
        "title": title,
        "industry_slug": industry,
        "subcategory": "Applied Engineering & R&D",
        "summary": summary,
        "what_it_is": f"{title} ({stage}-stage development).",
        "problem_solved": "Addresses performance, efficiency, or sustainability bottlenecks highlighted in the source report.",
        "how_it_works": snippet[:220],
        "industry_impact": f"Relevant to practitioners tracking {industry.replace('-', ' ')} adoption trends.",
        "applications": "Targeted R&D evaluation, benchmarking, and future pilot integration.",
        "maturity_stage": stage,
        **scores,
        "innovation_score": _compute_weighted_score(scores),
        "source_name": article["source_name"],
        "source_url": article["url"],
        "published_at": article.get("published_at"),
    }


def analyze_article_with_fallback(
    article: dict[str, Any],
    seen_titles: list[str],
    analysis_agent: Any = None,
) -> dict[str, Any] | None:
    """Return analyzed innovation dict, or None if article is a duplicate."""
    if is_duplicate_title(article["title"], seen_titles):
        logger.info("Duplicate skipped: %s", article["title"])
        return None

    if analysis_agent is None:
        return _heuristic_analysis(article)

    try:
        from crewai import Crew, Process

        task = create_analysis_task(analysis_agent, article, VALID_INDUSTRY_SLUGS)
        crew = Crew(agents=[analysis_agent], tasks=[task], process=Process.sequential, verbose=False)
        raw_output = str(crew.kickoff())
        json_text = extract_json_object(raw_output)
        if not json_text:
            raise ValueError("LLM output did not contain a JSON object.")

        parsed = json.loads(json_text)
        industry = parsed.get("industry_slug", "")
        if industry not in VALID_INDUSTRY_SLUGS:
            industry = _infer_industry(article["title"], article.get("industry_slug") or "emerging-other")
        stage = str(parsed.get("maturity_stage", "research")).lower()
        if stage not in VALID_STAGES:
            stage = "research"

        scores = {
            "score_novelty": _clamp_score(parsed.get("score_novelty", 6.5)),
            "score_significance": _clamp_score(parsed.get("score_significance", 6.5)),
            "score_impact": _clamp_score(parsed.get("score_impact", 6.5)),
            "score_applicability": _clamp_score(parsed.get("score_applicability", 6.0)),
            "score_recency": _clamp_score(parsed.get("score_recency", _recency_score(article.get("published_at")))),
        }

        return {
            "article_id": article["id"],
            "title": normalize_text(article["title"]),
            "industry_slug": industry,
            "subcategory": normalize_text(parsed.get("subcategory", "General")),
            "summary": normalize_text(parsed.get("summary", "")) or _heuristic_analysis(article)["summary"],
            "what_it_is": normalize_text(parsed.get("what_it_is", "")),
            "problem_solved": normalize_text(parsed.get("problem_solved", "")),
            "how_it_works": normalize_text(parsed.get("how_it_works", "")),
            "industry_impact": normalize_text(parsed.get("industry_impact", "")),
            "applications": normalize_text(parsed.get("applications", "")),
            "maturity_stage": stage,
            **scores,
            "innovation_score": _compute_weighted_score(scores),
            "source_name": article["source_name"],
            "source_url": article["url"],
            "published_at": article.get("published_at"),
        }
    except Exception as exc:
        logger.warning("Ollama analysis fallback for '%s': %s", article["title"], exc)
        return _heuristic_analysis(article)
