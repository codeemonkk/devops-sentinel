"""Demo endpoints: a controllable local service and a real CPU-load generator."""
import asyncio

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse

from ..monitor import MonitorService
from ..schemas import DemoServiceUpdate, StressRequest
from .deps import get_service

router = APIRouter(prefix="/demo", tags=["Demo"])


def _require_enabled(svc: MonitorService) -> None:
    if not svc.config.enable_demo_endpoints:
        raise HTTPException(status_code=404, detail="Demo endpoints are disabled")


@router.get("/service", summary="Demo service monitored by the default 'Demo Service' target")
async def demo_service(svc: MonitorService = Depends(get_service)):
    _require_enabled(svc)
    mode = svc.demo_service.mode
    if mode == "down":
        return JSONResponse(status_code=503, content={"status": "unavailable", "mode": mode})
    if mode == "slow":
        await asyncio.sleep(2.5)  # non-blocking: the event loop keeps serving other requests
    return {"status": "ok", "mode": mode}


@router.get("/status", summary="Current state of the demo helpers")
def demo_status(svc: MonitorService = Depends(get_service)):
    _require_enabled(svc)
    return {"service_mode": svc.demo_service.mode, "stress": svc.stress.status()}


@router.put("/service", summary="Switch the demo service between healthy / slow / down")
def set_demo_service(payload: DemoServiceUpdate, svc: MonitorService = Depends(get_service)):
    _require_enabled(svc)
    svc.demo_service.set_mode(payload.mode.value)
    return {"service_mode": svc.demo_service.mode}


@router.post("/stress", summary="Generate real CPU load for a bounded duration")
def start_stress(payload: StressRequest, svc: MonitorService = Depends(get_service)):
    _require_enabled(svc)
    try:
        svc.stress.start(payload.seconds)
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    return svc.stress.status()


@router.delete("/stress", summary="Stop the CPU stress test")
def stop_stress(svc: MonitorService = Depends(get_service)):
    _require_enabled(svc)
    svc.stress.stop()
    return svc.stress.status()
