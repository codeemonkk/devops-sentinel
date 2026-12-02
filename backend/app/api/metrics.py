import time
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from ..monitor import MonitorService
from ..schemas import CurrentMetrics, MetricHistory
from .deps import get_service

router = APIRouter(prefix="/metrics", tags=["Metrics"])


@router.get("/current", response_model=CurrentMetrics, summary="Latest real system metrics sample")
def current(svc: MonitorService = Depends(get_service)) -> CurrentMetrics:
    sample = svc.collector.latest()
    if sample is None:
        raise HTTPException(status_code=503, detail="No metrics collected yet")
    return CurrentMetrics(sample=sample, system=svc.collector.system_info())


@router.get("/history", response_model=MetricHistory, summary="Recent metric samples for charts")
def history(
    minutes: Optional[float] = Query(None, gt=0, le=1440, description="Only samples from the last N minutes"),
    limit: Optional[int] = Query(None, gt=0, le=5000, description="Maximum number of most recent samples"),
    svc: MonitorService = Depends(get_service),
) -> MetricHistory:
    since = time.time() - minutes * 60 if minutes else None
    return MetricHistory(
        interval_seconds=svc.settings.collection_interval_seconds,
        samples=svc.collector.get_history(since=since, limit=limit),
    )
