"""Read-only scholarly publication discovery via a candidate Crossref Produck route."""
from urllib.parse import urlsplit

from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, ConfigDict, Field

from . import hosted_produck

router = APIRouter(prefix="/v1/produck", tags=["Produck capabilities"])


class CrossrefRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    query: str = Field(min_length=3, max_length=300)
    limit: int = Field(default=5, ge=1, le=10)


def _search(query: str, limit: int):
    if not hosted_produck.configured():
        raise HTTPException(503, "Hosted Produck API key is not configured.")
    found = hosted_produck._json("search", {"provider": "crossref", "query": "GET /works"})
    candidates = found.get("candidates") if isinstance(found, dict) else None
    if not isinstance(candidates, list):
        raise HTTPException(502, "Invalid Produck route discovery response.")
    route = next((x for x in candidates if isinstance(x, dict)
                  and x.get("method") == "GET" and x.get("path") in ("/works", "/v1/works")
                  and isinstance(x.get("routeId"), str)
                  and 0 < len(x["routeId"]) <= 200), None)
    if route is None:
        raise HTTPException(503, "Crossref works route is unavailable through Produck.")
    result = hosted_produck._json("call", {
        "route_id": route["routeId"],
        "query_params": {"query": query, "rows": limit}
    })
    result = hosted_produck.provider_payload(result)
    if not isinstance(result, dict):
        raise HTTPException(502, "Unexpected Crossref response.")
    message = result.get("message", result)
    if not isinstance(message, dict) or not isinstance(message.get("items"), list):
        raise HTTPException(502, "Unexpected Crossref works response.")
    works = []
    for item in message["items"][:limit * 3]:
        if not isinstance(item, dict):
            continue
        doi = item.get("DOI")
        if not isinstance(doi, str) or not doi or len(doi) > 300 or any(ch.isspace() for ch in doi):
            continue
        url = "https://doi.org/" + doi
        raw_title = item.get("title")
        title = raw_title[0] if isinstance(raw_title, list) and raw_title and isinstance(raw_title[0], str) else ""
        raw_year = item.get("published", {})
        parts = raw_year.get("date-parts") if isinstance(raw_year, dict) else None
        year = parts[0][0] if isinstance(parts, list) and parts and isinstance(parts[0], list) and parts[0] and type(parts[0][0]) is int and 1000 <= parts[0][0] <= 3000 else None
        works.append({"doi": doi, "url": url, "title": title[:300], "year": year,
                      "type": str(item.get("type") or "")[:80]})
        if len(works) == limit:
            break
    return {"provider": "Produck / Crossref", "query": query, "works": works,
            "evidence_status": "unverified_bibliographic_metadata",
            "warning": "Bibliographic metadata is a discovery lead, not verification of a paper's claims."}


@router.post("/crossref/search")
async def crossref_search(body: CrossrefRequest):
    return await run_in_threadpool(_search, body.query, body.limit)


@router.post("/openalex/search")
async def openalex_search(body: CrossrefRequest):
    """Alternative scholarly leads, always labeled separately from Crossref."""
    found = await run_in_threadpool(hosted_produck._json, "search", {
        "provider": "openalex", "query": "/works"})
    if not any(isinstance(r, dict) and r.get("routeId") == "openalex:get:/works"
               and r.get("path") == "/works" and r.get("method") == "GET"
               for r in (found.get("candidates") or [])):
        raise HTTPException(503, "OpenAlex search unavailable.")
    raw = await run_in_threadpool(hosted_produck._json, "call", {
        "route_id": "openalex:get:/works",
        "query_params": {"search": body.query, "per_page": str(body.limit)}})
    rows = hosted_produck.provider_payload(raw).get("results")
    if not isinstance(rows, list):
        raise HTTPException(502, "Invalid OpenAlex response.")
    works = []
    for row in rows[:body.limit]:
        if not isinstance(row, dict):
            continue
        link = row.get("doi") or row.get("id")
        title = row.get("title") or row.get("display_name")
        if not isinstance(title, str) or not isinstance(link, str):
            continue
        if not link.startswith(("https://doi.org/10.", "https://openalex.org/W")):
            continue
        year = row.get("publication_year")
        works.append({"title": title[:300], "url": link[:2048],
                      "year": year if type(year) is int else None})
    return {"provider": "Produck / OpenAlex", "works": works,
            "evidence_status": "unverified_bibliographic_metadata"}
