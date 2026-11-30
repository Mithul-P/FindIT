"""Match threads: view a match, chat inside it, make and decide claims."""
from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session

from .. import auth, models, schemas
from ..database import get_db
from ..serializers import is_participant, match_out
from ..services.notify import notify

router = APIRouter(prefix="/api/matches", tags=["matches"])


def _load(db: Session, match_id: int, user: models.User) -> models.Match:
    m = db.get(models.Match, match_id)
    if not m:
        raise HTTPException(404, "Match not found")
    if not is_participant(m, user):
        raise HTTPException(403, "You are not part of this match")
    return m


def _other_party(m: models.Match, user: models.User) -> int:
    return m.found_item.owner_id if user.id == m.lost_item.owner_id else m.lost_item.owner_id


@router.get("/mine", response_model=list[schemas.MatchOut])
def my_matches(db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_user)):
    rows = (db.query(models.Match).join(models.Item, models.Match.lost_item_id == models.Item.id)
            .filter(or_(models.Match.lost_item.has(owner_id=user.id), models.Match.found_item.has(owner_id=user.id)))
            .filter(models.Match.lost_item.has(models.Item.status != "removed"),
                    models.Match.found_item.has(models.Item.status != "removed"))
            .order_by(models.Match.updated_at.desc()).all())
    return [match_out(db, m, user) for m in rows]


@router.get("/{match_id}", response_model=schemas.MatchOut)
def get_match(match_id: int, db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_user)):
    return match_out(db, _load(db, match_id, user), user)


# --- messages --------------------------------------------------------------
@router.get("/{match_id}/messages", response_model=list[schemas.MessageOut])
def list_messages(match_id: int, db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_user)):
    m = _load(db, match_id, user)
    return m.messages


@router.post("/{match_id}/messages", response_model=schemas.MessageOut, status_code=201)
def send_message(match_id: int, payload: schemas.MessageCreate, db: Session = Depends(get_db),
                 user: models.User = Depends(auth.get_current_user)):
    m = _load(db, match_id, user)
    msg = models.Message(match_id=m.id, sender_id=user.id, body=payload.body.strip())
    db.add(msg)
    db.flush()
    other = _other_party(m, user)
    if other != user.id:
        notify(db, other, "message", f"New message from {user.name}",
               payload.body.strip()[:140], f"/matches/{m.id}")
    db.commit()
    db.refresh(msg)
    return msg


# --- claims ----------------------------------------------------------------
@router.get("/{match_id}/claims", response_model=list[schemas.ClaimOut])
def list_claims(match_id: int, db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_user)):
    return _load(db, match_id, user).claims


@router.post("/{match_id}/claims", response_model=schemas.ClaimOut, status_code=201)
def create_claim(match_id: int, payload: schemas.ClaimCreate, db: Session = Depends(get_db),
                 user: models.User = Depends(auth.get_current_user)):
    """The person who LOST the item claims the FOUND item (or the finder confirms).

    If the found post has a private serial number and the claimant supplies one,
    we auto-compare them and record the result for the decider to see.
    """
    m = _load(db, match_id, user)
    if any(c.status == "pending" for c in m.claims):
        raise HTTPException(409, "There is already a pending claim on this match")
    if any(c.status == "accepted" for c in m.claims):
        raise HTTPException(409, "This match has already been resolved")

    # serial check: compare claimant-provided serial to the OTHER side's private serial
    other_item = m.found_item if user.id == m.lost_item.owner_id else m.lost_item
    serial_matches = None
    if payload.serial_number and other_item.serial_number:
        serial_matches = payload.serial_number.replace(" ", "").lower() == other_item.serial_number.replace(" ", "").lower()

    claim = models.Claim(match_id=m.id, claimant_id=user.id,
                         verification_text=payload.verification_text.strip(), serial_matches=serial_matches)
    db.add(claim)
    db.flush()
    other = _other_party(m, user)
    notify(db, other, "claim", f"{user.name} claimed a match",
           "Review their verification details and accept or reject the claim.", f"/matches/{m.id}")
    db.commit()
    db.refresh(claim)
    return claim


@router.post("/{match_id}/claims/{claim_id}/decide", response_model=schemas.ClaimOut)
def decide_claim(match_id: int, claim_id: int, payload: schemas.ClaimDecision, db: Session = Depends(get_db),
                 user: models.User = Depends(auth.get_current_user)):
    m = _load(db, match_id, user)
    claim = next((c for c in m.claims if c.id == claim_id), None)
    if not claim:
        raise HTTPException(404, "Claim not found")
    if claim.status != "pending":
        raise HTTPException(409, "Claim already decided")
    if claim.claimant_id == user.id and not user.is_admin:
        raise HTTPException(403, "You cannot decide your own claim")

    claim.status = payload.decision
    claim.decision_note = payload.note
    claim.decided_at = datetime.utcnow()
    if payload.decision == "accepted":
        now = datetime.utcnow()
        for it in (m.lost_item, m.found_item):
            it.status = "resolved"
            it.resolved_at = now
        notify(db, claim.claimant_id, "claim_decision", "Your claim was accepted 🎉",
               "Contact details are now visible in the match thread.", f"/matches/{m.id}")
    else:
        notify(db, claim.claimant_id, "claim_decision", "Your claim was rejected",
               payload.note or "The other party did not accept the verification.", f"/matches/{m.id}")
    db.commit()
    db.refresh(claim)
    return claim
