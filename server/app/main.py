from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles

from app import login, music, shows
from app.db import make_engine, metadata
from app.settings import Settings, load_settings

LARGEST = 5_000_000  # 바이트. 이보다 큰 요청은 읽다가 끊는다(413)
DIST = Path(__file__).parents[2] / "dist"  # npm run build가 만든 완성된 화면


class Screen(StaticFiles):
    async def get_response(self, path, scope):
        if scope["method"] not in ("GET", "HEAD"):
            raise HTTPException(404)  # 없는 /api 주소에 보낸 것
        response = await super().get_response(path, scope)
        response.headers["Referrer-Policy"] = "no-referrer-when-downgrade"  # 구글 버튼이 http://localhost에서도 되게
        response.headers["Cache-Control"] = "no-cache"  # 쓸 때마다 바뀌었는지 물어본다. 옛 화면이 남지 않는다
        return response


def create_app(settings: Settings | None = None, dist: Path = DIST) -> FastAPI:
    settings = settings or load_settings()
    engine = make_engine(settings.database_url)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        metadata.create_all(engine)
        yield
        engine.dispose()

    app = FastAPI(lifespan=lifespan, max_body_size=LARGEST)
    app.state.settings = settings
    app.state.engine = engine
    app.include_router(login.router)
    app.include_router(shows.router)
    app.include_router(music.router)
    if settings.test_login:
        app.include_router(login.test_router)
    if dist.is_dir():
        app.mount("/", Screen(directory=dist, html=True))  # 맨 마지막. 앞에 두면 /api까지 가로챈다
    return app
