"""Periodic HTTP health checks for monitored applications / endpoints."""
from __future__ import annotations

import asyncio
import logging
import time
from collections import deque
from typing import Any, Optional

import httpx

from .alert_engine import AlertEngine
from .database import Database, utcnow_iso
from .prometheus import HEALTH_CHECKS
from .schemas import MonitorSettings, ResponseSample, TargetStatus

log = logging.getLogger("sentinel.health")

USER_AGENT = "DevOps-Sentinel-HealthChecker/1.0"
MAX_CONCURRENT_CHECKS = 10


class HealthChecker:
    def __init__(self, db: Database, engine: AlertEngine, timeout: float = 5.0, history_size: int = 300):
        self.db = db
        self.engine = engine
        self.timeout = timeout
        self.history_size = history_size
        self.history: dict[int, deque[ResponseSample]] = {}
        self._sem = asyncio.Semaphore(MAX_CONCURRENT_CHECKS)

    def forget(self, target_id: int) -> None:
        self.history.pop(target_id, None)

    def get_history(self, target_id: int) -> list[ResponseSample]:
        return list(self.history.get(target_id, ()))

    async def probe(self, client: httpx.AsyncClient, url: str, slow_ms: float) -> dict[str, Any]:
        """Perform one HTTP request and classify the result. Never raises."""
        start = time.perf_counter()
        try:
            resp = await client.get(url, timeout=self.timeout, follow_redirects=True)
            elapsed_ms = (time.perf_counter() - start) * 1000
            if resp.status_code >= 400:
                return {
                    "status": TargetStatus.DOWN,
                    "http_status": resp.status_code,
                    "response_time_ms": elapsed_ms,
                    "error": f"HTTP {resp.status_code} {resp.reason_phrase}".strip(),
                }
            status = TargetStatus.DEGRADED if elapsed_ms > slow_ms else TargetStatus.UP
            return {"status": status, "http_status": resp.status_code, "response_time_ms": elapsed_ms, "error": None}
        except httpx.TimeoutException:
            return {
                "status": TargetStatus.DOWN,
                "http_status": None,
                "response_time_ms": None,
                "error": f"Timed out after {self.timeout:.0f}s",
            }
        except httpx.ConnectError as exc:
            return {"status": TargetStatus.DOWN, "http_status": None, "response_time_ms": None,
                    "error": f"Connection failed: {str(exc) or type(exc).__name__}"[:300]}
        except httpx.HTTPError as exc:
            return {"status": TargetStatus.DOWN, "http_status": None, "response_time_ms": None,
                    "error": f"{type(exc).__name__}: {exc}"[:300]}
        except Exception as exc:  # defensive: an unexpected error must never kill the loop
            log.exception("Unexpected error probing %s", url)
            return {"status": TargetStatus.DOWN, "http_status": None, "response_time_ms": None,
                    "error": f"Unexpected error: {type(exc).__name__}"}

    async def check_target(
        self, client: httpx.AsyncClient, target: dict[str, Any], settings: MonitorSettings
    ) -> Optional[dict[str, Any]]:
        async with self._sem:
            result = await self.probe(client, target["url"], settings.response_time_warning_ms)

        # The target may have been deleted while the request was in flight.
        if self.db.get_target(target["id"]) is None:
            return None

        now = utcnow_iso()
        ok = result["status"] != TargetStatus.DOWN
        fields: dict[str, Any] = {
            "status": result["status"].value,
            "http_status": result["http_status"],
            "response_time_ms": None if result["response_time_ms"] is None else round(result["response_time_ms"], 1),
            "last_checked": now,
            "last_error": result["error"],
            "consecutive_failures": 0 if ok else target["consecutive_failures"] + 1,
            "total_checks": target["total_checks"] + 1,
            "successful_checks": target["successful_checks"] + (1 if ok else 0),
        }
        if ok:
            fields["last_success"] = now
        self.db.update_target_check(target["id"], **fields)
        HEALTH_CHECKS.labels(target["name"], "success" if ok else "failure").inc()

        hist = self.history.setdefault(target["id"], deque(maxlen=self.history_size))
        hist.append(
            ResponseSample(
                timestamp=time.time(),
                response_time_ms=fields["response_time_ms"],
                status=result["status"],
                http_status=result["http_status"],
            )
        )

        updated = {**target, **fields}
        self.engine.evaluate_target(updated, settings)
        return updated

    async def check_all(self, client: httpx.AsyncClient, settings: MonitorSettings) -> None:
        targets = self.db.list_targets()
        if not targets:
            return
        await asyncio.gather(*(self.check_target(client, t, settings) for t in targets))
