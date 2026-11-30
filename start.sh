#!/usr/bin/env bash
# One-command local start WITHOUT Docker (Linux / macOS).
#   ./start.sh            -> installs deps (first time), seeds demo data, runs backend + frontend
#   ./start.sh --reset    -> wipes DB + uploads and reseeds
set -e
cd "$(dirname "$0")"

if [ ! -f .env ]; then cp .env.example .env; fi

echo "▶ Backend setup"
cd backend
if [ ! -d .venv ]; then
  python3 -m venv .venv
fi
# shellcheck disable=SC1091
source .venv/bin/activate
pip install -q --upgrade pip
if ! python -c "import torch" 2>/dev/null; then
  echo "  installing CPU torch (use the CUDA wheel from pytorch.org for GPU)..."
  pip install -q --index-url https://download.pytorch.org/whl/cpu torch torchvision
fi
pip install -q -r requirements.txt
python seed.py ${1:-}
echo "  starting API on http://localhost:8000  (docs at /docs)"
uvicorn app.main:app --host 0.0.0.0 --port 8000 &
BACK=$!
cd ..

echo "▶ Frontend setup"
cd frontend
if [ ! -d node_modules ]; then npm install; fi
echo "  starting UI on http://localhost:5173"
npm run dev &
FRONT=$!
cd ..

trap 'kill $BACK $FRONT 2>/dev/null' EXIT INT TERM
wait
