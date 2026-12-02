"""Unit tests of the rule-based alert engine."""
import time

from app.alert_engine import AlertEngine
from app.schemas import MetricSample, MonitorSettings


def mk(**kw) -> MonitorSettings:
    """Settings that fire on the first breaching sample (sustain tested separately)."""
    kw.setdefault("alert_sustain_samples", 1)
    return MonitorSettings(**kw)


def sample(cpu=10.0, mem=20.0, disk=30.0) -> MetricSample:
    return MetricSample(
        timestamp=time.time(), cpu_percent=cpu, cpu_per_core=[cpu], memory_percent=mem,
        memory_total=100, memory_used=int(mem), memory_available=100 - int(mem), swap_percent=0,
        disk_percent=disk, disk_total=100, disk_used=int(disk), disk_free=100 - int(disk),
        net_sent_bytes_per_sec=0, net_recv_bytes_per_sec=0, net_bytes_sent_total=0,
        net_bytes_recv_total=0, process_count=1,
    )


def active(db):
    return db.list_alerts(status="ACTIVE")


def test_no_alert_when_normal(db):
    AlertEngine(db).evaluate_system(sample(), mk())
    assert active(db) == []


def test_default_thresholds(db):
    eng, cfg = AlertEngine(db), mk()
    eng.evaluate_system(sample(cpu=85, mem=96, disk=91), cfg)
    by_key = {a["rule_key"]: a for a in active(db)}
    assert by_key["system:cpu"]["severity"] == "WARNING"
    assert by_key["system:cpu"]["threshold"] == 80
    assert by_key["system:memory"]["severity"] == "CRITICAL"
    assert by_key["system:disk"]["severity"] == "WARNING"


def test_duplicate_alerts_are_suppressed(db):
    eng, cfg = AlertEngine(db), mk()
    for v in (91, 93, 97, 92):
        eng.evaluate_system(sample(cpu=v), cfg)
    cpu_alerts = db.list_alerts()
    assert len(cpu_alerts) == 1
    assert cpu_alerts[0]["value"] == 92  # current value kept up to date


def test_escalation_resets_acknowledgement(db):
    fired = []
    eng, cfg = AlertEngine(db, on_fire=fired.append), mk()
    eng.evaluate_system(sample(cpu=82), cfg)
    alert = active(db)[0]
    eng.acknowledge(alert["id"])
    assert db.get_alert(alert["id"])["acknowledged"] == 1
    eng.evaluate_system(sample(cpu=95), cfg)
    escalated = db.get_alert(alert["id"])
    assert escalated["severity"] == "CRITICAL"
    assert escalated["acknowledged"] == 0
    assert len(fired) == 2


def test_auto_resolution(db):
    eng, cfg = AlertEngine(db), mk()
    eng.evaluate_system(sample(cpu=95), cfg)
    eng.evaluate_system(sample(cpu=20), cfg)
    assert active(db) == []
    hist = db.list_alerts()
    assert hist[0]["status"] == "RESOLVED" and hist[0]["resolved_at"]
    # A new breach after resolution creates a NEW alert (history is preserved).
    eng.evaluate_system(sample(cpu=95), cfg)
    assert len(db.list_alerts()) == 2


def test_custom_thresholds(db):
    eng = AlertEngine(db)
    cfg = mk(cpu_warning=30, cpu_critical=50)
    eng.evaluate_system(sample(cpu=40), cfg)
    assert active(db)[0]["severity"] == "WARNING"


def _target(**kw):
    base = dict(id=1, name="API", url="http://x", status="UP", consecutive_failures=0,
                response_time_ms=100.0, http_status=200, last_error=None)
    base.update(kw)
    return base


def test_target_down_requires_failure_threshold(db):
    eng, cfg = AlertEngine(db), mk(failure_threshold=2)
    eng.evaluate_target(_target(status="DOWN", consecutive_failures=1, response_time_ms=None), cfg)
    assert active(db) == []
    eng.evaluate_target(_target(status="DOWN", consecutive_failures=2, response_time_ms=None), cfg)
    a = active(db)
    assert len(a) == 1 and a[0]["severity"] == "CRITICAL" and a[0]["rule_key"] == "target:1:down"


def test_target_recovery_resolves_and_logs_info(db):
    eng, cfg = AlertEngine(db), mk(failure_threshold=1)
    eng.evaluate_target(_target(status="DOWN", consecutive_failures=1, response_time_ms=None), cfg)
    eng.evaluate_target(_target(status="UP"), cfg)
    assert active(db) == []
    hist = db.list_alerts()
    assert any(h["severity"] == "INFO" and "recovered" in h["title"] for h in hist)


def test_slow_response_warning(db):
    eng, cfg = AlertEngine(db), mk()
    eng.evaluate_target(_target(status="DEGRADED", response_time_ms=2500.0), cfg)
    a = active(db)
    assert len(a) == 1 and a[0]["severity"] == "WARNING" and a[0]["rule_key"] == "target:1:slow"
    eng.evaluate_target(_target(status="UP", response_time_ms=50.0), cfg)
    assert active(db) == []


def test_sustained_breach_required_before_firing(db):
    eng, cfg = AlertEngine(db), MonitorSettings(alert_sustain_samples=3)
    eng.evaluate_system(sample(cpu=95), cfg)
    eng.evaluate_system(sample(cpu=95), cfg)
    assert active(db) == []  # transient spike, not yet confirmed
    eng.evaluate_system(sample(cpu=95), cfg)
    assert active(db)[0]["rule_key"] == "system:cpu"


def test_spike_interrupted_resets_counter(db):
    eng, cfg = AlertEngine(db), MonitorSettings(alert_sustain_samples=2)
    for v in (95, 10, 95, 10):
        eng.evaluate_system(sample(cpu=v), cfg)
    assert db.list_alerts() == []


def test_hysteresis_prevents_flapping(db):
    eng, cfg = AlertEngine(db), mk()
    for v in (82, 79, 81, 78.5, 83):  # hovering around the 80% warning line
        eng.evaluate_system(sample(cpu=v), cfg)
    assert len(db.list_alerts()) == 1 and active(db)
    eng.evaluate_system(sample(cpu=70), cfg)  # clearly below 80 - 3
    assert active(db) == []
