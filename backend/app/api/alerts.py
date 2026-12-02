from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from ..monitor import MonitorService
from ..schemas import Alert, AlertStatus, AlertSummary, Severity
from .deps import get_service

router = APIRouter(prefix="/alerts", tags=["Alerts"])


def to_alert(row: dict[str, Any]) -> Alert:
    return Alert(**{**row, "acknowledged": bool(row["acknowledged"])})


@router.get("", response_model=list[Alert], summary="Alert history (active first, newest first)")
def list_alerts(
    status: Optional[AlertStatus] = Query(None),
    severity: Optional[Severity] = Query(None),
    limit: int = Query(200, ge=1, le=1000),
    svc: MonitorService = Depends(get_service),
) -> list[Alert]:
    rows = svc.db.list_alerts(
        status=status.value if status else None, severity=severity.value if severity else None, limit=limit
    )
    return [to_alert(r) for r in rows]


@router.get("/summary", response_model=AlertSummary, summary="Counts of active alerts by severity")
def alert_summary(svc: MonitorService = Depends(get_service)) -> AlertSummary:
    return AlertSummary(**svc.db.alert_summary())


@router.post("/{alert_id}/acknowledge", response_model=Alert, summary="Acknowledge an alert")
def acknowledge(alert_id: int, svc: MonitorService = Depends(get_service)) -> Alert:
    row = svc.engine.acknowledge(alert_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Alert not found")
    return to_alert(row)
