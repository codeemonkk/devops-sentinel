"""End-to-end tests of the REST API and the Prometheus endpoint."""


def test_health_endpoint(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["service"] == "DevOps Sentinel"
    assert body["uptime_seconds"] >= 0


def test_current_metrics_are_real_and_in_range(client):
    r = client.get("/api/metrics/current")
    assert r.status_code == 200
    data = r.json()
    s = data["sample"]
    for key in ("cpu_percent", "memory_percent", "disk_percent"):
        assert 0 <= s[key] <= 100
    assert s["memory_total"] > 0
    assert s["memory_used"] + s["memory_available"] == s["memory_total"]
    assert data["system"]["cpu_cores_logical"] >= 1
    assert data["system"]["uptime_seconds"] > 0


def test_metrics_history(client):
    r = client.get("/api/metrics/history")
    assert r.status_code == 200
    assert len(r.json()["samples"]) >= 1
    assert client.get("/api/metrics/history?limit=0").status_code == 422


def test_prometheus_endpoint_exposes_custom_metrics(client):
    client.get("/api/health")  # generate an HTTP request metric
    r = client.get("/metrics")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/plain")
    text = r.text
    for name in (
        "devops_cpu_usage_percent",
        "devops_memory_usage_percent",
        "devops_disk_usage_percent",
        "devops_network_bytes_sent_total",
        "devops_network_bytes_received_total",
        "devops_http_requests_total",
        "devops_active_alerts",
    ):
        assert name in text, name


def test_settings_roundtrip_and_validation(client):
    s = client.get("/api/settings").json()
    assert s["cpu_warning"] == 80 and s["cpu_critical"] == 90
    s["cpu_warning"] = 70
    r = client.put("/api/settings", json=s)
    assert r.status_code == 200 and r.json()["cpu_warning"] == 70
    assert client.get("/api/settings").json()["cpu_warning"] == 70

    bad = {**s, "cpu_warning": 95, "cpu_critical": 90}
    assert client.put("/api/settings", json=bad).status_code == 422
    assert client.put("/api/settings", json={**s, "memory_critical": 150}).status_code == 422


def test_lowering_threshold_triggers_real_alert(client):
    s = client.get("/api/settings").json()
    s.update(cpu_warning=1, cpu_critical=2, memory_warning=1, memory_critical=2, alert_sustain_samples=1)
    client.put("/api/settings", json=s)
    alerts = client.get("/api/alerts?status=ACTIVE").json()
    keys = {a["rule_key"] for a in alerts}
    assert "system:memory" in keys  # memory is always > 2%
    mem = next(a for a in alerts if a["rule_key"] == "system:memory")
    assert mem["severity"] == "CRITICAL" and mem["threshold"] == 2

    # Raising the threshold above the current value resolves it automatically.
    s.update(memory_warning=99.5, memory_critical=100)
    client.put("/api/settings", json=s)
    mem_after = next(a for a in client.get("/api/alerts").json() if a["id"] == mem["id"])
    assert mem_after["status"] == "RESOLVED" and mem_after["resolved_at"]


def test_acknowledge_alert(client):
    s = client.get("/api/settings").json()
    s.update(memory_warning=1, memory_critical=2, alert_sustain_samples=1)
    client.put("/api/settings", json=s)
    alert = client.get("/api/alerts?status=ACTIVE").json()[0]
    r = client.post(f"/api/alerts/{alert['id']}/acknowledge")
    assert r.status_code == 200 and r.json()["acknowledged"] is True
    assert client.post("/api/alerts/99999/acknowledge").status_code == 404


def test_target_validation(client):
    for bad in ("ftp://example.com", "javascript:alert(1)", "file:///etc/passwd", "not a url", "http://"):
        r = client.post("/api/targets", json={"name": "x", "url": bad})
        assert r.status_code == 422, bad
    assert client.post("/api/targets", json={"name": "  ", "url": "http://example.com"}).status_code == 422
    assert client.post("/api/targets", json={"name": "c", "url": "http://user:pw@example.com"}).status_code == 422


def test_target_crud_and_down_detection(client):
    # Port 9 (discard) on localhost is not listening → connection failure → DOWN.
    r = client.post("/api/targets", json={"name": "Dead service", "url": "http://127.0.0.1:9/health"})
    assert r.status_code == 201
    t = r.json()
    assert t["status"] == "DOWN"
    assert t["consecutive_failures"] == 1
    assert t["availability_percent"] == 0
    assert t["last_error"]

    assert client.post("/api/targets", json={"name": "dup", "url": "http://127.0.0.1:9/health"}).status_code == 409
    assert len(client.get("/api/targets").json()) == 1

    # Second failure reaches the default failure_threshold (2) → CRITICAL alert.
    client.post(f"/api/targets/{t['id']}/check")
    alerts = client.get("/api/alerts?status=ACTIVE").json()
    assert any(a["rule_key"] == f"target:{t['id']}:down" and a["severity"] == "CRITICAL" for a in alerts)

    hist = client.get(f"/api/targets/{t['id']}/history").json()
    assert len(hist["samples"]) == 2

    assert client.delete(f"/api/targets/{t['id']}").status_code == 204
    assert client.delete(f"/api/targets/{t['id']}").status_code == 404
    assert client.get(f"/api/targets/{t['id']}").status_code == 404
    # Deleting a target resolves its alerts.
    assert not any(a["rule_key"].startswith(f"target:{t['id']}") for a in client.get("/api/alerts?status=ACTIVE").json())


def test_overview(client):
    r = client.get("/api/overview")
    assert r.status_code == 200
    body = r.json()
    assert body["overall_status"] in ("HEALTHY", "WARNING", "CRITICAL")
    assert body["sample"] is not None


def test_demo_service_modes(client):
    assert client.get("/api/demo/service").status_code == 200
    client.put("/api/demo/service", json={"mode": "down"})
    assert client.get("/api/demo/service").status_code == 503
    assert client.put("/api/demo/service", json={"mode": "bogus"}).status_code == 422
    client.put("/api/demo/service", json={"mode": "healthy"})
    assert client.get("/api/demo/status").json()["service_mode"] == "healthy"


def test_unknown_routes_and_bad_params(client):
    assert client.get("/api/does-not-exist").status_code == 404
    assert client.get("/api/targets/abc").status_code == 422
    assert client.get("/api/alerts?severity=LOUD").status_code == 422


def test_admin_token_makes_api_read_only(config):
    from fastapi.testclient import TestClient
    from app.main import create_app

    config.admin_token = "s3cret"
    with TestClient(create_app(config)) as c:
        assert c.get("/api/health").json()["auth_required"] is True
        assert c.get("/api/settings").status_code == 200  # reads stay public
        body = c.get("/api/settings").json()
        assert c.put("/api/settings", json=body).status_code == 401
        assert c.put("/api/settings", json=body, headers={"X-Admin-Token": "wrong"}).status_code == 401
        assert c.put("/api/settings", json=body, headers={"X-Admin-Token": "s3cret"}).status_code == 200


def test_no_admin_token_means_open_api(client):
    assert client.get("/api/health").json()["auth_required"] is False
    body = client.get("/api/settings").json()
    assert client.put("/api/settings", json=body).status_code == 200
