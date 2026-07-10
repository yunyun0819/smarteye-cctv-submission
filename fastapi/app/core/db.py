from sqlalchemy import create_engine
from sqlalchemy.engine import Engine

from app.core.config import settings

engine: Engine = create_engine(
    settings.sqlalchemy_url,
    pool_size=settings.DB_POOL_SIZE,
    max_overflow=settings.DB_MAX_OVERFLOW,
    pool_pre_ping=True,
    pool_recycle=1800,
)
