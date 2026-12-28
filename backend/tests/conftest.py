import os
import sys
from pathlib import Path

# Set before the app is imported: config reads the environment once.
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["EMBEDDER"] = "simple"
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pytest
from datetime import date

from app import models
from app.database import Base
from app.services.storage import embed_item
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker


@pytest.fixture
def db():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    session.add_all(models.User(id=i, name=n, email=f"{n}@example.com", password_hash="x")
                    for i, n in ((1, "loser"), (2, "finder")))
    session.commit()
    yield session
    session.close()


@pytest.fixture
def post(db):
    def make(type, title, category="other", owner=None, image=None, **fields):
        fields.setdefault("event_date", date(2026, 1, 10))
        item = models.Item(type=type, title=title, category=category, description=fields.pop("description", ""),
                           owner_id=owner or (1 if type == "lost" else 2), **fields)
        db.add(item)
        db.flush()
        embed_item(item, [image] if image else [])
        db.commit()
        return item
    return make
