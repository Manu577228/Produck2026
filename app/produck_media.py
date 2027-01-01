"""Fixed Produck operations for community, video and answer audio."""
import base64
import binascii
import html
import re
import time
from collections import deque
from threading import Lock

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, Field

from . import hosted_produck as hosted

router = APIRouter(prefix="/v1/produck", tags=["Produck capabilities"])
_limits = {"video": deque(), "speech": deque()}
_mutex = Lock()


def _reserve(kind, consent):
    if not consent:
        raise HTTPException(422, "Confirm provider use first.")
    with _mutex:
        now = time.monotonic()
        queue = _limits[kind]
        while queue and queue[0] < now - 3600:
            queue.popleft()
        if len(queue) >= 5:
            raise HTTPException(429, "Hourly media allowance reached.")
        queue.append(now)


def _execute(provider, method, path, **params):
    route = f"{provider}:{method.lower()}:{path}"
    query = {"jina": "read URL", "elevenlabs": "text-to-speech", "supadata": "transcript"}.get(provider, path)
    found = hosted._json("search", {"provider": provider, "query": query})
    if not any(isinstance(r, dict) and r.get("path") == path and r.get("method") == method
               and r.get("routeId") == route for r in (found.get("candidates") or [])):
        raise HTTPException(503, "Produck route unavailable.")
    return hosted._json("call", {"route_id": route, **params})


@router.get("/hackernews/items/{item_id}")
def discussion(item_id: int):
    if not 1 <= item_id <= 999999999:
        raise HTTPException(422, "Use a Hacker News item ID.")
    row = hosted.provider_payload(_execute("hackernews", "GET", "/item/{id}.json",
                                            path_params={"id": str(item_id)}))
    if row.get("id") != item_id or row.get("deleted") or row.get("dead"):
        raise HTTPException(404, "Item unavailable.")
    plain = html.unescape(re.sub(r"<[^>]*>", " ", str(row.get("text") or "")[:3000]))
    return {"provider": "Produck / Hacker News", "results": [{
        "title": str(row.get("title") or "Discussion item " + str(item_id))[:300],
        "url": "https://news.ycombinator.com/item?id=" + str(item_id),
        "snippet": " · ".join(str(v) for v in [row.get("by"),
            f'{row["score"]} points' if "score" in row else "",
            f'{row["descendants"]} comments' if "descendants" in row else "",
            plain[:600]] if v)}]}


class Video(BaseModel):
    video_id: str = Field(pattern=r"^[A-Za-z0-9_-]{11}$")
    consent: bool = False


@router.post("/supadata/transcript")
def video_transcript(body: Video):
    _reserve("video", body.consent)
    url = "https://www.youtube.com/watch?v=" + body.video_id
    result = hosted.provider_payload(_execute("supadata", "GET", "/transcript",
        query_params={"url": url, "text": "true", "mode": "native"}))
    content = result.get("content")
    if isinstance(content, list):
        content = "\n".join(r["text"] for r in content if isinstance(r, dict)
                            and isinstance(r.get("text"), str))
    if not isinstance(content, str) or not content.strip() or "\0" in content:
        raise HTTPException(424, "No existing captions returned for this video.")
    return {"provider": "Produck / Supadata", "url": url,
            "title": "YouTube captions · " + body.video_id, "content": content[:200000]}


class Speech(BaseModel):
    text: str = Field(min_length=3, max_length=800)
    consent: bool = False


@router.post("/elevenlabs/speech")
def speech(body: Speech):
    _reserve("speech", body.consent)
    result = _execute("elevenlabs", "POST", "/v1/text-to-speech/{voice_id}",
        path_params={"voice_id": "EXAVITQu4vr4xnSDxMaL"},
        body={"text": body.text, "model_id": "eleven_multilingual_v2"})
    if isinstance(result, bytes):
        data = result
    else:
        payload = hosted.provider_payload(result)
        encoded = next((payload[k] for k in ("audio_base64", "base64", "data", "body", "audio")
                        if isinstance(payload.get(k), str)), "")
        try:
            data = base64.b64decode(encoded, validate=True)
        except (binascii.Error, ValueError):
            data = b""
    if len(data) < 128 or not (data.startswith(b"ID3") or
                               (data[0] == 255 and data[1] & 224 == 224)):
        raise HTTPException(502, "No playable MP3 was returned.")
    return Response(data, media_type="audio/mpeg", headers={"Cache-Control": "no-store"})


def read_page(url):
    payload = hosted.provider_payload(_execute("jina", "POST", "/", body={"url": url}))
    content = payload.get("content") or payload.get("text") or payload.get("body")
    reported = payload.get("url")
    if isinstance(content, str) and not reported:
        match = re.search(r"(?m)^URL Source:\s*(https?://\S+)", content[:2000])
        reported = match.group(1) if match else None
        content = content.partition("Markdown Content:")[2].strip()
    if not isinstance(reported, str) or reported.rstrip("/") != url.rstrip("/"):
        raise HTTPException(409, "Reader could not confirm the source URL.")
    if not isinstance(content, str) or not content.strip():
        raise HTTPException(424, "No readable page returned.")
    return content[:500000]
