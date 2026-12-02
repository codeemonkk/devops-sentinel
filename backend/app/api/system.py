import time
from datetime import datetime, timezone

from fastapi import APIRouter, Depends

from ..monitor import MonitorService
from ..schemas import Alert, AlertSummary, HealthResponse, Overview
from .deps import get_service

router = APIRouter(tags=["System"])


@router.get("/health", response_model=HealthResponse, summary="Liveness / health probe")
def health(svc: MonitorService = Depends(get_service)) -> HealthResponse:
    return HealthResponse(
        status="ok",
        service=svc.config.app_name,
        version=svc.config.version,
        timestamp=datetime.now(timezone.utc).isoformat(timespec="seconds"),
        uptime_seconds=round(time.time() - svc.started_at, 1),
        auth_required=bool(svc.config.admin_token),
    )


@router.get("/overview", response_model=Overview, summary="Aggregated health summary for the dashboard")
def overview(svc: MonitorService = Depends(get_service)) -> Overview:
    targets = svc.db.list_targets()
    summary = svc.db.alert_summary()
    recent = svc.db.list_alerts(limit=6)
    down = sum(1 for t in targets if t["status"] == "DOWN")
    degraded = sum(1 for t in targets if t["status"] == "DEGRADED")

    if summary["active_critical"] > 0 or down > 0:
        overall = "CRITICAL"
    elif summary["active_warning"] > 0 or degraded > 0:
        overall = "WARNING"
    else:
        overall = "HEALTHY"

    sample = svc.collector.latest()
    return Overview(
        overall_status=overall,
        sample=sample,
        system=svc.collector.system_info(),
        targets_total=len(targets),
        targets_up=sum(1 for t in targets if t["status"] == "UP"),
        targets_down=down,
        targets_degraded=degraded,
        alerts=AlertSummary(**summary),
        recent_alerts=[Alert(**{**a, "acknowledged": bool(a["acknowledged"])}) for a in recent],
        last_updated=sample.timestamp if sample else time.time(),
    )
