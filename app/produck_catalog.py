"""Read-only Produck service catalog; never expose credentials or execute provider routes."""
from fastapi import APIRouter, HTTPException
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
