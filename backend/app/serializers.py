"""Shared helpers for turning ORM objects into API responses."""
from sqlalchemy import func
from sqlalchemy.orm import Session

from . import models, schemas
from .services.storage import photo_url


def item_out(db: Session, item: models.Item, with_matches: bool = True) -> schemas.ItemOut:
    match_count, best = 0, None
    if with_matches:
        col = models.Match.lost_item_id if item.type == "lost" else models.Match.found_item_id
        other = models.Match.found_item if item.type == "lost" else models.Match.lost_item
        row = (db.query(func.count(models.Match.id), func.max(models.Match.score))
               .filter(col == item.id, other.has(models.Item.status != "removed")).one())
        match_count, best = int(row[0] or 0), (float(row[1]) if row[1] is not None else None)
    return schemas.ItemOut(
        id=item.id, type=item.type, status=item.status, title=item.title, category=item.category,
        description=item.description or "", colour=item.colour, brand=item.brand, marks=item.marks,
        has_serial=bool(item.serial_number), event_date=item.event_date,
        location_text=item.location_text, campus_location=item.campus_location, lat=item.lat, lng=item.lng,
        owner=schemas.UserPublic.model_validate(item.owner),
        photos=[schemas.PhotoOut(id=p.id, url=photo_url(p)) for p in item.photos],
        created_at=item.created_at, resolved_at=item.resolved_at,
        match_count=match_count, best_match_score=best,
    )


def match_out(db: Session, m: models.Match, viewer: models.User | None, for_item_id: int | None = None) -> schemas.MatchOut:
    lost = item_out(db, m.lost_item, with_matches=False)
    found = item_out(db, m.found_item, with_matches=False)
    other = None
    if for_item_id is not None:
        other = found if for_item_id == m.lost_item_id else lost
    elif viewer is not None:
        if m.lost_item.owner_id == viewer.id:
            other = found
        elif m.found_item.owner_id == viewer.id:
            other = lost

    accepted = next((c for c in m.claims if c.status == "accepted"), None)
    latest = m.claims[-1] if m.claims else None
    contact = None
    if accepted and viewer is not None and viewer.id in (m.lost_item.owner_id, m.found_item.owner_id, ):
        lo, fo = m.lost_item.owner, m.found_item.owner
        contact = {
            "lost_owner": {"name": lo.name, "email": lo.email, "phone": lo.phone},
            "found_owner": {"name": fo.name, "email": fo.email, "phone": fo.phone},
        }
    elif accepted and viewer is not None and viewer.is_admin:
        lo, fo = m.lost_item.owner, m.found_item.owner
        contact = {
            "lost_owner": {"name": lo.name, "email": lo.email, "phone": lo.phone},
            "found_owner": {"name": fo.name, "email": fo.email, "phone": fo.phone},
        }
    last_message = last_claim = None
    if viewer is not None and is_participant(m, viewer):
        msg = (db.query(models.Message).filter(models.Message.match_id == m.id)
               .order_by(models.Message.id.desc()).first())
        if msg:
            last_message = {"sender_id": msg.sender_id, "body": msg.body, "created_at": msg.created_at}
        if latest:
            last_claim = {"claimant_id": latest.claimant_id, "status": latest.status, "text": latest.verification_text}
    return schemas.MatchOut(
        id=m.id, score=m.score, semantic_score=m.semantic_score, details_score=m.details_score,
        breakdown=m.breakdown, lost_item=lost, found_item=found, other_item=other,
        claim_status=latest.status if latest else None, contact=contact, created_at=m.created_at,
        last_message=last_message, last_claim=last_claim,
    )


def is_participant(m: models.Match, user: models.User) -> bool:
    return user.is_admin or user.id in (m.lost_item.owner_id, m.found_item.owner_id)
