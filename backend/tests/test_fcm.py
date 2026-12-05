"""The Android app's wake-up messages (FCM): tokens are kept per account, an incoming call wakes the
phone with a full-screen call screen, and the ringing stops once the user chooses."""
import asyncio

from app import fcm, push
from app.store import get_store

USER = "dev-fcmtester01"
AUTH = {"Authorization": f"Bearer {USER}"}
TOKEN = "fcm-token-" + "a" * 40


def _tokens(uid: str = USER) -> list[str]:
    return asyncio.run(get_store().get_profile(uid)).get("fcm_tokens") or []


def test_the_app_registers_its_token_once_per_device(client):
    assert client.post("/api/push/fcm", json={"token": TOKEN}, headers=AUTH).status_code == 200
    assert client.post("/api/push/fcm", json={"token": TOKEN}, headers=AUTH).status_code == 200
    assert _tokens() == [TOKEN]
    assert client.post("/api/push/fcm", json={"token": "short"}, headers=AUTH).status_code == 422
    assert client.post("/api/push/fcm", json={"token": TOKEN}).status_code == 401


def test_nothing_is_sent_without_firebase():
    asyncio.run(get_store().save_profile(USER, {"fcm_tokens": [TOKEN]}))
    assert not fcm.ready()  # tests run with dev sign-in
    assert asyncio.run(fcm.send(USER, {"type": "incoming_call"}, ttl=30)) == 0


def test_an_incoming_call_wakes_every_app_and_dead_tokens_are_dropped(monkeypatch):
    sent = []

    class UnregisteredError(Exception):
        pass

    def fake_send(token, data, ttl):
        if token == "dead-token-" + "b" * 30:
            raise UnregisteredError("gone")
        sent.append((token, data, ttl))

    monkeypatch.setattr(fcm, "ready", lambda: True)
    monkeypatch.setattr(fcm, "_send_one", fake_send)
    dead = "dead-token-" + "b" * 30
    asyncio.run(get_store().save_profile(USER, {"lang": "ur", "fcm_tokens": [TOKEN, dead]}))
    count = asyncio.run(fcm.send(USER, {"type": "incoming_call", "callId": "c1", "caller": "Zainab"}, ttl=30,
                                 en=("Incoming call", "Zainab is calling"), ur=("کال آ رہی ہے", "زینب کی کال آ رہی ہے")))
    assert count == 1
    token, data, ttl = sent[0]
    assert token == TOKEN and ttl == 30
    assert data["type"] == "incoming_call" and data["callId"] == "c1" and data["title"] == "کال آ رہی ہے"
    assert all(isinstance(v, str) for v in data.values())  # FCM data values must be strings
    assert _tokens() == [TOKEN]  # the dead token is forgotten


def test_incoming_call_push_also_wakes_the_app(monkeypatch):
    calls = []
    monkeypatch.setattr(fcm, "send_soon", lambda uid, data, **kw: calls.append((uid, data, kw)))
    push.incoming_call(USER, "c2", {"contact_name": "Ali"})
    assert calls and calls[0][1]["type"] == "incoming_call" and calls[0][1]["callId"] == "c2"
    assert calls[0][2]["ttl"] == 30 and "Ali" in calls[0][2]["en"][1]


def test_the_ringing_stops_once_the_call_is_settled(client, monkeypatch):
    settled = []
    monkeypatch.setattr(fcm, "call_settled", lambda uid, call_id: settled.append(call_id))
    from app import main
    from app.events import CallSession

    session = CallSession(id="c3", mode="incoming", request={"from": "+923001234567"}, profile={}, uid=USER)
    asyncio.run(main._ring_then_answer(session, "https://example.com"))
    assert settled == ["c3"]
