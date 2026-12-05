"""The React app's API: per-user isolation, app call modes, generated cards, records, data deletion."""
import time

from tests.conftest import HEADERS

ALICE = {"Authorization": "Bearer dev-alice-123456"}
BOB = {"Authorization": "Bearer dev-bob-1234567"}


def wait_for(client, call_id, predicate, headers=ALICE, timeout=15):
    deadline = time.time() + timeout
    while time.time() < deadline:
        call = client.get(f"/api/calls/{call_id}", headers=headers).json()
        if predicate(call):
            return call
        time.sleep(0.05)
    raise AssertionError(f"timed out; last events: {[e['type'] for e in call.get('events', [])]}")


def ended(call):
    return any(e["type"] == "verification" for e in call["events"]) or (call.get("status") == "ended" and call.get("outcome"))


def start(client, headers=ALICE, **body):
    payload = {"to": "0300 1234567", "contact_name": "Test Clinic", "simulate": True, **body}
    return client.post("/api/calls/start", json=payload, headers=headers)


def test_sign_in_is_required_and_tokens_are_checked(client):
    assert client.get("/api/profile").status_code == 401
    assert client.get("/api/profile", headers={"Authorization": "Bearer not-a-token"}).status_code == 401
    assert client.get("/api/profile", headers=ALICE).status_code == 200
    assert client.get("/api/config").json()["auth"] == "dev"


def test_profiles_are_per_user(client):
    client.put("/api/profile", json={"name": "Alice", "memory": [{"id": "m1", "label": "Home", "value": "House 5", "defaultIncluded": True}]}, headers=ALICE)
    assert client.get("/api/profile", headers=ALICE).json()["name"] == "Alice"
    assert client.get("/api/profile", headers=ALICE).json()["memory"][0]["value"] == "House 5"
    assert client.get("/api/profile", headers=BOB).json()["memory"] == []
    assert client.get("/api/profile", headers=BOB).json()["name"] != "Alice"


def test_calls_are_invisible_to_other_users(client):
    call_id = start(client, task="Ask when the parcel will arrive").json()["id"]
    assert client.get(f"/api/calls/{call_id}", headers=BOB).status_code == 404
    assert client.post(f"/api/calls/{call_id}/hangup", headers=BOB).status_code == 404
    assert client.get(f"/api/calls/{call_id}/record", headers=BOB).status_code == 404
    assert call_id not in [c["id"] for c in client.get("/api/calls", headers=BOB).json()]
    assert call_id in [c["id"] for c in client.get("/api/calls", headers=ALICE).json()]


def test_app_picks_assisted_booking_or_task_mode(client):
    assert start(client, mode="assisted").json()["mode"] == "assist"
    assert start(client, task="Book a dentist appointment tomorrow after 5 pm").json()["mode"] == "booking"
    assert start(client, task="Ask the plumber when he can come").json()["mode"] == "task"


def test_booking_from_the_app_uses_the_approval_limit(client):
    call_id = start(client, task="Book a dentist appointment tomorrow after 5 pm", approval_above=2000).json()["id"]
    call = client.get(f"/api/calls/{call_id}", headers=ALICE).json()
    assert call["request"]["max_price"] == 2000
    assert call["request"]["auto_accept"] is False  # the user confirms every booking with a card


def test_demo_contacts_never_get_real_calls(client):
    r = start(client, to="+92 21 111 911 911", simulate=False, task="Book a dermatology appointment")
    assert r.status_code == 400 and "demo contact" in r.json()["detail"]


def test_real_calls_need_the_access_key_when_one_is_set(client):
    r = start(client, simulate=False, task="Ask about the parcel")
    assert r.status_code == 403
    r = client.post("/api/calls/start", json={"to": "0300 1234567", "task": "Ask about the parcel"}, headers={**ALICE, "X-App-Passcode": "test-pass"})
    assert r.status_code == 400 and "Twilio" in r.json()["detail"]  # unlocked; Twilio just isn't configured in tests


def test_agent_designs_a_form_card_and_the_user_fills_it(client):
    call_id = start(client, task="Book a dentist appointment tomorrow after 5 pm", approval_above=2000).json()["id"]
    # The user confirms every booking first (a confirm card), then the clinic asks something only they know.
    call = wait_for(client, call_id, lambda c: any(e["type"] == "question" and e.get("kind") == "approval" for e in c["events"]))
    approval = next(e for e in call["events"] if e["type"] == "question" and e.get("kind") == "approval")
    client.post(f"/api/calls/{call_id}/answer", json={"question_id": approval["question_id"], "answer": "Yes"}, headers=ALICE)
    call = wait_for(client, call_id, lambda c: any(e["type"] == "question" and (e.get("card") or {}).get("type") == "form" for e in c["events"]))
    question = next(e for e in call["events"] if e["type"] == "question" and e["card"]["type"] == "form")
    assert question["card"]["fields"][0] == {"id": "f0", "label": "Age", "type": "number", "placeholder": "Enter your age"}
    r = client.post(f"/api/calls/{call_id}/answer", json={"question_id": question["question_id"], "values": {"f0": "34"}}, headers=ALICE)
    assert r.status_code == 200
    call = wait_for(client, call_id, ended)
    assert any(e["type"] == "transcript" and e["role"] == "user" and e["text"] == "Age: 34" for e in call["events"])


def test_approval_card_is_built_from_the_offer(client):
    call_id = start(client, task="Book a dentist appointment tomorrow after 5 pm").json()["id"]
    call = wait_for(client, call_id, lambda c: any(e["type"] == "question" and e.get("kind") == "approval" for e in c["events"]))
    question = next(e for e in call["events"] if e["type"] == "question" and e.get("kind") == "approval")
    card = question["card"]
    assert card["type"] == "confirm" and card["offer"]["where"] == "Test Clinic" and "5:30 PM" in card["offer"]["when"]


def test_take_over_and_hand_back(client):
    call_id = start(client, task="Ask the plumber when he can come").json()["id"]
    wait_for(client, call_id, lambda c: c["status"] == "connected")
    assert client.post(f"/api/calls/{call_id}/takeover", json={"on": True}, headers=ALICE).json()["on"] is True
    assert client.post(f"/api/calls/{call_id}/takeover", json={"on": False}, headers=ALICE).json()["on"] is False
    call = client.get(f"/api/calls/{call_id}", headers=ALICE).json()
    assert [e["on"] for e in call["events"] if e["type"] == "takeover"] == [True, False]


def test_records_match_the_apps_call_record_shape(client):
    call_id = start(client, task="Ask the plumber when he can come").json()["id"]
    wait_for(client, call_id, ended)
    record = client.get(f"/api/calls/{call_id}/record", headers=ALICE).json()
    for key in ("id", "contactName", "contactNumber", "direction", "mode", "timestampLabel", "duration", "badgeText",
                "badgeVariant", "badgeIcon", "shortSummary", "outcomeTitle", "outcomeSummary", "commitments", "followUpNote", "transcript"):
        assert key in record
    assert record["contactName"] == "Test Clinic" and record["direction"] == "outgoing"
    assert record["transcript"] and {"speakerLabel", "tone", "text"} <= set(record["transcript"][0])
    assert [r["id"] for r in client.get("/api/records", headers=ALICE).json()] == [call_id]


def test_delete_all_data(client):
    client.put("/api/profile", json={"name": "Alice"}, headers=ALICE)
    call_id = start(client, task="Ask the plumber when he can come").json()["id"]
    wait_for(client, call_id, ended)
    assert client.delete("/api/data", headers=ALICE).status_code == 200
    assert client.get("/api/calls", headers=ALICE).json() == []
    assert client.get("/api/profile", headers=ALICE).json()["name"] != "Alice"


def test_usage_counts_minutes(client):
    assert client.get("/api/usage", headers=ALICE).json() == {"minutes_this_month": 0}


def test_forwarded_calls_reach_only_the_account_with_that_number(client):
    client.put("/api/profile", json={"phone": "0300 1112233"}, headers=ALICE)
    client.put("/api/profile", json={"phone": "+92 333 4445566"}, headers=BOB)
    assert client.get("/api/line", headers=ALICE).json()["receives_calls"] is True
    client.post("/twilio/incoming", data={"From": "+923009998877", "ForwardedFrom": "+923001112233", "CallSid": "CA77"})
    alice_calls = client.get("/api/calls", headers=ALICE).json()
    assert len(alice_calls) == 1 and alice_calls[0]["mode"] == "incoming"
    assert client.get("/api/calls", headers=BOB).json() == []


def test_forwarded_call_without_the_forwarding_number_uses_line_owner_phone(client, monkeypatch):
    from app import config

    monkeypatch.setenv("LINE_OWNER_PHONE", "+92 333 4445566")
    config.reset_settings()
    client.put("/api/profile", json={"phone": "03334445566"}, headers=BOB)
    client.post("/twilio/incoming", data={"From": "+923009998877", "CallSid": "CA78"})
    assert len(client.get("/api/calls", headers=BOB).json()) == 1
    assert client.get("/api/calls", headers=ALICE).json() == []


def test_changing_your_number_moves_your_calls(client):
    client.put("/api/profile", json={"phone": "0300 1112233"}, headers=ALICE)
    client.put("/api/profile", json={"phone": "0300 7778899"}, headers=ALICE)
    client.post("/twilio/incoming", data={"From": "+923009998877", "ForwardedFrom": "+923001112233", "CallSid": "CA79"})
    assert client.get("/api/calls", headers=ALICE).json() == []
    client.post("/twilio/incoming", data={"From": "+923009998877", "ForwardedFrom": "+923007778899", "CallSid": "CA80"})
    assert len(client.get("/api/calls", headers=ALICE).json()) == 1


def test_practice_calls_work_without_gemini(client):
    turn = client.post("/api/call/turn", json={"contactName": "Rider", "mode": "ai", "transcript": []}, headers=ALICE).json()
    assert {"speakerLabel", "callerMessageEn", "callerMessageUr", "needsInteraction", "callCompleted"} <= set(turn)
    outcome = client.post("/api/call/outcome", json={"contactName": "Rider", "transcript": []}, headers=ALICE).json()
    assert {"badgeText", "outcomeTitle", "summary", "commitments", "followUpNote"} <= set(outcome)
    assert client.post("/api/call/turn", json={}).status_code == 401


def test_classic_passcode_account_still_works(client):
    assert client.get("/api/profile", headers=HEADERS).status_code == 200


def test_first_signup_number_owns_the_shared_line(client):
    """Without LINE_OWNER_PHONE: the first number entered at sign-up gets calls Twilio can't attribute."""
    client.put("/api/profile", json={"phone": "0300 1112233"}, headers=ALICE)
    client.put("/api/profile", json={"phone": "0333 4445566"}, headers=BOB)  # signs up later
    assert client.get("/api/line", headers=ALICE).json()["owns_shared_line"] is True
    assert client.get("/api/line", headers=BOB).json()["owns_shared_line"] is False
    client.post("/twilio/incoming", data={"From": "+923009998877", "To": "+17869644762", "CallSid": "CA88"})
    assert [c["mode"] for c in client.get("/api/calls", headers=ALICE).json()] == ["incoming"]
    assert client.get("/api/calls", headers=BOB).json() == []
