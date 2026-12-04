"""One shared Gemini client.

On Cloud Run we use Vertex AI (Agent Platform) with the service account, so usage is
billed to the Google Cloud project that holds the hackathon credits.
"""
from __future__ import annotations

import json
import logging
from functools import lru_cache
from typing import Any

from google import genai
from google.genai import types

from ..config import get_settings

log = logging.getLogger("suno.genai")


@lru_cache(maxsize=1)
def get_client() -> genai.Client:
    settings = get_settings()
    if settings.use_vertex:
        return genai.Client(vertexai=True, project=settings.gcp_project, location=settings.gcp_location)
    return genai.Client(vertexai=False, api_key=settings.gemini_api_key)


@lru_cache(maxsize=1)
def get_live_client() -> genai.Client:
    """The voice agent's client. It can differ from the text models' (LIVE_USE_VERTEXAI, LIVE_LOCATION):
    a Live model may be offered through the Gemini API key before it reaches Vertex AI in your region."""
    settings = get_settings()
    if settings.live_use_vertex:
        return genai.Client(vertexai=True, project=settings.gcp_project, location=settings.live_location)
    # vertexai=False must be explicit: without it the SDK reads GOOGLE_GENAI_USE_VERTEXAI (true for the
    # text models) and sends the API key to Vertex AI, which rejects the Live model (WebSocket 1007).
    # api_version v1beta: the SDK defaults to v1, where the Live endpoint doesn't exist (HTTP 404).
    return genai.Client(
        vertexai=False,
        api_key=settings.gemini_api_key,
        http_options=types.HttpOptions(api_version="v1beta"),
    )


async def generate_json(model: str, system: str, prompt: str, schema: dict[str, Any]) -> dict:
    """Text in, JSON out (structured output). Raises on failure so callers can fall back."""
    response = await get_client().aio.models.generate_content(
        model=model,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=system,
            response_mime_type="application/json",
            response_json_schema=schema,
        ),
    )
    text = (response.text or "").strip()
    return json.loads(text)
