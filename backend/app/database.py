from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from sqlalchemy.pool import NullPool

from . import config

connect_args = {"check_same_thread": False} if config.DATABASE_URL.startswith("sqlite") else {}
# Serverless functions are frozen between requests, so don't keep pooled
# connections around there; Neon's pooled URL does the pooling instead.
_pool = {"poolclass": NullPool} if config.ON_VERCEL else {"pool_pre_ping": True}
engine = create_engine(config.DATABASE_URL, connect_args=connect_args, **_pool)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    """FastAPI dependency that yields a database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
