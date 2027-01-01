"""Read-only Produck service catalog; never expose credentials or execute provider routes."""
from fastapi import APIRouter, HTTPException, Query
from urllib.parse import quote
from fastapi.concurrency import run_in_threadpool

from . import hosted_produck

router = APIRouter(prefix="/v1/produck", tags=["Produck capabilities"])

WORKFLOWS = (
    "billing", "webhooks", "usage metering", "scraping", "pagination",
    "structured extraction", "OAuth", "email sync", "background jobs",
    "migrations", "preview deploys", "E2E checks",
)


def normalize_catalog(payload):
    """Accept either documented service-list envelopes or a raw list."""
    if isinstance(payload, dict):
        items = payload.get("services", payload.get("data", []))
        if isinstance(items, dict):
            items = items.get("services", [])
    else:
        items = payload
    if not isinstance(items, list):
        raise HTTPException(502, "Produck returned an invalid service catalog.")
    result = []
    for item in items[:200]:
        if not isinstance(item, dict):
            continue
        name = item.get("name") or item.get("provider") or item.get("slug")
        if not isinstance(name, str) or not name.strip():
            continue
        result.append({
            "name": name[:120],
            "slug": str(item.get("slug") or item.get("id") or "")[:120],
            "category": str(item.get("category") or "")[:120],
            "route_count": item.get("routeCount") if isinstance(item.get("routeCount"), int) else None,
            "provider_auth_required": bool(item.get("auth") or item.get("authSchemes")),
        })
    return result


@router.get("/catalog")
async def catalog():
    """List indexed providers without calling paid APIs or exposing route credentials."""
    if not hosted_produck.configured():
        raise HTTPException(503, "Hosted Produck API key is not configured.")
    services = normalize_catalog(await run_in_threadpool(hosted_produck._json, "services"))
    return {
        "services": services,
        "count": len(services),
        "workflow_categories": list(WORKFLOWS),
        "note": "Catalog availability does not imply provider credentials or a working integration.",
    }


@router.get("/routes")
async def discover_routes(
    provider: str = Query(min_length=2, max_length=64, pattern=r"^[a-zA-Z0-9_-]+$"),
    query: str = Query(min_length=2, max_length=100),
):
    """Inspect available routes without executing them or revealing auth material."""
    if not hosted_produck.configured():
        raise HTTPException(503, "Hosted Produck API key is not configured.")
    payload = await run_in_threadpool(hosted_produck._json, "search", {
        "provider": provider, "query": query,
    })
    candidates = payload.get("candidates", [])
    if not isinstance(candidates, list):
        raise HTTPException(502, "Produck returned an invalid route search response.")
    routes = []
    for item in candidates[:30]:
        if not isinstance(item, dict):
            continue
        route_id = item.get("routeId")
        if not isinstance(route_id, str) or not 0 < len(route_id) <= 200:
            continue
        routes.append({
            "route_id": route_id,
            "method": str(item.get("method") or "")[:10],
            "path": str(item.get("path") or "")[:200],
            "provider": provider,
        })
    return {"routes": routes, "count": len(routes),
            "note": "Discovered routes are not executed; provider credentials may be required."}


@router.get("/routes/{route_id}")
async def route_details(route_id: str):
    """Inspect a route's public shape; do not return sensitive schema fields."""
    if not hosted_produck.configured():
        raise HTTPException(503, "Hosted Produck API key is not configured.")
    if not 0 < len(route_id) <= 200 or not all(
        ("a" <= c <= "z") or ("A" <= c <= "Z") or ("0" <= c <= "9") or c in "-_." for c in route_id
    ):
        raise HTTPException(422, "Invalid route identifier.")
    payload = await run_in_threadpool(
        hosted_produck._json, "routes/" + quote(route_id, safe="")
    )
    if not isinstance(payload, dict):
        raise HTTPException(502, "Produck returned an invalid route description.")
    return {
        "route_id": route_id,
        "method": str(payload.get("method") or "")[:10],
        "path": str(payload.get("path") or "")[:200],
        "provider": str(payload.get("provider") or "")[:100],
        "description": str(payload.get("description") or "")[:500],
        "note": "Sensitive provider configuration and request headers are withheld.",
    }
