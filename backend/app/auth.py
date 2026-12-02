"""Password hashing + JWT helpers + FastAPI auth dependencies."""
import hashlib
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from . import config, models
from .database import get_db

_bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def _password_version(user: models.User) -> str:
    """Changes whenever the password changes, so a reset logs out old sessions."""
    return hashlib.sha256(user.password_hash.encode()).hexdigest()[:12]


def create_access_token(user: models.User) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=config.ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {"sub": str(user.id), "pv": _password_version(user), "exp": expire}
    return jwt.encode(payload, config.SECRET_KEY, algorithm="HS256")


def _decode(token: str) -> tuple[int, str | None] | None:
    try:
        payload = jwt.decode(token, config.SECRET_KEY, algorithms=["HS256"])
        return int(payload["sub"]), payload.get("pv")
    except (jwt.PyJWTError, KeyError, ValueError):
        return None


def get_current_user_optional(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> models.User | None:
    if creds is None:
        return None
    decoded = _decode(creds.credentials)
    if decoded is None:
        return None
    user_id, pv = decoded
    user = db.get(models.User, user_id)
    # Tokens from before this check have no "pv"; they keep working until they expire.
    if user is None or (pv is not None and pv != _password_version(user)):
        return None
    return user


def get_current_user(user: models.User | None = Depends(get_current_user_optional)) -> models.User:
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Login required")
    return user


def get_admin_user(user: models.User = Depends(get_current_user)) -> models.User:
    if not user.is_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin only")
    return user
