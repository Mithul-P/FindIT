"""Admin dashboard endpoints."""
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from .. import auth, models, schemas
from ..database import get_db
from ..serializers import item_out, match_out
from ..services.embedder import get_embedder
from ..services.matching import rematch_all

router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(auth.get_admin_user)])


@router.get("/stats", response_model=schemas.AdminStats)
def stats(db: Session = Depends(get_db)):
    emb = get_embedder()
    q = db.query(models.Item)
    return schemas.AdminStats(
        users=db.query(models.User).count(),
        items_lost_open=q.filter_by(type="lost", status="open").count(),
        items_found_open=q.filter_by(type="found", status="open").count(),
        items_resolved=q.filter_by(status="resolved").count(),
        matches=db.query(models.Match).count(),
        claims_pending=db.query(models.Claim).filter_by(status="pending").count(),
        embedder=emb.name, device=emb.device,
    )


@router.get("/items", response_model=list[schemas.ItemOut])
def all_items(db: Session = Depends(get_db), status: str = Query("all")):
    q = db.query(models.Item)
    if status != "all":
        q = q.filter(models.Item.status == status)
    return [item_out(db, i) for i in q.order_by(models.Item.created_at.desc()).limit(500).all()]


@router.get("/matches", response_model=list[schemas.MatchOut])
def all_matches(db: Session = Depends(get_db), admin: models.User = Depends(auth.get_admin_user)):
    rows = db.query(models.Match).order_by(models.Match.score.desc()).limit(500).all()
    return [match_out(db, m, admin) for m in rows]


@router.get("/claims", response_model=list[schemas.ClaimOut])
def all_claims(db: Session = Depends(get_db)):
    return db.query(models.Claim).order_by(models.Claim.created_at.desc()).limit(500).all()


@router.get("/users", response_model=list[schemas.UserOut])
def all_users(db: Session = Depends(get_db)):
    return db.query(models.User).order_by(models.User.created_at.desc()).all()


@router.delete("/items/{item_id}", status_code=204)
def remove_item(item_id: int, db: Session = Depends(get_db)):
    item = db.get(models.Item, item_id)
    if not item:
        raise HTTPException(404, "Item not found")
    item.status = "removed"
    db.commit()


@router.post("/items/{item_id}/resolve", response_model=schemas.ItemOut)
def resolve(item_id: int, db: Session = Depends(get_db)):
    item = db.get(models.Item, item_id)
    if not item:
        raise HTTPException(404, "Item not found")
    item.status, item.resolved_at = "resolved", datetime.utcnow()
    db.commit()
    db.refresh(item)
    return item_out(db, item)


@router.post("/rematch")
def rematch(db: Session = Depends(get_db)):
    """Recompute every open lost item's matches (e.g. after tuning weights)."""
    return {"matches": rematch_all(db)}
