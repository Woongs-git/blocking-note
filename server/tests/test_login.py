from datetime import timedelta

from sqlalchemy import select, update

from app import login
from app.db import now_utc, sessions
from conftest import sign_in


def test_me_needs_login(client):
    assert client.get("/api/me").status_code == 401


def test_test_login_and_logout(client):
    assert client.post("/api/test-login", json={"name": "가"}).status_code == 200
    assert client.get("/api/me").json()["name"] == "가"
    client.post("/api/logout")
    assert client.get("/api/me").status_code == 401


def test_old_cookie_is_dead_after_logout(client):
    sign_in(client, "가")
    token = client.cookies["blocking_note_session"]
    client.post("/api/logout")
    client.cookies.set("blocking_note_session", token)
    assert client.get("/api/me").status_code == 401


def test_same_person_gets_same_id(client):
    first = sign_in(client, "가")["id"]
    assert sign_in(client, "나")["id"] != first
    assert sign_in(client, "가")["id"] == first


def test_test_login_is_off_by_default(plain_client):
    assert plain_client.post("/api/test-login", json={"name": "가"}).status_code == 404


def test_token_is_not_stored(client, conn):
    sign_in(client, "가")
    row = conn.execute(select(sessions)).one()
    assert row.token_hash != client.cookies["blocking_note_session"]


def test_session_ends_after_30_days(client, conn):
    sign_in(client, "가")

    # 쓰는 동안에는 기한이 다시 30일로 늘어난다
    conn.execute(update(sessions).values(expires_at=now_utc() + timedelta(days=20)))
    conn.commit()
    assert "max-age=2592000" in client.get("/api/me").headers["set-cookie"].lower()
    assert conn.execute(select(sessions.c.expires_at)).scalar_one() > now_utc() + timedelta(days=29)
    conn.commit()

    conn.execute(update(sessions).values(expires_at=now_utc() - timedelta(seconds=1)))
    conn.commit()
    assert client.get("/api/me").status_code == 401


def test_working_on_shows_keeps_login_alive(client, conn):
    """새로고침 없이 공연만 고쳐도 기한이 늘어난다."""
    sign_in(client, "가")
    conn.execute(update(sessions).values(expires_at=now_utc() + timedelta(days=20)))
    conn.commit()
    saved = client.put("/api/shows/s", json={"show": {"id": "s"}, "base": 0})
    assert "max-age=2592000" in saved.headers["set-cookie"].lower()
    assert conn.execute(select(sessions.c.expires_at)).scalar_one() > now_utc() + timedelta(days=29)
    assert "set-cookie" not in client.get("/api/shows").headers  # 하루에 한 번만 늘린다


def test_google_login_uses_sub(client, monkeypatch):
    monkeypatch.setattr(login, "verify_google", lambda c, i: {"sub": "g-1", "name": "가", "email": "a@example.com"})
    assert client.post("/api/login", json={"credential": "x"}).json()["name"] == "가"
    assert client.get("/api/me").json()["name"] == "가"


def test_bad_google_credential_is_401(client):
    assert client.post("/api/login", json={"credential": "엉터리"}).status_code == 401
    assert client.get("/api/me").status_code == 401


def test_renamed_google_user_keeps_id(client, monkeypatch):
    def sign_in_as(name):
        monkeypatch.setattr(login, "verify_google", lambda c, i: {"sub": "g-1", "name": name})
        return client.post("/api/login", json={"credential": "x"}).json()["id"]

    first = sign_in_as("옛 이름")
    assert sign_in_as("새 이름") == first
    assert client.get("/api/me").json() == {"id": first, "name": "새 이름"}


def test_cookie_is_closed_to_scripts(client):
    header = client.post("/api/test-login", json={"name": "가"}).headers["set-cookie"].lower()
    assert "httponly" in header and "samesite=lax" in header
