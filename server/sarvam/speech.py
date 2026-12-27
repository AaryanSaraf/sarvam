"""Bulbul: says a line out loud."""

import base64
from functools import lru_cache

from server.sarvam import PATIENT, client, explained, spending

# Voices by language. Malayalam and Odia have none of their own, but any voice can speak them.
VOICES = {
    "hi-IN": "simran_enhi_customer",
    "en-IN": "simran_en_customer",
    "bn-IN": "roopa_bn_conversational",
    "ta-IN": "gokul_ta_narration",
    "te-IN": "kavitha_te_conversation",
    "kn-IN": "chaitra_kn_conversation",
    "ml-IN": "simran_enhi_customer",
    "mr-IN": "ishita_mr_conversational",
    "gu-IN": "bhavik_gu_conversation",
    "pa-IN": "anand_pa_conversation",
    "od-IN": "simran_enhi_customer",
}


@lru_cache(maxsize=50)
def speak(text: str, language: str) -> bytes:
    """MP3 of the line."""
    text = text[:1000]
    with explained():
        reply = client().text_to_speech.convert(
            text=text,
            language_code=language,
            model="bulbul:v4-flash",
            speaker=VOICES[language],
            enable_preprocessing=True,
            output_audio_codec="mp3",
            request_options=PATIENT,
        )
    spending.add(len(text) * spending.SPOKEN_LETTER)
    return base64.b64decode(reply.audios[0])
