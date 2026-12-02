"""In-app notifications (account emails live in services/email.py)."""
from sqlalchemy.orm import Session

from .. import models


def notify(db: Session, user_id: int, kind: str, title: str, body: str = "", link: str | None = None) -> models.Notification:
    n = models.Notification(user_id=user_id, kind=kind, title=title, body=body, link=link)
    db.add(n)
    db.flush()
    return n
