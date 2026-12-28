"""Item CRUD + photo upload + per-item matching."""
from __future__ import annotations

import json
from datetime import date, datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from pydantic import ValidationError
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from .. import auth, config, models, schemas
from ..database import get_db
from ..serializers import item_out, match_out
from ..services.matching import run_matching
from ..services.storage import embed_item, save_upload

router = APIRouter(prefix="/api/items", tags=["items"])


def _parse_item_form(data: str) -> schemas.ItemBase:
    try:
        return schemas.ItemBase.model_validate(json.loads(data))
    except (json.JSONDecodeError, ValidationError) as exc:
        raise HTTPException(422, f"Invalid item data: {exc}")


@router.get("/categories")
def categories():
    return models.CATEGORIES


@router.get("", response_model=schemas.ItemList)
def list_items(
    db: Session = Depends(get_db),
    type: Optional[str] = Query(None, pattern="^(lost|found)$"),
    category: Optional[str] = None,
    status: str = Query("open", pattern="^(open|resolved|all)$"),
    q: Optional[str] = Query(None, max_length=120),
    place: Optional[str] = Query(None, max_length=160),
    days: Optional[int] = Query(None, ge=1, le=3650, description="Lost or found within the last N days"),
    page: int = Query(1, ge=1),
    page_size: int = Query(12, ge=1, le=60),
):
    query = db.query(models.Item)
    if type:
        query = query.filter(models.Item.type == type)
    if category:
        query = query.filter(models.Item.category == category.lower())
    if status != "all":
        query = query.filter(models.Item.status == status)
    else:
        query = query.filter(models.Item.status != "removed")
    if place:
        query = query.filter(func.lower(models.Item.campus_location) == place.strip().lower())
    if days:
        query = query.filter(models.Item.event_date >= date.today() - timedelta(days=days))
    if q:
        # Escape LIKE wildcards so a search for "%" or "_" is literal.
        esc = q.lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        like = f"%{esc}%"
        query = query.filter(or_(*(
            col.ilike(like, escape="\\") for col in (
                models.Item.title, models.Item.description, models.Item.brand, models.Item.colour,
                models.Item.campus_location, models.Item.location_text)
        )))
    total = query.count()
    rows = query.order_by(models.Item.created_at.desc()).offset((page - 1) * page_size).limit(page_size).all()
    return schemas.ItemList(items=[item_out(db, r) for r in rows], total=total, page=page, page_size=page_size)


@router.get("/mine", response_model=list[schemas.ItemOut])
def my_items(db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_user)):
    rows = (db.query(models.Item).filter(models.Item.owner_id == user.id, models.Item.status != "removed")
            .order_by(models.Item.created_at.desc()).all())
    return [item_out(db, r) for r in rows]


@router.post("", response_model=schemas.ItemOut, status_code=201)
def create_item(
    data: str = Form(..., description="JSON string of the item fields (see ItemBase)"),
    photos: list[UploadFile] = File(default=[]),
    db: Session = Depends(get_db),
    user: models.User = Depends(auth.get_current_user),
):
    payload = _parse_item_form(data)
    if len(photos) > config.MAX_PHOTOS_PER_ITEM:
        raise HTTPException(400, f"At most {config.MAX_PHOTOS_PER_ITEM} photos per post")

    item = models.Item(owner_id=user.id, **payload.model_dump())
    db.add(item)
    db.flush()

    images = []
    for f in photos:
        if not f.filename:
            continue
        name, data, img = save_upload(f)
        db.add(models.Photo(item_id=item.id, filename=name, data=data))
        images.append(img)
    db.flush()

    embed_item(item, images)
    db.commit()
    db.refresh(item)

    run_matching(db, item)          # auto-match on every new post
    db.refresh(item)
    return item_out(db, item)


@router.get("/{item_id}", response_model=schemas.ItemOut)
def get_item(item_id: int, db: Session = Depends(get_db)):
    item = db.get(models.Item, item_id)
    if not item or item.status == "removed":
        raise HTTPException(404, "Item not found")
    return item_out(db, item)


@router.put("/{item_id}", response_model=schemas.ItemOut)
def update_item(
    item_id: int,
    data: str = Form(...),
    photos: list[UploadFile] = File(default=[]),
    remove_photo_ids: str = Form("[]"),
    db: Session = Depends(get_db),
    user: models.User = Depends(auth.get_current_user),
):
    item = db.get(models.Item, item_id)
    if not item or item.status == "removed":
        raise HTTPException(404, "Item not found")
    if item.owner_id != user.id and not user.is_admin:
        raise HTTPException(403, "Not your post")
    payload = _parse_item_form(data)
    fields = payload.model_dump()
    if fields["serial_number"] is None:
        del fields["serial_number"]  # the form can't show the private serial, so blank means keep it
    for k, v in fields.items():
        setattr(item, k, v)

    try:
        remove_ids = set(json.loads(remove_photo_ids or "[]"))
    except json.JSONDecodeError:
        remove_ids = set()
    for p in list(item.photos):
        if p.id in remove_ids:
            db.delete(p)
    db.flush()
    if len(item.photos) + len([f for f in photos if f.filename]) > config.MAX_PHOTOS_PER_ITEM:
        raise HTTPException(400, f"At most {config.MAX_PHOTOS_PER_ITEM} photos per post")
    for f in photos:
        if f.filename:
            name, data, _ = save_upload(f)
            db.add(models.Photo(item_id=item.id, filename=name, data=data))
    db.flush()
    db.refresh(item)
    embed_item(item)
    db.commit()
    run_matching(db, item)
    db.refresh(item)
    return item_out(db, item)


@router.delete("/{item_id}", status_code=204)
def delete_item(item_id: int, db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_user)):
    item = db.get(models.Item, item_id)
    if not item or item.status == "removed":
        raise HTTPException(404, "Item not found")
    if item.owner_id != user.id and not user.is_admin:
        raise HTTPException(403, "Not your post")
    item.status = "removed"
    db.commit()


@router.post("/{item_id}/resolve", response_model=schemas.ItemOut)
def resolve_item(item_id: int, db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_user)):
    item = db.get(models.Item, item_id)
    if not item or item.status == "removed":
        raise HTTPException(404, "Item not found")
    if item.owner_id != user.id and not user.is_admin:
        raise HTTPException(403, "Not your post")
    item.status = "resolved"
    item.resolved_at = datetime.utcnow()
    db.commit()
    db.refresh(item)
    return item_out(db, item)


@router.get("/{item_id}/matches", response_model=list[schemas.MatchOut])
def item_matches(item_id: int, db: Session = Depends(get_db),
                 viewer: models.User | None = Depends(auth.get_current_user_optional)):
    item = db.get(models.Item, item_id)
    if not item or item.status == "removed":
        raise HTTPException(404, "Item not found")
    col = models.Match.lost_item_id if item.type == "lost" else models.Match.found_item_id
    other = models.Match.found_item if item.type == "lost" else models.Match.lost_item
    rows = (db.query(models.Match).filter(col == item.id, other.has(models.Item.status != "removed"))
            .order_by(models.Match.score.desc()).limit(config.TOP_K_MATCHES).all())
    return [match_out(db, m, viewer, for_item_id=item.id) for m in rows]


@router.post("/{item_id}/matches/run", response_model=list[schemas.MatchOut])
def rerun_matches(item_id: int, db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_user)):
    """The 'Find matches' button: re-score this item against all open opposite posts."""
    item = db.get(models.Item, item_id)
    if not item or item.status == "removed":
        raise HTTPException(404, "Item not found")
    if item.owner_id != user.id and not user.is_admin:
        raise HTTPException(403, "Not your post")
    if item.text_embedding is None:
        embed_item(item)
        db.commit()
    rows = run_matching(db, item)
    return [match_out(db, m, user, for_item_id=item.id) for m in rows]
