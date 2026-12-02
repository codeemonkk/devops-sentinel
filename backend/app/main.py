"""DevOps Sentinel — FastAPI application entry point.

Run locally:   uvicorn app.main:app --port 8000
API docs:      http://localhost:8000/docs
Prometheus:    http://localhost:8000/metrics
"""
from __future__ import annotations

import hmac
import logging
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest

from .api import api_router
from .config import Settings, get_settings
from .monitor import MonitorService
from .prometheus import HTTP_LATENCY, HTTP_REQUESTS, sentinel_collector

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)-7s %(name)s: %(message)s")
log = logging.getLogger("sentinel")


def create_app(config: Optional[Settings] = None) -> FastAPI:
    config = config or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        service = MonitorService(config)
        app.state.monitor = service
        sentinel_collector.service = service
        await service.start(background=config.enable_background_tasks)
        try:
            yield
        finally:
            await service.stop()
            if sentinel_collector.service is service:
                sentinel_collector.service = None

    app = FastAPI(
        title="DevOps Sentinel API",
        version=config.version,
        description="Automated monitoring system: real system metrics, endpoint health checks, "
        "rule-based alerting and a Prometheus-compatible /metrics endpoint.",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=config.cors_origin_list,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["Content-Type", "X-Admin-Token"],
    )

    write_methods = {"POST", "PUT", "PATCH", "DELETE"}

    @app.middleware("http")
    async def admin_token_guard(request: Request, call_next):
        # Public deployments are read-only unless the caller presents the admin token.
        if config.admin_token and request.method in write_methods and request.url.path.startswith("/api/"):
            supplied = request.headers.get("x-admin-token", "")
            if not hmac.compare_digest(supplied.encode(), config.admin_token.encode()):
                return JSONResponse(
                    status_code=401,
                    content={"detail": "This dashboard is read-only. Enter the admin token on the Settings page to make changes."},
                )
        return await call_next(request)

    @app.middleware("http")
    async def prometheus_middleware(request: Request, call_next):
        start = time.perf_counter()
        status_code = 500
        try:
            response = await call_next(request)
            status_code = response.status_code
            return response
        finally:
            # Use the route *template* (e.g. /api/targets/{target_id}) to keep label cardinality bounded.
            route = request.scope.get("route")
            path = getattr(route, "path", None) or "unmatched"
            if path != "/metrics":
                HTTP_REQUESTS.labels(request.method, path, str(status_code)).inc()
                HTTP_LATENCY.labels(request.method, path).observe(time.perf_counter() - start)

    @app.exception_handler(Exception)
    async def unhandled(request: Request, exc: Exception):
        log.exception("Unhandled error on %s %s", request.method, request.url.path)
        return JSONResponse(status_code=500, content={"detail": "Internal server error"})

    app.include_router(api_router)

    @app.get("/metrics", include_in_schema=False)
    def metrics() -> Response:
        return Response(generate_latest(), media_type=CONTENT_TYPE_LATEST)

    _mount_frontend(app, Path(config.frontend_dist))
    return app


def _mount_frontend(app: FastAPI, dist: Path) -> None:
    """Serve the built React dashboard (single-page app) if it exists."""
    index = dist / "index.html"
    if not index.is_file():

        @app.get("/", include_in_schema=False)
        def root():
            return {
                "service": "DevOps Sentinel API",
                "docs": "/docs",
                "metrics": "/metrics",
                "hint": "Build the dashboard (cd frontend && npm run build) to serve it here.",
            }

        return

    dist_resolved = dist.resolve()

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str):
        if full_path.startswith(("api/", "metrics", "docs", "openapi.json")):
            raise HTTPException(status_code=404, detail="Not found")
        candidate = (dist / full_path).resolve()
        # Prevent path traversal outside the dist directory.
        if full_path and candidate.is_file() and dist_resolved in candidate.parents:
            return FileResponse(candidate)
        return FileResponse(index)


app = create_app()
