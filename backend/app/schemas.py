"""Pydantic models used for request validation and API response schemas."""
from __future__ import annotations

from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field, field_validator, model_validator

# ---------------------------------------------------------------------------
# Enums
# ---------------------------------------------------------------------------


class Severity(str, Enum):
    INFO = "INFO"
    WARNING = "WARNING"
    CRITICAL = "CRITICAL"


class AlertStatus(str, Enum):
    ACTIVE = "ACTIVE"
    RESOLVED = "RESOLVED"


class TargetStatus(str, Enum):
    UP = "UP"
    DOWN = "DOWN"
    DEGRADED = "DEGRADED"
    PENDING = "PENDING"  # added but not yet checked


# ---------------------------------------------------------------------------
# System metrics
# ---------------------------------------------------------------------------


class MetricSample(BaseModel):
    timestamp: float
    cpu_percent: float
    cpu_per_core: list[float]
    memory_percent: float
    memory_total: int
    memory_used: int
    memory_available: int
    swap_percent: float
    disk_percent: float
    disk_total: int
    disk_used: int
    disk_free: int
    disk_read_bytes_per_sec: Optional[float] = None
    disk_write_bytes_per_sec: Optional[float] = None
    net_sent_bytes_per_sec: float
    net_recv_bytes_per_sec: float
    net_bytes_sent_total: int
    net_bytes_recv_total: int
    process_count: int
    load_average: Optional[list[float]] = None


class SystemInfo(BaseModel):
    hostname: str
    os: str
    os_release: str
    os_version: str
    architecture: str
    python_version: str
    cpu_model: str
    cpu_cores_physical: Optional[int]
    cpu_cores_logical: int
    boot_time: float
    uptime_seconds: float
    disk_path: str


class CurrentMetrics(BaseModel):
    sample: MetricSample
    system: SystemInfo


class MetricHistory(BaseModel):
    interval_seconds: float
    samples: list[MetricSample]


# ---------------------------------------------------------------------------
# Targets
# ---------------------------------------------------------------------------


class TargetCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    url: str = Field(..., min_length=8, max_length=2048)

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Name must not be blank")
        return v

    @field_validator("url")
    @classmethod
    def validate_url(cls, v: str) -> str:
        from urllib.parse import urlparse

        v = v.strip()
        parsed = urlparse(v)
        if parsed.scheme.lower() not in ("http", "https"):
            raise ValueError("Only http:// and https:// URLs can be monitored")
        if not parsed.hostname:
            raise ValueError("URL must include a host name")
        if parsed.username or parsed.password:
            raise ValueError("URLs containing credentials are not allowed")
        if any(c.isspace() for c in v):
            raise ValueError("URL must not contain whitespace")
        return v


class Target(BaseModel):
    id: int
    name: str
    url: str
    status: TargetStatus
    http_status: Optional[int] = None
    response_time_ms: Optional[float] = None
    last_checked: Optional[str] = None
    last_success: Optional[str] = None
    last_error: Optional[str] = None
    consecutive_failures: int = 0
    total_checks: int = 0
    successful_checks: int = 0
    availability_percent: Optional[float] = None
    created_at: str


class ResponseSample(BaseModel):
    timestamp: float
    response_time_ms: Optional[float]
    status: TargetStatus
    http_status: Optional[int] = None


class TargetHistory(BaseModel):
    target_id: int
    samples: list[ResponseSample]


# ---------------------------------------------------------------------------
# Alerts
# ---------------------------------------------------------------------------


class Alert(BaseModel):
    id: int
    rule_key: str
    severity: Severity
    title: str
    description: str
    resource: str
    value: Optional[float] = None
    threshold: Optional[float] = None
    unit: str = ""
    status: AlertStatus
    acknowledged: bool
    acknowledged_at: Optional[str] = None
    created_at: str
    updated_at: str
    resolved_at: Optional[str] = None


class AlertSummary(BaseModel):
    active_total: int
    active_critical: int
    active_warning: int
    active_info: int
    unacknowledged: int
    total_history: int


# ---------------------------------------------------------------------------
# Settings (runtime-tunable thresholds and intervals)
# ---------------------------------------------------------------------------


class MonitorSettings(BaseModel):
    cpu_warning: float = Field(80, ge=1, le=100)
    cpu_critical: float = Field(90, ge=1, le=100)
    memory_warning: float = Field(85, ge=1, le=100)
    memory_critical: float = Field(95, ge=1, le=100)
    disk_warning: float = Field(90, ge=1, le=100)
    disk_critical: float = Field(95, ge=1, le=100)
    response_time_warning_ms: float = Field(2000, ge=10, le=60000)
    collection_interval_seconds: float = Field(3, ge=1, le=60)
    health_check_interval_seconds: float = Field(10, ge=2, le=600)
    failure_threshold: int = Field(2, ge=1, le=20, description="Consecutive failed checks before a DOWN alert fires")
    alert_sustain_samples: int = Field(
        2, ge=1, le=20, description="Consecutive breaching samples before a resource alert fires (like Prometheus 'for:')"
    )

    @model_validator(mode="after")
    def warning_below_critical(self) -> "MonitorSettings":
        for metric in ("cpu", "memory", "disk"):
            w, c = getattr(self, f"{metric}_warning"), getattr(self, f"{metric}_critical")
            if w >= c:
                raise ValueError(f"{metric}_warning ({w}) must be lower than {metric}_critical ({c})")
        return self


# ---------------------------------------------------------------------------
# Misc
# ---------------------------------------------------------------------------


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    timestamp: str
    uptime_seconds: float
    auth_required: bool = False


class Overview(BaseModel):
    overall_status: str  # HEALTHY / WARNING / CRITICAL
    sample: Optional[MetricSample]
    system: SystemInfo
    targets_total: int
    targets_up: int
    targets_down: int
    targets_degraded: int
    alerts: AlertSummary
    recent_alerts: list[Alert]
    last_updated: float


class DemoServiceMode(str, Enum):
    healthy = "healthy"
    slow = "slow"
    down = "down"


class DemoServiceUpdate(BaseModel):
    mode: DemoServiceMode


class StressRequest(BaseModel):
    seconds: int = Field(30, ge=5, le=120)
