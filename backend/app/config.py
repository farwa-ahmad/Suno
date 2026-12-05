"""Settings, read once from environment variables (see .env.example)."""
from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache


def _bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None or value.strip() == "":
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, "").strip() or default)
    except ValueError:
        return default


def _float(name: str, default: float) -> float:
    try:
        return float(os.getenv(name, "").strip() or default)
    except ValueError:
        return default


def _list(name: str, default: str = "") -> tuple[str, ...]:
    raw = os.getenv(name, default)
    return tuple(item.strip() for item in raw.split(",") if item.strip())


@dataclass(frozen=True)
class Settings:
    # App
    public_base_url: str
    app_passcode: str
    simulate_calls: bool
    sim_speed: float
    timezone: str

    # Gemini
    gcp_project: str
    gcp_location: str
    use_vertex: bool
    gemini_api_key: str
    live_model: str
    live_use_vertex: bool  # the voice agent's backend (defaults to GOOGLE_GENAI_USE_VERTEXAI)
    live_location: str
    text_model: str
    verifier_model: str
    live_voice: str
    live_language_code: str
    agent_gender: str

    # Twilio
    twilio_account_sid: str
    twilio_auth_token: str
    twilio_from_number: str
    twilio_caller_id: str  # optional: a verified number of your own to show as caller ID
    validate_twilio_signature: bool

    # Safety limits
    allowed_destinations: tuple[str, ...]
    allowed_prefixes: tuple[str, ...]
    max_calls_per_hour: int
    max_call_seconds: int
    question_timeout_seconds: int

    # Storage
    use_firestore: bool
    firestore_database: str

    # Sign-in: "firebase" (verify Firebase ID tokens) or "dev" (local runs and tests)
    auth_mode: str
    firebase_api_key: str
    firebase_auth_domain: str
    firebase_app_id: str
    line_owner_uid: str  # optional fallback: which account forwarded calls go to (uid)
    line_owner_phone: str  # optional fallback: forwarded calls go to the account that signed up with this number
    practice_per_minute: int  # practice-call requests per user per minute
    ring_seconds: float  # incoming calls ring this long for the user to choose (Twilio allows 15 s per webhook)
    unanswered_calls: str  # if the user doesn't choose: "message" (take a message), "missed" (busy) or "ai"
    vapid_public_key: str  # Web Push: the app's public key, given to browsers when they subscribe
    vapid_private_key: str  # Web Push: signs push messages (secret)
    vapid_subject: str  # Web Push: who runs the app (an https URL or a mailto: address)

    # Where the built React app lives (served at /)
    web_dir: str

    @property
    def twilio_ready(self) -> bool:
        return bool(self.twilio_account_sid and self.twilio_auth_token and self.twilio_from_number)

    @property
    def push_ready(self) -> bool:
        return bool(self.vapid_public_key and self.vapid_private_key)

    @property
    def gemini_ready(self) -> bool:
        if self.use_vertex:
            return bool(self.gcp_project)
        return bool(self.gemini_api_key)


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    project = os.getenv("GOOGLE_CLOUD_PROJECT", "").strip()
    text_model = os.getenv("TEXT_MODEL", "gemini-3.8-flash").strip()
    firebase_key = os.getenv("FIREBASE_API_KEY", "").strip()
    return Settings(
        public_base_url=os.getenv("PUBLIC_BASE_URL", "").strip().rstrip("/"),
        app_passcode=os.getenv("APP_PASSCODE", "").strip(),
        simulate_calls=_bool("SIMULATE_CALLS", False),
        sim_speed=_float("SIM_SPEED", 1.0),
        timezone=os.getenv("TIMEZONE", "Asia/Karachi").strip(),
        gcp_project=project,
        gcp_location=os.getenv("GOOGLE_CLOUD_LOCATION", "us-central1").strip(),
        use_vertex=_bool("GOOGLE_GENAI_USE_VERTEXAI", True),
        gemini_api_key=os.getenv("GEMINI_API_KEY", "").strip(),
        live_model=os.getenv("LIVE_MODEL", "gemini-3.8-live").strip(),
        live_use_vertex=_bool("LIVE_USE_VERTEXAI", _bool("GOOGLE_GENAI_USE_VERTEXAI", True)),
        live_location=os.getenv("LIVE_LOCATION", "").strip() or os.getenv("GOOGLE_CLOUD_LOCATION", "us-central1").strip(),
        text_model=text_model,
        verifier_model=os.getenv("VERIFIER_MODEL", "").strip() or text_model,
        live_voice=os.getenv("LIVE_VOICE", "Kore").strip(),
        live_language_code=os.getenv("LIVE_LANGUAGE_CODE", "").strip(),
        agent_gender=os.getenv("AGENT_GENDER", "female").strip().lower(),
        twilio_account_sid=os.getenv("TWILIO_ACCOUNT_SID", "").strip(),
        twilio_auth_token=os.getenv("TWILIO_AUTH_TOKEN", "").strip(),
        twilio_from_number=os.getenv("TWILIO_FROM_NUMBER", "").strip(),
        twilio_caller_id=os.getenv("TWILIO_CALLER_ID", "").strip(),
        validate_twilio_signature=_bool("VALIDATE_TWILIO_SIGNATURE", True),
        allowed_destinations=_list("ALLOWED_DESTINATIONS"),
        allowed_prefixes=_list("ALLOWED_PREFIXES", "+92"),
        max_calls_per_hour=_int("MAX_CALLS_PER_HOUR", 30),
        max_call_seconds=_int("MAX_CALL_SECONDS", 480),
        question_timeout_seconds=_int("QUESTION_TIMEOUT_SECONDS", 30),
        use_firestore=_bool("USE_FIRESTORE", bool(project)),
        firestore_database=os.getenv("FIRESTORE_DATABASE", "(default)").strip(),
        auth_mode=(os.getenv("AUTH_MODE", "").strip().lower() or ("firebase" if firebase_key else "dev")),
        firebase_api_key=firebase_key,
        firebase_auth_domain=os.getenv("FIREBASE_AUTH_DOMAIN", "").strip() or (f"{project}.firebaseapp.com" if project else ""),
        firebase_app_id=os.getenv("FIREBASE_APP_ID", "").strip(),
        line_owner_uid=os.getenv("LINE_OWNER_UID", "").strip(),
        line_owner_phone=os.getenv("LINE_OWNER_PHONE", "").strip(),
        practice_per_minute=_int("PRACTICE_PER_MINUTE", 30),
        ring_seconds=max(0.0, min(13.0, float(os.getenv("RING_SECONDS", "13") or 13))),  # 2 s spare under Twilio's 15 s
        unanswered_calls=(os.getenv("UNANSWERED_CALLS", "message").strip().lower() or "message"),
        vapid_public_key=os.getenv("VAPID_PUBLIC_KEY", "").strip(),
        vapid_private_key=os.getenv("VAPID_PRIVATE_KEY", "").strip(),
        vapid_subject=os.getenv("VAPID_SUBJECT", "").strip() or os.getenv("PUBLIC_BASE_URL", "").strip() or "https://suno.app",
        web_dir=os.getenv("WEB_DIR", "").strip(),
    )


def reset_settings() -> None:
    """Used by tests after changing environment variables."""
    get_settings.cache_clear()
