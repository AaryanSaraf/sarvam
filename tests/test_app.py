import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from server import main
from server.db import engine
from server.guests import COOKIE
from server.models import Base, User


def test_health_reports_the_database(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["database"] is True


def test_a_guest_keeps_their_ledger(client):
    first = client.get("/api/me").json()
    assert client.get("/api/me").json() == first


def test_two_guests_get_different_ledgers(client):
    assert client.get("/api/me").json()["id"] != TestClient(main.app).get("/api/me").json()["id"]


def test_a_made_up_cookie_opens_nothing(client):
    mine = client.get("/api/me").json()["id"]
    stranger = TestClient(main.app, cookies={COOKIE: "guess"})
    assert stranger.get("/api/me").json()["id"] != mine


def test_the_cookie_itself_is_not_stored(client):
    client.get("/api/me")
    with Session(engine) as db:
        assert db.scalar(select(User)).token_hash != client.cookies[COOKIE]


@pytest.mark.parametrize("scheme,secure", [("http", False), ("https", True)])
def test_the_cookie_is_locked_down(scheme, secure):
    header = TestClient(main.app, base_url=f"{scheme}://testserver").get("/api/me").headers["set-cookie"]
    assert "HttpOnly" in header and "SameSite=lax" in header
    assert ("Secure" in header) is secure


def test_migrations_match_the_models(database):
    with engine.connect() as connection:
        assert compare_metadata(MigrationContext.configure(connection), Base.metadata) == []


@pytest.fixture
def built_web(tmp_path, monkeypatch):
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("the app")
    (dist / "assets" / "a-123.js").write_text("code")
    (tmp_path / "secret.txt").write_text("secret")
    monkeypatch.setattr(main, "WEB", dist)


def test_the_server_serves_the_web_app(client, built_web):
    assert client.get("/").text == "the app"
    assert client.get("/groups/abc").text == "the app"
    assert "immutable" in client.get("/assets/a-123.js").headers["cache-control"]


def test_missing_files_and_api_paths_are_404(client, built_web):
    assert client.get("/assets/old-999.js").status_code == 404
    assert client.get("/api/nope").status_code == 404


def test_files_outside_the_web_folder_stay_private(client, built_web):
    assert "secret" not in client.get("/%2e%2e/secret.txt").text
