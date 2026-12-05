"""Push notifications (Web Push, signed with the app's VAPID keys).

A deaf user can't hear the phone ring. While Suno is open it flashes and vibrates by itself;
push notifications reach a locked phone or a closed app: an incoming call, a question only
the user can answer, and the end of a call. The service worker skips them while the app is
on screen, because the app alerts by itself then.
"""
from __future__ import annotations

import asyncio
import json
import logging
from typing import Any

from pywebpush import WebPushException, webpush

from . import fcm
from .config import get_settings
from .store import get_store

log = logging.getLogger("suno.push")

MAX_DEVICES = 5  # subscriptions kept per account (one per phone or browser)
_pending: set[asyncio.Task] = set()  # keeps fire-and-forget sends alive until they finish


async def subscribe(uid: str, subscription: dict, user_agent: str = "") -> None:
    """Remembers this device for the account (the newest devices are kept)."""
    store = get_store()
    profile = await store.get_profile(uid)
    subs = [s for s in profile.get("push_subscriptions") or [] if s.get("endpoint") != subscription["endpoint"]]
    subs.append({**subscription, "ua": user_agent[:160]})
    await store.save_profile(uid, {"push_subscriptions": subs[-MAX_DEVICES:]})


async def unsubscribe(uid: str, endpoint: str) -> None:
    store = get_store()
    profile = await store.get_profile(uid)
    subs = profile.get("push_subscriptions") or []
    kept = [s for s in subs if s.get("endpoint") != endpoint]
    if len(kept) != len(subs):
        await store.save_profile(uid, {"push_subscriptions": kept})


def _send(sub: dict, data: str, ttl: int, headers: dict[str, str]) -> None:
    settings = get_settings()
    webpush(
        subscription_info={"endpoint": sub["endpoint"], "keys": sub["keys"]},
        data=data,
        vapid_private_key=settings.vapid_private_key,
        vapid_claims={"sub": settings.vapid_subject},  # a fresh dict: pywebpush adds aud and exp to it
        ttl=ttl,
        headers=headers,
        timeout=10,
    )


async def notify(
    uid: str,
    kind: str,
    call_id: str,
    en: tuple[str, str],
    ur: tuple[str, str],
    *,
    ttl: int = 60,
    urgency: str = "high",
) -> int:
    """Sends one notification to every device of the account, in the account's app language.
    Returns how many devices accepted it. Subscriptions the push service no longer knows are removed."""
    if not get_settings().push_ready or not uid:
        return 0
    profile = await get_store().get_profile(uid)
    subs = [s for s in profile.get("push_subscriptions") or [] if s.get("endpoint") and s.get("keys")]
    if not subs:
        return 0
    title, body = ur if profile.get("lang") == "ur" else en
    payload: dict[str, Any] = {
        "type": kind,
        "callId": call_id,
        "title": title,
        "body": body,
        "tag": f"call-{call_id}",  # a call's later notifications replace its earlier ones
        "url": "/" if kind == "test" else f"/?call={call_id}",
    }
    data = json.dumps(payload, ensure_ascii=False)
    # Topic: if the phone is offline, a newer message for the same call replaces an undelivered older one.
    headers = {"Urgency": urgency, "Topic": f"call{call_id}"[:32]}
    sent, gone = 0, []
    for sub in subs:
        try:
            await asyncio.to_thread(_send, sub, data, ttl, headers)
            sent += 1
        except WebPushException as exc:
            status = getattr(exc.response, "status_code", None)
            if status in (404, 410):  # the browser dropped this subscription
                gone.append(sub["endpoint"])
            else:
                log.warning("push to a device failed (%s): %s", status, str(exc)[:200])
        except Exception:  # noqa: BLE001
            log.exception("push to a device failed")
    for endpoint in gone:
        await unsubscribe(uid, endpoint)
    return sent


def notify_soon(*args: Any, **kwargs: Any) -> None:
    """notify() in the background: a call never waits for a push service."""
    if not get_settings().push_ready:
        return
    task = asyncio.create_task(notify(*args, **kwargs))
    _pending.add(task)
    task.add_done_callback(_pending.discard)


def incoming_call(uid: str, call_id: str, request: dict) -> None:
    fcm.incoming_call(uid, call_id, request)  # the Android app takes over the screen, like WhatsApp
    who = str(request.get("contact_name") or request.get("from") or "").strip()
    notify_soon(
        uid, "incoming", call_id,
        en=("Incoming call", f"{who or 'Someone'} is calling. Tap to answer with Suno."),
        # Gender-neutral Urdu: "X's call is coming; tap to answer with Suno", whoever calls or answers.
        ur=("کال آ رہی ہے", f"{who + ' کی' if who else 'ایک'} کال آ رہی ہے۔ سُنو کے ساتھ جواب دینے کے لیے دبائیں۔"),
        ttl=30,
    )


def question(uid: str, call_id: str, text_en: str, text_ur: str = "") -> None:
    notify_soon(
        uid, "question", call_id,
        en=("Suno needs your answer", text_en or "Tap to answer."),
        ur=("سُنو کو آپ کا جواب چاہیے", text_ur or text_en or "جواب دینے کے لیے دبائیں۔"),
        ttl=60,
    )


def call_finished(uid: str, call_id: str, summary_en: str = "", summary_ur: str = "") -> None:
    notify_soon(
        uid, "finished", call_id,
        en=("Call finished", summary_en or "Tap to see what happened on the call."),
        ur=("کال ختم ہو گئی", summary_ur or summary_en or "کال کی تفصیل دیکھنے کے لیے دبائیں۔"),
        ttl=3600,
        urgency="normal",
    )
