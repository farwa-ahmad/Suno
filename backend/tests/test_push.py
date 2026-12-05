"""Push notifications: devices subscribe, calls notify them, and dead subscriptions are dropped."""
import asyncio
from types import SimpleNamespace

from pywebpush import WebPushException

from app import push
from app.store import get_store

USER = "dev-pushtester1"
AUTH = {"Authorization": f"Bearer {USER}"}
SUB = {"endpoint": "https://push.example.com/send/abc", "keys": {"p256dh": "BPpublic", "auth": "secret16"}}


def _subs(uid: str = USER) -> list[dict]:
    return asyncio.run(get_store().get_profile(uid)).get("push_subscriptions") or []


def test_a_device_subscribes_and_unsubscribes(client):
    assert client.post("/api/push/subscribe", json=SUB, headers=AUTH).status_code == 200
    assert client.post("/api/push/subscribe", json=SUB, headers=AUTH).status_code == 200  # the same device again
    assert [s["endpoint"] for s in _subs()] == [SUB["endpoint"]]
    assert client.post("/api/push/subscribe", json={**SUB, "endpoint": "http://insecure"}, headers=AUTH).status_code == 400
    assert client.post("/api/push/subscribe", json=SUB).status_code == 401
    client.post("/api/push/unsubscribe", json={"endpoint": SUB["endpoint"]}, headers=AUTH)
    assert _subs() == []


def test_notify_reaches_every_device_in_the_users_language_and_drops_dead_ones(monkeypatch):
    sent = []

    def fake_send(sub, data, ttl, headers):
        if sub["endpoint"].endswith("dead"):
            raise WebPushException("gone", response=SimpleNamespace(status_code=410))
        sent.append((sub["endpoint"], data, ttl, headers))

    monkeypatch.setattr(push, "get_settings", lambda: SimpleNamespace(push_ready=True))
    monkeypatch.setattr(push, "_send", fake_send)
    dead = {**SUB, "endpoint": "https://push.example.com/send/dead"}
    asyncio.run(get_store().save_profile(USER, {"lang": "ur", "push_subscriptions": [SUB, dead]}))

    count = asyncio.run(push.notify(USER, "incoming", "call123", en=("Incoming call", "en"), ur=("کال آ رہی ہے", "ur"), ttl=45))
    assert count == 1
    endpoint, data, ttl, headers = sent[0]
    assert endpoint == SUB["endpoint"] and ttl == 45
    assert '"title": "کال آ رہی ہے"' in data and '"url": "/?call=call123"' in data  # Urdu app: Urdu notification
    assert headers == {"Urgency": "high", "Topic": "callcall123"}
    assert [s["endpoint"] for s in _subs()] == [SUB["endpoint"]]  # the dead device is forgotten


def test_an_incoming_twilio_call_sends_a_push(client, monkeypatch):
    calls = []
    monkeypatch.setattr(push, "notify_soon", lambda *args, **kwargs: calls.append((args, kwargs)))
    client.post("/twilio/incoming", data={"From": "+923001112222", "CallSid": "CA77"})
    assert calls and calls[0][0][1] == "incoming"
    assert "+923001112222" in calls[0][1]["en"][1]


def test_without_keys_nothing_is_sent(monkeypatch):
    monkeypatch.setattr(push, "_send", lambda *a: (_ for _ in ()).throw(AssertionError("sent without keys")))
    asyncio.run(get_store().save_profile(USER, {"push_subscriptions": [SUB]}))
    assert asyncio.run(push.notify(USER, "question", "c1", en=("t", "b"), ur=("t", "b"))) == 0
