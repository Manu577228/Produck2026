from time import perf_counter
from typing import Literal

from fastapi import HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, ConfigDict, Field

from .discovery import FindRequest, InspectRequest, Candidate, find
from .produck_serper import _search as serper_search
from .ranking import doc_map, documentation_host, score_page
from .passages import INSTRUCTION
from pydantic import HttpUrl
from datetime import date
from .date_filter import Window


class ResearchRequest(BaseModel):

    model_config = ConfigDict(
        str_strip_whitespace=True,
        extra="forbid"
    )

    question: str = Field(
        min_length=3,
        max_length=350
    )

    role: Literal[
        "general",
        "engineering",
        "security",
        "sales"
    ] = "general"

    freshness: Window = "any"

    limit: int = Field(
        default=5,
        ge=1,
        le=10
    )

    allow_web: bool = False
    force_web: bool = False

    auto_extract: bool = False


def _serper_candidates(question, role, freshness, limit, payload):
    """Rank Serper leads using the same scoring model; never promote snippets to evidence."""
    today = date.today()
    docs = doc_map(question)
    candidates = []
    seen = set()
    for position, row in enumerate(payload["results"], 1):
        url_text = row["url"]
        if url_text in seen:
            continue
        seen.add(url_text)
        url = HttpUrl(url_text)
        title, snippet = row["title"], row["snippet"]
        if INSTRUCTION.search(title + " " + snippet):
            continue
        host = documentation_host(url, docs)
        rating = score_page(question, role, title, snippet, url, host, position, None, today)
        candidates.append(Candidate(
            title=title or url.host, url=url_text, snippet=snippet[:320],
            date_hint=None, date_unverified=freshness != "any",
            inspect=InspectRequest(url=url_text, query=question, freshness="any"),
            search_scope="web", provider_position=position, **rating
        ))
    candidates.sort(key=lambda c: (-c.score, -c.score_parts["relevance"], c.provider_position))
    return candidates[:limit]


async def perform_research(body, answer_function, answer_model):

    local_request = answer_model(
        question=body.question,
        freshness=body.freshness,
        limit=body.limit
    )

    started = perf_counter()
    local_report = await run_in_threadpool(
        answer_function,
        local_request
    )

    response = {
        "timings": {"saved": round((perf_counter() - started) * 1000, 1)},
        "question": body.question,
        "mode": "saved",
        "local_report": local_report,
        "web_results": [],
        "web_searched": False,
        "web_error": None,
        "warnings": []
    }

    if (
        not getattr(body, "force_web", False)
        and local_report.check.decision == "review"
        and local_report.evidence
    ):
        return response

    if not body.allow_web:
        return response

    search_request = FindRequest(
        query=body.question,
        role=body.role,
        freshness=body.freshness,
        limit=body.limit
    )

    started = perf_counter()
    try:
        discovery = await find(search_request)

        response["search_provider"] = getattr(discovery, "provider", None)
        response["web_searched"] = True
        response["web_results"] = discovery.results
        response["warnings"] = discovery.warnings

        if discovery.results:
            response["mode"] = "web"
        else:
            response["mode"] = "no_results"

    except HTTPException as error:
        response["mode"] = "web_unavailable"
        response["web_error"] = str(error.detail)
    except TimeoutError:
        response["mode"] = "web_unavailable"
        response["web_error"] = "Primary search timed out."
    finally:
        response["timings"]["search"] = round((perf_counter() - started) * 1000, 1)

    if not response["web_results"]:
        # Serper is an optional secondary provider. It must never replace
        # existing Tavily results or bypass the saved-extract citation workflow.
        try:
            fallback = await run_in_threadpool(serper_search, body.question, body.limit)
            leads = _serper_candidates(body.question, body.role, body.freshness,
                                       body.limit, fallback)
            if leads:
                response["web_results"] = leads
                response["web_searched"] = True
                response["mode"] = "web"
                response["search_provider"] = "Produck / Serper (fallback)"
                response["web_error"] = None
                response["warnings"].append(
                    "Serper fallback results are unverified search leads; extract sources before citing."
                )
                if body.freshness != "any":
                    response["warnings"].append(
                        "Serper fallback cannot confirm publication dates or the requested freshness window."
                    )
        except (HTTPException, TimeoutError, ValueError, KeyError, TypeError):
            response["warnings"].append("Secondary Serper search was unavailable.")

    return response
