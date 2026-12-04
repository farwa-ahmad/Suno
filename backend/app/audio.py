"""Audio format conversion between Twilio phone audio and Gemini Live.

Twilio media streams: 8 kHz, 8-bit mu-law, mono, base64 in JSON.
Gemini Live input:    16 kHz, 16-bit little-endian PCM.
Gemini Live output:   24 kHz, 16-bit little-endian PCM.
"""
from __future__ import annotations

import re

# Python <= 3.12 ships `audioop`; on 3.13+ the `audioop-lts` package (in requirements.txt)
# provides the same module under the same name.
import audioop  # type: ignore[import-not-found]

TWILIO_RATE = 8000
GEMINI_IN_RATE = 16000
GEMINI_OUT_RATE = 24000


def rate_from_mime(mime_type: str | None, default: int = GEMINI_OUT_RATE) -> int:
    match = re.search(r"rate=(\d+)", mime_type or "")
    return int(match.group(1)) if match else default


class PhoneToGemini:
    """mu-law 8 kHz -> PCM16 16 kHz, keeping resampler state between chunks."""

    def __init__(self) -> None:
        self._state = None

    def convert(self, mulaw: bytes) -> bytes:
        pcm8 = audioop.ulaw2lin(mulaw, 2)
        pcm16, self._state = audioop.ratecv(pcm8, 2, 1, TWILIO_RATE, GEMINI_IN_RATE, self._state)
        return pcm16


class GeminiToPhone:
    """PCM16 (24 kHz by default) -> mu-law 8 kHz, keeping resampler state between chunks."""

    def __init__(self) -> None:
        self._state = None
        self._leftover = b""

    def reset(self) -> None:
        """Call when the agent is interrupted so stale state doesn't leak into the next reply."""
        self._state = None
        self._leftover = b""

    def convert(self, pcm: bytes, source_rate: int = GEMINI_OUT_RATE) -> bytes:
        data = self._leftover + pcm
        if len(data) % 2:  # keep 16-bit samples whole
            self._leftover, data = data[-1:], data[:-1]
        else:
            self._leftover = b""
        if not data:
            return b""
        pcm8, self._state = audioop.ratecv(data, 2, 1, source_rate, TWILIO_RATE, self._state)
        return audioop.lin2ulaw(pcm8, 2)


def chunk(data: bytes, size: int) -> list[bytes]:
    return [data[i : i + size] for i in range(0, len(data), size)]
