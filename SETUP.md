# FindIt — Lost & Found with ML/CV image matching

A complete web system where people post **lost** and **found** items with photos and details, and a computer-vision model (OpenAI **CLIP**) automatically matches lost reports against found items — by what the item *looks like*, plus colour, brand, date and location. Matched parties chat inside the app, verify ownership with private details, and once a claim is accepted, contact details are revealed.

| Layer | Tech |
|---|---|
| Backend / API | Python 3.11 · FastAPI · SQLAlchemy · JWT auth |
| ML / CV | CLIP ViT-B/32 via `open_clip` (offline, CPU or CUDA) · NumPy · Pillow |
| Database | SQLite by default → PostgreSQL with one env variable |
| Frontend | React 18 · Vite · plain CSS · React-Leaflet (OpenStreetMap) |
| Run | Docker Compose (`docker compose up`) **or** `start.sh` / `start.bat` |

---

## 1. Quick start

### Option A — Docker (recommended, one command)

```bash
cp .env.example .env        # optional: edit SECRET_KEY / admin password
docker compose up --build
```

* UI → **http://localhost:3000**
* API → http://localhost:8000 (interactive docs at http://localhost:8000/docs)

The first boot downloads the CLIP weights (~350 MB, one time, cached in a Docker volume) and seeds 13 demo items.

### Option B — Without Docker

Requirements: Python 3.10+, Node 18+.

```bash
./start.sh          # Linux / macOS
start.bat           # Windows
```

The script creates a virtualenv, installs CPU PyTorch + requirements, seeds demo data, and starts:

* Backend → http://localhost:8000
* Frontend (dev server with hot reload) → **http://localhost:5173**

Add `--reset` to wipe the database and reseed.

### Manual (if you prefer to see each step)

```bash
# backend
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install --index-url https://download.pytorch.org/whl/cpu torch torchvision   # CPU build
pip install -r requirements.txt
python seed.py                                          # demo data (optional)
uvicorn app.main:app --reload --port 8000

# frontend (new terminal)
cd frontend
npm install
npm run dev
```

### Demo accounts (created by `seed.py`)

| Role | Email | Password |
|---|---|---|
| Admin | admin@example.com | admin123 |
| User (lost items) | alice@example.com | password123 |
| User (found items) | bob@example.com | password123 |
| User | chen@example.com | password123 |

Change the admin credentials in `.env` (`ADMIN_EMAIL`, `ADMIN_PASSWORD`) **before** first start.

---

## 2. What the site does (user's view)

1. **Browse** (public) – Lost / Found tabs, filter by kind of item, status, and free-text search.
2. **Register / login** – required to post, message, and claim. Phone number is optional and only shown after an accepted claim.
3. **Post an item** – choose *I lost this* / *I found this*, then:
   * Title, **kind of item** (ID card, phone, laptop, electronics, calculator, bag, wallet, keys, books and notes, stationery, documents, bottle, watch or specs, clothes or shoes, other)
   * Colour, brand/model, description, distinguishing marks
   * **Serial / ID number – private**, never displayed, used only to auto-verify claims
   * Date, **place on campus** (type any name; suggestions provided), free-text location detail, and an **optional map pin** (click on the map or "use my current location")
   * Up to **3 photos**
4. **Matches** – the moment a post is saved it is matched against every open post of the opposite type. The item page shows the **top 5 matches with a % score** and a breakdown (visual, colour, brand, date, location). A **Find matches** button re-runs matching anytime.
5. **Notifications** (in-app bell) – when a strong match appears, when you get a message, when someone claims, and when a claim is decided.
6. **Match thread** – chat with the other party, then **Claim**: the claimant writes verification details (things not visible in the public post) and optionally the serial number, which is auto-compared to the other side's private serial. The other party **accepts / rejects**. On acceptance both posts become *resolved* and both parties' **email/phone are revealed** in the thread.
7. **Admin dashboard** – stats, all items (resolve / remove), all matches, all claims, users, and a *Re-run matching for all* button.

---

## 3. Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser — React + Vite"]
    UI[Pages: Home · Browse · Post · Item · Match thread · Notifications · Admin]
    Map[Leaflet / OpenStreetMap map pin]
  end

  subgraph API["FastAPI backend"]
    Auth[JWT auth]
    Items[/api/items/]
    Matches[/api/matches/]
    Notif[/api/notifications/]
    Admin[/api/admin/]
    Storage[Photo storage<br/>in the database]
  end

  subgraph ML["Matching engine"]
    Emb[Embedder<br/>CLIP ViT-B/32<br/>image → 512-d · text → 512-d]
    Score[Scorer<br/>60% semantic + 40% details]
  end

  DB[(SQLite / PostgreSQL<br/>users · items · photos · matches<br/>messages · claims · notifications)]

  UI -->|fetch /api| Auth & Items & Matches & Notif & Admin
  Items --> Storage
  Items -->|new / edited post| Emb --> Score --> DB
  Score -->|top-5 matches ≥ threshold| Notif
  Items & Matches & Notif & Admin --> DB
```

### Matching pipeline, step by step

```mermaid
sequenceDiagram
  participant U as User
  participant API as FastAPI
  participant E as CLIP embedder
  participant S as Scorer
  participant DB as Database

  U->>API: POST /api/items (details + photos)
  API->>API: save photos (EXIF-rotate, resize ≤1600px)
  API->>E: embed_text("a photo of a brown Fossil wallet, wallet. ...")
  API->>E: embed_image(photo₁..photoₙ) → averaged
  E-->>API: text vector, image vector
  API->>DB: store item + embeddings
  API->>DB: load open items of the opposite type, same or related category
  loop each candidate
    API->>S: score_pair(lost, found)
    S-->>API: semantic, details, total, breakdown
  end
  API->>DB: upsert top-5 matches (score ≥ MIN_MATCH_SCORE)
  API->>DB: notifications for both owners (score ≥ NOTIFY_MATCH_SCORE)
  API-->>U: item + match count + best score
```

---

## 4. How the ML / CV matching works

### 4.1 Embeddings (`backend/app/services/embedder.py`)

**CLIP** (Contrastive Language-Image Pre-training) maps both images and text into the *same* 512-dimensional space, where similar things are close together. That gives us three comparisons for free:

| Pair | Used when | Raw cosine range → mapped to 0–1 |
|---|---|---|
| image ↔ image | both posts have photos | 0.60 – 0.92 |
| image ↔ text | only one post has photos (the other is text-only) | 0.21 – 0.29 |
| text ↔ text | always (from the auto-generated caption) | 0.84 – 0.97 |

* Text caption is built as `"a photo of a <brand> <title>, <category>. <description> Marks: <marks>"` — CLIP was trained on captions, so phrasing details like a caption gives noticeably better similarity. Colour words are left out, because they make unrelated items look alike and colour is scored separately.
* Multiple photos are embedded separately and **averaged** into one vector.
* Model: `ViT-B-32`, weights `openai` (configurable via `CLIP_MODEL` / `CLIP_PRETRAINED`). Runs on **CUDA automatically if available**, otherwise CPU (~0.1 s per image on a laptop CPU).
* Weights download once (~350 MB) into the open_clip/torch cache and are then fully **offline**.

**Without PyTorch (`ClipOnnxEmbedder`)** — the same CLIP model in 8-bit ONNX form, about 155 MB. It is the default on Vercel. To use it locally: `cd backend && python download_model.py`, then set `EMBEDDER=clip-onnx`. On 154 photos of 29 everyday objects it picked the right one out of 29 about 90% of the time, the same as the full model, against 37% for the colour fallback.

**Fallback (`SimpleEmbedder`)** — if PyTorch/open_clip aren't installed or the weights can't be downloaded, the server logs a warning and switches to a lightweight embedder: 8×8×8 HSV colour histogram for images and hashed bag-of-words for text. Everything still works (the demo runs this way in restricted networks); matches are just less accurate and image↔text comparison isn't available. Force it with `EMBEDDER=simple`. The active embedder is shown on the home page, `/api/health`, and the admin overview.

### 4.2 Scoring (`backend/app/services/matching.py`)

```
score = weighted mean of semantic (0.6) and details (0.4)          (weights in .env)
```

**semantic** (0–1):

* both have photos → `0.7 × image↔image + 0.3 × text↔text` (`0.25 / 0.75` with the simple embedder, whose photo comparison is only colour)
* one has photos → `0.6 × image↔text + 0.4 × text↔text`
* no photos → `text↔text`

**details** = mean of up to four signals (each 0–1). Signals missing from either post are skipped, and the details weight shrinks to match:

| Signal | Rule |
|---|---|
| Colour | same colour word → 1 · different → 0 · missing on either side → skipped (colour is read from the title if the field is blank) |
| Brand / model | identical → 1 · share a word (e.g. "Apple" vs "Apple iPhone 13") → 0.5 · different → 0 · missing → skipped |
| Date | `1 − gap_days / 30`; a *found* date more than 2 days **before** the *lost* date → 0 |
| Location | both pinned → `1 − km / 5` (haversine) · else word overlap of campus place / location text · nothing → skipped |

**Hard filter:** categories must match or be related, such as phone and electronics (unless one is "other"), and your own posts are never matched with each other. Only open items are candidates. Pairs below `MIN_MATCH_SCORE` (0.30) are discarded; the top `TOP_K_MATCHES` (5) are saved to the `matches` table with the full breakdown so the UI can show *why* it matched. New matches above `NOTIFY_MATCH_SCORE` (0.50) notify both owners, as long as the photo/text similarity is at least `NOTIFY_MIN_SEMANTIC` (0.50). Re-running removes pairs that no longer match, unless they have a chat or claim.

Every one of those numbers is an environment variable — tune them in `.env`, then press *Re-run matching for all* in the admin dashboard.

Tests: `cd backend && pip install -r requirements-dev.txt && python -m pytest`.

### 4.3 Where to go next (ideas)

* Swap inline JSON vectors for **pgvector** or **FAISS** if you pass ~50 k items.
* Add **OCR** (Tesseract) to read text off ID cards / labels and feed it into the caption.
* Fine-tune the calibration ranges in `ClipEmbedder.calib` on your own data.
* Larger model: `CLIP_MODEL=ViT-L-14` (better, ~4× slower).

---

## 5. Project structure

```
lost-and-found/
├── docker-compose.yml         backend + frontend (+ optional postgres)
├── .env.example               all settings, documented
├── start.sh / start.bat       no-Docker one-command start
├── SETUP.md                   this file
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── seed.py                demo users + 13 items with real photos (demo_photos/), runs matcher
│   └── app/
│       ├── main.py            FastAPI app, CORS, static files, startup (creates tables, admin, loads model)
│       ├── config.py          every setting, read from env / .env
│       ├── database.py        SQLAlchemy engine + session
│       ├── models.py          tables: users, items, photos, matches, messages, claims, notifications
│       ├── schemas.py         Pydantic request/response models
│       ├── auth.py            bcrypt passwords, JWT tokens, current-user / admin dependencies
│       ├── serializers.py     ORM → API objects (hides serial numbers, reveals contact after claim)
│       ├── routers/
│       │   ├── auth.py        register / login / me
│       │   ├── items.py       list, create (multipart + photos), get, update, delete, resolve, matches, run-matches
│       │   ├── matches.py     match detail, messages, claims, claim decision
│       │   ├── notifications.py
│       │   └── admin.py       stats, all items/matches/claims/users, remove, resolve, rematch
│       └── services/
│           ├── embedder.py    CLIP embedder + simple fallback + caption builder
│           ├── matching.py    scoring + run_matching + rematch_all
│           ├── storage.py     photo validation/normalisation, embed_item
│           └── notify.py      in-app notifications
└── frontend/
    ├── Dockerfile, nginx.conf serves build + proxies /api
    ├── vite.config.js         dev proxy to :8000
    ├── public/                site icon
    └── src/
        ├── App.jsx            routes + private/admin guards
        ├── styles/            layout.css (tokens, structure), glass.css (panes), pages.css (page details)
        ├── lib/               api.js (every endpoint), auth.jsx, inbox.jsx (matches, alerts, what needs you),
        │                      ui.jsx (toasts, confirm dialog, backdrop), catalog.js (categories, campus places)
        ├── components/        Navbar, Footer, Search, Items (tiles, rows, scores), Field, LocationMap
        └── pages/             Home, Browse, ItemDetail, PostItem (create + edit), Matches (chat + claims),
                               MyItems, Alerts, Auth, Admin
```

---

## 6. API reference (all under `/api`; full interactive docs at `/docs`)

Auth header: `Authorization: Bearer <token>`

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/auth/register` | – | `{name, email, password, phone?}` → token + user |
| POST | `/auth/login` | – | `{email, password}` → token + user |
| GET | `/auth/me` | user | current user |
| GET | `/items/categories` | – | list of item kinds |
| GET | `/items` | – | `?type=lost|found&category=&status=open|resolved|all&q=&place=&days=&page=&page_size=` |
| GET | `/items/mine` | user | my posts |
| POST | `/items` | user | multipart: `data` = JSON of fields, `photos` = up to 3 files → runs matching |
| GET | `/items/{id}` | – | item detail (serial hidden) |
| PUT | `/items/{id}` | owner | multipart: `data`, `photos`, `remove_photo_ids` → re-embeds + re-matches |
| DELETE | `/items/{id}` | owner | soft delete |
| POST | `/items/{id}/resolve` | owner | mark resolved |
| GET | `/items/{id}/matches` | – | top-5 stored matches (contact only for participants after claim) |
| POST | `/items/{id}/matches/run` | user | **Find matches** — re-score now |
| GET | `/matches/mine` | user | every match involving my posts |
| GET | `/matches/{id}` | participant | match with both items, claim status, contact (if accepted) |
| GET/POST | `/matches/{id}/messages` | participant | chat |
| GET/POST | `/matches/{id}/claims` | participant | claims; POST `{verification_text, serial_number?}` |
| POST | `/matches/{id}/claims/{cid}/decide` | other party | `{decision: accepted|rejected, note?}` |
| GET | `/notifications` · `/notifications/unread-count` | user | bell |
| POST | `/notifications/{id}/read` · `/notifications/read-all` | user | mark read |
| GET | `/admin/stats` · `/admin/items` · `/admin/matches` · `/admin/claims` · `/admin/users` | admin | dashboard |
| DELETE | `/admin/items/{id}` · POST `/admin/items/{id}/resolve` · POST `/admin/rematch` | admin | moderation / re-score all |
| GET | `/health` | – | `{embedder, device, cross_modal}` |

`data` JSON for creating an item:

```json
{
  "type": "lost", "title": "Brown leather wallet", "category": "wallet",
  "description": "Bifold with college ID inside", "colour": "brown", "brand": "Fossil",
  "marks": "Initials A.R. embossed", "serial_number": null,
  "event_date": "2026-09-23", "campus_location": "Library",
  "location_text": "2nd floor reading hall", "lat": 13.0083, "lng": 80.0033
}
```

---

## 7. Configuration (`.env`)

| Variable | Default | Meaning |
|---|---|---|
| `SECRET_KEY` | change-me… | JWT signing key — **change it** |
| `DATABASE_URL` | `sqlite:///backend/lostfound.db` | e.g. `postgresql+psycopg2://user:pass@host:5432/db` (add `psycopg2-binary` to requirements) |
| `EMBEDDER` | `clip` (`clip-onnx` on Vercel) | `clip`, `clip-onnx` or `simple` |
| `CLIP_MODEL` / `CLIP_PRETRAINED` | `ViT-B-32` / `openai` | any open_clip model/tag |
| `DEVICE` | `auto` | `auto` picks CUDA if present; or `cpu` / `cuda` |
| `SEMANTIC_WEIGHT` / `DETAILS_WEIGHT` | 0.6 / 0.4 | score blend |
| `TOP_K_MATCHES` | 5 | matches kept per item |
| `MIN_MATCH_SCORE` | 0.30 | discard pairs below |
| `NOTIFY_MATCH_SCORE` | 0.50 | notify owners above |
| `NOTIFY_MIN_SEMANTIC` | 0.50 | …and only if photo/text similarity is at least this |
| `DATE_WINDOW_DAYS` | 30 | date signal window |
| `DISTANCE_WINDOW_KM` | 5 | distance signal window |
| `MAX_PHOTOS_PER_ITEM` / `MAX_UPLOAD_MB` | 3 / 8 | upload limits |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` | admin@example.com / admin123 | bootstrap admin |
| `CORS_ORIGINS` | localhost ports | comma-separated allowed origins |

Frontend: `VITE_API_URL` (build-time) if the API lives on another domain; otherwise `/api` is proxied by Vite (dev) or nginx (Docker).

**Campus places** suggestions and the default map centre are plain constants: `frontend/src/lib/catalog.js` (`PLACES`) and `frontend/src/components/LocationMap.jsx` (`DEFAULT_CENTER`). Item categories are in `backend/app/models.py` (`CATEGORIES`), with their names and icons in `frontend/src/lib/catalog.js`.

---

## 8. Using a GPU

* **Local:** install the CUDA build of PyTorch from https://pytorch.org/get-started/locally/ instead of the CPU wheel; `DEVICE=auto` will pick it up (the admin overview shows `CUDA`).
* **Docker:** in `backend/Dockerfile` replace the CPU torch line with the CUDA wheel, install the NVIDIA Container Toolkit, and uncomment the `deploy.resources` block in `docker-compose.yml`.

---

## 9. Security & privacy notes

* Passwords are bcrypt-hashed; sessions are JWTs (7-day default).
* Serial / ID numbers are stored but **never returned** by any endpoint — only a true/false "matches" flag on a claim.
* Email/phone are revealed **only** to the two participants of a match **after** a claim is accepted (and to admins).
* Uploads are validated (JPEG/PNG/WebP, size limit), stored in the database (served at /api/photos/{id}), re-encoded, EXIF-rotated and resized — the original file is never served.
* A user cannot decide their own claim; only one pending claim per match.

---

## 10. Troubleshooting

| Symptom | Fix |
|---|---|
| Home page says "colour + keyword fallback" | CLIP couldn't load. Check `pip install torch open_clip_torch` succeeded and the machine can reach the internet once to download weights. Logs show the exact reason. |
| First request is slow | The model is loaded at startup (~5–20 s). Subsequent requests are fast. |
| `Unsupported image type` | Only JPEG, PNG, WebP. HEIC from iPhones must be converted first. |
| Map tiles don't load | Needs internet access to openstreetmap.org; the pin is optional so everything else still works. |
| Want to start over | `python seed.py --reset` (or `./start.sh --reset`). In Docker: `docker compose down -v`. |
| Docker has no demo data | Demo users/items are added only with `SEED_DEMO=1` (the default in docker-compose.yml). |
| Port already in use | Change `8000` / `5173` / `3000` in `docker-compose.yml`, `vite.config.js`, and the start scripts. |
