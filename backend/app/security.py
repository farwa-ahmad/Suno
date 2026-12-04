"""Guard rails: this service can place real phone calls, so it must not be an open dialer."""
from __future__ import annotations

import re
import secrets
import time
from collections import deque

from fastapi import HTTPException, Request
from twilio.request_validator import RequestValidator

from .config import get_settings

_recent_calls: deque[float] = deque()


def check_passcode(request: Request) -> None:
    expected = get_settings().app_passcode
    if not expected:
        return
    supplied = request.headers.get("x-app-passcode") or request.query_params.get("key") or ""
    if not secrets.compare_digest(supplied, expected):
        raise HTTPException(status_code=401, detail="passcode required")


def normalize_number(raw: str) -> str:
    """Accepts '0300 1234567', '+92 300 1234567', '923001234567' -> '+923001234567'."""
    digits = re.sub(r"[^\d+]", "", raw or "")
    if digits.startswith("00"):
        digits = "+" + digits[2:]
    if digits.startswith("111") and len(digits) == 9:
        raise HTTPException(status_code=400, detail="For 111 (UAN) numbers, add the city code first, e.g. 042 111 123 456.")
    if digits.startswith("0"):  # Pakistani local format: 0300..., 042..., 021...
        digits = "+92" + digits[1:]
    if digits.startswith("92") and not digits.startswith("+"):
        digits = "+" + digits
    if not digits.startswith("+"):
        digits = "+" + digits
    if not re.fullmatch(r"\+\d{8,15}", digits):
        raise HTTPException(status_code=400, detail="That doesn't look like a phone number.")
    return digits


def check_destination(number: str) -> None:
    settings = get_settings()
    if settings.allowed_destinations:
        if number not in settings.allowed_destinations:
            raise HTTPException(status_code=403, detail="This number isn't on the allowed list (ALLOWED_DESTINATIONS).")
        return
    if settings.allowed_prefixes and not number.startswith(settings.allowed_prefixes):
        raise HTTPException(status_code=403, detail="Calls are limited to numbers starting with " + ", ".join(settings.allowed_prefixes))


def check_rate_limit() -> None:
    limit = get_settings().max_calls_per_hour
    now = time.monotonic()
    while _recent_calls and now - _recent_calls[0] > 3600:
        _recent_calls.popleft()
    if len(_recent_calls) >= limit:
        raise HTTPException(status_code=429, detail="Too many calls this hour.")
    _recent_calls.append(now)


def public_base_url(request: Request) -> str:
    """The https URL Twilio and browsers use to reach us (Cloud Run sits behind a proxy)."""
    configured = get_settings().public_base_url
    if configured:
        return configured
    proto = request.headers.get("x-forwarded-proto", request.url.scheme).split(",")[0].strip()
    host = request.headers.get("x-forwarded-host") or request.headers.get("host") or request.url.netloc
    return f"{proto}://{host}"


async def validate_twilio(request: Request) -> dict:
    """Returns the form fields after checking X-Twilio-Signature."""
    form = dict(await request.form())
    settings = get_settings()
    if not settings.validate_twilio_signature:
        return form
    if not settings.twilio_auth_token:
        raise HTTPException(status_code=403, detail="Twilio auth token not configured")
    url = public_base_url(request) + request.url.path
    if request.url.query:
        url += "?" + request.url.query
    signature = request.headers.get("x-twilio-signature", "")
    if not RequestValidator(settings.twilio_auth_token).validate(url, form, signature):
        raise HTTPException(status_code=403, detail="Bad Twilio signature")
    return form
