"""Sarvam-105B: text in, text or JSON out."""

import json
import logging

from server.sarvam import PATIENT, SarvamProblem, client, explained, spending

log = logging.getLogger("paisay.sarvam")

# The Starter plan refuses more than 4,096, and thinking counts towards it.
MOST_TOKENS = 4000


def ask(messages: list[dict], *, max_tokens: int, temperature: float = 0, model: str = "sarvam-105b") -> str:
    """One reply, without thinking.

    reasoning_effort has to be the string "none". On this endpoint None leaves thinking
    on, and it then uses up every token before writing any of the reply.
    """
    with explained():
        reply = client().chat.completions_v2(
            model=model,
            messages=messages,
            temperature=temperature,
            reasoning_effort="none",
            max_tokens=min(max_tokens, MOST_TOKENS),
            request_options=PATIENT,
        )
    if used := reply.usage:
        spending.add(
            used.prompt_tokens * spending.CHAT_TOKEN_IN + used.completion_tokens * spending.CHAT_TOKEN_OUT
        )
    choice = reply.choices[0]
    if choice.finish_reason == "length":
        log.warning("Sarvam-105B ran out of tokens after %s", used and used.completion_tokens)
        return ""
    return choice.message.content or ""


def ask_json(messages: list[dict], *, max_tokens: int) -> dict:
    """One JSON object. Asks a second time if the first reply can't be read."""
    for temperature in (0, 0.3):
        reply = ask(messages, max_tokens=max_tokens, temperature=temperature)
        try:
            # Drops a ``` fence or a stray sentence around the object
            value = json.loads(reply[reply.index("{") : reply.rindex("}") + 1])
        except ValueError:
            continue
        if isinstance(value, dict):
            return value
    raise SarvamProblem("Sarvam didn't make sense of that. Try saying it another way.")
