"""Read-only CoinGecko market context via Produck; not independently verified evidence."""
import re
from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field
from . import hosted_produck

router = APIRouter(prefix="/v1/produck/coingecko", tags=["Produck capabilities"])
COIN_ID = re.compile(r"^[a-z0-9-]{1,80}$")


class CoinRequest(BaseModel):
    coin_id: str = Field(min_length=1, max_length=80)


def _coin_details(coin_id: str):
    if not COIN_ID.fullmatch(coin_id):
        raise HTTPException(422, "Invalid CoinGecko coin identifier.")
    if not hosted_produck.configured():
        raise HTTPException(503, "Hosted Produck API key is not configured.")
    discovery = hosted_produck._json("search", {"provider": "coingecko", "query": "/coins/{id}"})
    candidates = discovery.get("candidates")
    if not isinstance(candidates, list):
        raise HTTPException(502, "Invalid Produck route discovery response.")
    route = next((item for item in candidates if isinstance(item, dict)
                  and item.get("method") == "GET"
                  and item.get("path") in ("/coins/{id}", "/api/v3/coins/{id}")
                  and isinstance(item.get("routeId"), str)
                  and 0 < len(item["routeId"]) <= 200), None)
    if route is None:
        raise HTTPException(503, "CoinGecko coin details route unavailable through Produck.")
    call = {"route_id": route["routeId"], "path_params": {"id": coin_id}}
    try:
        payload = hosted_produck._json("call", {
            **call,
            "query_params": {"localization": "false", "tickers": "false",
                             "market_data": "true", "community_data": "false",
                             "developer_data": "false", "sparkline": "false"}
        })
    except HTTPException as error:
        # Retry only a rejected request shape, never auth, quota or timeout failures.
        if error.status_code != 502 or "upstream HTTP 400" not in str(error.detail):
            raise
        payload = hosted_produck._json("call", call)
    payload = hosted_produck.provider_payload(payload)
    if not isinstance(payload, dict) or payload.get("id") != coin_id:
        raise HTTPException(502, "CoinGecko returned unexpected coin metadata.")
    market = payload.get("market_data") or {}
    if not isinstance(market, dict):
        market = {}
    current = market.get("current_price") or {}
    if not isinstance(current, dict):
        current = {}
    usd = current.get("usd")
    if type(usd) not in (int, float) or not (0 <= usd < 1e20):
        usd = None
    return {
        "provider": "Produck / CoinGecko",
        "id": coin_id,
        "symbol": str(payload.get("symbol") or "")[:30],
        "name": str(payload.get("name") or "")[:120],
        "usd_price": usd,
        "last_updated": str(market.get("last_updated") or "")[:60],
        "evidence_status": "unverified_provider_metadata",
        "warning": "Provider market data is not independently verified and is not investment advice.",
    }


@router.get("/coins/{coin_id}")
async def coin_details(coin_id: str):
    return await run_in_threadpool(_coin_details, coin_id)


@router.get("/price/{coin_id}")
async def simple_price(coin_id: str):
    """Request only USD spot price, without the full coin metadata payload."""
    if not COIN_ID.fullmatch(coin_id):
        raise HTTPException(422, "Invalid CoinGecko coin identifier.")
    discovery = await run_in_threadpool(hosted_produck._json, "search", {
        "provider": "coingecko", "query": "/simple/price"})
    if not any(isinstance(r, dict) and r.get("routeId") == "coingecko:get:/simple/price"
               and r.get("path") == "/simple/price" and r.get("method") == "GET"
               for r in (discovery.get("candidates") or [])):
        raise HTTPException(503, "CoinGecko simple price unavailable.")
    raw = await run_in_threadpool(hosted_produck._json, "call", {
        "route_id": "coingecko:get:/simple/price",
        "query_params": {"ids": coin_id, "vs_currencies": "usd"}})
    row = hosted_produck.provider_payload(raw).get(coin_id)
    price = row.get("usd") if isinstance(row, dict) else None
    if type(price) not in (float, int) or not 0 <= price < 1e20:
        raise HTTPException(502, "Missing USD price for this coin.")
    return {"provider": "Produck / CoinGecko", "id": coin_id,
            "name": coin_id.replace("-", " ").title(), "usd_price": price}
