"""Wake-up messages for the Android app (Firebase Cloud Messaging).

Web Push can't take over the screen. The Android app (android/, Capacitor) gets a high-priority
FCM data message for an incoming call, even when it's closed or the phone is locked, and shows a
full-screen call screen like WhatsApp's. A second message stops the ringing as soon as the call is
answered, declined or missed. Tokens live on the profile (fcm_tokens, newest MAX_DEVICES).
"""
from __future__ import annotations

import asyncio
import logging
from typing import Any

from .config import get_settings
from .store import get_store

log = logging.getLogger("suno.fcm")

MAX_DEVICES = 5
_pending: set[asyncio.Task] = set()  # keeps fire-and-forget sends alive until they finish
# firebase-admin errors meaning "this token is dead": forget it instead of retrying forever
_DEAD_TOKEN_ERRORS = {"UnregisteredError", "SenderIdMismatchError"}


def ready() -> bool:
    """FCM needs real Firebase (the service account on Cloud Run); local dev and tests have none."""
    settings = get_settings()
    return settings.auth_mode == "firebase" and bool(settings.gcp_project)


async def register(uid: str, token: str) -> None:
    """Remembers this phone's app for the account (the newest devices are kept)."""
    store = get_store()
    profile = await store.get_profile(uid)
    tokens = [t for t in profile.get("fcm_tokens") or [] if t != token]
    tokens.append(token)
    await store.save_profile(uid, {"fcm_tokens": tokens[-MAX_DEVICES:]})


async def _forget(uid: str, dead: list[str]) -> None:
    store = get_store()
    profile = await store.get_profile(uid)
    await store.save_profile(uid, {"fcm_tokens": [t for t in profile.get("fcm_tokens") or [] if t not in dead]})


def _send_one(token: str, data: dict[str, str], ttl: int) -> None:
    import firebase_admin
    from firebase_admin import messaging

    if not firebase_admin._apps:  # noqa: SLF001  (firebase-admin's own "already initialised" check)
        firebase_admin.initialize_app(options={"projectId": get_settings().gcp_project})
    messaging.send(
        messaging.Message(token=token, data=data, android=messaging.AndroidConfig(priority="high", ttl=ttl))
    )


async def send(uid: str, data: dict[str, Any], *, ttl: int, en: tuple[str, str] = ("", ""), ur: tuple[str, str] = ("", "")) -> int:
    """Sends one data message to every Android app of the account. Returns how many accepted it."""
    if not ready() or not uid:
        return 0
    profile = await get_store().get_profile(uid)
    tokens = [t for t in profile.get("fcm_tokens") or [] if isinstance(t, str) and t]
    if not tokens:
        return 0
    title, body = ur if profile.get("lang") == "ur" and ur[0] else en
    payload = {k: str(v) for k, v in {**data, "title": title, "body": body}.items() if v is not None}
    sent, dead = 0, []
    for token in tokens:
        try:
            await asyncio.to_thread(_send_one, token, payload, ttl)
            sent += 1
        except Exception as exc:  # noqa: BLE001
            if type(exc).__name__ in _DEAD_TOKEN_ERRORS:
                dead.append(token)
            else:
                log.warning("FCM to a device failed: %s", str(exc)[:200])
    if dead:
        await _forget(uid, dead)
    return sent


def send_soon(uid: str, data: dict[str, Any], **kwargs: Any) -> None:
    """send() in the background: a call never waits for Firebase."""
    if not ready():
        return
    task = asyncio.create_task(send(uid, data, **kwargs))
    _pending.add(task)
    task.add_done_callback(_pending.discard)


def incoming_call(uid: str, call_id: str, request: dict) -> None:
    """The phone takes over the screen and rings until the user chooses (or the ring window ends)."""
    who = str(request.get("contact_name") or request.get("from") or "").strip()
    send_soon(
        uid,
        {"type": "incoming_call", "callId": call_id, "caller": who or "Unknown caller", "ringSeconds": max(get_settings().ring_seconds, 11) + 4},
        ttl=30,
        en=("Incoming call", f"{who or 'Someone'} is calling"),
        ur=("کال آ رہی ہے", f"{who + ' کی' if who else 'ایک'} کال آ رہی ہے"),
    )


def call_settled(uid: str, call_id: str) -> None:
    """Answered, declined or missed: the phone stops ringing and drops the call screen notification."""
    send_soon(uid, {"type": "call_cancel", "callId": call_id}, ttl=60)
