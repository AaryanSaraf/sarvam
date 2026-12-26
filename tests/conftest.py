import os

import psycopg
import pytest

# Tests get their own database next to the real one, and never touch the real one.
TEST_URL = os.environ.get("TEST_DATABASE_URL", "postgresql://paisay:paisay@localhost:5433/paisay_test")
server_url, test_db = TEST_URL.rsplit("/", 1)
assert test_db.endswith("_test"), "TEST_DATABASE_URL must name a database ending in _test"
os.environ["DATABASE_URL"] = TEST_URL

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from server.db import engine  # noqa: E402
from server.main import app  # noqa: E402
from server.models import Base  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def database():
    with psycopg.connect(f"{server_url}/postgres", autocommit=True, connect_timeout=5) as admin:
        if not admin.execute("select 1 from pg_database where datname = %s", [test_db]).fetchone():
            admin.execute(psycopg.sql.SQL("create database {}").format(psycopg.sql.Identifier(test_db)))
    command.upgrade(Config("alembic.ini"), "head")


@pytest.fixture(autouse=True)
def empty_tables(database):
    names = ", ".join(t.name for t in Base.metadata.sorted_tables)
    with engine.begin() as db:
        db.execute(text(f"truncate {names} cascade"))


@pytest.fixture
def client():
    return TestClient(app)
