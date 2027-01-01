"""Optional Exa neural search through Produck. Search leads are never citation evidence."""
from urllib.parse import urlsplit

from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, ConfigDict, Field

from . import hosted_produck

router = APIRouter(prefix="/v1/produck/exa", tags=["Produck capabilities"])


class ExaSearchRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    query: str = Field(min_length=3, max_length=350)
    limit: int = Field(default=5, ge=1, le=10)


def _search(query: str, limit: int):
    if not hosted_produck.configured():
        raise HTTPException(503, "Hosted Produck API key is not configured.")
    discovery = hosted_produck._json("search", {"provider": "exa", "query": "/search"})
    candidates = discovery.get("candidates")
    if not isinstance(candidates, list):
        raise HTTPException(502, "Invalid Produck route discovery response.")
    match = next((r for r in candidates if isinstance(r, dict)
                  and r.get("method") == "POST"
                  and r.get("path") == "/search"
                  and isinstance(r.get("routeId"), str)
                  and 0 < len(r["routeId"]) <= 200), None)
    if match is None:
        raise HTTPException(503, "Exa search route is unavailable through Produck.")
    payload = hosted_produck._json("call", {
        "route_id": match["routeId"],
        "body": {"query": query, "numResults": limit, "type": "auto"}
    })
    for _ in range(3):
        if isinstance(payload, dict) and isinstance(payload.get("data"), dict):
            payload = payload["data"]
        elif isinstance(payload, dict) and isinstance(payload.get("result"), dict):
            payload = payload["result"]
        else:
            break
    if not isinstance(payload, dict) or not isinstance(payload.get("results"), list):
        raise HTTPException(502, "Unexpected Exa search response.")
    results, seen = [], set()
    for item in payload["results"][:limit * 3]:
        if not isinstance(item, dict):
            continue
        link = item.get("url")
        if not isinstance(link, str) or len(link) > 2048 or any(c.isspace() for c in link) or "\\" in link:
            continue
        try:
            parsed = urlsplit(link)
            if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
                continue
        except ValueError:
            continue
        if link in seen:
            continue
        seen.add(link)
        results.append({
            "url": link,
            "title": str(item.get("title") or "")[:300],
            "snippet": str(item.get("text") or item.get("summary") or "")[:1200],
            "published_date": str(item.get("publishedDate") or "")[:40] or None,
        })
        if len(results) >= limit:
            break
    return {
        "provider": "Produck / Exa",
        "query": query,
        "results": results,
        "evidence_status": "unverified_search_leads",
        "warning": "Exa results are discovery leads, not citations. Inspect original pages before using as evidence.",
    }


@router.post("/search")
async def exa_search(body: ExaSearchRequest):
    return await run_in_threadpool(_search, body.query, body.limit)
