import hashlib
import hmac
import logging
import secrets
from datetime import datetime, timedelta
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import auth, config, models, schemas
from ..database import get_db
from ..services import email as mailer

router = APIRouter(prefix="/api/auth", tags=["auth"])
log = logging.getLogger("findit.auth")

MAX_CODE_ATTEMPTS = 5
GENERIC_OK = {"ok": True}


# --- one-time email tokens -----------------------------------------------------
def _hash(secret: str) -> str:
    return hmac.new(config.SECRET_KEY.encode(), secret.encode(), hashlib.sha256).hexdigest()


def _latest(db: Session, user: models.User, purpose: str) -> models.EmailToken | None:
    return (db.query(models.EmailToken)
            .filter_by(user_id=user.id, purpose=purpose)
            .order_by(models.EmailToken.id.desc()).first())


def _cooling_down(db: Session, user: models.User, purpose: str) -> bool:
    last = _latest(db, user, purpose)
    return bool(last and (datetime.utcnow() - last.created_at).total_seconds() < config.EMAIL_RESEND_COOLDOWN_SECONDS)


def _issue(db: Session, user: models.User, purpose: str, secret: str, minutes: int) -> None:
    now = datetime.utcnow()
    # Only the newest code / link works.
    (db.query(models.EmailToken)
     .filter_by(user_id=user.id, purpose=purpose, used_at=None)
     .update({"used_at": now}))
    db.add(models.EmailToken(user_id=user.id, purpose=purpose, token_hash=_hash(secret),
                             expires_at=now + timedelta(minutes=minutes)))
    db.commit()


def _send_code(db: Session, user: models.User, force: bool = False) -> bool:
    """Email a fresh 6-digit code. Returns False if skipped (cooldown) or sending failed."""
    if not force and _cooling_down(db, user, "verify"):
        return False
    code = f"{secrets.randbelow(1_000_000):06d}"
    _issue(db, user, "verify", code, config.VERIFY_CODE_MINUTES)
    try:
        mailer.send_verification_code(user.email, user.name, code)
        return True
    except mailer.EmailError:
        return False


def _logged_in(user: models.User) -> schemas.AuthResponse:
    return schemas.AuthResponse(access_token=auth.create_access_token(user), user=schemas.UserOut.model_validate(user))


def _pending(user: models.User, sent: bool) -> schemas.AuthResponse:
    return schemas.AuthResponse(verification_required=True, email=user.email, email_sent=sent)


# --- sign up / log in ------------------------------------------------------------
@router.post("/register", response_model=schemas.AuthResponse, status_code=201)
def register(payload: schemas.UserCreate, db: Session = Depends(get_db)):
    email = payload.email.lower()
    user = db.query(models.User).filter(models.User.email == email).first()
    if user and (user.email_verified or not config.REQUIRE_EMAIL_VERIFICATION):
        raise HTTPException(409, "An account with that email already exists. Log in, or use 'Forgot password'.")
    if user:
        # Never verified: whoever can read the inbox gets to claim the address.
        user.name, user.phone = payload.name.strip(), payload.phone
        user.password_hash = auth.hash_password(payload.password)
    else:
        user = models.User(
            name=payload.name.strip(), email=email, phone=payload.phone,
            password_hash=auth.hash_password(payload.password),
            email_verified=not config.REQUIRE_EMAIL_VERIFICATION,
        )
        db.add(user)
    db.commit()
    db.refresh(user)
    if user.email_verified:
        return _logged_in(user)
    return _pending(user, _send_code(db, user, force=True))


@router.post("/login", response_model=schemas.AuthResponse)
def login(payload: schemas.UserLogin, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.email == payload.email.lower()).first()
    if not user or not auth.verify_password(payload.password, user.password_hash):
        raise HTTPException(401, "Invalid email or password")
    if not user.email_verified and config.REQUIRE_EMAIL_VERIFICATION:
        # Password is right but the email was never confirmed: send a code (unless one just went out).
        return _pending(user, _send_code(db, user))
    return _logged_in(user)


@router.post("/verify-email", response_model=schemas.AuthResponse)
def verify_email(payload: schemas.VerifyEmailIn, db: Session = Depends(get_db)):
    bad = HTTPException(400, "That code is wrong or has expired. Check the email or send a new code.")
    user = db.query(models.User).filter(models.User.email == payload.email.lower()).first()
    if not user:
        raise bad
    if user.email_verified:
        raise HTTPException(400, "This email is already verified. Please log in.")
    tok = _latest(db, user, "verify")
    if not tok or tok.used_at or tok.expires_at < datetime.utcnow():
        raise bad
    if tok.attempts >= MAX_CODE_ATTEMPTS:
        raise HTTPException(429, "Too many wrong codes. Send a new code and try again.")
    if not hmac.compare_digest(tok.token_hash, _hash(payload.code)):
        tok.attempts += 1
        db.commit()
        raise bad
    tok.used_at = datetime.utcnow()
    user.email_verified = True
    db.commit()
    db.refresh(user)
    return _logged_in(user)


@router.post("/resend-code")
def resend_code(payload: schemas.EmailIn, db: Session = Depends(get_db)):
    """Always answers the same way, so it can't be used to find out who has an account."""
    user = db.query(models.User).filter(models.User.email == payload.email.lower()).first()
    if user and not user.email_verified and config.REQUIRE_EMAIL_VERIFICATION:
        _send_code(db, user)
    return GENERIC_OK


# --- forgot password -------------------------------------------------------------
@router.post("/forgot-password")
def forgot_password(payload: schemas.EmailIn, db: Session = Depends(get_db)):
    if config.EMAIL_BACKEND == "none":
        raise HTTPException(503, "Password reset by email isn't set up on this site yet. Please contact the admin.")
    user = db.query(models.User).filter(models.User.email == payload.email.lower()).first()
    if user and not _cooling_down(db, user, "reset"):
        token = secrets.token_urlsafe(32)
        _issue(db, user, "reset", token, config.RESET_LINK_MINUTES)
        link = f"{config.APP_URL}/reset-password?token={quote(token)}"
        try:
            mailer.send_password_reset(user.email, user.name, link)
        except mailer.EmailError:
            pass  # logged; same answer either way so the response doesn't reveal who has an account
    return GENERIC_OK


@router.post("/reset-password", response_model=schemas.AuthResponse)
def reset_password(payload: schemas.ResetPasswordIn, db: Session = Depends(get_db)):
    tok = db.query(models.EmailToken).filter_by(token_hash=_hash(payload.token), purpose="reset").first()
    if not tok or tok.used_at or tok.expires_at < datetime.utcnow():
        raise HTTPException(400, "This reset link is invalid or has expired. Ask for a new one.")
    user = db.get(models.User, tok.user_id)
    if not user:
        raise HTTPException(400, "This reset link is invalid or has expired. Ask for a new one.")
    now = datetime.utcnow()
    tok.used_at = now
    (db.query(models.EmailToken).filter_by(user_id=user.id, used_at=None).update({"used_at": now}))
    user.password_hash = auth.hash_password(payload.password)
    user.email_verified = True  # they just proved they can read this inbox
    db.commit()
    db.refresh(user)
    return _logged_in(user)  # new token; tokens issued with the old password stop working


@router.get("/me", response_model=schemas.UserOut)
def me(user: models.User = Depends(auth.get_current_user)):
    return user
