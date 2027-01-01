"""Read-only Serper web search via Produck; untrusted results are not evidence."""
from urllib.parse import urlsplit
from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field
from . import hosted_produck

router = APIRouter(prefix="/v1/produck/serper", tags=["Produck capabilities"])


class SerperSearchRequest(BaseModel):
    query: str = Field(min_length=3, max_length=350)
    limit: int = Field(default=5, ge=1, le=10)


def _search(query: str, limit: int):
    if not hosted_produck.configured():
        raise HTTPException(503, "Hosted Produck API key is not configured.")
    routes = hosted_produck._json("search", {"provider": "serper", "query": "google search"})
    candidates = routes.get("candidates")
    if not isinstance(candidates, list):
        raise HTTPException(502, "Invalid Produck route discovery response.")
    # Do not execute arbitrary route IDs or mismatched provider operations.
    matching = [r for r in candidates if isinstance(r, dict)
                and r.get("method") == "POST" and r.get("path") == "/search"
                and isinstance(r.get("routeId"), str) and 0 < len(r["routeId"]) <= 200]
    if not matching:
        raise HTTPException(503, "Serper search route is not available through Produck.")
    payload = hosted_produck._json("call", {
        "route_id": matching[0]["routeId"], "body": {"q": query, "num": limit}
    })
    for _ in range(3):
        if isinstance(payload, dict) and isinstance(payload.get("data"), dict):
            payload = payload["data"]
        elif isinstance(payload, dict) and isinstance(payload.get("result"), dict):
            payload = payload["result"]
        else:
            break
    if not isinstance(payload, dict) or not isinstance(payload.get("organic"), list):
        raise HTTPException(502, "Unexpected Serper response.")
    results = []
    for row in payload["organic"][:limit * 3]:
        if not isinstance(row, dict):
            continue
        url = row.get("link")
        if not isinstance(url, str) or len(url) > 2048:
            continue
        try:
            parts = urlsplit(url)
            if parts.scheme != "https" or not parts.hostname or parts.username or parts.password:
                continue
        except ValueError:
            continue
        results.append({
            "title": str(row.get("title") or "")[:300],
            "url": url,
            "snippet": str(row.get("snippet") or "")[:1200],
            "position": row.get("position") if type(row.get("position")) is int else None,
        })
        if len(results) == limit:
            break
    return {"provider": "Produck / Serper", "query": query, "results": results,
            "evidence_status": "unverified_search_snippets",
            "warning": "Search snippets are not verified citations; inspect and save original sources first."}


@router.post("/search")
async def serper_search(body: SerperSearchRequest):
    return await run_in_threadpool(_search, body.query, body.limit)
