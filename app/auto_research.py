from time import perf_counter
from typing import Literal

from fastapi import HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, ConfigDict, Field

from .discovery import FindRequest, find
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

    auto_extract: bool = False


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
        local_report.check.decision == "review"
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
    finally:
        response["timings"]["search"] = round((perf_counter() - started) * 1000, 1)

    return response
