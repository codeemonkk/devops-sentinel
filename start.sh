#!/usr/bin/env bash
# DevOps Sentinel - one-command local start (Linux / macOS / Git Bash).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT/backend"
if [ ! -d .venv ]; then
  python3 -m venv .venv
  ./.venv/bin/pip install -q -r requirements-dev.txt 2>/dev/null || ./.venv/Scripts/pip install -q -r requirements-dev.txt
fi
PY=./.venv/bin/python; [ -x "$PY" ] || PY=./.venv/Scripts/python
if [ ! -f "$ROOT/frontend/dist/index.html" ] || [ "${1:-}" = "--rebuild" ]; then
  (cd "$ROOT/frontend" && { [ -d node_modules ] || npm install --no-audit --no-fund; } && npm run build)
fi
echo
echo "  Dashboard   : http://localhost:8000"
echo "  API docs    : http://localhost:8000/docs"
echo "  Prom metrics: http://localhost:8000/metrics"
echo
exec "$PY" -m uvicorn app.main:app --host 127.0.0.1 --port 8000
