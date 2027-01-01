"""Read-only GitHub repository metadata via the documented Produck route."""
import re
import logging

logger = logging.getLogger(__name__)
from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool
from . import hosted_produck

router = APIRouter(prefix="/v1/produck", tags=["Produck capabilities"])
IDENTIFIER = re.compile(r"^[A-Za-z0-9_.-]{1,100}$")


@router.get("/github/repositories/{owner}/{repo}")
async def github_repository(owner: str, repo: str):
    """Verify a public repository's identity; never treat metadata as cited evidence."""
    if not IDENTIFIER.fullmatch(owner) or not IDENTIFIER.fullmatch(repo) or owner in (".", "..") or repo in (".", ".."):
        raise HTTPException(422, "Invalid GitHub repository identifier.")
    if not hosted_produck.configured():
        raise HTTPException(503, "Hosted Produck API key is not configured.")
    routes = await run_in_threadpool(hosted_produck._json, "search", {
        "query": "repos/get", "provider": "github"
    })
    candidates = routes.get("candidates", [])
    if not isinstance(candidates, list):
        raise HTTPException(502, "Invalid Produck route discovery response.")
    route = next((r for r in candidates if isinstance(r, dict)
                  and r.get("method") == "GET"
                  and r.get("path") == "/repos/{owner}/{repo}"
                  and isinstance(r.get("routeId"), str)
                  and 0 < len(r["routeId"]) <= 200), None)
    if route is None:
        raise HTTPException(503, "GitHub repository route is unavailable through Produck.")
    result = await run_in_threadpool(hosted_produck._json, "call", {
        "route_id": route["routeId"],
        "path_params": {"owner": owner, "repo": repo}
    })
    for _ in range(5):
        if not isinstance(result, dict):
            break
        status = result.get("status_code", result.get("status"))
        if status in (402, 429, "402", "429"):
            raise HTTPException(429, "Produck GitHub provider quota or usage limit reached.")
        if status in (401, 403, "401", "403") or result.get("error"):
            logger.warning("Produck GitHub provider returned an error envelope")
            raise HTTPException(503, "Produck GitHub provider rejected the request.")
        nested = next((result[k] for k in ("data", "response", "body", "result")
                       if isinstance(result.get(k), dict)), None)
        if nested is None:
            break
        result = nested
    if not isinstance(result, dict) or not isinstance(result.get("full_name"), str):
        logger.warning("Produck GitHub provider returned unsupported metadata shape")
        raise HTTPException(502, "Produck GitHub response lacks repository metadata.")
    if result.get("private") or result.get("visibility", "public") != "public":
        raise HTTPException(404, "Public repository not found.")
    if result["full_name"].casefold() != (owner + "/" + repo).casefold():
        raise HTTPException(502, "Produck returned a different repository.")
    return {
        "provider": "Produck / GitHub",
        "full_name": result["full_name"],
        "html_url": result.get("html_url") if isinstance(result.get("html_url"), str) else None,
        "description": str(result.get("description") or "")[:500],
        "default_branch": str(result.get("default_branch") or "")[:100],
        "archived": bool(result.get("archived", False)),
        "evidence_status": "metadata_only",
    }
