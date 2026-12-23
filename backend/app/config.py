"""
Central configuration. Every value can be overridden with an environment
variable (see .env.example in the project root).
"""
import os
from pathlib import Path

from dotenv import load_dotenv

# Load a .env file from the project root or the backend folder if present.
_here = Path(__file__).resolve().parent.parent
for candidate in (_here.parent / ".env", _here / ".env"):
    if candidate.exists():
        load_dotenv(candidate)
        break


def _env(name: str, default: str) -> str:
    return os.getenv(name, default)


# --- General ---------------------------------------------------------------
APP_NAME = "FindIt — Lost & Found"
# True when running on Vercel (it sets VERCEL=1) or when PRODUCTION=1 is set by hand.
ON_VERCEL = bool(os.getenv("VERCEL"))
PRODUCTION = ON_VERCEL or _env("PRODUCTION", "0") == "1"

DEFAULT_SECRET_KEY = "change-me-in-production-please-use-a-long-random-string"
SECRET_KEY = _env("SECRET_KEY", DEFAULT_SECRET_KEY)
if PRODUCTION and (SECRET_KEY == DEFAULT_SECRET_KEY or SECRET_KEY.startswith("replace-with") or len(SECRET_KEY) < 32):
    raise RuntimeError("SECRET_KEY must be set to a random string of at least 32 characters in production.")
ACCESS_TOKEN_EXPIRE_MINUTES = int(_env("ACCESS_TOKEN_EXPIRE_MINUTES", "10080"))  # 7 days
CORS_ORIGINS = [o.strip() for o in _env("CORS_ORIGINS", "http://localhost:5173,http://localhost:3000,http://localhost").split(",") if o.strip()]
# On Vercel the frontend and API share one domain, so CORS is not needed, but
# allow the deployment's own URLs anyway (useful for preview deployments).
for _v in ("VERCEL_URL", "VERCEL_BRANCH_URL", "VERCEL_PROJECT_PRODUCTION_URL"):
    if os.getenv(_v):
        CORS_ORIGINS.append(f"https://{os.getenv(_v)}")

# --- Database --------------------------------------------------------------
# SQLite by default. For PostgreSQL set e.g.
#   DATABASE_URL=postgresql+psycopg2://user:pass@localhost:5432/lostfound
# On Vercel, the Neon (Postgres) integration provides DATABASE_URL / POSTGRES_URL.
DATABASE_URL = (os.getenv("DATABASE_URL") or os.getenv("POSTGRES_URL")
                or f"sqlite:///{(_here / 'lostfound.db').as_posix()}")
# Hosted Postgres URLs use postgres:// or postgresql://; SQLAlchemy needs the driver named.
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = "postgresql+psycopg2://" + DATABASE_URL[len("postgres://"):]
elif DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = "postgresql+psycopg2://" + DATABASE_URL[len("postgresql://"):]
if ON_VERCEL and DATABASE_URL.startswith("sqlite"):
    raise RuntimeError("No database configured. Connect a Postgres database (e.g. Neon) to the Vercel project.")

# --- Uploads ---------------------------------------------------------------
# Photos are stored in the database (see models.Photo), so there is no upload folder.
MAX_PHOTOS_PER_ITEM = int(_env("MAX_PHOTOS_PER_ITEM", "3"))
MAX_UPLOAD_MB = int(_env("MAX_UPLOAD_MB", "8"))
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}

# --- Machine learning ------------------------------------------------------
# EMBEDDER = "clip"      -> OpenAI CLIP ViT-B/32 through open_clip (default)
# EMBEDDER = "clip-onnx" -> the same model in 8-bit ONNX form, without PyTorch
#                           (run download_model.py first; default on Vercel)
# EMBEDDER = "simple"    -> lightweight colour-histogram + hashed-text fallback
#                        (used automatically if CLIP cannot be loaded)
EMBEDDER = _env("EMBEDDER", "clip-onnx" if ON_VERCEL else "clip").lower()
MODEL_DIR = _here / "models"
CLIP_MODEL = _env("CLIP_MODEL", "ViT-B-32")
CLIP_PRETRAINED = _env("CLIP_PRETRAINED", "openai")
# "auto" picks CUDA when available, otherwise CPU. Force with "cpu" / "cuda".
DEVICE = _env("DEVICE", "auto").lower()

# --- Matching --------------------------------------------------------------
SEMANTIC_WEIGHT = float(_env("SEMANTIC_WEIGHT", "0.6"))   # image / text similarity
DETAILS_WEIGHT = float(_env("DETAILS_WEIGHT", "0.4"))     # colour, brand, date, location
TOP_K_MATCHES = int(_env("TOP_K_MATCHES", "5"))
MIN_MATCH_SCORE = float(_env("MIN_MATCH_SCORE", "0.30"))  # below this a pair is not stored
NOTIFY_MATCH_SCORE = float(_env("NOTIFY_MATCH_SCORE", "0.50"))  # notify owners above this
# Never alert on date/colour/place alone: the photo or text must also look alike.
NOTIFY_MIN_SEMANTIC = float(_env("NOTIFY_MIN_SEMANTIC", "0.50"))
DATE_WINDOW_DAYS = int(_env("DATE_WINDOW_DAYS", "30"))
DISTANCE_WINDOW_KM = float(_env("DISTANCE_WINDOW_KM", "5"))

# --- Admin bootstrap -------------------------------------------------------
# .strip(): values pasted into a dashboard often pick up a trailing space or newline.
ADMIN_EMAIL = _env("ADMIN_EMAIL", "admin@example.com").strip().lower()
ADMIN_PASSWORD = _env("ADMIN_PASSWORD", "admin123").strip()
# Never create an admin with a known password in production.
ADMIN_PASSWORD_IS_WEAK = ADMIN_PASSWORD in ("admin123", "") or len(ADMIN_PASSWORD) < 10
ADMIN_NAME = _env("ADMIN_NAME", "Site Admin")

# --- Email (verification codes + password reset links) ---------------------
# Pick ONE way to send email:
#   Gmail / any SMTP:  SMTP_HOST=smtp.gmail.com SMTP_PORT=587 SMTP_USER=you@gmail.com
#                      SMTP_PASSWORD=<16-char Google app password>
#   Resend (HTTP API): RESEND_API_KEY=re_...  (needs a verified domain to email anyone
#                      other than your own Resend account address)
# EMAIL_FROM is the sender, e.g. "FindIt <you@gmail.com>". Defaults to SMTP_USER.
# Without either, emails are printed to the server log in development, and in
# production sign-up works without verification (so nobody gets locked out).
RESEND_API_KEY = _env("RESEND_API_KEY", "").strip()
SMTP_HOST = _env("SMTP_HOST", "").strip()
SMTP_PORT = int(_env("SMTP_PORT", "587"))
SMTP_USER = _env("SMTP_USER", "").strip()
# Google shows app passwords as "abcd efgh ijkl mnop"; the spaces are not part of it.
SMTP_PASSWORD = _env("SMTP_PASSWORD", "").replace(" ", "").strip()
EMAIL_FROM = _env("EMAIL_FROM", "").strip() or (f"FindIt <{SMTP_USER}>" if SMTP_USER else "FindIt <onboarding@resend.dev>")
EMAIL_BACKEND = "resend" if RESEND_API_KEY else "smtp" if SMTP_HOST else ("none" if PRODUCTION else "console")
# Verification is on whenever email can actually be delivered (or logged in dev).
# Set REQUIRE_EMAIL_VERIFICATION=0 to turn it off.
REQUIRE_EMAIL_VERIFICATION = EMAIL_BACKEND != "none" and _env("REQUIRE_EMAIL_VERIFICATION", "1") == "1"
VERIFY_CODE_MINUTES = int(_env("VERIFY_CODE_MINUTES", "15"))
RESET_LINK_MINUTES = int(_env("RESET_LINK_MINUTES", "30"))
EMAIL_RESEND_COOLDOWN_SECONDS = int(_env("EMAIL_RESEND_COOLDOWN_SECONDS", "60"))
# Public address of the site, used in password reset links. On Vercel the
# production domain is detected automatically.
APP_URL = (_env("APP_URL", "").strip()
           or (f"https://{os.getenv('VERCEL_PROJECT_PRODUCTION_URL')}" if os.getenv("VERCEL_PROJECT_PRODUCTION_URL") else "")
           or "http://localhost:5173").rstrip("/")
