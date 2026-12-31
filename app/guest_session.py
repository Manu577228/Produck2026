"""Opaque, signed, expiring guest-session cookies. Not a replacement for per-row authorization."""
import base64
import hashlib
import hmac
import os
import secrets
import time
from contextvars import ContextVar
from fastapi import APIRouter, Request, Response, HTTPException

router = APIRouter(prefix="/v1/session", tags=["Guest session"])
COOKIE = "proofline_guest"
LIFETIME = 60 * 60 * 24 * 7

def _secret():
    key = os.getenv("SESSION_SIGNING_KEY", "")
    if len(key) < 32:
        if os.getenv("APP_ENV", "development").lower() == "production":
            raise RuntimeError("SESSION_SIGNING_KEY must be at least 32 characters in production")
        return b"development-only-proofline-session-secret"
    return key.encode()

def _sign(value):
    return hmac.new(_secret(), value.encode(), hashlib.sha256).hexdigest()

def _decode(cookie):
    try:
        sid, expiry, signature = cookie.split(".")
        if len(sid) != 43 or not sid.replace("-", "").replace("_", "").isalnum():
            return None
        if int(expiry) <= int(time.time()):
            return None
        payload = f"{sid}.{expiry}"
        if not hmac.compare_digest(signature, _sign(payload)):
            return None
        return sid
    except (ValueError, AttributeError):
        return None

@router.post("")
def guest_session(request: Request, response: Response):
    sid = _decode(request.cookies.get(COOKIE, ""))
    created = sid is None
    if created:
        sid = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode().rstrip("=")
    expiry = str(int(time.time()) + LIFETIME)
    payload = f"{sid}.{expiry}"
    response.set_cookie(COOKIE, f"{payload}.{_sign(payload)}", max_age=LIFETIME,
                        httponly=True, secure=os.getenv("APP_ENV") == "production",
                        samesite="none" if os.getenv("APP_ENV") == "production" else "lax", path="/")
    return {"session_id": hashlib.sha256(sid.encode()).hexdigest()[:12],
            "new": created, "expires_in": LIFETIME}

@router.delete("")
def end_guest_session(response: Response):
    response.delete_cookie(COOKIE, path="/", samesite="lax")
    return {"ended": True}

# Context is propagated into FastAPI's worker threads by run_in_threadpool.
current_guest: ContextVar[str | None] = ContextVar("proofline_guest_owner", default=None)

def guest_owner() -> str:
    owner = current_guest.get()
    if owner is None:
        raise HTTPException(status_code=401, detail="Start a guest session before accessing saved research.")
    return owner

def owner_from_request(request: Request) -> str | None:
    sid = _decode(request.cookies.get(COOKIE, ""))
    return hashlib.sha256(sid.encode()).hexdigest() if sid else None
