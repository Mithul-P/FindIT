from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import auth, models, schemas
from ..database import get_db

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


@router.get("", response_model=list[schemas.NotificationOut])
def list_notifications(db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_user)):
    return (db.query(models.Notification).filter(models.Notification.user_id == user.id)
            .order_by(models.Notification.created_at.desc()).limit(50).all())


@router.get("/unread-count")
def unread_count(db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_user)):
    n = db.query(models.Notification).filter(models.Notification.user_id == user.id, models.Notification.read.is_(False)).count()
    return {"unread": n}


@router.post("/{notification_id}/read", response_model=schemas.NotificationOut)
def mark_read(notification_id: int, db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_user)):
    n = db.query(models.Notification).filter_by(id=notification_id, user_id=user.id).first()
    if not n:
        raise HTTPException(404, "Notification not found")
    n.read = True
    db.commit()
    db.refresh(n)
    return n


@router.post("/read-all")
def mark_all_read(db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_user)):
    db.query(models.Notification).filter_by(user_id=user.id, read=False).update({"read": True})
    db.commit()
    return {"ok": True}
