from __future__ import annotations

import hashlib
import os
import re
from collections import Counter
from datetime import date, datetime
from time import perf_counter
from typing import List, Literal, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field, HttpUrl, field_validator
from psycopg.errors import UndefinedColumn, UndefinedTable

from .guest_session import router as guest_session_router, current_guest, owner_from_request, guest_owner
from .db import connect
from .date_filter import BLOCKED, CANDIDATES, DateFilter, Window, cutoff_for, date_message
from .evidence_check import EvidenceCheck, WORD_RE, search_terms, select_evidence
from .ranking import normalize
from .passages import INSTRUCTION, index_source
from .discovery import InspectRequest, extract, router as search_router
from .transport import router as connector_router
from .produck_catalog import router as produck_catalog_router
from .produck_github import router as produck_github_router
from .produck_assemblyai import router as produck_assemblyai_router
from .produck_serper import router as produck_serper_router
from .produck_coingecko import router as produck_coingecko_router
from .produck_exa import router as produck_exa_router
from .produck_wikipedia import router as produck_wikipedia_router
from .produck_crossref import router as produck_crossref_router
from .rate_limit import RateLimitMiddleware

MAX_REQUEST_BYTES = 2 * 1024 * 1024


class RequestSizeLimit:
    """Reject oversized API request bodies before application processing."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or not scope["path"].startswith("/v1/"):
            await self.app(scope, receive, send)
            return

        async def reject():
            response = JSONResponse(
                {"detail": "Request body exceeds 2 MiB."},
                status_code=413,
            )
            await response(scope, receive, send)

        headers = dict(scope.get("headers", []))
        length = headers.get(b"content-length")

        if length is not None:
            try:
                if int(length) > MAX_REQUEST_BYTES:
                    await reject()
                    return
            except ValueError:
                pass

        received = 0

        async def limited_receive():
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > MAX_REQUEST_BYTES:
                    raise RequestBodyTooLarge()
            return message

        response_started = False

        async def tracked_send(message):
            nonlocal response_started
            if message["type"] == "http.response.start":
                response_started = True
            await send(message)

        try:
            await self.app(scope, limited_receive, tracked_send)
        except RequestBodyTooLarge:
            if not response_started:
                await reject()
            else:
                raise


class RequestBodyTooLarge(Exception):
    pass


APP_ENV = os.environ.get("APP_ENV", "development").strip().lower()
API_KEY = os.environ.get("EVIDENCE_API_KEY", "").strip()

if APP_ENV == "production" and not API_KEY:
    raise RuntimeError(
        "EVIDENCE_API_KEY must be configured when APP_ENV=production."
    )
app = FastAPI(
    title="Proofline Evidence API",
    description="Retrieve relevant source passages with citations and freshness metadata.",
    version="0.3.0",
)
app.include_router(connector_router)
app.include_router(produck_catalog_router)
app.include_router(produck_github_router)
app.include_router(produck_assemblyai_router)
app.include_router(produck_serper_router)
app.include_router(produck_coingecko_router)
app.include_router(produck_exa_router)
app.include_router(produck_wikipedia_router)
app.include_router(produck_crossref_router)
from .produck_media import router as media_router
app.include_router(media_router)
from .orchestration_routes import router as orchestration_router
app.include_router(orchestration_router)
app.include_router(guest_session_router)
app.add_middleware(RequestSizeLimit)

if os.environ.get("RATE_LIMIT_ENABLED", "false").lower() == "true":
    app.add_middleware(
        RateLimitMiddleware,
        limit=int(os.environ.get("RATE_LIMIT_REQUESTS", "60")),
        window_seconds=int(os.environ.get("RATE_LIMIT_WINDOW_SECONDS", "60")),
    )
from .ai_routes import router as ai_router

app.include_router(search_router)
app.include_router(ai_router)
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.environ.get("CORS_ORIGINS", "http://localhost:5173").split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class SourceInput(BaseModel):
    url: HttpUrl
    title: str = Field(..., min_length=1, max_length=500)
    content: str = Field(..., min_length=1, max_length=1_000_000)
    published_at: Optional[date] = None

    @field_validator("title", "content")
    @classmethod
    def valid_text(cls, value: str, info) -> str:
        if not value.strip() or "\x00" in value:
            raise ValueError("Use nonblank text without null characters.")
        # Preserve the original source text for exact citation offsets.
        return " ".join(value.split()) if info.field_name == "title" else value


class SourceRecord(BaseModel):
    id: str
    url: str
    title: str
    published_at: date | None
    created_at: datetime
    chars: int


class AnswerRequest(BaseModel):
    question: str = Field(..., min_length=3, max_length=2000)
    source_ids: Optional[List[str]] = None
    limit: int = Field(8, ge=1, le=30)
    freshness: Window = "any"


class Evidence(BaseModel):
    citation_id: str
    source_id: str
    start_char: int
    end_char: int
    title: str
    url: str
    published_at: date | None
    freshness: str
    passage: str
    score: float
    warnings: List[str]
    match_role: Literal["candidate", "context"] = "candidate"


class AnswerResponse(BaseModel):
    question: str
    summary: str
    evidence: List[Evidence]
    warnings: List[str]
    check: EvidenceCheck
    date_filter: DateFilter


@app.exception_handler(UndefinedTable)
@app.exception_handler(UndefinedColumn)
async def missing_schema(request, exc):
    return JSONResponse(
        {"detail": "Database schema unavailable. Run python -m app.migrate from the project root."},
        status_code=503,
    )


@app.middleware("http")
async def optional_api_key(request, call_next):
    if APP_ENV == "production" and request.method not in ("GET", "HEAD", "OPTIONS") and request.url.path.startswith("/v1/"):
        allowed = {origin.strip() for origin in os.environ.get("CORS_ORIGINS", "").split(",") if origin.strip()}
        if request.headers.get("origin") not in allowed:
            return JSONResponse({"detail": "Untrusted request origin."}, status_code=403)
    if API_KEY and os.getenv("REQUIRE_API_KEY_FOR_GUEST", "false").lower() == "true" and request.method != "OPTIONS" and request.url.path.startswith("/v1/") and not request.url.path.startswith("/v1/session"):
        if request.headers.get("x-api-key") != API_KEY:
            return JSONResponse(
                {"detail": "A valid X-API-Key header is required."}, status_code=401
            )
    if request.method != "OPTIONS" and request.url.path.startswith("/v1/") and not request.url.path.startswith("/v1/session"):
        owner = owner_from_request(request)
        if owner is None:
            return JSONResponse({"detail": "Start a guest session first."}, status_code=401)
    else:
        owner = None
    token = current_guest.set(owner)
    try:
        return await call_next(request)
    finally:
        current_guest.reset(token)


@app.get("/health")
def health():
    return {"status": "ok", "service": "proofline-evidence-api"}


@app.post("/v1/sources", response_model=SourceRecord, status_code=201)
def add_source(source: SourceInput):
    url = str(source.url)
    digest = hashlib.sha256((guest_owner() + "\0" + url + "\0" + source.title + "\0" + source.content).encode("utf-8")).hexdigest()[:20]
    with connect() as db:
        row = db.execute("""
            INSERT INTO sources (id, url, title, content, published_at, owner_session)
            VALUES (%s, %s, %s, %s, %s, %s)
            ON CONFLICT (id) DO UPDATE
            SET published_at = EXCLUDED.published_at, excluded_passages = 0
            RETURNING id, url, title, published_at, created_at, char_length(content) AS chars
        """, (digest, url, source.title, source.content, source.published_at, guest_owner())).fetchone()
        # The upsert locks this source until the entire index update commits.
        db.execute("DELETE FROM passages WHERE source_id = %s", (digest,))
        index_source(db, digest, source.content)
    return row


@app.get("/v1/sources", response_model=List[SourceRecord])
def list_sources(limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0)):
    with connect() as db:
        return db.execute("""
            SELECT id, url, title, published_at, created_at, char_length(content) AS chars
            FROM sources WHERE owner_session = %s ORDER BY created_at DESC, id LIMIT %s OFFSET %s
        """, (guest_owner(), limit, offset)).fetchall()


@app.delete("/v1/sources/{source_id}", status_code=204)
def delete_source(source_id: str):
    with connect() as db:
        cursor = db.execute("DELETE FROM sources WHERE id = %s AND owner_session = %s", (source_id, guest_owner()))
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Source not found")


def freshness(published_at: date | None) -> str:
    if published_at is None:
        return "unknown"
    age = (date.today() - published_at).days
    if age < 0:
        return "future_date"
    if age <= 90:
        return "recent"
    if age <= 365:
        return "older"
    return "stale"


def has_repeated_blocks(passage: str) -> bool:
    """Detect copied runs in an extract without changing its citation text."""
    tokens = re.findall(r"\w+|[^\w\s]", passage)
    if len(tokens) < 24:
        return False

    # Compare adjacent token runs. Preserve case, operators and punctuation.
    blocks = set()
    covered = 0
    i = 0
    while i + 6 <= len(tokens):
        for width in range(min(24, (len(tokens) - i) // 2), 2, -1):
            if tokens[i] != tokens[i + width]:
                continue
            block = tokens[i:i + width]
            if block != tokens[i + width:i + 2 * width]:
                continue
            if len({token for token in block if token[0].isalnum()}) < 2:
                continue
            blocks.add(tuple(block))
            covered += 2 * width
            i += 2 * width
            break
        else:
            i += 1
    return len(blocks) >= 3 and 2 * covered >= len(tokens)


def rank_passage(terms: set[str], passage: str) -> float:
    words = Counter(WORD_RE.findall(passage.lower()))
    matched = terms.intersection(words)
    coverage = len(matched) / len(terms)
    density = sum(min(3, words[t]) for t in matched) / max(1, min(80, words.total()))
    return round(coverage * 0.82 + min(0.18, density), 4)


@app.post("/v1/answer", response_model=AnswerResponse)
def answer(request: AnswerRequest):
    terms = search_terms(request.question)
    if not terms:
        raise HTTPException(status_code=422, detail="Question needs at least one searchable term.")
    today = date.today()
    cutoff = cutoff_for(request.freshness, today)
    params = {
        "as_of": today, "cutoff": cutoff,
        "query": " OR ".join(sorted(terms | {normalize(t) for t in terms})),
        "ids": request.source_ids or None,
        "limit": max(50, request.limit * 5),
        "owner": guest_owner(),
    }
    with connect() as db:
        rows = db.execute(CANDIDATES, params).fetchall()
        reasons = [] if rows else [r["reason"] for r in db.execute(BLOCKED, params).fetchall()]
        flagged = db.execute("""
            SELECT EXISTS (
                SELECT 1 FROM sources WHERE owner_session = %(owner)s AND excluded_passages > 0
                AND (%(ids)s::text[] IS NULL OR id = ANY(%(ids)s::text[]))
            ) AS flagged
        """, params).fetchone()["flagged"]

    warnings = []
    clean = [row for row in rows if not has_repeated_blocks(row["passage"])]
    skipped = len(rows) - len(clean)
    if skipped and clean:
        rows = clean
        warnings.append(f"Candidates skipped for repeated text: {skipped}.")
    elif skipped:
        warnings.append("All matching passages contain repeated text. Review them before use.")

    evidence = [
        Evidence(
            **row,
            score=rank_passage(terms, row["passage"]),
            freshness=freshness(row["published_at"]),
            warnings=[] if row["published_at"] else ["Publication date is unknown."],
        )
        for row in rows
    ]
    evidence.sort(key=lambda e: (e.score, e.published_at or date.min), reverse=True)
    evidence, check = select_evidence(request.question, evidence, request.limit)
    if flagged:
        warnings.append("Instruction-like text was found in a source and excluded from evidence.")
    if reasons:
        check.decision = "insufficient_evidence"
        summary = "No matching passage met the publication date filter."
        warnings.append(date_message(reasons))
    elif check.decision == "no_match":
        summary = "No matching passages found in the selected sources."
    elif check.decision == "insufficient_evidence":
        summary = "Insufficient evidence in the retrieved passages."
        if check.missing_literals:
            warnings.append("Missing from the closest passage — " + ", ".join(check.missing_literals))
        else:
            warnings.append("No single passage covers two thirds of the search terms.")
    else:
        summary = "Review these candidate passages before using them to support a claim."
        if check.missing_terms:
            warnings.append("Unmatched terms in the closest passage — " + ", ".join(check.missing_terms))
    if any(e.published_at is None for e in evidence):
        warnings.append("Publication date unknown for at least one quote.")
    if any(e.published_at for e in evidence):
        warnings.append("Publication dates are reported metadata and have not been independently checked.")
    if any(e.freshness == "stale" for e in evidence):
        warnings.append("Some quoted material is more than a year old.")
    date_filter = DateFilter(window=request.freshness, as_of=today, cutoff=cutoff, blocked_by=reasons)
    return AnswerResponse(question=request.question, summary=summary, evidence=evidence,
                          warnings=warnings, check=check, date_filter=date_filter)


class Inspection(AnswerResponse):
    source_id: str
    url: str
    status: Literal["matches", "no_match"]
    extract_chars: int
    returned_chars: int
    excluded_passages: int
    elapsed_ms: int
    scope: Literal["saved_extract"] = "saved_extract"


def save_extract(body: InspectRequest, url: HttpUrl, text: str, started: float,
                 published_at: date | None = None):
    # Tavily returns selected chunks. Their character offsets refer to this snapshot.
    source = add_source(SourceInput(
        url=url, title=f"{url.host} (web extract)", content=text, published_at=published_at,
    ))
    report = answer(AnswerRequest(question=body.query, source_ids=[source["id"]],
                                  limit=body.limit, freshness=body.freshness))
    with connect() as db:
        row = db.execute("SELECT excluded_passages FROM sources WHERE id = %s AND owner_session = %s",
                         (source["id"], guest_owner())).fetchone()
    if row is None:
        raise HTTPException(404, "The source was removed during inspection.")
    report.warnings.append("Positions refer to the saved extract.")
    if report.check.decision == "no_match":
        report.summary = "No matching passage found in this extract."
    return Inspection(
        **report.model_dump(), source_id=source["id"], url=source["url"],
        status="matches" if report.evidence else "no_match",
        extract_chars=len(text), returned_chars=sum(len(e.passage) for e in report.evidence),
        excluded_passages=row["excluded_passages"],
        elapsed_ms=round((perf_counter() - started) * 1000),
    )


@app.post("/v1/inspect", response_model=Inspection, tags=["Web search"])
async def inspect_page(body: InspectRequest):
    """Extract, save and search a recent find result. A lexical match requires review."""
    if not search_terms(body.query):
        raise HTTPException(422, "Use at least one searchable term.")
    started = perf_counter()
    url, text, published_at = await extract(body)
    return await run_in_threadpool(save_extract, body, url, text, started, published_at)


@app.post("/v1/produck/firecrawl/inspect", response_model=Inspection, tags=["Web search"])
async def firecrawl_inspect(body: InspectRequest):
    """Explicit full-page read of a guest-owned recent result with normal evidence checks."""
    if not search_terms(body.query):
        raise HTTPException(422, "Use at least one searchable term.")
    started = perf_counter()
    url, text, published_at = await extract(body, firecrawl=True)
    return await run_in_threadpool(save_extract, body, url, text, started, published_at)


@app.post("/v1/produck/jina/inspect", response_model=Inspection, tags=["Web search"])
async def jina_inspect(body: InspectRequest):
    if not search_terms(body.query):
        raise HTTPException(422, "Use at least one searchable term.")
    started = perf_counter()
    url, text, published_at = await extract(body, jina=True)
    return await run_in_threadpool(save_extract, body, url, text, started, published_at)


class OpenRequest(BaseModel):
    url: HttpUrl
    slice_id: str = Field(pattern=r"^ev-[a-f0-9]{16}$")


@app.post("/v1/open", tags=["Web search"])
def open_passage(body: OpenRequest):
    """Read a saved citation only if the URL and the exact stored quote both match."""
    with connect() as db:
        row = db.execute("""
            SELECT p.citation_id, p.source_id, p.start_char, p.end_char, p.passage,
                   s.title, s.url, s.published_at, s.created_at AS saved_at,
                   substring(s.content FROM p.start_char + 1 FOR p.end_char - p.start_char) AS original
            FROM passages p JOIN sources s ON s.id = p.source_id
            WHERE p.citation_id = %s AND s.url = %s AND s.owner_session = %s
        """, (body.slice_id, str(body.url), guest_owner())).fetchone()
    if not row:
        raise HTTPException(404, "No saved citation matches this URL and slice ID.")
    if row.pop("original") != row["passage"] or INSTRUCTION.search(row["passage"]):
        raise HTTPException(409, "This quote cannot be verified against the saved text.")
    return {**row, "matches_saved_text": True, "freshness": freshness(row["published_at"])}


from time import perf_counter
from .auto_research import ResearchRequest, perform_research
from .auto_extract import extract_research_evidence
from .evidence_ai import attach_ai_answer


@app.post("/v1/research", tags=["Automatic Research"])
async def automatic_research(body: ResearchRequest):
    from .hosted_produck import provider_trace, configured as hosted_configured
    trace = []
    token = provider_trace.set(trace)
    try:
        research = await perform_research(body, answer, AnswerRequest)
    finally:
        provider_trace.reset(token)
    # Keep trace enabled during the extraction stage as well.
    token = provider_trace.set(trace)

    started = perf_counter()
    try:
        research = await extract_research_evidence(body, research, inspect_page, answer, AnswerRequest)
    finally:
        provider_trace.reset(token)
    research["provider_trace"] = trace if hosted_configured() else []

    if research.get("extraction_attempts"):
        research["timings"]["extract"] = round((perf_counter() - started) * 1000, 1)

    started = perf_counter()
    result = await attach_ai_answer(
        research,
        open_passage,
        OpenRequest
    )
    result["timings"]["answer"] = round((perf_counter() - started) * 1000, 1)
    return result
