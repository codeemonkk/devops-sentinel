"""Prometheus instrumentation.

* ``devops_http_requests_total`` / ``devops_http_request_duration_seconds`` are
  classic client-library metrics updated by an HTTP middleware.
* System and endpoint metrics are exported by a *custom collector* that reads
  the latest real sample at scrape time. This lets us expose psutil's
  cumulative network counters as true Prometheus counters (``*_total``).
"""
from __future__ import annotations

from typing import TYPE_CHECKING, Optional

from prometheus_client import REGISTRY, Counter, Histogram
from prometheus_client.core import CounterMetricFamily, GaugeMetricFamily

if TYPE_CHECKING:  # pragma: no cover
    from .monitor import MonitorService

HTTP_REQUESTS = Counter(
    "devops_http_requests_total",
    "Total HTTP requests handled by the DevOps Sentinel API",
    ["method", "path", "status"],
)
HTTP_LATENCY = Histogram(
    "devops_http_request_duration_seconds",
    "Latency of HTTP requests handled by the DevOps Sentinel API",
    ["method", "path"],
    buckets=(0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5),
)
ALERTS_FIRED = Counter(
    "devops_alerts_fired_total",
    "Number of alerts fired (including escalations) by the alert engine",
    ["severity"],
)
HEALTH_CHECKS = Counter(
    "devops_health_checks_total",
    "Number of endpoint health checks performed",
    ["target", "result"],
)


class SentinelCollector:
    """Exports the latest real system / target state on every scrape."""

    def __init__(self) -> None:
        self.service: Optional["MonitorService"] = None

    def collect(self):
        svc = self.service
        if svc is None:
            return
        sample = svc.collector.latest()
        if sample is not None:
            yield GaugeMetricFamily("devops_cpu_usage_percent", "Host CPU utilisation in percent", value=sample.cpu_percent)
            yield GaugeMetricFamily("devops_memory_usage_percent", "Host RAM utilisation in percent", value=sample.memory_percent)
            yield GaugeMetricFamily("devops_memory_used_bytes", "Host RAM in use in bytes", value=sample.memory_used)
            yield GaugeMetricFamily("devops_memory_total_bytes", "Host RAM total in bytes", value=sample.memory_total)
            yield GaugeMetricFamily("devops_disk_usage_percent", "Disk utilisation in percent", value=sample.disk_percent)
            yield CounterMetricFamily("devops_network_bytes_sent", "Total bytes sent on all interfaces", value=sample.net_bytes_sent_total)
            yield CounterMetricFamily("devops_network_bytes_received", "Total bytes received on all interfaces", value=sample.net_bytes_recv_total)
            yield GaugeMetricFamily("devops_network_send_rate_bytes", "Current upload throughput in bytes/second", value=sample.net_sent_bytes_per_sec)
            yield GaugeMetricFamily("devops_network_receive_rate_bytes", "Current download throughput in bytes/second", value=sample.net_recv_bytes_per_sec)
            yield GaugeMetricFamily("devops_process_count", "Number of running processes", value=sample.process_count)

        info = svc.collector.system_info()
        yield GaugeMetricFamily("devops_system_uptime_seconds", "Host uptime in seconds", value=info.uptime_seconds)
        yield GaugeMetricFamily("devops_cpu_cores", "Logical CPU cores", value=info.cpu_cores_logical)

        up = GaugeMetricFamily("devops_application_up", "1 if the monitored endpoint is reachable, else 0", labels=["target", "url"])
        rt = GaugeMetricFamily("devops_endpoint_response_time_seconds", "Last response time of the monitored endpoint", labels=["target", "url"])
        avail = GaugeMetricFamily("devops_endpoint_availability_ratio", "Ratio of successful checks (0-1)", labels=["target", "url"])
        for t in svc.db.list_targets():
            if t["status"] == "PENDING":
                continue
            labels = [t["name"], t["url"]]
            up.add_metric(labels, 0 if t["status"] == "DOWN" else 1)
            if t["response_time_ms"] is not None:
                rt.add_metric(labels, t["response_time_ms"] / 1000.0)
            if t["total_checks"]:
                avail.add_metric(labels, t["successful_checks"] / t["total_checks"])
        yield up
        yield rt
        yield avail

        summary = svc.db.alert_summary()
        active = GaugeMetricFamily("devops_active_alerts", "Number of currently active alerts", labels=["severity"])
        active.add_metric(["CRITICAL"], summary["active_critical"])
        active.add_metric(["WARNING"], summary["active_warning"])
        active.add_metric(["INFO"], summary["active_info"])
        yield active


sentinel_collector = SentinelCollector()
REGISTRY.register(sentinel_collector)  # module is imported once, so registration happens once
