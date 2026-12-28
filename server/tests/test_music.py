from datetime import timedelta
from uuid import uuid4

import pytest
from sqlalchemy import select, update

from app import music as songs
from app.db import music, now_utc
from conftest import sign_in


def put(client, id, sound=b"la la la"):
    return client.put(f"/api/music/{id}", content=sound)


def use(client, show_id, song_id, base=0):
    show = {"id": show_id, "title": "공연", "acts": [{"items": [{"type": "song", "id": song_id}]}]}
    assert client.put(f"/api/shows/{show_id}", json={"show": show, "base": base}).status_code == 200


def files_in(client):
    return [f for f in client.app.state.settings.music_dir.rglob("*") if f.is_file()]


def test_song_comes_back_as_it_was(client):
    sign_in(client, "가")
    id = str(uuid4())
    assert put(client, id).status_code == 200
    assert client.get("/api/music").json() == [id]
    answer = client.get(f"/api/music/{id}")
    assert answer.content == b"la la la"
    assert answer.headers["content-type"] == "application/octet-stream"  # 음악인 척 올린 웹 화면이 열리지 않게
    assert answer.headers["x-content-type-options"] == "nosniff"


def test_only_owner_can_hear(client, client_factory):
    other = client_factory()
    id = str(uuid4())
    client.headers["X-User-Id"] = "1"
    assert put(client, id).status_code == 401
    assert client.get("/api/music").status_code == 401
    assert client.get(f"/api/music/{id}").status_code == 401

    sign_in(client, "가")
    sign_in(other, "나")
    put(client, id, b"mine")
    assert other.get("/api/music").json() == []
    assert other.get(f"/api/music/{id}").status_code == 404
    put(other, id, b"yours")  # 내보낸 공연을 불러오면 이름표가 같다
    assert client.get(f"/api/music/{id}").content == b"mine"
    assert other.get(f"/api/music/{id}").content == b"yours"


def test_same_id_keeps_the_first_file(client):
    sign_in(client, "가")
    id = str(uuid4())
    put(client, id, b"first")
    assert put(client, id, b"second").status_code == 200
    assert client.get(f"/api/music/{id}").content == b"first"
    assert len(files_in(client)) == 1


def test_too_big_song_leaves_nothing(client):
    sign_in(client, "가")
    id = str(uuid4())
    piece = b"x" * 1_000_000
    assert put(client, id, piece * 6).status_code == 200  # 공연(5MB)보다 커도 된다
    too_big = str(uuid4())
    assert put(client, too_big, (piece for _ in range(51))).status_code == 413  # 길이를 미리 알리지 않아도
    assert client.get("/api/music").json() == [id]
    assert len(files_in(client)) == 1
    assert client.put("/api/shows/s", content=piece * 6).status_code == 413


def test_account_has_limited_room(client, client_factory, monkeypatch):
    monkeypatch.setattr(songs, "ROOM", 10)
    sign_in(client, "가")
    assert put(client, uuid4(), b"123456").status_code == 200
    assert put(client, uuid4(), b"12345").status_code == 403
    assert put(client, uuid4(), b"1234").status_code == 200
    assert len(files_in(client)) == 2
    other = client_factory()
    sign_in(other, "나")
    assert put(other, uuid4(), b"123456").status_code == 200


@pytest.mark.parametrize("id", ["song", "..%2F..%2Fevil", "A" * 36, str(uuid4()).upper()])
def test_strange_id_is_refused(client, id):
    sign_in(client, "가")
    assert put(client, id).status_code in (404, 422)
    assert files_in(client) == []


def test_empty_file_is_refused(client):
    sign_in(client, "가")
    assert put(client, uuid4(), b"").status_code == 422
    assert files_in(client) == []


def test_lost_file_can_be_sent_again(client):
    sign_in(client, "가")
    id = str(uuid4())
    put(client, id)
    files_in(client)[0].unlink()
    assert client.get("/api/music").json() == []
    assert client.get(f"/api/music/{id}").status_code == 404
    assert put(client, id, b"again").status_code == 200
    assert client.get(f"/api/music/{id}").content == b"again"


def test_unused_song_is_deleted_after_30_days(client, engine):
    def days_pass(days):
        with engine.begin() as conn:
            conn.execute(update(music).where(music.c.unused_at.is_not(None)).values(unused_at=now_utc() - timedelta(days=days)))

    sign_in(client, "가")
    shared, unused = str(uuid4()), str(uuid4())
    put(client, shared)
    put(client, unused)
    use(client, "one", shared)
    use(client, "two", shared)
    client.delete("/api/shows/one?base=1")
    assert sorted(client.get("/api/music").json()) == sorted([shared, unused])

    days_pass(29)
    assert unused in client.get("/api/music").json()
    days_pass(31)
    assert client.get("/api/music").json() == [shared]  # 다른 공연이 아직 쓴다
    assert len(files_in(client)) == 1


def test_song_used_again_is_kept(client, engine):
    sign_in(client, "가")
    id = str(uuid4())
    put(client, id)
    client.get("/api/music")
    with engine.begin() as conn:
        conn.execute(update(music).values(unused_at=now_utc() - timedelta(days=31)))
    use(client, "s", id)
    assert client.get("/api/music").json() == [id]
    with engine.connect() as conn:
        assert conn.execute(select(music.c.unused_at)).scalar_one() is None


def test_song_of_deleted_show_is_kept_while_it_can_come_back(client, engine):
    sign_in(client, "가")
    id = str(uuid4())
    put(client, id)
    use(client, "s", id)
    client.delete("/api/shows/s?base=1")
    client.get("/api/music")
    with engine.connect() as conn:
        assert conn.execute(select(music.c.unused_at)).scalar_one() is None
