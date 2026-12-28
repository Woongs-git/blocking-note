import hashlib
import secrets
from datetime import datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from google.auth.exceptions import GoogleAuthError, TransportError
from google.auth.transport.requests import Request as GoogleRequest
from google.oauth2 import id_token
from pydantic import BaseModel, Field
from sqlalchemy import Connection, Row, delete, insert, select, update
from sqlalchemy.dialects.mysql import insert as mysql_insert

from app.db import now_utc, sessions, users

COOKIE = "blocking_note_session"
SESSION_LIFE = timedelta(days=90)
RENEW_BELOW = timedelta(days=89)

router = APIRouter(prefix="/api")
test_router = APIRouter(prefix="/api")  # 시험용 로그인을 켰을 때만 앱에 붙인다


class User(BaseModel):
    id: int
    name: str


class Config(BaseModel):
    googleClientId: str
    testLogin: bool


class GoogleLogin(BaseModel):
    credential: str


class TestLogin(BaseModel):
    name: str = Field(min_length=1, max_length=50)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def find_or_create_user(conn: Connection, provider: str, provider_id: str, name: str) -> int:
    # 한 문장이라서 같은 사람이 동시에 두 번 처음 로그인해도 한 명만 생긴다
    row = mysql_insert(users).values(provider=provider, provider_id=provider_id, name=name, created_at=now_utc())
    conn.execute(row.on_duplicate_key_update(name=name))
    return conn.execute(
        select(users.c.id).where(users.c.provider == provider, users.c.provider_id == provider_id)
    ).scalar_one()


def start_session(conn: Connection, user_id: int, now: datetime) -> str:
    token = secrets.token_urlsafe(32)
    conn.execute(insert(sessions).values(token_hash=hash_token(token), user_id=user_id, expires_at=now + SESSION_LIFE))
    return token


def set_session_cookie(request: Request, response: Response, token: str) -> None:
    response.set_cookie(
        COOKIE,
        token,
        max_age=int(SESSION_LIFE.total_seconds()),
        httponly=True,
        samesite="lax",
        secure=request.app.state.settings.secure_cookie,
    )


def current_session(request: Request) -> Row:
    token = request.cookies.get(COOKIE, "")
    with request.app.state.engine.connect() as conn:
        row = conn.execute(
            select(sessions).where(sessions.c.token_hash == hash_token(token), sessions.c.expires_at > now_utc())
        ).one_or_none()
    if row is None:
        raise HTTPException(401)
    return row


def current_user(session: Annotated[Row, Depends(current_session)]) -> int:
    return session.user_id


@router.get("/me")
def me(request: Request, response: Response, session: Annotated[Row, Depends(current_session)]) -> User:
    now = now_utc()
    with request.app.state.engine.begin() as conn:
        name = conn.execute(select(users.c.name).where(users.c.id == session.user_id)).scalar_one()
        # 하루에 한 번만 늘린다. 계속 쓰는 사람은 로그인이 풀리지 않는다
        if session.expires_at < now + RENEW_BELOW:
            conn.execute(
                update(sessions).where(sessions.c.token_hash == session.token_hash).values(expires_at=now + SESSION_LIFE)
            )
            set_session_cookie(request, response, request.cookies[COOKIE])
    return User(id=session.user_id, name=name)


@router.post("/logout")
def logout(request: Request, response: Response) -> None:
    with request.app.state.engine.begin() as conn:
        conn.execute(delete(sessions).where(sessions.c.token_hash == hash_token(request.cookies.get(COOKIE, ""))))
    response.delete_cookie(COOKIE)


def verify_google(credential: str, client_id: str) -> dict:
    # 서명, 받는 앱(client_id), 기한을 모두 확인해 준다. 맥의 시계가 조금 느려도 되게 10초를 봐준다
    return id_token.verify_oauth2_token(credential, GoogleRequest(), client_id, clock_skew_in_seconds=10)


@router.get("/config")
def config(request: Request) -> Config:
    settings = request.app.state.settings
    return Config(googleClientId=settings.google_client_id, testLogin=settings.test_login)


@router.post("/login")
def google_login(request: Request, response: Response, body: GoogleLogin) -> User:
    try:
        person = verify_google(body.credential, request.app.state.settings.google_client_id)
    except TransportError:
        raise HTTPException(503)  # 구글에 닿지 못했을 뿐, 증명서가 틀린 것은 아니다
    except (ValueError, GoogleAuthError):
        raise HTTPException(401)
    name = person.get("name", "이름 없음")[:255]
    with request.app.state.engine.begin() as conn:
        user_id = find_or_create_user(conn, "google", person["sub"], name)
        token = start_session(conn, user_id, now_utc())
    set_session_cookie(request, response, token)
    return User(id=user_id, name=name)


@test_router.post("/test-login")
def test_login(request: Request, response: Response, body: TestLogin) -> User:
    with request.app.state.engine.begin() as conn:
        user_id = find_or_create_user(conn, "test", body.name, body.name)
        token = start_session(conn, user_id, now_utc())
    set_session_cookie(request, response, token)
    return User(id=user_id, name=body.name)
