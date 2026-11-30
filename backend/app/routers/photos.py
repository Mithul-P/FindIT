"""Serves item photos stored in the database."""
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from .. import models
from ..database import get_db

router = APIRouter(prefix="/api/photos", tags=["photos"])


@router.get("/{photo_id}")
def get_photo(photo_id: int, db: Session = Depends(get_db)):
    photo = db.get(models.Photo, photo_id)
    if not photo or not photo.data or photo.item.status == "removed":
        raise HTTPException(404, "Photo not found")
    # Photos never change once stored (edits add new rows), so cache hard.
    return Response(content=photo.data, media_type=photo.content_type or "image/jpeg",
                    headers={"Cache-Control": "public, max-age=31536000, immutable"})
