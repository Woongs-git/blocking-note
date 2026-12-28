import os
from dataclasses import dataclass
from pathlib import Path

MUSIC_DIR = Path(__file__).parents[1] / "music"


@dataclass(frozen=True)
class Settings:
    database_url: str
    google_client_id: str = ""
    test_login: bool = False
    secure_cookie: bool = False
    music_dir: Path = MUSIC_DIR


def load_settings() -> Settings:
    return Settings(
        database_url=os.environ["DATABASE_URL"],
        google_client_id=os.environ.get("GOOGLE_CLIENT_ID", ""),
        test_login=os.environ.get("TEST_LOGIN") == "1",
        secure_cookie=os.environ.get("SECURE_COOKIE") == "1",
        music_dir=Path(os.environ.get("MUSIC_DIR") or MUSIC_DIR),
    )
