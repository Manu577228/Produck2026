"""Web discovery returns candidates. Only saved extracts can produce citations."""

import asyncio
from datetime import date, datetime
from email.utils import parsedate_to_datetime
from html import unescape
import re
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field, HttpUrl, ValidationError

from .date_filter import Window, cutoff_for
from .passages import INSTRUCTION
from .transport import request
from .hosted_produck import configured as hosted_configured
from .ranking import doc_map, documentation_host, score_page, url_key

router = APIRouter(tags=["Web search"])


class Query(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    query: str = Field(min_length=3, max_length=350)


class FindRequest(Query):
    role: Literal["general", "engineering", "security", "sales"] = "general"
    freshness: Window = "any"
    limit: int = Field(default=5, ge=1, le=10)


class InspectRequest(Query):
    freshness: Window = "any"
    url: str = Field(min_length=1, max_length=2048)
    limit: int = Field(default=3, ge=1, le=5)


class Candidate(BaseModel):
    title: str
    url: str
    snippet: str
    date_hint: date | None
    fit_reason: str
    score: int
    score_parts: dict[str, int]
    official_host: str | None
    matched_terms: list[str]
    role_matches: list[str]
    spam_signals: list[str]
    freshness: str
    search_scope: Literal["web", "documentation"]
    provider_position: int
    inspect: InspectRequest


class Discovery(BaseModel):
    provider: Literal["Produck MCP / Tavily", "Produck MCP / Serper", "Produck hosted / Tavily"] = "Produck MCP / Tavily"
    evidence_status: Literal["unverified"] = "unverified"
    results: list[Candidate]
    excluded: int
    date_filtered: int
    documentation_lookup: bool
    warnings: list[str]


def page_date(value):
    if not isinstance(value, str):
        return None
    try:
        return datetime.fromisoformat(value.strip()).date()
    except ValueError:
        try:
            return parsedate_to_datetime(value).date()
        except (TypeError, ValueError, OverflowError):
            return None


@router.post("/v1/find", response_model=Discovery)
async def find(body: FindRequest):
    """Search the web and supplement missing project documentation when available."""
    today = date.today()
    cutoff = cutoff_for(body.freshness, today)
    query = body.query
    filters = {"time_filter": body.freshness} if cutoff else {}
    docs = doc_map(body.query)
    warnings, ranked = [], []
    seen = set()
    excluded = date_filtered = 0

    def collect(rows, scope, allowed=None):
        nonlocal excluded, date_filtered
        for position, row in enumerate(rows, 1):
            link = row.get("url")
            if not isinstance(link, str) or "\\" in link or any(c.isspace() for c in link):
                continue
            try:
                url = HttpUrl(link)
            except ValidationError:
                continue
            if url.username is not None or url.password is not None:
                continue
            key = url_key(url)
            if key in seen:
                continue
            host = documentation_host(url, docs)
            if allowed is not None and host not in allowed:
                continue
            title = " ".join(unescape(row.get("title") or "").split())
            snippet = " ".join(unescape(row.get("snippet") or "").split())
            if INSTRUCTION.search(f"{title} {snippet}"):
                excluded += 1
                continue
            hint = page_date(row.get("date"))
            if (hint and hint > today) or (cutoff and (hint is None or hint < cutoff)):
                date_filtered += 1
                continue
            seen.add(key)
            rating = score_page(body.query, body.role, title, snippet, url,
                                host, position, hint, today)
            if scope == "documentation" and not rating["score_parts"]["authority"]:
                continue
            ranked.append(Candidate(
                title=title or url.host, url=link, snippet=snippet[:320], date_hint=hint,
                inspect=InspectRequest(url=link, query=body.query, freshness=body.freshness),
                search_scope=scope,
                provider_position=position, **rating,
            ))

    collect(await request("find", query=query, count=min(10, max(5, body.limit * 2)), **filters), "web")
    present = {r.official_host for r in ranked if r.score_parts["authority"]}
    missing = [host for host in docs if host not in present][:4]
    if missing:
        # One optional lookup. Preserve the first pass even if the provider can't filter.
        try:
            async with asyncio.timeout(9):
                extra = await request("find", query=query, count=4, domains=missing, **filters)
            collect(extra, "documentation", missing)
        except (HTTPException, TimeoutError):
            warnings.append("The documentation lookup was unavailable. Showing web results.")
        else:
            if not any(r.search_scope == "documentation" for r in ranked):
                warnings.append("No additional eligible documentation pages were found.")

    ranked.sort(key=lambda page: (
        -page.score,
        -page.score_parts["relevance"], page.provider_position, page.url,
    ))
    if cutoff:
        warnings.append(f"Using reported publication dates from {cutoff} through {today} inclusive.")
        if not ranked:
            warnings.append("Try freshness any to include undated pages and older sources.")
    if date_filtered:
        warnings.append(f"Skipped {date_filtered} results that did not meet the publication date filter.")
    if excluded:
        warnings.append("Some results contained instruction-like text and were excluded.")
    provider = ("Produck hosted / Tavily" if hosted_configured() else
                "Produck MCP / Serper" if cutoff else "Produck MCP / Tavily")
    return Discovery(provider=provider, results=ranked[:body.limit], excluded=excluded, date_filtered=date_filtered,
                     documentation_lookup=bool(missing), warnings=warnings)


async def extract(body: InspectRequest):
    try:
        parsed = HttpUrl(body.url)
    except ValidationError:
        raise HTTPException(422, "Choose an HTTP or HTTPS link from find.") from None
    if parsed.username or parsed.password:
        raise HTTPException(422, "Choose a public URL without credentials.")
    data = await request("inspect", query=body.query, url=body.url)
    text = data["text"].replace("\x00", "")
    if not text.strip() or (len(text) < 1200 and re.search(
        r"\b(?:sign in to continue|log in to (?:view|continue)|subscribe to (?:read|continue)|"
        r"access denied|enable javascript to continue|verify you are human)\b", text, re.I
    )):
        raise HTTPException(424, "The extract looks empty or access restricted. Try another result.")
    # Only the local connector can supply web metadata. Ignore dates in page text.
    return parsed, text, page_date(data.get("published_date"))
