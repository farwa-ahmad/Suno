"""Hindi (Devanagari) script to Urdu script.

Spoken Urdu and Hindi sound alike, so the speech recogniser often writes Urdu in Hindi
letters. A Pakistani reader needs Urdu script, so every transcript line goes through this
letter-by-letter conversion first; the captions agent then writes the polished Urdu line.
"""
from __future__ import annotations

import re
import unicodedata

_CONSONANTS = {
    "क": "ک", "ख": "کھ", "ग": "گ", "घ": "گھ", "ङ": "ن", "च": "چ", "छ": "چھ", "ज": "ج", "झ": "جھ",
    "ञ": "ن", "ट": "ٹ", "ठ": "ٹھ", "ड": "ڈ", "ढ": "ڈھ", "ण": "ن", "त": "ت", "थ": "تھ", "द": "د",
    "ध": "دھ", "न": "ن", "प": "پ", "फ": "پھ", "ब": "ب", "भ": "بھ", "म": "م", "य": "ی", "र": "ر",
    "ल": "ل", "व": "و", "श": "ش", "ष": "ش", "स": "س", "ह": "ہ",
}
_WITH_NUKTA = {"क": "ق", "ख": "خ", "ग": "غ", "ज": "ز", "ड": "ڑ", "ढ": "ڑھ", "फ": "ف", "य": "ی"}
_VOWEL_SIGNS = {"ा": "ا", "ि": "", "ी": "ی", "ु": "", "ू": "و", "ृ": "ر", "ॅ": "ی", "ॉ": "ا", "ो": "و", "ौ": "و"}
_VOWELS = {"अ": "ا", "आ": "آ", "इ": "ا", "ई": "ای", "उ": "ا", "ऊ": "او", "ऋ": "ر", "ऑ": "آ", "ओ": "او", "औ": "او"}
_OTHER = {"ँ": "ں", "ः": "ہ", "्": "", "़": "", "।": "۔", "॥": "۔"}
_HINDI = re.compile(r"[ऀ-ॿ]")


def has_hindi_script(text: str) -> bool:
    return bool(_HINDI.search(text or ""))


def to_urdu_script(text: str) -> str:
    """Rewrites any Hindi-script letters in Urdu script; everything else is left as it is."""
    if not has_hindi_script(text):
        return text
    s = unicodedata.normalize("NFD", text)
    out: list[str] = []
    i = 0
    while i < len(s):
        ch = s[i]
        word_end = i + 1 >= len(s) or not _HINDI.match(s[i + 1])
        if ch in _CONSONANTS:
            if i + 1 < len(s) and s[i + 1] == "़":
                out.append(_WITH_NUKTA.get(ch, _CONSONANTS[ch]))
                i += 2
                continue
            out.append(_CONSONANTS[ch])
        elif ch in ("े", "ै"):
            out.append("ے" if word_end else "ی")
        elif ch in ("ए", "ऐ"):
            out.append("اے" if word_end else "ای")
        elif ch == "ं":
            out.append("ں" if word_end else "ن")
        elif ch in _VOWEL_SIGNS:
            out.append(_VOWEL_SIGNS[ch])
        elif ch in _VOWELS:
            out.append(_VOWELS[ch])
        elif ch in _OTHER:
            out.append(_OTHER[ch])
        elif "०" <= ch <= "९":
            out.append(str(ord(ch) - 0x966))
        elif not _HINDI.match(ch):
            out.append(ch)
        i += 1
    return "".join(out)
