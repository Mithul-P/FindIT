"""
Matching engine.

For a LOST item we compare against every OPEN FOUND item (and vice versa) and
produce a score in 0..1:

    score = SEMANTIC_WEIGHT * semantic + DETAILS_WEIGHT * details      (0.6 / 0.4)

semantic  -> cosine similarity of CLIP embeddings, calibrated to 0..1
              * both have photos      : 0.7 * image<->image + 0.3 * text<->text
              * one side has photos   : 0.6 * image<->text  + 0.4 * text<->text  (CLIP only)
              * no photos at all      : text<->text
details   -> mean of four signals, each 0..1
              * colour   : same colour word -> 1, different -> 0, missing -> 0.5
              * brand    : same -> 1, token overlap -> 0.5, different -> 0, missing -> 0.5
              * date     : 1 - gap_days / DATE_WINDOW_DAYS (found should not precede lost by > 2 days)
              * location : map pins -> 1 - km / DISTANCE_WINDOW_KM, else word overlap of place names

Hard rule: categories must match (unless one of them is "other").
Results are stored in the `matches` table (upserted) and the best ones trigger
in-app notifications for both owners.
"""
from __future__ import annotations

import logging
import math
import re
from datetime import datetime

import numpy as np
from sqlalchemy import or_
from sqlalchemy.orm import Session

from .. import config, models
from .embedder import get_embedder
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
        score, mode = 0.7 * img + 0.3 * txt, "image-image"
    elif cross is not None:
        score, mode = 0.6 * cross + 0.4 * txt, "image-text"
    else:
        score, mode = txt, "text-text"
    return score, {"mode": mode, "image": img, "cross": cross, "text": txt}


def details_score(lost: models.Item, found: models.Item) -> tuple[float, dict]:
    # colour
    if lost.colour and found.colour:
        lc, fc = _words(lost.colour), _words(found.colour)
        colour = 1.0 if (lc & fc) else 0.0
    else:
        colour = 0.5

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
        brand = 0.5

    # date proximity: a found date well BEFORE the lost date is suspicious
    if lost.event_date and found.event_date:
        gap = (found.event_date - lost.event_date).days
        if gap < -2:
            date = 0.0
        else:
            date = max(0.0, 1.0 - abs(gap) / config.DATE_WINDOW_DAYS)
    else:
        date = 0.5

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
            location = 0.5
            loc_mode = "no location data"

    score = (colour + brand + date + location) / 4.0
    return score, {"colour": colour, "brand": brand, "date": date, "location": location, "location_mode": loc_mode}


def score_pair(lost: models.Item, found: models.Item) -> dict:
    sem, sem_b = semantic_score(lost, found)
    det, det_b = details_score(lost, found)
    total = config.SEMANTIC_WEIGHT * sem + config.DETAILS_WEIGHT * det
    return {
        "score": round(total, 4),
        "semantic_score": round(sem, 4),
        "details_score": round(det, 4),
        "breakdown": {"semantic": sem_b, "details": det_b,
                      "weights": {"semantic": config.SEMANTIC_WEIGHT, "details": config.DETAILS_WEIGHT}},
    }


def candidates_for(db: Session, item: models.Item) -> list[models.Item]:
    other_type = "found" if item.type == "lost" else "lost"
    q = db.query(models.Item).filter(models.Item.type == other_type, models.Item.status == "open")
    if item.category != "other":
        q = q.filter(or_(models.Item.category == item.category, models.Item.category == "other"))
    return q.all()


# --- main entry point -------------------------------------------------------
def _ensure_current(item: models.Item) -> None:
    """Re-embed an item whose vectors came from an older embedder version."""
    if item.embedder != get_embedder().version:
        embed_item(item)


def run_matching(db: Session, item: models.Item, notify_users: bool = True) -> list[models.Match]:
    """(Re)compute matches for one item, upsert into DB, return top-K sorted."""
    _ensure_current(item)
    results = []
    for other in candidates_for(db, item):
        _ensure_current(other)
        s = score_pair(item, other) if item.type == "lost" else score_pair(other, item)
        if s["score"] < config.MIN_MATCH_SCORE:
            continue
        results.append((other, s))
    results.sort(key=lambda r: r[1]["score"], reverse=True)
    results = results[: config.TOP_K_MATCHES]

    out = []
    for other, s in results:
        lost_id, found_id = (item.id, other.id) if item.type == "lost" else (other.id, item.id)
        m = db.query(models.Match).filter_by(lost_item_id=lost_id, found_item_id=found_id).first()
        is_new = m is None
        if is_new:
            m = models.Match(lost_item_id=lost_id, found_item_id=found_id)
            db.add(m)
        m.score, m.semantic_score, m.details_score, m.breakdown = (
            s["score"], s["semantic_score"], s["details_score"], s["breakdown"])
        m.updated_at = datetime.utcnow()
        db.flush()
        out.append(m)

        if notify_users and is_new and s["score"] >= config.NOTIFY_MATCH_SCORE:
            pct = int(round(s["score"] * 100))
            notify(db, other.owner_id, "match", f"Possible match ({pct}%) for “{other.title}”",
                   f"A new {item.type} post “{item.title}” looks like it could be yours/theirs.",
                   f"/matches/{m.id}")
            notify(db, item.owner_id, "match", f"Possible match ({pct}%) for “{item.title}”",
                   f"We found an existing {other.type} post “{other.title}” that looks similar.",
                   f"/matches/{m.id}")
    db.commit()
    return out


def rematch_all(db: Session) -> int:
    """Re-score every open item (used by admin after changing weights or embedder)."""
    n = 0
    for item in db.query(models.Item).filter(models.Item.status == "open", models.Item.type == "lost").all():
        n += len(run_matching(db, item, notify_users=False))
    return n
