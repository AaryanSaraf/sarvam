"""Dictate, live: sound in, words out while they're being said, then a clean version of each part."""

import asyncio
import base64
import logging
from collections.abc import AsyncIterator
from contextlib import AsyncExitStack, suppress
from dataclasses import dataclass

from sarvamai import DictateAudioInput, DictateConfigUpdate, DictateEnd

from server.sarvam import SarvamProblem, async_client, explained, spending, stop_when_used_up

log = logging.getLogger("paisay")

SAMPLE_RATE = 16000
BYTES_PER_SECOND = SAMPLE_RATE * 2
LONGEST_WORD = 64


@dataclass
class Words:
    part: int
    """Counts up each time they pause."""
    text: str
    final: bool
    """The clean version, which replaces everything shown for this part so far."""


async def dictate(sound: AsyncIterator[bytes], names: list[str]) -> AsyncIterator[Words]:
    """`sound` is 16-bit mono at 16 kHz, at most a second at a time. `names` get spelled our way."""
    # One word that's too long, or there twice, and all the settings are refused
    words = {name.casefold(): name for name in names if len(name) <= LONGEST_WORD}
    heard: dict[int, str] = {}
    settings = DictateConfigUpdate(
        style={"preset": "clean", "rules": "Write every number as digits. Keep every name, item and amount."},
        vocabulary=[{"word": word} for word in words.values()],
    )
    await asyncio.to_thread(stop_when_used_up)
    heard_bytes = 0
    with explained():
        async with AsyncExitStack() as stack:
            live = await _connect(stack)
            await live.recv()
            await live.update_config(settings)

            async def send() -> None:
                nonlocal heard_bytes
                async for chunk in sound:
                    heard_bytes += len(chunk)
                    await live.send_audio(DictateAudioInput(audio=base64.b64encode(chunk).decode()))
                await live.end(DictateEnd())

            sending = asyncio.create_task(send())
            try:
                async for message in live:
                    event = getattr(message, "event", "")
                    if event == "transcript.partial":
                        heard[message.utterance_idx] = message.text
                        yield Words(message.utterance_idx, message.text, final=False)
                    elif event == "dictation.final":
                        text = message.text
                        if not text and message.degraded:  # it failed, so keep what was on screen
                            text = heard.get(message.utterance_idx, "")
                        yield Words(message.utterance_idx, text, final=True)
                    elif event == "error":
                        log.warning("Dictate said %s", message.code)
                        if message.is_fatal:
                            raise SarvamProblem("Listening stopped. Try again, or type it.")
                    elif event == "session.end":
                        break
            finally:
                sending.cancel()
                with suppress(asyncio.CancelledError):
                    await sending
                seconds = heard_bytes / BYTES_PER_SECOND
                await asyncio.to_thread(spending.add, seconds * spending.DICTATE_SECOND)


async def _connect(stack: AsyncExitStack):
    """Tries for a few seconds. What's said meanwhile waits in `sound`."""
    for wait in (0.5, 1, 2, None):
        try:
            return await stack.enter_async_context(
                async_client().dictate_streaming.connect(
                    language_code="auto", mode="codemix", stream_type="fast", sample_rate=str(SAMPLE_RATE)
                )
            )
        except OSError:
            if wait is None:
                raise
            await asyncio.sleep(wait)
