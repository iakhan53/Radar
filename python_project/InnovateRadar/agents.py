"""CrewAI agent definitions powered exclusively by local Ollama models."""

from __future__ import annotations

from typing import Any
import requests

from config import settings
from utils.logger import get_logger

logger = get_logger("innovateradar.agents")


def check_ollama_available() -> bool:
    """Return True if the local Ollama HTTP server is reachable."""
    try:
        resp = requests.get(f"{settings.ollama_base_url}/api/tags", timeout=3)
        return resp.status_code == 200
    except Exception:
        return False


def build_ollama_llm() -> Any:
    """Instantiate a CrewAI LLM client pointed at local Ollama (no API key)."""
    from crewai import LLM

    model_id = settings.ollama_model
    if not model_id.startswith("ollama/"):
        model_id = f"ollama/{model_id}"
    return LLM(
        model=model_id,
        base_url=settings.ollama_base_url,
        temperature=0.2,
    )


def create_agents(llm: Any) -> dict[str, Any]:
    """Create the three core InnovateRadar AI agents."""
    from crewai import Agent

    research_agent = Agent(
        role="InnovationResearchAgent",
        goal=(
            "Identify genuinely new technological breakthroughs, engineering advances, "
            "and practical research findings across multiple industries while discarding "
            "promotional noise and duplicate news."
        ),
        backstory=(
            "You are a senior technology scout monitoring peer-reviewed preprints, "
            "engineering journals, standards institutes, and reputable public feeds. "
            "You never fabricate URLs, dates, or technical claims."
        ),
        llm=llm,
        verbose=False,
        allow_delegation=False,
    )

    analysis_agent = Agent(
        role="InnovationAnalysisAgent",
        goal=(
            "Classify each innovation by industry and maturity stage, assign a transparent "
            "1-to-10 score across novelty, technical significance, industry impact, "
            "practical applicability, and recency, and produce a concise 100-150 word summary."
        ),
        backstory=(
            "You are an interdisciplinary R&D analyst skilled in separating early laboratory "
            "concepts from pilot prototypes and commercially deployed systems."
        ),
        llm=llm,
        verbose=False,
        allow_delegation=False,
    )

    newsletter_agent = Agent(
        role="NewsletterGenerationAgent",
        goal=(
            "Compose a clear, executive-ready HTML newsletter briefing summarizing the "
            "highest-ranked innovations and highlighting cross-industry emerging trends."
        ),
        backstory=(
            "You are a technical editor who writes crisp, accurate engineering digests "
            "designed for busy practitioners, researchers, and industry leaders."
        ),
        llm=llm,
        verbose=False,
        allow_delegation=False,
    )

    return {
        "research": research_agent,
        "analysis": analysis_agent,
        "newsletter": newsletter_agent,
    }
