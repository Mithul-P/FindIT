# FindIt — Lost & Found with ML/CV image matching

Post lost or found items with photos and details; a CLIP-based matcher scores every lost↔found pair on
what it looks like plus colour, brand, date and location; matched users chat, verify, and connect.

**Read `SETUP.md`** for the full guide: quick start (Docker or scripts), how the matching works,
architecture diagrams, project structure, API reference and configuration.

Quick start:

```bash
docker compose up --build      # then open http://localhost:3000
# or, without Docker:
./start.sh                     # Linux/macOS  → http://localhost:5173
start.bat                      # Windows
```

**Deploying on Vercel:** see `DEPLOY-VERCEL.md`.

Demo logins (only created by `seed.py` / Docker with `SEED_DEMO=1`): `alice@example.com` / `bob@example.com` (password123), admin `admin@example.com` (admin123).
