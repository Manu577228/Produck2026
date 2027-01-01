"""AssemblyAI transcription through Produck; explicit public audio URLs only."""
import ipaddress
import re
import socket
from urllib.parse import urlsplit

from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from . import hosted_produck

router = APIRouter(prefix="/v1/produck/assemblyai", tags=["Produck capabilities"])
TRANSCRIPT_ID = re.compile(r"^[a-zA-Z0-9_-]{1,128}$")


class TranscriptionRequest(BaseModel):
    audio_url: str = Field(min_length=12, max_length=2048)


def _public_audio_url(value: str) -> str:
    try:
        parsed = urlsplit(value)
        if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password or parsed.port not in (None, 443):
            raise ValueError("Invalid URL")
        if parsed.hostname.lower() in ("localhost",) or parsed.hostname.lower().endswith((".local", ".internal")):
            raise ValueError("Private host")
        addresses = socket.getaddrinfo(parsed.hostname, 443, type=socket.SOCK_STREAM)
        if not addresses or any(not ipaddress.ip_address(row[4][0]).is_global for row in addresses):
            raise ValueError("Private address")
    except (ValueError, OSError) as exc:
        raise HTTPException(422, "Audio URL must use a publicly resolvable HTTPS host.") from exc
    return value


def _route(method: str, path: str) -> str:
    discovered = hosted_produck._json("search", {"provider": "assemblyai", "query": path})
    candidates = discovered.get("candidates")
    if not isinstance(candidates, list):
        raise HTTPException(502, "Unexpected Produck discovery response.")
    for item in candidates:
        if (isinstance(item, dict) and item.get("method") == method
                and item.get("path") == path and isinstance(item.get("routeId"), str)
                and 0 < len(item["routeId"]) <= 200):
            return item["routeId"]
    raise HTTPException(503, "Required AssemblyAI route is unavailable through Produck.")


def _payload(result):
    for _ in range(3):
        if isinstance(result, dict) and isinstance(result.get("data"), dict):
            result = result["data"]
        elif isinstance(result, dict) and isinstance(result.get("result"), dict):
            result = result["result"]
        else:
            break
    if not isinstance(result, dict):
        raise HTTPException(502, "Unexpected AssemblyAI response.")
    return result


def _ensure_configured():
    if not hosted_produck.configured():
        raise HTTPException(503, "Hosted Produck API key is not configured.")


@router.post("/transcripts", status_code=202)
async def submit_transcript(body: TranscriptionRequest):
    """Submit a public audio URL; transcription may incur provider charges."""
    _ensure_configured()
    audio_url = await run_in_threadpool(_public_audio_url, body.audio_url)
    route_id = await run_in_threadpool(_route, "POST", "/v2/transcript")
    result = _payload(await run_in_threadpool(hosted_produck._json, "call", {
        "route_id": route_id, "body": {"audio_url": audio_url}
    }))
    transcript_id = result.get("id")
    if not isinstance(transcript_id, str) or not TRANSCRIPT_ID.fullmatch(transcript_id):
        raise HTTPException(502, "AssemblyAI did not return a valid transcript ID.")
    return {"provider": "Produck / AssemblyAI", "id": transcript_id,
            "status": str(result.get("status", "queued"))[:40]}


@router.get("/transcripts/{transcript_id}")
async def transcript_status(transcript_id: str):
    """Poll transcription status; returns transcript text only after completion."""
    if not TRANSCRIPT_ID.fullmatch(transcript_id):
        raise HTTPException(422, "Invalid transcript ID.")
    _ensure_configured()
    route_id = await run_in_threadpool(_route, "GET", "/v2/transcript/{transcript_id}")
    result = _payload(await run_in_threadpool(hosted_produck._json, "call", {
        "route_id": route_id, "path_params": {"transcript_id": transcript_id}
    }))
    if result.get("id") != transcript_id:
        raise HTTPException(502, "AssemblyAI returned a different transcript.")
    status = str(result.get("status", "unknown"))[:40]
    response = {"provider": "Produck / AssemblyAI", "id": transcript_id, "status": status}
    if status == "completed" and isinstance(result.get("text"), str):
        response["text"] = result["text"][:200000]
    elif status == "error":
        response["error"] = "Transcription failed at provider."
    return response
