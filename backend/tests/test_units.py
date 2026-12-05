from datetime import datetime
from zoneinfo import ZoneInfo

import pytest
from fastapi import HTTPException

from app.agents import policy
from app.agents.intake import heuristic_parse
from app.audio import GeminiToPhone, PhoneToGemini, rate_from_mime
from app.security import normalize_number


# --- Audio ----------------------------------------------------------------------


def test_phone_to_gemini_doubles_rate_and_width():
    out = PhoneToGemini().convert(b"\xff" * 160)  # 20 ms of mu-law silence at 8 kHz
    assert abs(len(out) - 640) <= 4  # 20 ms of 16-bit PCM at 16 kHz


def test_gemini_to_phone_downsamples_24k():
    out = GeminiToPhone().convert(b"\x00\x00" * 480)  # 20 ms at 24 kHz
    assert abs(len(out) - 160) <= 2


def test_gemini_to_phone_keeps_odd_byte_for_next_chunk():
    conv = GeminiToPhone()
    first = conv.convert(b"\x00" * 481)
    second = conv.convert(b"\x00")
    assert abs(len(first) + len(second) - 80) <= 2


def test_rate_from_mime():
    assert rate_from_mime("audio/pcm;rate=24000") == 24000
    assert rate_from_mime("audio/pcm") == 24000
    assert rate_from_mime(None, 16000) == 16000


# --- Approval gate -----------------------------------------------------------------

REQUEST = {"date": "2026-12-05", "earliest": "17:00", "latest": None, "auto_accept": True}


@pytest.mark.parametrize(
    "proposal, verdict",
    [
        ({"date": "2026-12-05", "time": "16:30"}, "decline"),
        ({"date": "2026-12-05", "time": "17:30"}, "accept"),
        ({"date": "2026-12-06", "time": "17:30"}, "ask_user"),
        ({"date": "2026-12-05", "time": "18:00", "prepayment_required": True}, "ask_user"),
        ({"date": "2026-12-05", "time": "soon"}, "clarify"),
    ],
)
def test_policy_verdicts(proposal, verdict):
    assert policy.decide(REQUEST, proposal)["verdict"] == verdict


def test_policy_asks_when_auto_accept_off():
    assert policy.decide({**REQUEST, "auto_accept": False}, {"date": "2026-12-05", "time": "17:30"})["verdict"] == "ask_user"


def test_policy_upper_bound():
    request = {**REQUEST, "latest": "19:00"}
    assert policy.decide(request, {"date": "2026-12-05", "time": "19:30"})["verdict"] == "decline"


# --- Intake rules (offline fallback) --------------------------------------------------

NOW = datetime(2026, 12, 4, 15, 0, tzinfo=ZoneInfo("Asia/Karachi"))  # a Friday


def test_kal_shaam_5_ke_baad():
    r = heuristic_parse("Kal shaam 5 ke baad appointment chahiye", NOW)
    assert (r["date"], r["earliest"], r["latest"]) == ("2026-12-05", "17:00", None)
    assert r["date_label"] == "Sat 5 Dec"


def test_parson_subah_10_baje():
    r = heuristic_parse("parson subah 10 baje", NOW)
    assert (r["date"], r["earliest"], r["latest"]) == ("2026-12-06", "10:00", "11:00")


def test_weekday_evening_window():
    r = heuristic_parse("Monday evening haircut", NOW)
    assert (r["date"], r["earliest"], r["latest"], r["service"]) == ("2026-12-07", "16:00", "20:00", "haircut")


def test_saarhe_paanch():
    r = heuristic_parse("kal saarhe 5 baje", NOW)
    assert r["earliest"] == "17:30"


# --- Phone numbers -------------------------------------------------------------------


@pytest.mark.parametrize(
    "raw, expected",
    [
        ("0300 1234567", "+923001234567"),
        ("+92 300 1234567", "+923001234567"),
        ("923001234567", "+923001234567"),
        ("042-35761234", "+924235761234"),
        ("0092 300 1234567", "+923001234567"),
    ],
)
def test_normalize_number(raw, expected):
    assert normalize_number(raw) == expected


def test_uan_needs_city_code():
    with pytest.raises(HTTPException):
        normalize_number("111 123 456")


# --- Budget (approval gate) ------------------------------------------------------------

BUDGET = {**REQUEST, "max_price": 3000}


def test_budget_asks_the_fee_before_accepting():
    assert policy.decide(BUDGET, {"date": "2026-12-05", "time": "17:30"})["verdict"] == "ask_price"


def test_budget_explores_cheaper_option_before_asking_user():
    over = {"date": "2026-12-05", "time": "17:30", "price": "3,500"}
    assert policy.decide(BUDGET, over)["verdict"] == "explore"
    asked = policy.decide(BUDGET, {**over, "cheaper_option_checked": True})
    assert asked["verdict"] == "ask_user" and "Rs 3,500" in asked["question"] and "Rs 3,000" in asked["question"]


def test_budget_accepts_within_limit():
    assert policy.decide(BUDGET, {"date": "2026-12-05", "time": "17:30", "price": "2500"})["verdict"] == "accept"


def test_wrong_time_is_declined_even_with_budget():
    assert policy.decide(BUDGET, {"date": "2026-12-05", "time": "16:30", "price": "1000"})["verdict"] == "decline"


@pytest.mark.parametrize("text, rupees", [("3,500", 3500), ("Rs 2500", 2500), ("3.5k", 3500), ("3 hazar", 3000), (None, None), ("free", None)])
def test_parse_amount(text, rupees):
    assert policy.parse_amount(text) == rupees


def test_intake_reads_budget_without_mistaking_it_for_a_time():
    r = heuristic_parse("Kal shaam 5 ke baad, 3000 tak", NOW)
    assert (r["earliest"], r["latest"], r["max_price"]) == ("17:00", None, 3000)
    r = heuristic_parse("budget 2,500, parson subah 10 baje", NOW)
    assert (r["date"], r["earliest"], r["max_price"]) == ("2026-12-06", "10:00", 2500)
    assert heuristic_parse("kal shaam 7 baje tak", NOW)["latest"] == "19:00"


# --- Privacy choices ----------------------------------------------------------------------


def _session(privacy=None, mode="booking", about_me=""):
    import copy

    from app.events import CallSession
    from app.store import DEFAULT_PROFILE

    profile = {**copy.deepcopy(DEFAULT_PROFILE), "about_me": about_me}
    request = {"date": "2026-12-05", "earliest": "17:00", "service": "Dentist", "to": "+923001234567"}
    if privacy is not None:
        request["privacy"] = privacy
    return CallSession(id="t", mode=mode, request=request, profile=profile)


def test_default_greeting_keeps_hearing_private():
    from app.agents import caller

    text = caller.greeting(_session())
    assert "AI assistant" in text and "Ayesha" in text
    assert "sun nahi" not in text
    assert caller.why_line(_session()) == "Ayesha ne yeh call mere zariye karne ka faisla kiya hai."


def test_greeting_mentions_hearing_only_when_allowed():
    from app.agents import caller

    allowed = {"name": True, "hearing": True, "reason": True, "authorized": True, "personal": False}
    assert "Ayesha sun nahi saktin" in caller.greeting(_session(allowed))
    hidden_name = {**allowed, "name": False, "hearing": False}
    text = caller.greeting(_session(hidden_name))
    assert "Ayesha" not in text and "apni client" in text


def test_reason_without_hearing_stays_vague():
    from app.agents import caller

    line = caller.why_line(_session({"name": True, "hearing": False, "reason": True, "authorized": True, "personal": False}))
    assert "phone par baat nahi kar saktin" in line and "sun" not in line


def test_prompt_rules_from_ai_studio_test():
    from app.agents import caller

    prompt = caller.build_system_prompt(_session())
    assert "maloomat (not jankari)" in prompt  # Pakistani Urdu, not Hindi
    assert "main pooch leti hoon" in prompt and "Never use masculine forms" in prompt  # stays feminine
    assert 'outcome "refused"' in prompt and 'outcome "hostile"' in prompt  # refusal policy
    assert "never say or hint that Ayesha is deaf" in prompt
    assert "Main un se confirm kar leti hoon" in prompt  # no agreeing before approval


def test_personal_details_reach_the_model_only_when_allowed():
    from app.agents import caller

    secret = "Age 34, allergic to penicillin"
    assert secret not in caller.build_system_prompt(_session(about_me=secret))
    allowed = {"name": True, "hearing": False, "reason": False, "authorized": True, "personal": True}
    assert secret in caller.build_system_prompt(_session(allowed, about_me=secret))


def test_verifier_flags_hearing_disclosure():
    from app.agents.verifier import privacy_issues

    said = [{"role": "agent", "text": "Ayesha sun nahi saktin."}]
    assert privacy_issues({"hearing": False}, said)
    assert not privacy_issues({"hearing": True}, said)
    assert not privacy_issues({"hearing": False}, [{"role": "agent", "text": "Bahria Town mein gate ke bahar."}])


def test_verifier_accepts_a_slot_the_user_approved():
    from app.agents.verifier import _cross_check

    result = {"booking_confirmed": True, "booking_date": "2026-12-07", "booking_time": "17:00", "issues": []}
    assert _cross_check("booking", REQUEST, result)["verified"] is False  # another day, nobody approved it
    approved = [{"date": "2026-12-07", "time": "17:00"}]
    assert _cross_check("booking", REQUEST, result, approved=approved)["verified"] is True


def test_verifier_spells_out_what_each_privacy_switch_means():
    from app.agents.verifier import disclosure_rules

    allowed, refused = disclosure_rules({"name": True, "hearing": False, "reason": False, "authorized": True, "personal": False})
    assert "the user's name" in allowed and "allowed to act" in allowed
    assert "deaf or hard of hearing" in refused and "reason an assistant is calling" in refused
    assert "reason for" not in refused  # never the reason for the call itself
