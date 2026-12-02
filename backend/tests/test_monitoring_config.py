"""Consistency checks between the backend, Prometheus config, alert rules and Grafana.

Every metric referenced by a Prometheus alert rule or a Grafana panel must be
actually exported by the backend's /metrics endpoint.
"""
import json
import re
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
MON = ROOT / "monitoring"
METRIC_RE = re.compile(r"\b(devops_[a-z_]+)")


def exported_metric_names(client) -> set[str]:
    # Populate the per-target series with one responding target (no network needed).
    db = client.app.state.monitor.db
    t = db.create_target("t", "http://example.invalid/health")
    db.update_target_check(t["id"], status="UP", http_status=200, response_time_ms=12.0, total_checks=1, successful_checks=1)
    text = client.get("/metrics").text
    names = set()
    for line in text.splitlines():
        if line.startswith("devops_"):
            names.add(re.split(r"[{ ]", line, 1)[0])
    return names


def _base(name: str) -> str:
    # histogram series (_bucket/_sum/_count) belong to their base metric
    return re.sub(r"_(bucket|sum|count)$", "", name)


def test_prometheus_configs_are_valid_yaml():
    for f in ("prometheus.yml", "prometheus.local.yml"):
        cfg = yaml.safe_load((MON / "prometheus" / f).read_text())
        jobs = {j["job_name"]: j for j in cfg["scrape_configs"]}
        assert jobs["devops-sentinel"]["metrics_path"] == "/metrics"
        assert "alert_rules.yml" in cfg["rule_files"]
    docker_target = yaml.safe_load((MON / "prometheus" / "prometheus.yml").read_text())["scrape_configs"][0]
    # inside Docker the backend must be addressed by service name, not localhost
    assert docker_target["static_configs"][0]["targets"] == ["backend:8000"]


def test_alert_rules_reference_exported_metrics(client):
    exported = {_base(n) for n in exported_metric_names(client)}
    rules = yaml.safe_load((MON / "prometheus" / "alert_rules.yml").read_text())
    count = 0
    for group in rules["groups"]:
        for rule in group["rules"]:
            assert rule["labels"]["severity"] in ("warning", "critical")
            for m in METRIC_RE.findall(rule["expr"]):
                assert _base(m) in exported, f"{rule['alert']} uses unknown metric {m}"
            count += 1
    assert count >= 8


def test_grafana_dashboard_references_exported_metrics(client):
    exported = {_base(n) for n in exported_metric_names(client)}
    dash = json.loads((MON / "grafana" / "dashboards" / "devops-sentinel.json").read_text())
    exprs = [t["expr"] for p in dash["panels"] for t in p.get("targets", [])]
    assert len(exprs) >= 10
    for e in exprs:
        for m in METRIC_RE.findall(e):
            assert _base(m) in exported, f"Grafana panel uses unknown metric {m}"
    ds = yaml.safe_load((MON / "grafana" / "provisioning" / "datasources" / "datasource.yml").read_text())
    assert ds["datasources"][0]["url"] == "http://prometheus:9090"


def test_docker_compose_services():
    compose = yaml.safe_load((ROOT / "docker-compose.yml").read_text())
    services = compose["services"]
    assert {"backend", "frontend", "prometheus", "grafana"} <= set(services)
    for name in services:
        assert services[name].get("restart") == "unless-stopped"
    assert "sentinel-data:/data" in services["backend"]["volumes"]
