"""Every call to Sarvam goes through this package, one module per product."""

import logging
from collections.abc import Iterator
from contextlib import contextmanager
from functools import lru_cache

import httpx
import websockets
from sarvamai import AsyncSarvamAI, SarvamAI
from sarvamai.core.api_error import ApiError

from server.config import sarvam_key
from server.sarvam import spending

log = logging.getLogger("paisay.sarvam")


class SarvamProblem(Exception):
    """A Sarvam call didn't work. The message is written for the person using the app."""


USED_UP = (
    "PaiSay has used up today's voice and scanning. They're back tomorrow. "
    "Until then, you can type a bill in and split it by hand."
)


def client() -> SarvamAI:
    stop_when_used_up()
    return _client(_key())


def async_client() -> AsyncSarvamAI:
    """Whoever calls it asks `stop_when_used_up` first, because that waits for the database."""
    return AsyncSarvamAI(api_subscription_key=_key())


def stop_when_used_up() -> None:
    if spending.is_used_up():
        log.warning("Today's Sarvam credit is used up")
        raise SarvamProblem(USED_UP)


def _key() -> str:
    key = sarvam_key()
    if not key:
        raise SarvamProblem("Voice and scanning need a Sarvam key. Add SARVAM_API_KEY to .env and restart.")
    return key


@lru_cache(maxsize=1)
def _client(key: str) -> SarvamAI:
    # Tries again for about 4 seconds when it can't connect. The SDK gives up at once, and only
    # tries again after an answer. A request that never connected is safe to send again.
    http = httpx.Client(timeout=30, follow_redirects=True, transport=httpx.HTTPTransport(retries=4))
    return SarvamAI(api_subscription_key=key, httpx_client=http)


# For answers like "too many requests". The SDK waits longer before each try, or as long as Sarvam says to
PATIENT = {"max_retries": 4}


@contextmanager
def explained() -> Iterator[None]:
    """Turns whatever the SDK raises into a SarvamProblem."""
    try:
        yield
    except ApiError as error:
        # The body can repeat what someone said, so only the status is logged
        log.warning("Sarvam answered %s", error.status_code)
        raise SarvamProblem(_message(error.status_code)) from error
    except (httpx.HTTPError, websockets.WebSocketException, OSError) as error:
        log.warning("Sarvam couldn't be reached: %s", type(error).__name__)
        raise SarvamProblem("Sarvam couldn't be reached. Check the connection and try again.") from error


def _message(status: int | None) -> str:
    if status in (401, 403):
        return "Sarvam didn't accept the API key. Check SARVAM_API_KEY in .env."
    if status == 402:
        return "The Sarvam account is out of credit."
    if status in (429, 503):
        return "Sarvam is busy. Try again in a few seconds."
    return "Sarvam couldn't handle that. Try again."
