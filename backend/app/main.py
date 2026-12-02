"""
FastAPI application entry point.

Run:  uvicorn app.main:app --reload --port 8000
Docs: http://localhost:8000/docs
"""
import logging
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from sqlalchemy import inspect, text
from fastapi.middleware.cors import CORSMiddleware

from . import auth, config, models
from .database import Base, SessionLocal, engine
from .routers import admin, auth as auth_router, items, matches, notifications, photos
from .services.embedder import get_embedder

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
log = logging.getLogger("findit")


def _bootstrap_admin():
    if config.PRODUCTION and config.ADMIN_PASSWORD_IS_WEAK:
        log.warning("ADMIN_PASSWORD is missing or weak; not creating the admin account. "
                    "Set ADMIN_EMAIL and a strong ADMIN_PASSWORD (10+ characters).")
        return
    db = SessionLocal()
    try:
        user = db.query(models.User).filter_by(email=config.ADMIN_EMAIL).first()
        if not user:
            db.add(models.User(name=config.ADMIN_NAME, email=config.ADMIN_EMAIL,
                               password_hash=auth.hash_password(config.ADMIN_PASSWORD), is_admin=True))
            db.commit()
            log.info("Created admin account %s", config.ADMIN_EMAIL)
            return
        # The account may already exist: signed up through the normal form
        # before the env vars were set, or ADMIN_PASSWORD was changed later.
        # The env vars are the source of truth for the admin account.
        changed = False
        if not user.is_admin:
            user.is_admin = True
            changed = True
        if not auth.verify_password(config.ADMIN_PASSWORD, user.password_hash):
            user.password_hash = auth.hash_password(config.ADMIN_PASSWORD)
            changed = True
        if changed:
            db.commit()
            log.info("Updated admin account %s from ADMIN_EMAIL / ADMIN_PASSWORD", config.ADMIN_EMAIL)
    finally:
        db.close()


def _migrate():
    """Add columns that create_all() can't add to tables that already exist."""
    cols = {c["name"] for c in inspect(engine).get_columns("users")}
    if "email_verified" not in cols:
        default = "1" if engine.dialect.name == "sqlite" else "TRUE"
        try:
            with engine.begin() as conn:
                # Existing accounts count as verified so nobody is locked out.
                conn.execute(text(f"ALTER TABLE users ADD COLUMN email_verified BOOLEAN NOT NULL DEFAULT {default}"))
            log.info("Added users.email_verified")
        except Exception:
            # Another instance may have added it at the same moment.
            if "email_verified" not in {c["name"] for c in inspect(engine).get_columns("users")}:
                raise


_ready = False
_ready_lock = threading.Lock()


def ensure_ready():
    """Create tables + admin once per process.

    Runs lazily on the first request as well as at startup, because serverless
    platforms (Vercel) don't always run the ASGI lifespan.
    """
    global _ready
    if _ready:
        return
    with _ready_lock:
        if _ready:
            return
        Base.metadata.create_all(bind=engine)
        _migrate()
        _bootstrap_admin()
        _ready = True


@asynccontextmanager
async def lifespan(app: FastAPI):
    ensure_ready()
    emb = get_embedder()   # load the model at startup so the first request is fast
    log.info("Ready. Embedder=%s device=%s", emb.name, emb.device)
    yield


app = FastAPI(title=config.APP_NAME, version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ORIGINS, allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])

app.include_router(auth_router.router)
app.include_router(items.router)
app.include_router(matches.router)
app.include_router(notifications.router)
app.include_router(admin.router)
app.include_router(photos.router)


@app.middleware("http")
async def _init_on_first_request(request: Request, call_next):
    ensure_ready()
    return await call_next(request)


@app.get("/api/health")
def health():
    emb = get_embedder()
    return {"status": "ok", "embedder": emb.name, "device": emb.device, "cross_modal": emb.cross_modal,
            # True when an admin account is set up from ADMIN_EMAIL / ADMIN_PASSWORD (no secrets exposed).
            "admin_configured": not (config.PRODUCTION and config.ADMIN_PASSWORD_IS_WEAK),
            # Which email sender is active (resend | smtp | console | none); no secrets exposed.
            "email": config.EMAIL_BACKEND, "email_verification": config.REQUIRE_EMAIL_VERIFICATION}
