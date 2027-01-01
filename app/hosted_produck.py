"""Hosted Produck REST transport using fixed, basic Tavily routes.

The Produck API key stays on the server. Never forward it to Tavily.
Only search/extract are supported; no arbitrary execution or paid upgrades.
"""
import asyncio
import ipaddress
import json
import os
import socket
import time
from contextvars import ContextVar
from collections import OrderedDict
from urllib.error import HTTPError, URLError
import ssl
import logging
from urllib.parse import quote, urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler

from fastapi import HTTPException
from fastapi.concurrency import run_in_threadpool

from .guest_session import guest_owner

BASE = "https://agentic.tryproduck.com/api/v1"
_routes = {}
_candidates = OrderedDict()
_search_answers = OrderedDict()
_search_extracts = OrderedDict()
_lock = asyncio.Lock()
MAX_BYTES = 2_000_000
# Per-request trace only; never log credentials, queries, URLs or response bodies.
provider_trace = ContextVar('produck_provider_trace', default=None)
# Optional cap (seconds) applied to every outbound Produck HTTP timeout. The
# orchestration layer sets this so a slow Produck discovery cannot starve the
# keyless direct-API fallback that runs afterwards.
call_timeout = ContextVar('produck_call_timeout', default=None)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def configured():
    return bool(os.getenv("PRODUCK_API_KEY", "").strip())


# Verified exact routes from the production catalog. Never use caller-provided
# paths, credentials or route IDs to recover a failed discovery request.
_READ_ROUTES = {
    ("coingecko", "/simple/price"): "coingecko:get:/simple/price",
    ("openalex", "/works"): "openalex:get:/works",
    ("firecrawl", "/scrape"): "firecrawl:post:/scrape",
}


def _json(endpoint, payload=None):
    key = (payload.get("provider"), payload.get("query")) if endpoint == "search" and isinstance(payload, dict) else None
    route = _READ_ROUTES.get(key) if key and all(isinstance(x, str) for x in key) else None
    try:
        return _transport(endpoint, payload, timeout=3 if route else 30)
    except HTTPException as exc:
        if not route or exc.status_code not in (502, 503) or not any(
            msg in str(exc.detail) for msg in ("HTTP 504", "connection timed out")
        ):
            raise
        provider, method, path = route.split(":", 2)
        logging.getLogger(__name__).info("Using previously verified %s route after discovery timeout", provider)
        return {"candidates": [{"provider": provider, "method": method.upper(), "path": path, "routeId": route}]}


def _transport(endpoint, payload=None, *, timeout):

    override = call_timeout.get()
    if override:
        try:
            timeout = min(float(timeout), float(override))
        except (TypeError, ValueError):
            pass

    base = os.getenv("PRODUCK_API_BASE_URL", BASE).strip().rstrip("/")
    if base != BASE:
        raise HTTPException(503, "Hosted Produck requires its official HTTPS API base URL.")
    key = os.getenv("PRODUCK_API_KEY", "").strip()
    if not key:
        raise HTTPException(503, "Hosted Produck API key is not configured.")
    request = Request(base + "/" + endpoint,
                      data=None if payload is None else json.dumps(payload).encode(),
                      headers={"Authorization": "Bearer " + key,
                               "Content-Type": "application/json", "Accept": "application/json"})
    try:
        with build_opener(NoRedirect()).open(request, timeout=timeout) as response:
            raw = response.read(MAX_BYTES + 1)
            media = str(getattr(response, "headers", {}).get("Content-Type", "")).split(";")[0]
        if len(raw) > MAX_BYTES:
            raise ValueError("response too large")
        if endpoint == "call" and isinstance(payload, dict):
            if payload.get("route_id") == "elevenlabs:post:/v1/text-to-speech/{voice_id}" and media in ("audio/mpeg", "application/octet-stream"):
                return raw
            if payload.get("route_id") == "jina:post:/" and media == "text/plain":
                return {"text": raw.decode("utf-8")}
        reply = json.loads(raw)
        if not isinstance(reply, dict):
            raise ValueError("invalid response")
        return reply
    except HTTPError as error:
        if error.code in (401, 403):
            raise HTTPException(503, f"Hosted Produck returned HTTP {error.code}: provider authorization or access is unavailable. Verify the Produck key and the selected provider connection.") from None
        if error.code in (402, 429):
            raise HTTPException(429, "Hosted Produck free quota or usage limit reached.") from None
        # Status code only: never log upstream response bodies, URLs, keys or queries.
        logging.getLogger(__name__).warning(
            "Hosted Produck upstream HTTP failure endpoint=%s status=%d",
            endpoint.split("/")[0], error.code,
        )
        if error.code in (400, 404, 405, 422):
            raise HTTPException(
                502, f"Hosted Produck rejected the route request (upstream HTTP {error.code})."
            ) from None
        if 500 <= error.code <= 599:
            raise HTTPException(
                502, f"Hosted Produck upstream service failed (HTTP {error.code})."
            ) from None
        raise HTTPException(502, f"Hosted Produck request failed (HTTP {error.code}).") from None
    except (URLError, OSError) as error:
        reason = getattr(error, "reason", error)
        logging.getLogger(__name__).warning("Hosted Produck %s network error type %s", endpoint.split("/")[0], type(reason).__name__)
        if isinstance(reason, ssl.SSLError):
            detail = "TLS certificate validation failed"
        elif isinstance(reason, socket.gaierror):
            detail = "DNS resolution failed"
        elif isinstance(reason, TimeoutError):
            detail = "connection timed out"
        else:
            detail = "network connection failed"
        raise HTTPException(503, f"Hosted Produck {endpoint.split('/')[0]}: {detail}.") from None
    except ValueError:
        raise HTTPException(502, f"Hosted Produck {endpoint.split('/')[0]} returned invalid JSON.") from None


def _route(operation):
    cached = _routes.get(operation)
    if cached and cached[0] > time.monotonic():
        return cached[1]
    # Official quickstart: search for a provider, select exact method/path,
    # and inspect its route schema before calling it.
    provider = "firecrawl" if operation == "scrape" else "tavily"
    path = {"find": "/search", "inspect": "/extract", "scrape": "/scrape"}[operation]
    data = _json("search", {"query": path, "provider": provider})
    for row in data.get("candidates", []):
        if not isinstance(row, dict):
            continue
        if row.get("method") != "POST" or row.get("path") not in (path, "/v1" + path, "/v2" + path):
            continue
        route_id = row.get("routeId")
        if not isinstance(route_id, str) or not route_id or len(route_id) > 200:
            continue
        detail = _json("routes/" + quote(route_id, safe=""))
        if detail.get("error"):
            continue
        _routes[operation] = (time.monotonic() + 900, route_id)
        return route_id
    raise HTTPException(503, f"Hosted Produck could not discover the {provider} {path} route.")


def _call(operation, arguments):
    route_id = _route(operation)
    # A provider can require separate credentials, as documented in the
    # quickstart. Never substitute other API keys or retry a paid provider.
    started = time.monotonic()
    try:
        reply = _json("call", {"route_id": route_id, "body": arguments})
    except HTTPException as error:
        trace = provider_trace.get()
        if trace is not None:
            trace.append({"provider": "Firecrawl" if operation == "scrape" else "Tavily", "operation": operation, "status": "failed", "elapsed_ms": round((time.monotonic()-started)*1000, 1)})
        raise
    trace = provider_trace.get()
    if trace is not None:
        trace.append({"provider": "Firecrawl" if operation == "scrape" else "Tavily", "operation": operation, "status": "responded", "elapsed_ms": round((time.monotonic()-started)*1000, 1)})
    for _ in range(4):
        status = reply.get("status_code", reply.get("status"))
        if status in (402, 429, "402", "429"):
            raise HTTPException(429, "Hosted Produck or Tavily free quota was exhausted.")
        if reply.get("error") or status in (401, 403, "401", "403"):
            raise HTTPException(503, "Hosted Produck could not call the selected provider. The route may require a separate provider credential.")
        if operation != "scrape" and isinstance(reply.get("results"), list):
            return reply if operation == "find" else reply["results"]
        if operation == "scrape" and isinstance(reply.get("markdown"), str):
            return reply
        nested = next((reply[k] for k in ("data", "response", "body", "result")
                       if isinstance(reply.get(k), dict)), None)
        if nested is None:
            break
        reply = nested
    raise HTTPException(502, "Hosted Produck returned no usable provider results.")


async def _public_url(url):
    try:
        parts = urlsplit(url)
        host = parts.hostname
        if (parts.scheme not in ("https", "http") or not host or "." not in host
                or parts.username or parts.password or parts.port not in (None, 80, 443)
                or "\\" in url or host.rstrip(".").endswith((".local", ".localhost", ".internal"))):
            return False
        async with asyncio.timeout(3):
            records = await asyncio.get_running_loop().getaddrinfo(host, None, type=socket.SOCK_STREAM)
        return bool(records) and all(ipaddress.ip_address(r[4][0]).is_global for r in records)
    except (ValueError, OSError, TimeoutError):
        return False


def cached_search_answer(query):
    entry = _search_answers.get((guest_owner(), query))
    return entry[1] if entry and entry[0] > time.monotonic() else None


async def request(operation, **data):
    # Keep selection bound to the current signed guest session. Search
    # results are leads, never citations; the existing save/open path
    # performs the actual verification.
    owner = guest_owner()
    query = data["query"]
    async with _lock:
        if operation == "find":
            args = {"query": query, "max_results": min(10, max(1, int(data["count"]))),
                    "search_depth": "basic", "include_answer": "basic",
                    "include_raw_content": "text", "include_images": False}
            if data.get("domains"):
                args["include_domains"] = data["domains"]
            if data.get("time_filter"):
                args["time_range"] = data["time_filter"]
            if not data.get("domains"):
                _search_answers.pop((owner, query), None)
            try:
                reply = await run_in_threadpool(_call, operation, args)
            except HTTPException as error:
                # Keep ordinary search available if enhanced response options are unsupported.
                if error.status_code not in (502, 503):
                    raise
                reply = await run_in_threadpool(_call, operation, {
                    **args, "include_answer": False, "include_raw_content": False})
            rows = reply.get("results", []) if isinstance(reply, dict) else reply
            generated = reply.get("answer") if isinstance(reply, dict) else None
            if isinstance(generated, str) and generated.strip() and not data.get("domains"):
                _search_answers[(owner, query)] = (time.monotonic() + 900, generated.strip()[:5000])
                while len(_search_answers) > 128:
                    _search_answers.popitem(last=False)
            results = []
            for row in rows[:10]:
                if not isinstance(row, dict):
                    continue
                url = row.get("url")
                if not isinstance(url, str) or not 0 < len(url) <= 2048:
                    continue
                published = next((row.get(field) for field in ("published_date", "published_at", "publishedAt", "date")
                                  if isinstance(row.get(field), str) and row[field].strip()), None)
                if not isinstance(published, str) or len(published) > 100:
                    published = None
                key = (owner, url)
                _candidates[key] = (time.monotonic() + 900, published)
                _candidates.move_to_end(key)
                raw = row.get("raw_content")
                if isinstance(raw, str) and raw.strip():
                    _search_extracts[key] = (time.monotonic() + 900, raw[:100_000])
                    _search_extracts.move_to_end(key)
                    while len(_search_extracts) > 64:
                        _search_extracts.popitem(last=False)
                while len(_candidates) > 512:
                    _candidates.popitem(last=False)
                results.append({"url": url, "title": str(row.get("title") or "")[:300],
                                "snippet": str(row.get("content") or "")[:500], "date": published})
            return results
        if operation != "inspect":
            raise HTTPException(400, "Unsupported hosted Produck operation.")
        url = data["url"]
        expiry, published = _candidates.get((owner, url), (0, None))
        if expiry < time.monotonic():
            raise HTTPException(409, "Run find again and choose a recent result.")
        if not await _public_url(url):
            raise HTTPException(422, "Choose a public web URL.")
        if data.get("jina"):
            from .produck_media import read_page
            content = await run_in_threadpool(read_page, url)
            return {"text": content, "published_date": published}
        # Full parsed page text returned by Tavily Search is a genuine source
        # snapshot, unlike a short search snippet. Use only guest-bound results.
        cached = _search_extracts.get((owner, url))
        if not data.get("firecrawl") and cached and cached[0] > time.monotonic():
            return {"text": cached[1], "published_date": published}
        def validate_scrape(doc):
            if not isinstance(doc, dict):
                raise HTTPException(424, "No readable text for the selected source.")
            metadata = doc.get("metadata")
            if not isinstance(metadata, dict):
                raise HTTPException(424, "The extractor returned no source metadata.")
            reported = metadata.get("sourceURL") or metadata.get("url")
            final = metadata.get("url") or reported
            if (not isinstance(reported, str) or reported.rstrip("/") != url.rstrip("/")
                    or not isinstance(final, str) or final.rstrip("/") != url.rstrip("/")):
                raise HTTPException(409, "The extractor reported a different source URL. Search again.")
            markdown = doc.get("markdown")
            if metadata.get("statusCode", 200) not in (200, "200") or not isinstance(markdown, str) or not markdown.strip():
                raise HTTPException(424, "No readable text for the selected source.")
            return {"text": markdown[:500_000], "published_date": published}

        if data.get("firecrawl"):
            doc = await run_in_threadpool(_call, "scrape", {
                "url": url, "formats": ["markdown"], "onlyMainContent": True})
            return validate_scrape(doc)

        try:
            rows = await run_in_threadpool(_call, operation, {"urls": [url], "query": query,
                        "chunks_per_source": 3, "format": "text", "extract_depth": "basic", "timeout": 10})
        except HTTPException as error:
            if error.status_code not in (502, 503, 424):
                raise
            doc = await run_in_threadpool(_call, "scrape", {"url": url, "formats": ["markdown"],
                                                            "onlyMainContent": True})
            return validate_scrape(doc)
        for row in rows if isinstance(rows, list) else []:
            if not isinstance(row, dict) or not isinstance(row.get("url"), str):
                continue
            if row["url"].rstrip("/") != url.rstrip("/"):
                continue
            content = row.get("raw_content")
            if isinstance(content, str) and content.strip():
                return {"text": content[:500_000], "published_date": published}
        doc = await run_in_threadpool(_call, "scrape", {"url": url, "formats": ["markdown"],
                                                        "onlyMainContent": True})
        return validate_scrape(doc)


def provider_payload(value):
    """Handle the same Produck envelopes as Tavily without accepting error bodies."""
    for _ in range(5):
        if not isinstance(value, dict):
            break
        status = str(value.get("status_code", value.get("status", "")))
        if status in ("402", "429"):
            raise HTTPException(429, "Provider usage limit reached.")
        if status in ("401", "403"):
            raise HTTPException(503, "Produck provider connection unavailable.")
        if value.get("error") or (status.isdecimal() and len(status) == 3 and int(status) >= 400):
            raise HTTPException(502, "Provider could not complete the request.")
        nested = next((value[key] for key in ("data", "response", "body", "result")
                       if isinstance(value.get(key), dict)), None)
        if nested is None:
            return value
        value = nested
    raise HTTPException(502, "Unexpected provider response.")
