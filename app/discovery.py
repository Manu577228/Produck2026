"""Web discovery returns candidates. Only saved extracts can produce citations."""

import asyncio
from datetime import date, datetime
from email.utils import parsedate_to_datetime
from html import unescape
import re
from typing import Literal
from urllib.parse import urlsplit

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
    date_unverified: bool = False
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
    warnings, ranked, undated = [], [], []
    seen = set()
    undated_keys = set()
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
            if (hint and hint > today) or (cutoff and hint is not None and hint < cutoff):
                date_filtered += 1
                continue
            unknown_in_window = cutoff is not None and hint is None
            if unknown_in_window and key in undated_keys:
                continue
            rating = score_page(body.query, body.role, title, snippet, url,
                                host, position, hint, today)
            if scope == "documentation" and not rating["score_parts"]["authority"]:
                continue
            candidate = Candidate(
                title=title or url.host, url=link, snippet=snippet[:320], date_hint=hint,
                date_unverified=unknown_in_window,
                # Inspection can verify a quotation from an undated page,
                # but the selected date window is NOT verified. Saved-source
                # research keeps its original strict publication-date filter.
                inspect=InspectRequest(url=link, query=body.query,
                                       freshness="any" if unknown_in_window else body.freshness),
                search_scope=scope,
                provider_position=position, **rating,
            )
            if unknown_in_window:
                undated_keys.add(key)
                undated.append(candidate)
            else:
                seen.add(key)
                ranked.append(candidate)

    collect(await request("find", query=query, count=min(10, max(5, body.limit * 2)), **filters), "web")
    # Search providers sometimes return only translated documentation for an
    # English question. Retry once with a language hint before extracting pages.
    if (docs and ranked and all(
        re.match(r"^/[a-z]{2}(?:-[a-z]{2})?/", urlsplit(r.url).path.lower())
        for r in ranked[:body.limit]
    )):
        try:
            async with asyncio.timeout(9):
                english_rows = await request("find", query=query + " English documentation", count=8)
            collect(english_rows, "web")
        except (HTTPException, TimeoutError):
            warnings.append("English documentation retry was unavailable.")

    # Localized Python docs frequently outrank the default English edition.
    # Derive a canonical English candidate only for the same official host and
    # versioned documentation path. This is a discovery lead, not evidence:
    # extraction and the normal citation checks still have to succeed.
    if docs.get("docs.python.org"):
        for original in list(ranked):
            parsed = urlsplit(original.url)
            if parsed.hostname != "docs.python.org":
                continue
            match = re.match(r"^/[a-z]{2}(?:-[a-z]{2})?(/\\d+\\.\\d+/.*)$", parsed.path)
            if not match:
                continue
            english_url = "https://docs.python.org" + match.group(1)
            if english_url in seen:
                continue
            try:
                english = HttpUrl(english_url)
            except ValidationError:
                continue
            seen.add(url_key(english))
            rating = score_page(body.query, body.role, original.title,
                                original.snippet, english, "docs.python.org",
                                original.provider_position, original.date_hint, today)
            ranked.append(Candidate(
                title=original.title, url=english_url, snippet=original.snippet,
                date_hint=original.date_hint, date_unverified=original.date_unverified,
                inspect=InspectRequest(url=english_url, query=body.query,
                                       freshness=original.inspect.freshness),
                search_scope="documentation", provider_position=original.provider_position,
                **rating,
            ))

    present = {r.official_host for r in ranked if r.score_parts["authority"]}
    missing = [host for host in docs if host not in present][:4]
    if missing:
        # One optional lookup. Preserve the first pass even if the provider can't filter.
        try:
            async with asyncio.timeout(9):
                extra = await request("find", query=query + " site:" + missing[0], count=6, domains=missing, **filters)
            collect(extra, "documentation", missing)
        except (HTTPException, TimeoutError):
            warnings.append("The documentation lookup was unavailable. Showing web results.")
        else:
            if not any(r.search_scope == "documentation" for r in ranked):
                warnings.append("No additional eligible documentation pages were found.")

    def rank_key(page):
        return (-page.score, -page.score_parts["relevance"], page.provider_position, page.url)

    ranked.sort(key=rank_key)
    if cutoff:
        # The web provider has already received the requested time window.
        # Some providers omit per-result publication metadata. Do not
        # misrepresent missing dates as in-window, or discard all real leads.
        warnings.append(f"Requested publication window: {cutoff} through {today} inclusive.")
        if not ranked and undated:
            ranked = sorted(undated, key=rank_key)
            warnings.append("No results have a confirmed publication date in this window. Showing relevant undated results from the provider's filtered search; their publication dates and freshness are unverified.")
        elif not ranked:
            warnings.append("No eligible results. Try a broader publication window or Any time.")
        elif undated:
            warnings.append(f"Excluded {len(undated)} undated results because dated matches were available.")
    if date_filtered:
        warnings.append(f"Skipped {date_filtered} results that did not meet the publication date filter.")
    if excluded:
        warnings.append("Some results contained instruction-like text and were excluded.")
    provider = ("Produck hosted / Tavily" if hosted_configured() else
                "Produck MCP / Serper" if cutoff else "Produck MCP / Tavily")
    return Discovery(provider=provider, results=ranked[:body.limit], excluded=excluded, date_filtered=date_filtered,
                     documentation_lookup=bool(missing), warnings=warnings)


async def extract(body: InspectRequest, *, firecrawl=False, jina=False):
    try:
        parsed = HttpUrl(body.url)
    except ValidationError:
        raise HTTPException(422, "Choose an HTTP or HTTPS link from find.") from None
    if parsed.username or parsed.password:
        raise HTTPException(422, "Choose a public URL without credentials.")
    if firecrawl or jina:
        from . import hosted_produck
        if not hosted_produck.configured():
            raise HTTPException(503, "This reader requires hosted Produck.")
        data = await hosted_produck.request("inspect", query=body.query, url=body.url, firecrawl=firecrawl, jina=jina)
    else:
        data = await request("inspect", query=body.query, url=body.url)
    text = data["text"].replace("\x00", "")
    if not text.strip() or (len(text) < 1200 and re.search(
        r"\b(?:sign in to continue|log in to (?:view|continue)|subscribe to (?:read|continue)|"
        r"access denied|enable javascript to continue|verify you are human)\b", text, re.I
    )):
        raise HTTPException(424, "The extract looks empty or access restricted. Try another result.")
    # Use provider-reported publication metadata, never infer dates from page text.
    return parsed, text, page_date(data.get("published_date"))
