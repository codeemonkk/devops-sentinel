# ---- DevOps Sentinel backend (FastAPI + psutil) ----
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    SENTINEL_DB_PATH=/data/sentinel.db \
    SENTINEL_FRONTEND_DIST=/nonexistent \
    PORT=8000

WORKDIR /app

# Install dependencies first to maximise Docker layer caching.
COPY requirements.txt .
RUN pip install -r requirements.txt

COPY app ./app

# Run as an unprivileged user; /data holds the SQLite database (mounted volume).
RUN useradd --create-home --uid 10001 sentinel && mkdir -p /data && chown sentinel:sentinel /data
USER sentinel

# Cloud platforms (Render, Railway, Fly.io, Cloud Run) inject $PORT; locally it is 8000.
EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=3 \
  CMD python -c "import os,sys,urllib.request; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:%s/api/health' % os.environ.get('PORT', '8000'), timeout=4).status == 200 else 1)"

# Exactly one worker on purpose: the metrics and health-check loops must run once.
# The self-monitoring targets follow whichever port the platform assigned.
CMD ["sh", "-c", "export SENTINEL_SELF_BASE_URL=\"${SENTINEL_SELF_BASE_URL:-http://127.0.0.1:$PORT}\"; exec uvicorn app.main:app --host 0.0.0.0 --port \"$PORT\" --proxy-headers --forwarded-allow-ips='*'"]
