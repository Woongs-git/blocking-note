import secrets
import time
from datetime import timedelta
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, HTTPException, Request
from fastapi import Path as InPath
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from sqlalchemy import Connection, Engine, delete, exists, func, insert, select, update

from app.db import music, now_utc, shows, users
from app.shows import Owner

LARGEST_SONG = 50_000_000  # 바이트. 화면의 upload.js와 같은 값
ROOM = 1_000_000_000  # 한 계정이 쓸 수 있는 자리
KEEP_UNUSED = timedelta(days=30)
STALE_PART = 24 * 60 * 60  # 초. 서버가 꺼져서 남은 임시 파일은 하루 뒤에 치운다

router = APIRouter(prefix="/api/music")

# 폴더 이름에 쓰이므로 앱이 만드는 모양만 받는다. 불러온 공연에는 무엇이든 적혀 있을 수 있다
SongId = Annotated[str, InPath(pattern=r"^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$")]


def folder_of(request: Request, user_id: int) -> Path:
    return request.app.state.settings.music_dir / str(user_id)


def lock_account(conn: Connection, user_id: int) -> None:
    """이 계정의 음악은 한 번에 하나씩만 넣고 지운다. 두 컴퓨터가 함께 올려도 자리를 넘지 않는다."""
    conn.execute(select(users.c.id).where(users.c.id == user_id).with_for_update())


def tidy(engine: Engine, user_id: int, folder: Path) -> list[str]:
    """안 쓰게 된 지 오래된 음악을 지우고, 남은 것들의 이름표를 돌려준다."""
    mine = music.c.user_id == user_id
    # 지운 공연의 내용도 되살릴 수 있는 30일 동안은 남아 있어서 함께 찾는다
    is_used = exists().where(shows.c.user_id == music.c.user_id, func.instr(shows.c.content, music.c.id) > 0)
    with engine.begin() as conn:
        lock_account(conn, user_id)
        conn.execute(update(music).where(mine, music.c.unused_at.is_not(None), is_used).values(unused_at=None))
        conn.execute(update(music).where(mine, music.c.unused_at.is_(None), ~is_used).values(unused_at=now_utc()))
        old = mine & (music.c.unused_at < now_utc() - KEEP_UNUSED)
        expired = conn.execute(select(music.c.id).where(old)).scalars().all()
        conn.execute(delete(music).where(old))
        for song_id in expired:
            (folder / song_id).unlink(missing_ok=True)
        ids = conn.execute(select(music.c.id).where(mine)).scalars().all()
    for part in folder.glob("*.part"):
        if part.stat().st_mtime < time.time() - STALE_PART:
            part.unlink(missing_ok=True)
    return [song_id for song_id in ids if (folder / song_id).is_file()]  # 파일을 잃었으면 다시 올리게 한다


def keep(engine: Engine, user_id: int, song_id: str, part: Path) -> None:
    """다 받은 임시 파일을 제자리로 옮기고 장부에 적는다."""
    size = part.stat().st_size
    if size == 0:
        raise HTTPException(422)
    target = part.with_name(song_id)
    row = (music.c.user_id == user_id) & (music.c.id == song_id)
    with engine.begin() as conn:
        lock_account(conn, user_id)
        is_known = conn.execute(select(music.c.id).where(row)).one_or_none() is not None
        if is_known and target.is_file():
            return  # 한 이름표의 파일은 바뀌지 않는다
        others = select(func.coalesce(func.sum(music.c.size), 0)).where(music.c.user_id == user_id, music.c.id != song_id)
        if conn.execute(others).scalar_one() + size > ROOM:
            raise HTTPException(403, "no-room")
        conn.execute(delete(music).where(row))
        conn.execute(insert(music).values(user_id=user_id, id=song_id, size=size, created_at=now_utc()))
        part.replace(target)


@router.get("")
def list_music(request: Request, user_id: Owner) -> list[str]:
    return tidy(request.app.state.engine, user_id, folder_of(request, user_id))


@router.put("/{song_id}", max_body_size=LARGEST_SONG)
async def put_music(request: Request, user_id: Owner, song_id: SongId) -> None:
    folder = folder_of(request, user_id)
    folder.mkdir(parents=True, exist_ok=True)
    part = folder / f"{secrets.token_hex(16)}.part"
    try:
        with part.open("wb") as file:
            async for chunk in request.stream():
                await run_in_threadpool(file.write, chunk)
        await run_in_threadpool(keep, request.app.state.engine, user_id, song_id, part)
    finally:
        part.unlink(missing_ok=True)  # 끊겼거나 받지 않은 것


@router.get("/{song_id}")
def get_music(request: Request, user_id: Owner, song_id: SongId) -> FileResponse:
    with request.app.state.engine.connect() as conn:
        row = conn.execute(select(music.c.id).where(music.c.user_id == user_id, music.c.id == song_id)).one_or_none()
    path = folder_of(request, user_id) / song_id
    if row is None or not path.is_file():
        raise HTTPException(404)
    # 무슨 파일이든 그냥 "파일"로 준다. 음악인 척 올린 웹 화면이 우리 주소에서 열리지 않게
    headers = {"X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store"}
    return FileResponse(path, media_type="application/octet-stream", headers=headers)
