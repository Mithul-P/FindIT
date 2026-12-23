# Deploying FindIt on Vercel

Everything runs in **one Vercel project**:

| Part | Where it runs |
|---|---|
| React frontend | Vercel static hosting (built from `frontend/`) |
| FastAPI backend | A Vercel Python function (`api/index.py`, every `/api/*` request) |
| Database **and photos** | Postgres from Neon (free), connected through Vercel's Storage tab |

Photos are stored in the database, because Vercel functions have no permanent disk.

**Matching on Vercel uses CLIP** in a compact 8-bit form (ONNX, about 155 MB), so photos are compared by what
is in them and with text-only posts. The build downloads the model with `backend/download_model.py`; the whole
function is about 385 MB, under Vercel's 500 MB limit for Python. If the model can't be loaded, matching falls
back to colours and keywords; `/api/health` shows `"embedder": "clip"` when it's working. Don't set `EMBEDDER`
in Vercel unless you want to force another matcher.

## Steps (about 10 minutes, all free on the Hobby plan)

1. **Put the code on GitHub.** Create a repository and push this folder to it (the `.gitignore` keeps out
   `node_modules`, databases and `.env`).
2. **Import it in Vercel.** On vercel.com, go to *Add New… → Project*, pick the repository and keep
   the root directory as the repository root. `vercel.json` already sets the build. Don't deploy yet if it
   lets you skip; if it deploys, the first deploy will fail until steps 3 and 4 are done, which is fine.
3. **Add a database.** In the project open *Storage → Create Database → Neon (Postgres)*, keep the free
   plan, and connect it to the project for all environments. This adds `DATABASE_URL` automatically.
4. **Add environment variables** (*Settings → Environment Variables*):

   | Name | Value |
   |---|---|
   | `SECRET_KEY` | a random string of at least 32 characters (e.g. the output of `openssl rand -hex 32`) |
   | `ADMIN_EMAIL` | the email you want to log in to the admin dashboard with |
   | `ADMIN_PASSWORD` | a strong password, at least 10 characters |

5. **Deploy** (*Deployments → Redeploy*, or push a commit). The tables and the admin account are created
   on the first request. Log in with `ADMIN_EMAIL` / `ADMIN_PASSWORD` (don't sign up with that email;
   if you already did, the account is turned into the admin and its password set to `ADMIN_PASSWORD`).
   Env var changes only take effect after a redeploy. `/api/health` shows `"admin_configured": true`
   when the admin password is accepted; `false` means it is missing or shorter than 10 characters.

## Optional

* **Demo data.** To fill the site with the 12 sample items, run the seed once from your computer against
  the Neon database (copy `DATABASE_URL` from Vercel):
  ```bash
  cd backend && pip install -r ../requirements.txt
  python download_model.py
  DATABASE_URL="postgres://…" EMBEDDER=clip-onnx python seed.py
  ```
  This also creates demo users with the public password `password123`, so only do it for a demo.
* **Your campus.** Change `DEFAULT_CENTER` in `frontend/src/components/LocationMap.jsx` and
  `CAMPUS_PLACES` in `frontend/src/pages/PostItem.jsx`.
* **Matching thresholds** (`MIN_MATCH_SCORE`, `NOTIFY_MATCH_SCORE`, …) can be set as environment variables too.

## What the app refuses to do in production

On Vercel (or with `PRODUCTION=1`) the backend will not start without a proper `SECRET_KEY` and a
Postgres database, and it will not create an admin account with a weak password such as `admin123`.

## Email verification and forgot password

New sign-ups get a 6-digit code by email and must enter it before they can log in. "Forgot password?"
on the login page emails a one-time reset link (valid 30 minutes). Accounts created before this feature
count as already verified.

Add these in Vercel → Project → Settings → Environment Variables, then redeploy.

**Gmail (easiest, free, sends to anyone):** turn on 2-Step Verification on the Google account, create an
app password at https://myaccount.google.com/apppasswords, then set

| Name | Value |
|---|---|
| `SMTP_HOST` | `smtp.gmail.com` |
| `SMTP_PORT` | `587` |
| `SMTP_USER` | the Gmail address |
| `SMTP_PASSWORD` | the 16-letter app password (spaces are fine) |
| `EMAIL_FROM` | optional, e.g. `FindIt <the Gmail address>` |

**Or Resend:** set `RESEND_API_KEY` and `EMAIL_FROM` (an address on a domain you verified in Resend;
without a domain Resend only delivers to your own account email).

Optional: `APP_URL` (site address used in reset links; Vercel's production domain is used by default),
`REQUIRE_EMAIL_VERIFICATION=0` to turn the code step off.

`/api/health` shows `"email": "smtp"` (or `"resend"`) once it is set up. With no email settings, sign-up
works without a code and "Forgot password" says it isn't set up yet.
