"""Static application configuration, loaded from environment variables.

Runtime-tunable values (alert thresholds, intervals) live in the SQLite
`settings` table instead, so they can be edited from the dashboard. The values
here are process-level settings that only change on restart.
"""
from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="SENTINEL_", env_file=".env", extra="ignore")

    app_name: str = "DevOps Sentinel"
    version: str = "1.0.0"

    # Where alert history / targets / settings are persisted.
    db_path: str = str(BACKEND_DIR / "data" / "sentinel.db")

    # Number of metric samples kept in memory (ring buffer). At a 3 s interval,
    # 1200 samples ~= 1 hour of history with bounded memory.
    history_size: int = 1200

    # Number of response-time samples kept per monitored target.
    target_history_size: int = 300

    # Comma-separated list of allowed CORS origins (Vite dev server by default).
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Base URL the backend uses to reach itself (for the default self-monitoring
    # targets). Inside Docker this is still localhost because it is the same container.
    self_base_url: str = "http://127.0.0.1:8000"

    # Seed default monitored targets on first start.
    seed_default_targets: bool = True

    # Filesystem path whose disk usage is reported ("/" on Linux, "C:\\" on Windows).
    disk_path: str = os.path.abspath(os.sep)

    # Timeout for each HTTP health check, in seconds.
    request_timeout_seconds: float = 5.0

    # Enables the demo helpers (toggleable demo service + CPU stress generator).
    enable_demo_endpoints: bool = True

    # Optional path to the built React dashboard; served at "/" when present.
    frontend_dist: str = str(BACKEND_DIR.parent / "frontend" / "dist")

    # Optional shared secret protecting every state-changing API call
    # (POST/PUT/PATCH/DELETE under /api). Empty = open, which is fine on localhost;
    # set it on any public deployment so visitors get a read-only dashboard.
    admin_token: str = ""

    # Background loops can be disabled (used by the test-suite).
    enable_background_tasks: bool = True

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
