"""Read-only Wikipedia article summaries via Produck, for research leads only."""
import re
from urllib.parse import quote, urlsplit

from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, ConfigDict, Field

from . import hosted_produck

router = APIRouter(prefix="/v1/produck/wikipedia", tags=["Produck capabilities"])
TITLE = re.compile(r"^[^\\x00-\\x1f\\x7f#?\\\\]{1,180}$")


class WikipediaRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    title: str = Field(min_length=1, max_length=180)


def _summary(title: str):
    if (not title or len(title) > 180 or title in (".", "..") or any(ord(ch) < 32 or ord(ch) == 127 or ch in "#?\\\\" for ch in title)):
        raise HTTPException(422, "Invalid Wikipedia article title.")
    if not hosted_produck.configured():
        raise HTTPException(503, "Hosted Produck API key is not configured.")
    discovery = hosted_produck._json("search", {
        "provider": "wikipedia", "query": "page summary"
    })
    routes = discovery.get("candidates")
    if not isinstance(routes, list):
        raise HTTPException(502, "Invalid Produck route discovery response.")
    # Match the REST summary route exactly; no arbitrary route execution.
    route = next((row for row in routes if isinstance(row, dict)
                  and row.get("method") == "GET"
                  and row.get("path") in (
                      "/page/summary/{title}", "/api/rest_v1/page/summary/{title}"
                  ) and isinstance(row.get("routeId"), str)
                  and 0 < len(row["routeId"]) <= 200), None)
    if route is None:
        raise HTTPException(503, "Wikipedia summary route unavailable through Produck.")
    result = hosted_produck._json("call", {
        "route_id": route["routeId"], "path_params": {"title": title}
    })
    for _ in range(3):
        if isinstance(result, dict) and isinstance(result.get("data"), dict):
            result = result["data"]
        elif isinstance(result, dict) and isinstance(result.get("result"), dict):
            result = result["result"]
        else:
            break
    if not isinstance(result, dict) or not isinstance(result.get("title"), str):
        raise HTTPException(502, "Unexpected Wikipedia response.")
    page_title = result["title"]
    if page_title.casefold().replace("_", " ") != title.casefold().replace("_", " "):
        raise HTTPException(502, "Wikipedia returned a different article.")
    content_urls = result.get("content_urls")
    desktop = content_urls.get("desktop") if isinstance(content_urls, dict) else None
    url = desktop.get("page") if isinstance(desktop, dict) else None
    if not isinstance(url, str):
        url = None
    if url:
        parsed = urlsplit(url)
        if parsed.scheme != "https" or parsed.hostname != "en.wikipedia.org" or parsed.username or parsed.password:
            url = None
    return {
        "provider": "Produck / Wikipedia",
        "title": page_title[:180],
        "url": url,
        "summary": str(result.get("extract") or "")[:4000],
        "evidence_status": "unverified_provider_summary",
        "warning": "Encyclopedia summaries are research leads, not independently verified citations.",
    }


@router.post("/summary")
async def wikipedia_summary(body: WikipediaRequest):
    return await run_in_threadpool(_summary, body.title)
