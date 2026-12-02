from fastapi import APIRouter

from . import alerts, demo, metrics, settings, system, targets

api_router = APIRouter(prefix="/api")
api_router.include_router(system.router)
api_router.include_router(metrics.router)
api_router.include_router(targets.router)
api_router.include_router(alerts.router)
api_router.include_router(settings.router)
api_router.include_router(demo.router)
