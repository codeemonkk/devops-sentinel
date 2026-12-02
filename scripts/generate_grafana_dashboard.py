"""Generates monitoring/grafana/dashboards/devops-sentinel.json (Grafana provisioning).

Run: python scripts/generate_grafana_dashboard.py
"""
import json
from pathlib import Path

DS = {"type": "prometheus", "uid": "prometheus"}
_id = 0


def nid():
    global _id
    _id += 1
    return _id


def target(expr, legend="", ref="A"):
    return {"datasource": DS, "expr": expr, "legendFormat": legend, "refId": ref}


def gauge(title, expr, x, y, warn, crit):
    return {
        "id": nid(), "type": "gauge", "title": title, "datasource": DS,
        "gridPos": {"h": 6, "w": 4, "x": x, "y": y},
        "targets": [target(expr)],
        "fieldConfig": {"defaults": {"unit": "percent", "min": 0, "max": 100, "decimals": 1,
            "thresholds": {"mode": "absolute", "steps": [
                {"color": "green", "value": None}, {"color": "#fbb315", "value": warn}, {"color": "red", "value": crit}]}},
            "overrides": []},
        "options": {"reduceOptions": {"calcs": ["lastNotNull"]}, "showThresholdMarkers": True},
    }


def stat(title, expr, x, y, unit="none", w=4, mappings=None, color_steps=None):
    return {
        "id": nid(), "type": "stat", "title": title, "datasource": DS,
        "gridPos": {"h": 6, "w": w, "x": x, "y": y},
        "targets": [target(expr)],
        "fieldConfig": {"defaults": {"unit": unit, "mappings": mappings or [],
            "thresholds": {"mode": "absolute", "steps": color_steps or [{"color": "blue", "value": None}]}},
            "overrides": []},
        "options": {"reduceOptions": {"calcs": ["lastNotNull"]}, "colorMode": "background", "graphMode": "area", "textMode": "auto"},
    }


def timeseries(title, targets, x, y, w=12, h=8, unit="percent", maxv=None):
    defaults = {"unit": unit, "custom": {"lineWidth": 2, "fillOpacity": 12, "gradientMode": "opacity", "showPoints": "never"}}
    if maxv is not None:
        defaults.update(min=0, max=maxv)
    return {
        "id": nid(), "type": "timeseries", "title": title, "datasource": DS,
        "gridPos": {"h": h, "w": w, "x": x, "y": y},
        "targets": targets,
        "fieldConfig": {"defaults": defaults, "overrides": []},
        "options": {"legend": {"displayMode": "list", "placement": "bottom"}, "tooltip": {"mode": "multi"}},
    }


def row(title, y):
    return {"id": nid(), "type": "row", "title": title, "collapsed": False, "gridPos": {"h": 1, "w": 24, "x": 0, "y": y}, "panels": []}


panels = [
    row("Host resources", 0),
    gauge("CPU usage", "devops_cpu_usage_percent", 0, 1, 80, 90),
    gauge("Memory usage", "devops_memory_usage_percent", 4, 1, 85, 95),
    gauge("Disk usage", "devops_disk_usage_percent", 8, 1, 90, 95),
    stat("Host uptime", "devops_system_uptime_seconds", 12, 1, unit="s"),
    stat("Active critical alerts", 'devops_active_alerts{severity="CRITICAL"}', 16, 1,
         color_steps=[{"color": "green", "value": None}, {"color": "red", "value": 1}]),
    stat("Active warning alerts", 'devops_active_alerts{severity="WARNING"}', 20, 1,
         color_steps=[{"color": "green", "value": None}, {"color": "#fbb315", "value": 1}]),
    timeseries("CPU & memory utilisation", [
        target("devops_cpu_usage_percent", "CPU", "A"),
        target("devops_memory_usage_percent", "Memory", "B"),
        target("devops_disk_usage_percent", "Disk", "C")], 0, 7, maxv=100),
    timeseries("Network throughput", [
        target("rate(devops_network_bytes_received_total[1m])", "Download", "A"),
        target("rate(devops_network_bytes_sent_total[1m])", "Upload", "B")], 12, 7, unit="Bps"),
    row("Application health", 15),
    stat("Applications up", "sum(devops_application_up)", 0, 16, w=4,
         color_steps=[{"color": "red", "value": None}, {"color": "green", "value": 1}]),
    {
        "id": nid(), "type": "stat", "title": "Endpoint status", "datasource": DS,
        "gridPos": {"h": 6, "w": 8, "x": 4, "y": 16},
        "targets": [target("devops_application_up", "{{target}}")],
        "fieldConfig": {"defaults": {
            "mappings": [{"type": "value", "options": {"0": {"text": "DOWN", "color": "red"}, "1": {"text": "UP", "color": "green"}}}],
            "thresholds": {"mode": "absolute", "steps": [{"color": "red", "value": None}, {"color": "green", "value": 1}]}}, "overrides": []},
        "options": {"reduceOptions": {"calcs": ["lastNotNull"]}, "colorMode": "background", "textMode": "value_and_name", "graphMode": "none"},
    },
    {
        "id": nid(), "type": "bargauge", "title": "Availability", "datasource": DS,
        "gridPos": {"h": 6, "w": 12, "x": 12, "y": 16},
        "targets": [target("devops_endpoint_availability_ratio * 100", "{{target}}")],
        "fieldConfig": {"defaults": {"unit": "percent", "min": 0, "max": 100,
            "thresholds": {"mode": "absolute", "steps": [{"color": "red", "value": None}, {"color": "#fbb315", "value": 95}, {"color": "green", "value": 99}]}}, "overrides": []},
        "options": {"orientation": "horizontal", "displayMode": "gradient", "reduceOptions": {"calcs": ["lastNotNull"]}},
    },
    timeseries("Endpoint response time", [target("devops_endpoint_response_time_seconds", "{{target}}")], 0, 22, unit="s"),
    timeseries("API request rate by route", [
        target('sum by (path) (rate(devops_http_requests_total[1m]))', "{{path}}")], 12, 22, unit="reqps"),
    timeseries("API latency p95", [
        target('histogram_quantile(0.95, sum by (le) (rate(devops_http_request_duration_seconds_bucket[5m])))', "p95")], 0, 30, unit="s"),
    timeseries("Alerts fired (per 5m)", [
        target('sum by (severity) (increase(devops_alerts_fired_total[5m]))', "{{severity}}")], 12, 30, unit="short"),
]

dashboard = {
    "uid": "devops-sentinel",
    "title": "DevOps Sentinel - System & Application Monitoring",
    "tags": ["devops", "monitoring", "sentinel"],
    "timezone": "browser",
    "schemaVersion": 39,
    "version": 1,
    "refresh": "5s",
    "time": {"from": "now-15m", "to": "now"},
    "panels": panels,
    "templating": {"list": []},
    "annotations": {"list": []},
    "editable": True,
}

out = Path(__file__).resolve().parent.parent / "monitoring" / "grafana" / "dashboards" / "devops-sentinel.json"
out.write_text(json.dumps(dashboard, indent=2), encoding="utf-8")
print(f"wrote {out} ({len(panels)} panels)")
