import pytest
from conftest import test_database_url as database_url
from fastapi.testclient import TestClient

from app.main import create_app
from app.settings import Settings


@pytest.fixture
def open_app(engine):
    return lambda dist: TestClient(create_app(Settings(database_url=database_url()), dist=dist))


def test_완성된_화면을_준다(open_app, tmp_path):
    (tmp_path / "index.html").write_text("<title>블로킹 노트</title>")
    with open_app(tmp_path) as client:
        answer = client.get("/")
        assert answer.status_code == 200
        assert "블로킹 노트" in answer.text
        assert answer.headers["Referrer-Policy"] == "no-referrer-when-downgrade"  # 구글 버튼에 필요하다
        assert answer.headers["Cache-Control"] == "no-cache"  # 새로 만든 화면이 바로 나온다


def test_없는_서버_주소는_화면이_아니라_404다(open_app, tmp_path):
    (tmp_path / "index.html").write_text("화면")
    with open_app(tmp_path) as client:
        answer = client.get("/api/nothing")
        assert answer.status_code == 404
        assert "화면" not in answer.text
        assert client.get("/api/me").status_code == 401  # 있는 주소는 그대로 된다


def test_완성된_화면이_없어도_서버는_켜진다(open_app, tmp_path):
    with open_app(tmp_path / "none") as client:
        assert client.get("/").status_code == 404
        assert client.get("/api/me").status_code == 401
