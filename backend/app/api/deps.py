"""Shared FastAPI dependencies.

Authentication could be added here later (e.g. an API-key or JWT dependency)
and attached to the routers without changing the endpoint code.
"""
from fastapi import Request

from ..monitor import MonitorService


def get_service(request: Request) -> MonitorService:
    return request.app.state.monitor
