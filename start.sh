#!/usr/bin/env bash
# TalentFlow one-command launcher (macOS / Linux).
# Creates the Python 3.11 virtual environment and installs dependencies on first
# run, initialises the database, then starts the backend (8000) and frontend (5173).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

PY="${PYTHON:-}"
if [ -z "$PY" ]; then
  for c in python3.11 /opt/homebrew/bin/python3.11 /usr/local/bin/python3.11; do
    if command -v "$c" >/dev/null 2>&1; then PY="$c"; break; fi
  done
fi
if [ -z "$PY" ]; then
  echo "Python 3.11 was not found. Install it with:  brew install python@3.11"; exit 1
fi
"$PY" -c 'import sys; assert sys.version_info[:2]==(3,11), sys.version' 2>/dev/null || {
  echo "$PY is not Python 3.11. Set PYTHON=/path/to/python3.11 and retry."; exit 1; }
command -v npm >/dev/null 2>&1 || { echo "Node.js (npm) not found. Install it with:  brew install node"; exit 1; }

for port in 8000 5173; do
  if lsof -iTCP:$port -sTCP:LISTEN >/dev/null 2>&1; then
    echo "Port $port is already in use. Stop that process first (lsof -iTCP:$port -sTCP:LISTEN)."; exit 1
  fi
done

echo "==> Backend: Python environment"
cd "$ROOT/backend"
if [ ! -x .venv/bin/python ] || ! .venv/bin/python -c 'import sys; assert sys.version_info[:2]==(3,11)' 2>/dev/null; then
  rm -rf .venv && "$PY" -m venv .venv
fi
.venv/bin/python -m pip install -q --upgrade pip
.venv/bin/python -m pip install -q -r requirements.txt
.venv/bin/python -m app.database.init_db

echo "==> Frontend: Node packages"
cd "$ROOT/frontend"
[ -f .env ] || cp .env.example .env
[ -d node_modules ] || npm install --no-fund --no-audit

cleanup() { echo; echo "Stopping TalentFlow…"; kill 0 2>/dev/null || true; }
trap cleanup INT TERM EXIT

echo "==> Starting backend on http://127.0.0.1:8000"
(cd "$ROOT/backend" && .venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000) &

for i in $(seq 1 40); do
  curl -sf http://127.0.0.1:8000/api/health >/dev/null 2>&1 && break
  sleep 0.5
done
curl -sf http://127.0.0.1:8000/api/health >/dev/null || { echo "Backend failed to start."; exit 1; }

echo "==> Starting frontend on http://localhost:5173"
(cd "$ROOT/frontend" && npm run dev -- --port 5173 --strictPort) &
sleep 2
cat <<MSG

  TalentFlow is running
  FRONTEND URL:       http://localhost:5173
  BACKEND URL:        http://127.0.0.1:8000
  API DOCUMENTATION:  http://127.0.0.1:8000/docs

  Press Ctrl+C to stop both servers.
MSG
wait
