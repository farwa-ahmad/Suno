"""Urdu stays Urdu: lines the recogniser wrote in Hindi script are shown and saved in Urdu script."""
from app.records import _transcript
from app.script import has_hindi_script, to_urdu_script


def test_hindi_script_becomes_urdu_script():
    assert to_urdu_script("आप कैसे हैं") == "آپ کیسے ہیں"
    assert to_urdu_script("मेरा नाम फ़रवा है") == "میرا نام فروا ہے"
    assert not has_hindi_script(to_urdu_script("मैं कल तीन बजे आऊँगी, ठीक है?"))
    assert to_urdu_script("Hello, जी हाँ") == "Hello, جی ہاں"


def test_english_and_urdu_script_are_left_alone():
    assert to_urdu_script("Thursday at 3:30, fee 2,500") == "Thursday at 3:30, fee 2,500"
    assert to_urdu_script("جی ہاں، کل آ جائیں") == "جی ہاں، کل آ جائیں"


def test_saved_transcript_keeps_each_line_as_spoken():
    events = [
        {"type": "transcript", "role": "caller", "turn_id": "caller-1", "text": "आप कैसे हैं", "final": True},
        {"type": "caption", "role": "caller", "turn_id": "caller-1", "en": "How are you?", "ur": "آپ کیسے ہیں؟", "original": "آپ کیسے ہیں؟", "lang": "ur"},
        {"type": "transcript", "role": "agent", "turn_id": "agent-2", "text": "Sure, Thursday works.", "final": True},
        {"type": "caption", "role": "agent", "turn_id": "agent-2", "en": "Sure, Thursday works.", "ur": "جی، جمعرات ٹھیک ہے۔", "original": "Sure, Thursday works.", "lang": "en"},
        {"type": "transcript", "role": "caller", "turn_id": "caller-3", "text": "मेरा नाम है", "final": True},
    ]
    events[1]["roman"] = "Aap kaise hain?"
    lines = _transcript({}, events, "Clinic")
    assert [line["text"] for line in lines] == ["آپ کیسے ہیں؟", "Sure, Thursday works.", "میرا نام ہے"]  # no English replacing the Urdu
    assert lines[0]["textRoman"] == "Aap kaise hain?"  # the Roman Urdu caption, shown by default
