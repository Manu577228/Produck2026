"""A single authenticated connector for the local, single-worker Compose API."""

import asyncio
import os
import secrets

from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect

from . import hosted_produck

router = APIRouter()
_connector: WebSocket | None = None
_serial = asyncio.Lock()
_pending: dict[str, asyncio.Future] = {}


@router.websocket("/_local/produck")
async def connect_produck(socket: WebSocket):
    global _connector
    secret = os.environ.get("PROOFLINE_CONNECTOR_TOKEN", "")
    supplied = socket.headers.get("x-proofline-connector", "")
    if (not secret or socket.headers.get("origin") or _connector is not None
            or not secrets.compare_digest(secret.encode(), supplied.encode())):
        await socket.close(code=1008)
        return
    _connector = socket
    try:
        await socket.accept()
        while True:
            message = await socket.receive_json()
            future = _pending.get(message["id"])
            if future is not None and not future.done():
                future.set_result(message)
    except WebSocketDisconnect:
        pass
    finally:
        _connector = None
        for future in _pending.values():
            if not future.done():
                future.set_result({"error": "Produck disconnected.", "status": 503})


@router.get("/v1/produck/status", tags=["Web search"])
async def status():
    if hosted_produck.configured():
        return {"connected": bool(hosted_produck._routes), "configured": True,
                "transport": "hosted REST", "tools": ["TAVILY_SEARCH", "TAVILY_EXTRACT"]}
    return {"connected": _connector is not None, "transport": "local MCP",
            "tools": ["TAVILY_SEARCH", "TAVILY_EXTRACT"] if _connector else []}


async def request(operation: str, **data):
    if hosted_produck.configured():
        return await hosted_produck.request(operation, **data)
    job = secrets.token_hex(12)
    try:
        async with asyncio.timeout(45), _serial:
            if _connector is None:
                raise HTTPException(503, "Start the connector with bash scripts/produck.sh.")
            future = _pending[job] = asyncio.get_running_loop().create_future()
            await _connector.send_json({"id": job, "op": operation, **data})
            reply = await future
    except TimeoutError:
        raise HTTPException(504, "Produck took too long. Retry with a shorter query.") from None
    except (RuntimeError, WebSocketDisconnect, OSError):
        raise HTTPException(503, "The local Produck connector disconnected.") from None
    finally:
        _pending.pop(job, None)
    if "error" in reply:
        raise HTTPException(reply.get("status", 502), reply["error"])
    return reply["data"]
