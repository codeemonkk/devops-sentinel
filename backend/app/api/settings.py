from fastapi import APIRouter, Depends

from ..monitor import MonitorService
from ..schemas import MonitorSettings
from .deps import get_service

router = APIRouter(prefix="/settings", tags=["Settings"])


@router.get("", response_model=MonitorSettings, summary="Current alert thresholds and intervals")
def get_settings(svc: MonitorService = Depends(get_service)) -> MonitorSettings:
    return svc.settings


@router.put("", response_model=MonitorSettings, summary="Update thresholds and intervals")
def put_settings(payload: MonitorSettings, svc: MonitorService = Depends(get_service)) -> MonitorSettings:
    return svc.update_settings(payload)


@router.post("/reset", response_model=MonitorSettings, summary="Restore default thresholds")
def reset_settings(svc: MonitorService = Depends(get_service)) -> MonitorSettings:
    return svc.update_settings(MonitorSettings())
