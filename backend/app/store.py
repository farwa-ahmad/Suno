"""Persistence: Firestore on Cloud Run, an in-memory store for local runs and tests.

Every record belongs to one user (Firebase uid). Firestore layout:
  users/{uid}                         profile: name, memory, preferences, contacts, privacy, settings
  users/{uid}/calls/{callId}          one call (request, status, outcome, verification, transcript)
  users/{uid}/calls/{callId}/events   the call's event stream, one document per event
  phones/{e164}                       which account signed up with this phone number (incoming calls go there)

Writes never break a live call: Firestore write errors are logged and swallowed.
"""
from __future__ import annotations

import copy
import logging
from typing import Any

from .config import get_settings

log = logging.getLogger("suno.store")

# What the assistant may tell the other person. The user sets defaults and can change them per call.
DEFAULT_PRIVACY: dict[str, bool] = {
    "name": True,         # my name
    "hearing": False,     # that I am deaf or hard of hearing
    "reason": False,      # why I'm not making the call myself
    "authorized": True,   # that the assistant may act on my behalf
    "personal": False,    # personal or medical details (age, address, health)
}

DEFAULT_PROFILE: dict[str, Any] = {
    "name": "Ayesha",
    "phone": "",
    "city": "",
    "gender": "female",  # used for Urdu grammar when the agent talks about the user
    "auto_accept": True,
    "privacy": dict(DEFAULT_PRIVACY),
    "about_me": "",  # details the assistant may share, only when "personal" is allowed
    "quick_replies": [
        "I'm coming in 2 minutes",
        "Please leave it with the guard",
        "Please call again in 10 minutes",
        "Please send it on WhatsApp as a text",
        "Okay, thank you",
    ],
    "standing_instructions": "If it is a delivery, ask them to wait 2 minutes at the gate.",
    # The app's own per-user data (kept as the app sends it):
    "memory": [],          # [{id, label, value, defaultIncluded}] personal context chips
    "preferences": [],     # [{id, text}] calling preferences
    "contacts": [],        # [{id, name, phone, ...}]
    "ask_before_address": True,
    "ask_before_cnic": True,
    "settings": {},        # voice persona, pace, alerts, transcript retention...
    "lang": "en",
    "theme": "",
}


def _merge_profile(saved: dict | None) -> dict:
    saved = saved or {}
    return {**copy.deepcopy(DEFAULT_PROFILE), **saved, "privacy": {**DEFAULT_PRIVACY, **(saved.get("privacy") or {})}}


class MemoryStore:
    def __init__(self) -> None:
        self.calls: dict[str, dict[str, dict]] = {}    # uid -> call id -> call
        self.events: dict[str, list[dict]] = {}        # call id -> events
        self.profiles: dict[str, dict] = {}
        self.phones: dict[str, str] = {}
        self.line_phone: str | None = None  # the first sign-up number: owns the shared Twilio line

    async def create_call(self, uid: str, call: dict) -> None:
        self.calls.setdefault(uid, {})[call["id"]] = copy.deepcopy(call)
        self.events.setdefault(call["id"], [])

    async def update_call(self, uid: str, call_id: str, fields: dict) -> None:
        self.calls.setdefault(uid, {}).setdefault(call_id, {"id": call_id}).update(copy.deepcopy(fields))

    async def add_event(self, uid: str, call_id: str, event: dict) -> None:
        self.events.setdefault(call_id, []).append(copy.deepcopy(event))

    async def get_call(self, uid: str, call_id: str) -> dict | None:
        call = self.calls.get(uid, {}).get(call_id)
        return copy.deepcopy(call) if call else None

    async def list_calls(self, uid: str, limit: int = 20) -> list[dict]:
        calls = sorted(self.calls.get(uid, {}).values(), key=lambda c: c.get("created_at", ""), reverse=True)
        return copy.deepcopy(calls[:limit])

    async def list_events(self, uid: str, call_id: str) -> list[dict]:
        if call_id not in self.calls.get(uid, {}):
            return []
        return copy.deepcopy(self.events.get(call_id, []))

    async def delete_call(self, uid: str, call_id: str) -> None:
        self.calls.get(uid, {}).pop(call_id, None)
        self.events.pop(call_id, None)

    async def delete_user(self, uid: str) -> None:
        for call_id in list(self.calls.get(uid, {})):
            await self.delete_call(uid, call_id)
        self.calls.pop(uid, None)
        self.profiles.pop(uid, None)
        for number, owner in list(self.phones.items()):
            if owner == uid:
                self.phones.pop(number)

    async def get_profile(self, uid: str) -> dict:
        return _merge_profile(self.profiles.get(uid))

    async def save_profile(self, uid: str, profile: dict) -> dict:
        self.profiles[uid] = {**self.profiles.get(uid, {}), **copy.deepcopy(profile)}
        return _merge_profile(self.profiles[uid])

    async def get_phone_owner(self, number: str) -> str | None:
        return self.phones.get(number)

    async def set_phone_owner(self, number: str, uid: str) -> None:
        self.phones[number] = uid

    async def clear_phone_owner(self, number: str, uid: str) -> None:
        if self.phones.get(number) == uid:
            self.phones.pop(number)

    async def get_line_phone(self) -> str | None:
        return self.line_phone

    async def claim_line_phone(self, number: str) -> bool:
        """The first number anyone signs up with becomes the shared line's owner; later ones don't change it."""
        if self.line_phone:
            return False
        self.line_phone = number
        return True


class FirestoreStore:
    def __init__(self, project: str, database: str) -> None:
        from google.cloud import firestore  # imported lazily so tests don't need credentials

        self._firestore = firestore
        self.db = firestore.AsyncClient(project=project, database=database)

    def _user(self, uid: str):
        return self.db.collection("users").document(uid)

    def _call(self, uid: str, call_id: str):
        return self._user(uid).collection("calls").document(call_id)

    async def create_call(self, uid: str, call: dict) -> None:
        try:
            await self._call(uid, call["id"]).set(call)
        except Exception:  # noqa: BLE001
            log.exception("firestore create_call failed")

    async def update_call(self, uid: str, call_id: str, fields: dict) -> None:
        try:
            await self._call(uid, call_id).set(fields, merge=True)
        except Exception:  # noqa: BLE001
            log.exception("firestore update_call failed")

    async def add_event(self, uid: str, call_id: str, event: dict) -> None:
        try:
            await self._call(uid, call_id).collection("events").document(f"{event['seq']:06d}").set(event)
        except Exception:  # noqa: BLE001
            log.exception("firestore add_event failed")

    async def get_call(self, uid: str, call_id: str) -> dict | None:
        try:
            snap = await self._call(uid, call_id).get()
            return snap.to_dict() if snap.exists else None
        except Exception:  # noqa: BLE001
            log.exception("firestore get_call failed")
            return None

    async def list_calls(self, uid: str, limit: int = 20) -> list[dict]:
        try:
            query = (
                self._user(uid).collection("calls")
                .order_by("created_at", direction=self._firestore.Query.DESCENDING)
                .limit(limit)
            )
            return [snap.to_dict() async for snap in query.stream()]
        except Exception:  # noqa: BLE001
            log.exception("firestore list_calls failed")
            return []

    async def list_events(self, uid: str, call_id: str) -> list[dict]:
        try:
            query = self._call(uid, call_id).collection("events").order_by("seq")
            return [snap.to_dict() async for snap in query.stream()]
        except Exception:  # noqa: BLE001
            log.exception("firestore list_events failed")
            return []

    async def _delete_tree(self, doc) -> None:
        batch, count = self.db.batch(), 0
        async for snap in doc.collection("events").stream():
            batch.delete(snap.reference)
            count += 1
            if count % 400 == 0:
                await batch.commit()
                batch = self.db.batch()
        batch.delete(doc)
        await batch.commit()

    async def delete_call(self, uid: str, call_id: str) -> None:
        """Deletes the call and its transcript events (Firestore doesn't cascade)."""
        try:
            await self._delete_tree(self._call(uid, call_id))
        except Exception:  # noqa: BLE001
            log.exception("firestore delete_call failed")
            raise

    async def delete_user(self, uid: str) -> None:
        async for snap in self._user(uid).collection("calls").stream():
            await self._delete_tree(snap.reference)
        async for snap in self.db.collection("phones").where("uid", "==", uid).stream():
            await snap.reference.delete()
        await self._user(uid).delete()

    async def get_profile(self, uid: str) -> dict:
        try:
            snap = await self._user(uid).get()
            if snap.exists:
                return _merge_profile(snap.to_dict())
        except Exception:  # noqa: BLE001
            log.exception("firestore get_profile failed")
        return _merge_profile(None)

    async def save_profile(self, uid: str, profile: dict) -> dict:
        try:
            await self._user(uid).set(profile, merge=True)
        except Exception:  # noqa: BLE001
            log.exception("firestore save_profile failed")
        return await self.get_profile(uid)

    async def get_phone_owner(self, number: str) -> str | None:
        try:
            snap = await self.db.collection("phones").document(number).get()
            return (snap.to_dict() or {}).get("uid") if snap.exists else None
        except Exception:  # noqa: BLE001
            log.exception("firestore get_phone_owner failed")
            return None

    async def set_phone_owner(self, number: str, uid: str) -> None:
        try:
            await self.db.collection("phones").document(number).set({"uid": uid})
        except Exception:  # noqa: BLE001
            log.exception("firestore set_phone_owner failed")

    async def clear_phone_owner(self, number: str, uid: str) -> None:
        try:
            doc = self.db.collection("phones").document(number)
            snap = await doc.get()
            if snap.exists and (snap.to_dict() or {}).get("uid") == uid:
                await doc.delete()
        except Exception:  # noqa: BLE001
            log.exception("firestore clear_phone_owner failed")

    async def get_line_phone(self) -> str | None:
        try:
            snap = await self.db.collection("settings").document("line").get()
            return (snap.to_dict() or {}).get("owner_phone") if snap.exists else None
        except Exception:  # noqa: BLE001
            log.exception("firestore get_line_phone failed")
            return None

    async def claim_line_phone(self, number: str) -> bool:
        """The first number anyone signs up with becomes the shared line's owner (create() fails if it exists)."""
        try:
            await self.db.collection("settings").document("line").create({"owner_phone": number})
            return True
        except Exception:  # noqa: BLE001  (already claimed, or Firestore unavailable)
            return False


_store: MemoryStore | FirestoreStore | None = None


def get_store() -> MemoryStore | FirestoreStore:
    global _store
    if _store is None:
        settings = get_settings()
        if settings.use_firestore and settings.gcp_project:
            try:
                _store = FirestoreStore(settings.gcp_project, settings.firestore_database)
                log.info("Using Firestore (%s)", settings.firestore_database)
            except Exception:  # noqa: BLE001
                log.exception("Firestore unavailable, falling back to memory")
                _store = MemoryStore()
        else:
            _store = MemoryStore()
            log.info("Using in-memory store")
    return _store


def reset_store() -> None:
    global _store
    _store = None
