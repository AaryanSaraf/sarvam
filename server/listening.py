"""Sound in and out: words back while they're being said, and our replies out loud."""

from collections.abc import AsyncIterator

from fastapi import HTTPException, Response, WebSocket, WebSocketDisconnect

from server.sarvam import SarvamProblem
from server.sarvam.dictation import SAMPLE_RATE, dictate
from server.sarvam.speech import speak

LONGEST_TALK = 180 * SAMPLE_RATE * 2  # three minutes of 16-bit sound
BYTES_PER_SECOND = SAMPLE_RATE * 2


async def listen(socket: WebSocket, names: list[str] | None) -> None:
    """Sound in as 16-bit mono at 16 kHz, then "done". Words out as JSON. `names` get spelled our way,
    and are None for someone who has no business here."""
    if names is None:
        await socket.close(4404)
        return
    await socket.accept()
    try:
        async for words in dictate(_sound(socket), names):
            await socket.send_json({"part": words.part, "text": words.text, "final": words.final})
        await socket.send_json({"done": True})
        await socket.close()
    except SarvamProblem as problem:
        await socket.send_json({"problem": str(problem)})
        await socket.close()
    except (WebSocketDisconnect, RuntimeError):
        pass  # they closed the page


async def _sound(socket: WebSocket) -> AsyncIterator[bytes]:
    sent = 0
    while sent < LONGEST_TALK:
        message = await socket.receive()
        chunk = message.get("bytes")
        if message["type"] == "websocket.disconnect" or chunk is None:
            return
        if len(chunk) % 2 or len(chunk) > BYTES_PER_SECOND:
            return
        sent += len(chunk)
        yield chunk


def aloud(reply: str, language: str) -> Response:
    if not reply:
        raise HTTPException(404, "There's nothing to say yet.")
    return Response(speak(reply, language), media_type="audio/mpeg", headers={"Cache-Control": "no-store"})
