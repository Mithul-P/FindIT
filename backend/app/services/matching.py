"""
Matching engine.

For a LOST item we compare against every OPEN FOUND item (and vice versa) and
produce a score in 0..1:

    score = weighted mean of semantic (0.6) and details (0.4)

    The details weight shrinks with the number of details both posts filled in,
    so a blank field neither helps nor hurts.

semantic  -> cosine similarity of CLIP embeddings, calibrated to 0..1
              * both have photos      : 0.7 * image<->image + 0.3 * text<->text
                                        (0.25 / 0.75 with the simple embedder)
              * one side has photos   : 0.6 * image<->text  + 0.4 * text<->text  (CLIP only)
              * no photos at all      : text<->text
details   -> mean of up to four signals, each 0..1; missing ones are skipped
              * colour   : same colour word -> 1, different -> 0 (read from the title if the field is blank)
              * brand    : same -> 1, token overlap -> 0.5, different -> 0
              * date     : 1 - gap_days / DATE_WINDOW_DAYS (found should not precede lost by > 2 days)
              * location : map pins -> 1 - km / DISTANCE_WINDOW_KM, else word overlap of place names

Hard rules: categories must match or be related (see RELATED_CATEGORIES), unless one
of them is "other", and a post is
never matched with another post by the same person.
Results are stored in the `matches` table (upserted), pairs that stopped matching
are removed, and the best new ones trigger in-app notifications for both owners.
"""
from __future__ import annotations

import logging
import math
import re
from datetime import datetime

import numpy as np
from sqlalchemy.orm import Session

from .. import config, models
from .embedder import COLOUR_WORDS, get_embedder
from .notify import notify
from .storage import embed_item

log = logging.getLogger("findit.matching")
_word_re = re.compile(r"[a-z0-9]+")


# --- helpers ---------------------------------------------------------------
def _cos(a, b) -> float | None:
    if a is None or b is None:
        return None
    a = np.asarray(a, dtype=np.float32)
    b = np.asarray(b, dtype=np.float32)
    if a.shape != b.shape:
        return None
    return float(np.dot(a, b))


def _calibrate(cos: float | None, lo_hi: tuple[float, float]) -> float | None:
    if cos is None:
        return None
    lo, hi = lo_hi
    return float(min(1.0, max(0.0, (cos - lo) / (hi - lo))))


def _words(s: str | None) -> set[str]:
    return set(_word_re.findall((s or "").lower()))


def _haversine_km(lat1, lng1, lat2, lng2) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


# --- scoring ---------------------------------------------------------------
def semantic_score(a: models.Item, b: models.Item) -> tuple[float, dict]:
    emb = get_embedder()
    c = emb.calib
    txt = _calibrate(_cos(a.text_embedding, b.text_embedding), c["txt_txt"])
    img = _calibrate(_cos(a.image_embedding, b.image_embedding), c["img_img"])

    cross = None
    if emb.cross_modal:
        if a.image_embedding is not None and b.image_embedding is None:
            cross = _calibrate(_cos(a.image_embedding, b.text_embedding), c["img_txt"])
        elif b.image_embedding is not None and a.image_embedding is None:
            cross = _calibrate(_cos(b.image_embedding, a.text_embedding), c["img_txt"])

    txt = txt if txt is not None else 0.0
    if img is not None:
        score, mode = emb.image_weight * img + (1 - emb.image_weight) * txt, "image-image"
    elif cross is not None:
        score, mode = 0.6 * cross + 0.4 * txt, "image-text"
    else:
        score, mode = txt, "text-text"
    return score, {"mode": mode, "image": img, "cross": cross, "text": txt}


def _colours(item: models.Item) -> set[str]:
    return _words(item.colour) or (_words(item.title) & COLOUR_WORDS)


def details_score(lost: models.Item, found: models.Item) -> tuple[float, dict]:
    # colour
    lc, fc = _colours(lost), _colours(found)
    colour = (1.0 if lc & fc else 0.0) if lc and fc else None

    # brand / model
    if lost.brand and found.brand:
        lb, fb = _words(lost.brand), _words(found.brand)
        if lb == fb:
            brand = 1.0
        elif lb & fb:
            brand = 0.5
        else:
            brand = 0.0
    else:
        brand = None

    # date proximity: a found date well BEFORE the lost date is suspicious
    if lost.event_date and found.event_date:
        gap = (found.event_date - lost.event_date).days
        if gap < -2:
            date = 0.0
        else:
            date = max(0.0, 1.0 - abs(gap) / config.DATE_WINDOW_DAYS)
    else:
        date = None

    # location: pins if both have them, else overlap of place words
    if lost.lat is not None and lost.lng is not None and found.lat is not None and found.lng is not None:
        km = _haversine_km(lost.lat, lost.lng, found.lat, found.lng)
        location = max(0.0, 1.0 - km / config.DISTANCE_WINDOW_KM)
        loc_mode = f"{km:.2f} km apart"
    else:
        lw = _words(lost.campus_location) | _words(lost.location_text)
        fw = _words(found.campus_location) | _words(found.location_text)
        stop = {"the", "near", "at", "in", "on", "block", "building", "room", "floor", "a", "of"}
        lw, fw = lw - stop, fw - stop
        if lw and fw:
            location = len(lw & fw) / len(lw | fw)
            location = min(1.0, location * 2)  # be generous: half the words shared = full score
            loc_mode = "place-name overlap"
        else:
            location = None
            loc_mode = "no location data"

    known = [v for v in (colour, brand, date, location) if v is not None]
    score = sum(known) / len(known) if known else 0.0
    return score, {"colour": colour, "brand": brand, "date": date, "location": location, "location_mode": loc_mode,
                   "known": len(known)}


def score_pair(lost: models.Item, found: models.Item) -> dict:
    sem, sem_b = semantic_score(lost, found)
    det, det_b = details_score(lost, found)
    sem_w = config.SEMANTIC_WEIGHT
    det_w = config.DETAILS_WEIGHT * det_b["known"] / 4
    total = (sem_w * sem + det_w * det) / ((sem_w + det_w) or 1.0)
    return {
        "score": round(total, 4),
        "semantic_score": round(sem, 4),
        "details_score": round(det, 4),
        "breakdown": {"semantic": sem_b, "details": det_b,
                      "weights": {"semantic": sem_w, "details": round(det_w, 4)}},
    }


def candidates_for(db: Session, item: models.Item) -> list[models.Item]:
    other_type = "found" if item.type == "lost" else "lost"
    q = db.query(models.Item).filter(models.Item.type == other_type, models.Item.status == "open",
                                     models.Item.owner_id != item.owner_id)
    if item.category != "other":
        kinds = {item.category, "other"}.union(*(g for g in models.RELATED_CATEGORIES if item.category in g))
        q = q.filter(models.Item.category.in_(kinds))
    return q.all()


# --- main entry point -------------------------------------------------------
def _ensure_current(item: models.Item) -> None:
    """Re-embed an item whose vectors came from an older embedder version."""
    if item.embedder != get_embedder().version:
        embed_item(item)


def _drop_match(db: Session, m: models.Match) -> None:
    db.query(models.Notification).filter_by(kind="match", link=f"/matches/{m.id}").delete()
    db.delete(m)


def run_matching(db: Session, item: models.Item, notify_users: bool = True) -> list[models.Match]:
    """(Re)compute matches for one item, sync them to the DB, return top-K sorted."""
    _ensure_current(item)
    is_lost = item.type == "lost"
    scores = {}
    for other in candidates_for(db, item):
        _ensure_current(other)
        s = score_pair(item, other) if is_lost else score_pair(other, item)
        if s["score"] >= config.MIN_MATCH_SCORE:
            scores[other.id] = (other, s)

    # Refresh stored pairs, and drop those that no longer match. Pairs with a chat
    # or claim are kept, and so are pairs whose other post is resolved or removed.
    col = models.Match.lost_item_id if is_lost else models.Match.found_item_id
    existing = {}
    for m in db.query(models.Match).filter(col == item.id).all():
        other = m.found_item if is_lost else m.lost_item
        if other.id in scores:
            existing[other.id] = m
            _store_score(m, scores[other.id][1])
        elif item.status == other.status == "open" and not m.messages and not m.claims:
            _drop_match(db, m)

    top = sorted(scores.values(), key=lambda r: r[1]["score"], reverse=True)[: config.TOP_K_MATCHES]
    out = []
    for other, s in top:
        m = existing.get(other.id)
        if m is None:
            lost_id, found_id = (item.id, other.id) if is_lost else (other.id, item.id)
            m = models.Match(lost_item_id=lost_id, found_item_id=found_id)
            _store_score(m, s)
            db.add(m)
            db.flush()
            if (notify_users and s["score"] >= config.NOTIFY_MATCH_SCORE
                    and s["semantic_score"] >= config.NOTIFY_MIN_SEMANTIC):
                _notify_match(db, item, other, m)
        out.append(m)
    db.commit()
    return out


def _store_score(m: models.Match, s: dict) -> None:
    m.score, m.semantic_score, m.details_score, m.breakdown = (
        s["score"], s["semantic_score"], s["details_score"], s["breakdown"])
    m.updated_at = datetime.utcnow()


def _notify_match(db: Session, item: models.Item, other: models.Item, m: models.Match) -> None:
    pct = int(round(m.score * 100))
    notify(db, other.owner_id, "match", f"Possible match ({pct}%) for “{other.title}”",
           f"A new {item.type} post “{item.title}” looks like it could be yours/theirs.",
           f"/matches/{m.id}")
    notify(db, item.owner_id, "match", f"Possible match ({pct}%) for “{item.title}”",
           f"We found an existing {other.type} post “{other.title}” that looks similar.",
           f"/matches/{m.id}")


def rematch_all(db: Session) -> int:
    """Re-score every open item (used by admin after changing weights or embedder)."""
    n = 0
    for item in db.query(models.Item).filter(models.Item.status == "open", models.Item.type == "lost").all():
        n += len(run_matching(db, item, notify_users=False))
    return n
