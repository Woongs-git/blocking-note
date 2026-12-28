from datetime import UTC, datetime

from sqlalchemy import Column, DateTime, Engine, ForeignKey, Integer, MetaData, String, Table, UniqueConstraint, create_engine
from sqlalchemy.dialects.mysql import MEDIUMTEXT

metadata = MetaData()


def exact(length: int) -> String:
    """대소문자까지 구분하는 글자 칸. MySQL은 보통 "A"와 "a"를 같다고 본다."""
    return String(length, collation="utf8mb4_bin")


users = Table(
    "users",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("provider", String(20), nullable=False),
    Column("provider_id", exact(255), nullable=False),
    Column("name", String(255), nullable=False),
    Column("created_at", DateTime, nullable=False),
    UniqueConstraint("provider", "provider_id"),
)

sessions = Table(
    "sessions",
    metadata,
    Column("token_hash", exact(64), primary_key=True),
    Column("user_id", ForeignKey("users.id"), nullable=False),
    Column("expires_at", DateTime, nullable=False),
)

shows = Table(
    "shows",
    metadata,
    Column("user_id", ForeignKey("users.id"), primary_key=True),
    Column("id", exact(64), primary_key=True),
    Column("title", String(200), nullable=False),
    Column("revision", Integer, nullable=False),
    Column("content", MEDIUMTEXT, nullable=False),
    Column("updated_at", DateTime, nullable=False),
    Column("deleted_at", DateTime),
)

# 음악 파일의 장부. 파일은 MUSIC_DIR/<user_id>/<id>에 있다
music = Table(
    "music",
    metadata,
    Column("user_id", ForeignKey("users.id"), primary_key=True),
    Column("id", exact(36), primary_key=True),
    Column("size", Integer, nullable=False),
    Column("created_at", DateTime, nullable=False),
    Column("unused_at", DateTime),  # 아무 공연도 쓰지 않게 된 때
)


def make_engine(url: str) -> Engine:
    # pool_pre_ping: MySQL을 껐다 켜도 끊긴 연결을 새로 잇는다
    return create_engine(url, pool_pre_ping=True)


def now_utc() -> datetime:
    """MySQL의 DATETIME은 시간대를 적지 못해서, 늘 UTC로 적고 시간대 표시는 뺀다."""
    return datetime.now(UTC).replace(tzinfo=None)
