import pytest

from server.config import sarvam_key


@pytest.fixture(scope="session", autouse=True)
def needs_a_key():
    # Failing, not skipping: a skipped live test looks like a passing one
    assert sarvam_key(), "These tests call the real Sarvam. Put SARVAM_API_KEY in .env."
