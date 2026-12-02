"""Health-checker tests using httpx.MockTransport (no network needed)."""
import asyncio

import httpx

from app.alert_engine import AlertEngine
from app.health_checker import HealthChecker
from app.schemas import MonitorSettings


def make_client(handler) -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


async def run_check(db, handler, settings=None, times=1):
    checker = HealthChecker(db, AlertEngine(db), timeout=1)
    target = db.create_target("svc", "http://svc.local/health")
    settings = settings or MonitorSettings()
    async with make_client(handler) as client:
        for _ in range(times):
            target = await checker.check_target(client, db.get_target(target["id"]), settings)
    return target, checker


async def test_up(db):
    t, checker = await run_check(db, lambda r: httpx.Response(200, json={"ok": True}))
    assert t["status"] == "UP" and t["http_status"] == 200
    assert t["response_time_ms"] is not None and t["last_success"]
    assert len(checker.get_history(t["id"])) == 1


async def test_http_error_is_down(db):
    t, _ = await run_check(db, lambda r: httpx.Response(500))
    assert t["status"] == "DOWN" and t["http_status"] == 500
    assert "500" in t["last_error"]


async def test_connection_failure_is_down(db):
    def handler(request):
        raise httpx.ConnectError("refused", request=request)

    t, _ = await run_check(db, handler)
    assert t["status"] == "DOWN" and t["last_error"].startswith("Connection failed")


async def test_timeout_is_down(db):
    def handler(request):
        raise httpx.ReadTimeout("slow", request=request)

    t, _ = await run_check(db, handler)
    assert t["status"] == "DOWN" and "Timed out" in t["last_error"]


async def test_slow_response_is_degraded(db):
    async def handler(request):
        await asyncio.sleep(0.05)
        return httpx.Response(200)

    t, _ = await run_check(db, handler, MonitorSettings(response_time_warning_ms=10))
    assert t["status"] == "DEGRADED"
    assert any(a["rule_key"].endswith(":slow") for a in db.list_alerts(status="ACTIVE"))


async def test_consecutive_failures_and_availability(db):
    responses = iter([200, 200, 503, 503, 503])

    t, _ = await run_check(db, lambda r: httpx.Response(next(responses)), times=5)
    assert t["consecutive_failures"] == 3
    assert t["total_checks"] == 5 and t["successful_checks"] == 2
    alerts = db.list_alerts(status="ACTIVE")
    assert len(alerts) == 1 and alerts[0]["severity"] == "CRITICAL"  # deduplicated


async def test_deleted_target_is_ignored(db):
    checker = HealthChecker(db, AlertEngine(db))
    target = db.create_target("gone", "http://gone.local")
    db.delete_target(target["id"])
    async with make_client(lambda r: httpx.Response(200)) as client:
        assert await checker.check_target(client, target, MonitorSettings()) is None
