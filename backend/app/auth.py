"""Who is calling the API.

- The React app signs in with Firebase (anonymous accounts for now) and sends
  `Authorization: Bearer <Firebase ID token>` (or `?auth=<token>` on event streams,
  which can't set headers). The token is verified here and every read and write is
  scoped to that user's uid, so users never see each other's data.
- AUTH_MODE=dev (local runs and tests) accepts tokens shaped like "dev-<random id>".
- The older plain-JS UI at /classic and its browser test line use the shared APP_PASSCODE
  and act as one shared account, "classic".
"""
from __future__ import annotations

import asyncio
import logging
import re
import secrets

from fastapi import HTTPException, Request

from .config import get_settings

log = logging.getLogger("suno.auth")

CLASSIC_UID = "classic"
_DEV_TOKEN = re.compile(r"dev-[A-Za-z0-9_-]{6,64}")


def _verify_firebase(token: str) -> str:
    import firebase_admin
    from firebase_admin import auth as firebase_auth

    if not firebase_admin._apps:  # noqa: SLF001  (firebase-admin's own "already initialised" check)
        firebase_admin.initialize_app(options={"projectId": get_settings().gcp_project})
    return firebase_auth.verify_id_token(token)["uid"]


def bearer_token(request: Request) -> str:
    header = request.headers.get("authorization", "")
    if header.lower().startswith("bearer "):
        return header[7:].strip()
    return request.query_params.get("auth", "").strip()


def passcode_ok(request: Request) -> bool:
    """True when the request carries the APP_PASSCODE (header, or ?key= on event streams)."""
    expected = get_settings().app_passcode
    supplied = request.headers.get("x-app-passcode") or request.query_params.get("key") or ""
    return bool(expected and supplied and secrets.compare_digest(supplied, expected))


async def current_user(request: Request) -> str:
    """FastAPI dependency: returns the caller's uid, or answers 401."""
    settings = get_settings()
    token = bearer_token(request)
    if token:
        if settings.auth_mode == "firebase":
            try:
                return await asyncio.to_thread(_verify_firebase, token)
            except Exception:  # noqa: BLE001
                log.info("rejected a Firebase token", exc_info=True)
                raise HTTPException(status_code=401, detail="Your sign-in has expired. Reload the app.")
        if settings.auth_mode == "dev" and _DEV_TOKEN.fullmatch(token):
            return token
        raise HTTPException(status_code=401, detail="Sign in first.")
    if passcode_ok(request):
        return CLASSIC_UID
    if settings.auth_mode == "dev" and not settings.app_passcode:
        return CLASSIC_UID
    raise HTTPException(status_code=401, detail="Sign in first.")


def require_real_call_access(request: Request, uid: str) -> None:
    """Real phone calls cost money and reach real people. If APP_PASSCODE is set, a browser
    unlocks them once by opening the app with ?key=<passcode> (the app then sends it along)."""
    if not get_settings().app_passcode or uid == CLASSIC_UID or passcode_ok(request):
        return
    raise HTTPException(
        status_code=403,
        detail="Real calls are locked on this device. Open the app once with the access link (…?key=your-passcode), or try a practice call.",
    )
