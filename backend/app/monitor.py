"""MonitorService: owns all monitoring components and the background loops.

Exactly two long-running asyncio tasks are created (metrics collection and
health checking). They are created once on startup and cancelled on shutdown,
so background work is never spawned uncontrollably per request.
"""
from __future__ import annotations

import asyncio
import logging
import time
from typing import Optional

import httpx

from .alert_engine import AlertEngine
from .collector import MetricsCollector
from .config import Settings
from .database import Database
from .demo import CpuStress, DemoService
from .health_checker import USER_AGENT, HealthChecker
from .prometheus import ALERTS_FIRED
from .schemas import MonitorSettings

log = logging.getLogger("sentinel.monitor")

SETTINGS_KEY = "monitor_settings"


class MonitorService:
    def __init__(self, config: Settings):
        self.config = config
        self.started_at = time.time()
        self.db = Database(config.db_path)
        self.collector = MetricsCollector(config.history_size, config.disk_path)
        self.engine = AlertEngine(self.db, on_fire=lambda a: ALERTS_FIRED.labels(a["severity"]).inc())
        self.checker = HealthChecker(
            self.db, self.engine, timeout=config.request_timeout_seconds, history_size=config.target_history_size
        )
        self.demo_service = DemoService()
        self.stress = CpuStress()
        self._settings = self._load_settings()
        self._tasks: list[asyncio.Task] = []
        self._client: Optional[httpx.AsyncClient] = None

    # ------------------------------------------------------------------
    # Runtime settings
    # ------------------------------------------------------------------
    def _load_settings(self) -> MonitorSettings:
        stored = self.db.get_setting(SETTINGS_KEY)
        if stored:
            try:
                return MonitorSettings(**stored)
            except Exception:
                log.warning("Stored settings invalid, falling back to defaults")
        return MonitorSettings()

    @property
    def settings(self) -> MonitorSettings:
        return self._settings

    def update_settings(self, new: MonitorSettings) -> MonitorSettings:
        self.db.set_setting(SETTINGS_KEY, new.model_dump())
        self._settings = new
        # Re-evaluate immediately so threshold changes are visible without waiting.
        latest = self.collector.latest()
        if latest is not None:
            self.engine.evaluate_system(latest, new)
        return new

    # ------------------------------------------------------------------
    # Lifecycle
    # ------------------------------------------------------------------
    def seed_targets(self) -> None:
        if not self.config.seed_default_targets or self.db.get_setting("seeded"):
            return
        base = self.config.self_base_url.rstrip("/")
        defaults = [("Sentinel API", f"{base}/api/health")]
        if self.config.enable_demo_endpoints:
            defaults.append(("Demo Service", f"{base}/api/demo/service"))
        for name, url in defaults:
            if self.db.get_target_by_url(url) is None:
                self.db.create_target(name, url)
        self.db.set_setting("seeded", True)

    async def start(self, background: bool = True) -> None:
        self.seed_targets()
        # Take the first real sample synchronously so the API always has data.
        sample = await asyncio.to_thread(self.collector.collect)
        self.engine.evaluate_system(sample, self.settings)
        self._client = httpx.AsyncClient(headers={"User-Agent": USER_AGENT})
        if background:
            self._tasks = [
                asyncio.create_task(self._metrics_loop(), name="metrics-loop"),
                asyncio.create_task(self._health_loop(), name="health-loop"),
            ]
        log.info("MonitorService started (background=%s)", background)

    async def stop(self) -> None:
        for t in self._tasks:
            t.cancel()
        for t in self._tasks:
            try:
                await t
            except (asyncio.CancelledError, Exception):
                pass
        self._tasks = []
        self.stress.stop()
        if self._client is not None:
            await self._client.aclose()
            self._client = None
        self.db.close()

    @property
    def client(self) -> httpx.AsyncClient:
        if self._client is None:
            self._client = httpx.AsyncClient(headers={"User-Agent": USER_AGENT})
        return self._client

    # ------------------------------------------------------------------
    # Background loops
    # ------------------------------------------------------------------
    async def _metrics_loop(self) -> None:
        while True:
            await asyncio.sleep(self.settings.collection_interval_seconds)
            try:
                sample = await asyncio.to_thread(self.collector.collect)
                self.engine.evaluate_system(sample, self.settings)
            except Exception:
                log.exception("Metrics collection failed; will retry")

    async def run_health_checks(self) -> None:
        await self.checker.check_all(self.client, self.settings)

    async def _health_loop(self) -> None:
        await asyncio.sleep(1.5)  # let the HTTP server finish starting (self-monitoring)
        while True:
            started = time.monotonic()
            try:
                await self.run_health_checks()
            except Exception:
                log.exception("Health check cycle failed; will retry")
            elapsed = time.monotonic() - started
            await asyncio.sleep(max(0.5, self.settings.health_check_interval_seconds - elapsed))
