"""Catches problems that only show up in the container, not in a dev environment."""
from pathlib import Path
from types import SimpleNamespace

from app.agents import genai_client


def test_requirements_include_form_parsing():
    # Twilio webhooks are form posts; FastAPI can't read them without python-multipart,
    # and a dev machine often has it installed anyway.
    reqs = (Path(__file__).resolve().parents[1] / "requirements.txt").read_text().lower()
    assert "python-multipart" in reqs


def test_live_client_keeps_the_api_key_off_vertex(monkeypatch):
    # The text models run on Vertex AI, so the environment says GOOGLE_GENAI_USE_VERTEXAI=true.
    monkeypatch.setenv("GOOGLE_GENAI_USE_VERTEXAI", "true")
    monkeypatch.setattr(
        genai_client,
        "get_settings",
        lambda: SimpleNamespace(live_use_vertex=False, gemini_api_key="test-key", gcp_project="p", live_location="us-central1"),
    )
    genai_client.get_live_client.cache_clear()
    try:
        client = genai_client.get_live_client()
        assert client._api_client.vertexai is False
        # The Live endpoint only exists on v1beta (the SDK's default, v1, answers 404).
        assert client._api_client._http_options.api_version == "v1beta"
    finally:
        genai_client.get_live_client.cache_clear()
