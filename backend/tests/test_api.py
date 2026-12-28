"""The parts of the API the pages depend on: browse filters, private fields and match summaries."""
import json
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import auth, models
from app.database import Base, get_db
from app.main import app


@pytest.fixture
def site():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    make = sessionmaker(bind=engine)
    with make() as s:
        s.add_all(models.User(id=i, name=n, email=f"{n}@example.com", password_hash="x", email_verified=True)
                  for i, n in ((1, "loser"), (2, "finder"), (3, "stranger")))
        s.commit()
        heads = {u.name: {"Authorization": f"Bearer {auth.create_access_token(u)}"} for u in s.query(models.User)}

    def session():
        with make() as s:
            yield s

    app.dependency_overrides[get_db] = session
    yield TestClient(app), heads, make
    app.dependency_overrides.clear()


def post(client, head, type, days_ago=0, **fields):
    data = {"type": type, "title": "Black backpack", "category": "bag", "colour": "black",
            "event_date": str(date.today() - timedelta(days=days_ago)), "campus_location": "Gym", **fields}
    r = client.post("/api/items", data={"data": json.dumps(data)}, headers=head)
    assert r.status_code == 201, r.text
    return r.json()


def test_browse_filters_by_place_and_age(site):
    client, heads, _ = site
    post(client, heads["loser"], "lost", days_ago=1)
    post(client, heads["loser"], "lost", days_ago=10, campus_location="Canteen")
    total = lambda **q: client.get("/api/items", params=q).json()["total"]
    assert total() == 2
    assert total(place="gym") == 1
    assert total(days=7) == 1
    assert total(place="Canteen", days=7) == 0


def test_editing_with_a_blank_serial_keeps_it(site):
    client, heads, make = site
    it = post(client, heads["loser"], "lost", serial_number="SN-1")
    body = {"type": "lost", "title": "Black backpack", "category": "bag"}
    for sent, kept in ((None, "SN-1"), ("SN-2", "SN-2")):
        r = client.put(f"/api/items/{it['id']}", data={"data": json.dumps({**body, "serial_number": sent})}, headers=heads["loser"])
        assert r.status_code == 200 and "serial_number" not in r.json()
        with make() as s:
            assert s.get(models.Item, it["id"]).serial_number == kept


def test_match_summaries_are_only_for_the_two_people_in_it(site):
    client, heads, _ = site
    lost = post(client, heads["loser"], "lost")
    post(client, heads["finder"], "found")
    m = client.get("/api/matches/mine", headers=heads["loser"]).json()[0]
    assert m["last_message"] is None and m["last_claim"] is None
    client.post(f"/api/matches/{m['id']}/messages", json={"body": "Hello"}, headers=heads["finder"])
    client.post(f"/api/matches/{m['id']}/claims", json={"verification_text": "Blue lining"}, headers=heads["loser"])
    mine = client.get("/api/matches/mine", headers=heads["finder"]).json()[0]
    assert mine["last_message"]["body"] == "Hello"
    assert mine["last_claim"] == {"claimant_id": 1, "status": "pending", "text": "Blue lining"}
    for head in ({}, heads["stranger"]):
        seen = client.get(f"/api/items/{lost['id']}/matches", headers=head).json()[0]
        assert seen["last_message"] is None and seen["last_claim"] is None
