import os
import sys
from pathlib import Path

import pytest

# Test settings: no Google/Twilio credentials, fast rehearsal calls, short approval timeouts.
os.environ.update(
    {
        "APP_PASSCODE": "test-pass",
        "RING_SECONDS": "0",  # incoming calls answer at once in tests (ring-first has its own tests)
        "USE_FIRESTORE": "false",
        "GOOGLE_CLOUD_PROJECT": "",
        "SIM_SPEED": "0.01",
        "QUESTION_TIMEOUT_SECONDS": "2",
        "VALIDATE_TWILIO_SIGNATURE": "false",
        "MAX_CALL_SECONDS": "30",
        "AUTH_MODE": "dev",
        "WEB_DIR": "/nonexistent",
        "FIREBASE_API_KEY": "",
    }
)
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import events, store  # noqa: E402
from app.config import reset_settings  # noqa: E402

HEADERS = {"X-App-Passcode": "test-pass"}


@pytest.fixture(autouse=True)
def fresh_state():
    reset_settings()
    store.reset_store()
    events.registry.sessions.clear()
    events.registry.global_subscribers.clear()
    from app import practice

    practice._recent.clear()
    yield


@pytest.fixture
def client():
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as test_client:
        yield test_client
