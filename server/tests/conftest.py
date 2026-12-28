from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import make_url

from app.db import make_engine, metadata
from app.main import create_app
from app.settings import Settings


def test_database_url() -> str:
    """server/.env의 DB 주소에서 이름만 "..._test"로 바꾼다."""
    lines = (Path(__file__).parent.parent / ".env").read_text().splitlines()
    env = dict(line.split("=", 1) for line in lines if "=" in line and not line.startswith("#"))
    url = make_url(env["DATABASE_URL"])
    return url.set(database=f"{url.database}_test").render_as_string(hide_password=False)


@pytest.fixture(scope="session")
def engine():
    engine = make_engine(test_database_url())
    # 아래에서 표를 지우므로, 진짜 DB면 시작하지 않는다
    if not engine.url.database.endswith("_test"):
        pytest.exit(f"테스트용 DB가 아님: {engine.url.database}")
    metadata.drop_all(engine)
    metadata.create_all(engine)
    yield engine
    engine.dispose()


@pytest.fixture(autouse=True)
def empty_tables(engine):
    with engine.begin() as conn:
        for table in reversed(metadata.sorted_tables):
            conn.execute(table.delete())


@pytest.fixture
def conn(engine):
    with engine.connect() as conn:
        yield conn


@pytest.fixture
def client(engine, tmp_path):
    with TestClient(create_app(Settings(database_url=test_database_url(), test_login=True, music_dir=tmp_path))) as client:
        yield client


@pytest.fixture
def plain_client(engine, tmp_path):
    with TestClient(create_app(Settings(database_url=test_database_url(), music_dir=tmp_path))) as client:
        yield client


@pytest.fixture
def client_factory(client):
    """같은 앱에 접속하는 또 다른 컴퓨터를 만든다."""
    return lambda: TestClient(client.app)


def sign_in(client, name):
    user = client.post("/api/test-login", json={"name": name}).json()
    client.headers["X-User-Id"] = str(user.get("id"))  # 화면이 공연을 다룰 때 함께 보내는 값
    return user
