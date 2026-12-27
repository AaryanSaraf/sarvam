"""Settings, read from the environment (or .env when running locally)."""

import os

from dotenv import load_dotenv

load_dotenv()

LOCAL_DATABASE = "postgresql://paisay:paisay@localhost:5433/paisay"


def database_url() -> str:
    """Hosts hand out postgres:// or postgresql:// links; SQLAlchemy needs the driver named."""
    url = os.environ.get("DATABASE_URL") or LOCAL_DATABASE
    scheme, rest = url.split("://", 1)
    return f"postgresql+psycopg://{rest}" if scheme in ("postgres", "postgresql") else url


def daily_limit() -> int:
    """Rupees of Sarvam credit that can be used in a day, across everyone."""
    return int(os.environ.get("DAILY_LIMIT_RUPEES") or 300)


def sarvam_key() -> str:
    return os.environ.get("SARVAM_API_KEY", "").strip()
