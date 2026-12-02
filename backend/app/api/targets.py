from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Response, status

from ..monitor import MonitorService
from ..schemas import Target, TargetCreate, TargetHistory
from .deps import get_service

router = APIRouter(prefix="/targets", tags=["Targets"])

MAX_TARGETS = 50


def to_target(row: dict[str, Any]) -> Target:
    total = row["total_checks"]
    availability = round(row["successful_checks"] / total * 100, 2) if total else None
    return Target(**row, availability_percent=availability)


@router.get("", response_model=list[Target], summary="List monitored endpoints")
def list_targets(svc: MonitorService = Depends(get_service)) -> list[Target]:
    return [to_target(t) for t in svc.db.list_targets()]


@router.post("", response_model=Target, status_code=status.HTTP_201_CREATED, summary="Add an endpoint to monitor")
async def create_target(payload: TargetCreate, svc: MonitorService = Depends(get_service)) -> Target:
    if svc.db.get_target_by_url(payload.url):
        raise HTTPException(status_code=409, detail="This URL is already being monitored")
    if len(svc.db.list_targets()) >= MAX_TARGETS:
        raise HTTPException(status_code=422, detail=f"A maximum of {MAX_TARGETS} targets is supported")
    row = svc.db.create_target(payload.name, payload.url)
    # Check immediately so the user sees a real status straight away.
    checked = await svc.checker.check_target(svc.client, row, svc.settings)
    return to_target(checked or row)


@router.get("/{target_id}", response_model=Target, summary="Get one monitored endpoint")
def get_target(target_id: int, svc: MonitorService = Depends(get_service)) -> Target:
    row = svc.db.get_target(target_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Target not found")
    return to_target(row)


@router.get("/{target_id}/history", response_model=TargetHistory, summary="Response-time history of a target")
def target_history(target_id: int, svc: MonitorService = Depends(get_service)) -> TargetHistory:
    if svc.db.get_target(target_id) is None:
        raise HTTPException(status_code=404, detail="Target not found")
    return TargetHistory(target_id=target_id, samples=svc.checker.get_history(target_id))


@router.post("/{target_id}/check", response_model=Target, summary="Run a health check now")
async def check_now(target_id: int, svc: MonitorService = Depends(get_service)) -> Target:
    row = svc.db.get_target(target_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Target not found")
    checked = await svc.checker.check_target(svc.client, row, svc.settings)
    return to_target(checked or row)


@router.delete("/{target_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Stop monitoring an endpoint")
def delete_target(target_id: int, svc: MonitorService = Depends(get_service)) -> Response:
    if not svc.db.delete_target(target_id):
        raise HTTPException(status_code=404, detail="Target not found")
    svc.checker.forget(target_id)
    svc.db.resolve_alerts_for_prefix(f"target:{target_id}:")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
