from PIL import Image

from app import models
from app.services.embedder import SimpleEmbedder
from app.services.matching import run_matching, score_pair
from app.services.storage import embed_item

BLACK = Image.new("RGB", (64, 64), (20, 20, 20))


def alerts(db):
    return db.query(models.Notification).filter_by(kind="match").count()


def test_same_item_scores_high_and_alerts_both_owners(db, post):
    lost = post("lost", "Brown leather wallet", "wallet", colour="brown", brand="Fossil", campus_location="Library")
    post("found", "Leather bifold wallet", "wallet", colour="brown", brand="Fossil", campus_location="Library")
    [m] = run_matching(db, lost)
    assert m.score > 0.7
    assert {n.user_id for n in db.query(models.Notification)} == {1, 2}


def test_same_colour_different_item_does_not_alert(db, post):
    lost = post("lost", "Black umbrella", colour="black", image=BLACK, campus_location="Canteen")
    found = post("found", "Black backpack", "bag", colour="black", image=BLACK, campus_location="Canteen")
    assert score_pair(lost, found)["semantic_score"] < 0.35
    run_matching(db, lost)
    assert alerts(db) == 0


def test_filler_words_do_not_make_texts_similar():
    emb = SimpleEmbedder()
    a, b = emb.embed_text("I lost my umbrella in the canteen"), emb.embed_text("Found a passport near the gym")
    assert float(a @ b) == 0


def test_missing_details_are_skipped(db, post):
    lost, found = post("lost", "Umbrella", event_date=None), post("found", "Umbrella", event_date=None)
    s = score_pair(lost, found)
    assert s["breakdown"]["details"]["colour"] is None
    assert s["score"] == s["semantic_score"]


def test_colour_is_read_from_title_when_field_is_blank(db, post):
    s = score_pair(post("lost", "Red umbrella"), post("found", "Umbrella", colour="blue"))
    assert s["breakdown"]["details"]["colour"] == 0


def test_related_categories_are_compared(db, post):
    lost = post("lost", "Samsung Galaxy", "phone")
    post("found", "Samsung Galaxy", "electronics")
    post("found", "Samsung Galaxy", "books")
    [m] = run_matching(db, lost)
    assert m.found_item.category == "electronics"


def test_own_posts_never_match(db, post):
    lost = post("lost", "Red mug", owner=1)
    post("found", "Red mug", owner=1)
    assert run_matching(db, lost) == []
    assert alerts(db) == 0


def _edit_into_passport(db, item):
    item.title, item.category, item.colour = "Passport", "documents", "blue"
    embed_item(item, [])
    db.commit()
    run_matching(db, item)


def test_match_and_its_alerts_go_away_when_a_post_changes(db, post):
    lost, found = post("lost", "Red mug", "sports"), post("found", "Red mug", "sports")
    run_matching(db, lost)
    assert alerts(db) == 2
    _edit_into_passport(db, found)
    assert db.query(models.Match).count() == 0
    assert alerts(db) == 0


def test_match_with_a_chat_is_kept(db, post):
    lost, found = post("lost", "Red mug", "sports"), post("found", "Red mug", "sports")
    [m] = run_matching(db, lost)
    db.add(models.Message(match_id=m.id, sender_id=1, body="Is this mine?"))
    db.commit()
    _edit_into_passport(db, found)
    assert db.query(models.Match).count() == 1


def test_match_with_a_resolved_post_is_kept(db, post):
    lost, found = post("lost", "Red mug"), post("found", "Red mug")
    run_matching(db, lost)
    found.status = "resolved"
    db.commit()
    run_matching(db, lost)
    assert db.query(models.Match).count() == 1


def test_rerunning_does_not_duplicate(db, post):
    lost = post("lost", "Red mug")
    post("found", "Red mug")
    run_matching(db, lost)
    run_matching(db, lost)
    assert db.query(models.Match).count() == 1
    assert alerts(db) == 2
