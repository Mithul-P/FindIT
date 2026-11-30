@echo off
REM One-command local start WITHOUT Docker (Windows).
REM   start.bat          -> installs deps (first time), seeds demo data, runs backend + frontend
REM   start.bat --reset  -> wipes DB + uploads and reseeds
cd /d "%~dp0"
if not exist .env copy .env.example .env >nul

echo [Backend setup]
cd backend
if not exist .venv python -m venv .venv
call .venv\Scripts\activate.bat
python -m pip install -q --upgrade pip
python -c "import torch" 2>nul || (
  echo   installing CPU torch ^(use the CUDA wheel from pytorch.org for GPU^)...
  pip install -q --index-url https://download.pytorch.org/whl/cpu torch torchvision
)
pip install -q -r requirements.txt
python seed.py %1
echo   starting API on http://localhost:8000
start "FindIt API" cmd /k "call .venv\Scripts\activate.bat && uvicorn app.main:app --host 0.0.0.0 --port 8000"
cd ..

echo [Frontend setup]
cd frontend
if not exist node_modules call npm install
echo   starting UI on http://localhost:5173
start "FindIt UI" cmd /k "npm run dev"
cd ..
echo.
echo Both servers are running in their own windows. Open http://localhost:5173
