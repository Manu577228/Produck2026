"""HTTP + SSE routes for Proofline Command multi-service orchestration."""
from __future__ import annotations

import asyncio
import json
import logging

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from .guest_session import current_guest, guest_owner
from .orchestrator import SERVICE_CATALOG, run_orchestration

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/v1/orchestrate", tags=["Command orchestration"])


class OrchestrateRequest(BaseModel):
    question: str = Field(min_length=3, max_length=500)
    deep_read: bool = True
    services: list[str] | None = Field(default=None, max_length=12)


@router.get("/services")
async def service_catalog():
    return {"services": [{"id": sid, **meta} for sid, meta in SERVICE_CATALOG.items()]}


@router.post("")
async def orchestrate(body: OrchestrateRequest):
    """Run the full multi-service workflow and return the complete report."""
    try:
        return await run_orchestration(
            body.question, deep_read=body.deep_read, only=body.services)
    except HTTPException:
        raise
    except Exception:  # noqa: BLE001 - never leak internals to the client
        logger.exception("Command orchestration failed")
        raise HTTPException(status_code=500, detail="Orchestration failed. Please retry.") from None


@router.post("/stream")
async def orchestrate_stream(body: OrchestrateRequest, request: Request):
    """Server-sent events: plan -> service lifecycle -> synthesis -> done."""
    owner = guest_owner()
    queue: asyncio.Queue = asyncio.Queue()
    terminal = {"done": False}

    async def emit(event: str, data: dict):
        await queue.put((event, data))

    async def engine():
        token = current_guest.set(owner)
        try:
            result = await run_orchestration(
                body.question, deep_read=body.deep_read,
                only=body.services, emit=emit)
            await queue.put(("done", result))
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001
            logger.exception("Command stream failed")
            await queue.put(("error", {"detail": "Orchestration failed. Please retry."}))
        finally:
            current_guest.reset(token)

    task = asyncio.create_task(engine())

    def _on_done(finished: asyncio.Task):
        if finished.cancelled():
            return
        if finished.exception() and not terminal["done"]:
            queue.put_nowait(("error", {"detail": "Orchestration failed. Please retry."}))

    task.add_done_callback(_on_done)

    async def events():
        try:
            while True:
                if await request.is_disconnected():
                    task.cancel()
                    break
                try:
                    event, data = await asyncio.wait_for(queue.get(), timeout=12.0)
                except asyncio.TimeoutError:
                    if task.done() and queue.empty():
                        break
                    yield ": proofline keepalive\n\n"
                    continue
                terminal["done"] = event in ("done", "error")
                yield f"event: {event}\ndata: {json.dumps(data, default=str, ensure_ascii=False)}\n\n"
                if terminal["done"]:
                    break
        finally:
            if not task.done():
                task.cancel()

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no",
                 "Connection": "keep-alive"},
    )
