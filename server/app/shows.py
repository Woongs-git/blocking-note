import json
from datetime import timedelta
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Header, HTTPException, Path, Query, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy import Engine, Row, and_, func, insert, select, update
from sqlalchemy.exc import IntegrityError

from app.db import now_utc, shows
from app.login import current_user

KEEP_DELETED = timedelta(days=30)
MOST_SHOWS = 500
DEEPEST = 20  # 칸 속의 칸. 앱이 만드는 공연은 열 겹이 안 된다. 화면의 showFile.js와 같은 값

router = APIRouter(prefix="/api/shows")


def owner(user_id: Annotated[int, Depends(current_user)], x_user_id: Annotated[str | None, Header()] = None) -> int:
    """누구인지는 쿠키로만 정한다. 다른 탭에서 계정을 바꿨으면 화면이 아는 계정(X-User-Id)과 달라서 받지 않는다."""
    if x_user_id != str(user_id):
        raise HTTPException(401)
    return user_id


Owner = Annotated[int, Depends(owner)]
ShowId = Annotated[str, Path(max_length=64)]


class Save(BaseModel):
    show: dict[str, Any]
    base: int = Field(ge=0)  # 몇 번을 고친 것인지. 새 공연이면 0


def is_shallow(value: Any, left: int = DEEPEST) -> bool:
    """너무 겹겹이 싸인 공연은 저장은 돼도 다시 꺼낼 때 오류가 난다."""
    if not isinstance(value, dict | list):
        return True
    inside = value.values() if isinstance(value, dict) else value
    return left > 0 and all(is_shallow(v, left - 1) for v in inside)


def mine(user_id: int, show_id: str):
    return and_(shows.c.user_id == user_id, shows.c.id == show_id)


def find(engine: Engine, user_id: int, show_id: str) -> Row | None:
    with engine.connect() as conn:
        return conn.execute(select(shows).where(mine(user_id, show_id))).one_or_none()


def answer_of(row: Row | None) -> dict:
    if row is None:
        return {"revision": 0, "deleted": False, "show": None}
    deleted = row.deleted_at is not None
    return {"revision": row.revision, "deleted": deleted, "show": None if deleted else json.loads(row.content)}


def conflict(engine: Engine, user_id: int, show_id: str) -> JSONResponse:
    # 저장하던 연결은 다른 컴퓨터가 방금 저장한 것을 못 볼 수 있다. 그래서 연결을 새로 열어 읽는다
    return JSONResponse(answer_of(find(engine, user_id, show_id)), status_code=409)


@router.get("")
def list_shows(request: Request, user_id: Owner) -> list[dict]:
    with request.app.state.engine.begin() as conn:
        conn.execute(
            update(shows)
            .where(shows.c.user_id == user_id, shows.c.deleted_at < now_utc() - KEEP_DELETED, shows.c.content != "")
            .values(title="", content="")
        )
        rows = conn.execute(select(shows.c.id, shows.c.revision, shows.c.deleted_at).where(shows.c.user_id == user_id))
        return [{"id": row.id, "revision": row.revision, "deleted": row.deleted_at is not None} for row in rows]


@router.get("/{show_id}")
def get_show(request: Request, user_id: Owner, show_id: ShowId) -> dict:
    row = find(request.app.state.engine, user_id, show_id)
    if row is None:
        raise HTTPException(404)
    return answer_of(row)


@router.put("/{show_id}")
def put_show(request: Request, user_id: Owner, show_id: ShowId, body: Save):
    if body.show.get("id") != show_id or not is_shallow(body.show):
        raise HTTPException(422)
    try:
        content = json.dumps(body.show, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
        content.encode()
    except ValueError:
        raise HTTPException(422)  # 브라우저가 다시 읽지 못하는 숫자(NaN)나 DB에 넣을 수 없는 반쪽짜리 글자
    values = {
        "title": str(body.show.get("title", ""))[:200],
        "content": content,
        "updated_at": now_utc(),
        "deleted_at": None,
    }
    engine = request.app.state.engine

    if body.base > 0:
        with engine.begin() as conn:
            # 번호 확인과 저장이 한 문장이라서, 두 컴퓨터가 동시에 보내도 하나만 통과한다
            changed = conn.execute(
                update(shows).where(mine(user_id, show_id), shows.c.revision == body.base).values(revision=body.base + 1, **values)
            ).rowcount
        return {"revision": body.base + 1} if changed else conflict(engine, user_id, show_id)

    if find(engine, user_id, show_id):
        return conflict(engine, user_id, show_id)
    try:
        with engine.begin() as conn:
            alive = select(func.count()).select_from(shows).where(shows.c.user_id == user_id, shows.c.deleted_at.is_(None))
            if conn.execute(alive).scalar_one() >= MOST_SHOWS:
                raise HTTPException(403, "too-many")
            conn.execute(insert(shows).values(user_id=user_id, id=show_id, revision=1, **values))
    except IntegrityError:  # 그사이 다른 컴퓨터가 같은 공연을 먼저 올렸다
        return conflict(engine, user_id, show_id)
    return {"revision": 1}


@router.delete("/{show_id}")
def delete_show(request: Request, user_id: Owner, show_id: ShowId, base: Annotated[int, Query(ge=0)]):
    engine = request.app.state.engine
    with engine.begin() as conn:
        changed = conn.execute(
            update(shows).where(mine(user_id, show_id), shows.c.revision == base).values(revision=base + 1, deleted_at=now_utc())
        ).rowcount
    return {"revision": base + 1} if changed else conflict(engine, user_id, show_id)
