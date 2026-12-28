import asyncio
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier

import pytest
from sqlalchemy import insert, select, update

from app.db import now_utc, shows
from conftest import sign_in


def put(client, id, title, base):
    return client.put(f"/api/shows/{id}", json={"show": {"id": id, "title": title}, "base": base})


def test_first_save_is_revision_1_and_next_is_2(client):
    sign_in(client, "가")
    assert put(client, "s", "하나", 0).json() == {"revision": 1}
    assert put(client, "s", "둘", 1).json() == {"revision": 2}
    assert client.get("/api/shows/s").json() == {"revision": 2, "deleted": False, "show": {"id": "s", "title": "둘"}}
    assert client.get("/api/shows").json() == [{"id": "s", "revision": 2, "deleted": False}]


def test_old_base_gets_409_with_server_copy(client):
    sign_in(client, "가")
    put(client, "s", "하나", 0)
    put(client, "s", "먼저", 1)
    for base in (1, 0):
        late = put(client, "s", "나중", base)
        assert late.status_code == 409
        assert late.json() == {"revision": 2, "deleted": False, "show": {"id": "s", "title": "먼저"}}
    assert client.get("/api/shows/s").json()["show"]["title"] == "먼저"


def test_other_account_sees_nothing(client, client_factory):
    other = client_factory()
    sign_in(client, "가")
    sign_in(other, "나")
    put(client, "s", "가의 것", 0)
    assert other.get("/api/shows").json() == []
    assert other.get("/api/shows/s").status_code == 404
    assert other.delete("/api/shows/s?base=1").json() == {"revision": 0, "deleted": False, "show": None}
    assert put(other, "s", "나의 것", 0).json() == {"revision": 1}
    assert client.get("/api/shows/s").json()["show"]["title"] == "가의 것"


def test_everything_needs_login(client):
    client.headers["X-User-Id"] = "1"
    assert client.get("/api/shows").status_code == 401
    assert client.get("/api/shows/s").status_code == 401
    assert put(client, "s", "하나", 0).status_code == 401
    assert client.delete("/api/shows/s?base=1").status_code == 401


def test_delete_hides_and_old_base_cannot_delete(client):
    sign_in(client, "가")
    put(client, "s", "하나", 0)
    put(client, "s", "둘", 1)
    assert client.delete("/api/shows/s?base=1").status_code == 409
    assert client.get("/api/shows/s").json()["show"]["title"] == "둘"
    assert client.delete("/api/shows/s?base=2").json() == {"revision": 3}
    assert client.get("/api/shows/s").json() == {"revision": 3, "deleted": True, "show": None}
    assert client.get("/api/shows").json() == [{"id": "s", "revision": 3, "deleted": True}]


def test_put_brings_back_deleted(client):
    sign_in(client, "가")
    put(client, "s", "하나", 0)
    client.delete("/api/shows/s?base=1")
    assert put(client, "s", "다시", 0).json() == {"revision": 2, "deleted": True, "show": None}
    assert put(client, "s", "다시", 2).json() == {"revision": 3}
    assert client.get("/api/shows/s").json() == {"revision": 3, "deleted": False, "show": {"id": "s", "title": "다시"}}


def test_deleted_content_is_emptied_after_30_days(client, conn):
    def contents():
        found = {row.id: (row.title, row.content) for row in conn.execute(select(shows))}
        conn.commit()
        return found

    sign_in(client, "가")
    for id, days in (("old", 31), ("new", 29)):
        put(client, id, "지운 것", 0)
        client.delete(f"/api/shows/{id}?base=1")
        conn.execute(update(shows).where(shows.c.id == id).values(deleted_at=now_utc() - timedelta(days=days)))
        conn.commit()  # 확정하지 않으면 다음 저장이 자물쇠를 기다린다
    put(client, "alive", "안 지운 것", 0)

    assert len(client.get("/api/shows").json()) == 3
    after = contents()
    assert after["old"] == ("", "")
    assert "지운 것" in after["new"][1]
    assert "안 지운 것" in after["alive"][1]


@pytest.mark.parametrize("base", [0, 1])
def test_two_saves_at_once_only_one_wins(client, client_factory, base):
    sign_in(client, "가")
    computers = [client_factory(), client_factory()]
    for computer in computers:
        sign_in(computer, "가")
    for n in range(10):  # 우연히 통과하지 않게 여러 번
        id = f"s{n}"
        if base == 1:
            put(client, id, "처음", 0)
        together = Barrier(2)

        def save(computer):
            together.wait()
            return put(computer, id, "동시에", base)

        with ThreadPoolExecutor(2) as pool:
            answers = sorted(pool.map(save, computers), key=lambda a: a.status_code)
        assert [a.status_code for a in answers] == [200, 409]
        assert answers[1].json()["revision"] == base + 1  # 진 쪽은 이긴 쪽의 번호를 받는다


def test_rejects_wrong_shape(client):
    sign_in(client, "가")

    def send(**body):
        return client.put("/api/shows/s", json=body).status_code

    assert send(show="글자", base=0) == 422
    assert send(show={"id": "다른 것", "title": ""}, base=0) == 422
    assert send(show={"id": "s"}, base=-1) == 422
    assert send(show={"id": "s"}) == 422
    assert send(show={"id": "s", "memo": "가" * 1_700_000}, base=0) == 413
    # 다시 읽을 수 없는 숫자와 반쪽짜리 글자
    for broken in ("NaN", '"\\ud83c"'):
        text = '{"show": {"id": "s", "x": %s}, "base": 0}' % broken
        assert client.put("/api/shows/s", content=text, headers={"Content-Type": "application/json"}).status_code == 422
    assert client.get("/api/shows").json() == []


def test_too_deep_show_is_refused(client):
    sign_in(client, "가")

    def send(id, depth):
        text = '{"show": {"id": "%s", "x": %s%s}, "base": 0}' % (id, "[" * depth, "]" * depth)
        return client.put(f"/api/shows/{id}", content=text, headers={"Content-Type": "application/json"}).status_code

    assert send("ok", 10) == 200
    assert client.get("/api/shows/ok").status_code == 200
    # 저장은 되는데 다시 꺼내지 못하면, 다른 컴퓨터가 그 뒤의 공연까지 받지 못한다
    for depth in (500, 5_000, 100_000):
        assert send("deep", depth) == 422
    assert [show["id"] for show in client.get("/api/shows").json()] == ["ok"]


def test_other_tab_changed_account(client):
    first = sign_in(client, "가")["id"]
    sign_in(client, "나")  # 쿠키는 나, 화면은 아직 가
    client.headers["X-User-Id"] = str(first)
    assert put(client, "s", "가의 것", 0).status_code == 401
    assert client.get("/api/shows").status_code == 401
    assert client.get("/api/shows/s").status_code == 401
    assert client.delete("/api/shows/s?base=0").status_code == 401
    del client.headers["X-User-Id"]
    assert client.get("/api/shows").status_code == 401
    sign_in(client, "나")
    assert client.get("/api/shows").json() == []


def test_missing_show_answers_revision_0(client):
    sign_in(client, "가")
    for answer in (put(client, "s", "하나", 3), client.delete("/api/shows/s?base=0")):
        assert answer.status_code == 409
        assert answer.json() == {"revision": 0, "deleted": False, "show": None}


def test_long_title_and_too_many_shows(client, conn):
    user_id = sign_in(client, "가")["id"]
    assert put(client, "long", "가" * 300, 0).status_code == 200
    assert client.get("/api/shows/long").json()["show"]["title"] == "가" * 300

    row = {"user_id": user_id, "title": "", "revision": 1, "content": "{}", "updated_at": now_utc()}
    conn.execute(insert(shows), [{**row, "id": f"s{n}"} for n in range(499)])
    conn.commit()
    full = put(client, "one-more", "501번째", 0)
    assert (full.status_code, full.json()) == (403, {"detail": "too-many"})
    assert put(client, "long", "고침", 1).status_code == 200
    assert put(client, "long", "고침", 0).status_code == 409  # 있던 공연이면 "너무 많음"이 아니라 "엇갈림"
    client.delete("/api/shows/s0?base=1")
    assert put(client, "one-more", "자리가 남", 0).status_code == 200


def test_big_body_is_cut_while_reading(client):
    """1MB씩 끝없이 보낸다. 길이를 미리 알리지 않아도 5MB를 넘는 순간 끊어야 한다."""
    sign_in(client, "가")
    sent, answers = 0, []

    async def receive():
        nonlocal sent
        sent += 1
        assert sent < 20, "끊지 않고 계속 읽는다"
        return {"type": "http.request", "body": b" " * 1_000_000, "more_body": True}

    async def send(message):
        answers.append(message)

    cookie = f"blocking_note_session={client.cookies['blocking_note_session']}"
    headers = {"content-type": "application/json", "cookie": cookie, "x-user-id": client.headers["X-User-Id"]}
    scope = {
        "type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": "PUT", "scheme": "http",
        "path": "/api/shows/s", "raw_path": b"/api/shows/s", "query_string": b"", "root_path": "",
        "headers": [(k.encode(), v.encode()) for k, v in headers.items()],
        "client": ("test", 1), "server": ("test", 80), "state": {},
    }  # fmt: skip
    asyncio.run(client.app(scope, receive, send))
    assert answers[0]["status"] == 413
    assert sent <= 6


def test_show_just_under_the_limit_survives(client):
    sign_in(client, "가")
    show = {"id": "s", "title": "큰 공연", "memo": "가" * 1_630_000}  # 한글 한 글자는 3바이트, 약 4.9MB
    # httpx처럼 브라우저도 한글을 그대로 보낸다
    assert client.put("/api/shows/s", json={"show": show, "base": 0}).json() == {"revision": 1}
    assert client.get("/api/shows/s").json()["show"] == show


def test_korean_and_emoji_survive(client):
    sign_in(client, "가")
    put(client, "s", "햄릿 🎭", 0)
    assert client.get("/api/shows/s").json()["show"]["title"] == "햄릿 🎭"
