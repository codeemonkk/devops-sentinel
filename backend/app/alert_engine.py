"""Rule-based alert engine.

Design:
  * Every alert condition has a stable `rule_key` (e.g. ``system:cpu`` or
    ``target:3:down``). At most ONE alert per rule_key may be ACTIVE at a time,
    which de-duplicates alerts: while the condition persists the existing alert
    is updated (current value / severity) instead of a new row being inserted
    every few seconds.
  * If a WARNING condition worsens to CRITICAL the same alert is escalated and
    its acknowledgement is cleared so operators notice the change.
  * When the metric returns to normal the alert is automatically RESOLVED.
  * All alerts are persisted in SQLite, giving a full alert history.
"""
from __future__ import annotations

import logging
from typing import Any, Callable, Optional

from .database import Database, utcnow_iso
from .schemas import MetricSample, MonitorSettings, Severity

log = logging.getLogger("sentinel.alerts")

SEVERITY_RANK = {Severity.INFO.value: 0, Severity.WARNING.value: 1, Severity.CRITICAL.value: 2}

# Percentage points a metric must fall below its warning threshold before an
# active alert auto-resolves (prevents fire/resolve flapping at the boundary).
HYSTERESIS = 3.0

SYSTEM_RULES = {
    # metric key: (sample attribute, label)
    "cpu": ("cpu_percent", "CPU usage"),
    "memory": ("memory_percent", "Memory usage"),
    "disk": ("disk_percent", "Disk usage"),
}


class AlertEngine:
    def __init__(self, db: Database, on_fire: Optional[Callable[[dict[str, Any]], None]] = None):
        self.db = db
        self.on_fire = on_fire  # hook used by the Prometheus counter
        self._breaches: dict[str, int] = {}  # consecutive breaching samples per metric

    # ------------------------------------------------------------------
    # Generic primitives
    # ------------------------------------------------------------------
    def fire(
        self,
        rule_key: str,
        severity: Severity,
        title: str,
        description: str,
        resource: str,
        value: Optional[float],
        threshold: Optional[float],
        unit: str = "",
    ) -> dict[str, Any]:
        """Create an alert, or update the existing ACTIVE alert for this rule."""
        existing = self.db.get_active_alert(rule_key)
        if existing is None:
            alert = self.db.insert_alert(
                rule_key=rule_key,
                severity=severity.value,
                title=title,
                description=description,
                resource=resource,
                value=value,
                threshold=threshold,
                unit=unit,
                status="ACTIVE",
                acknowledged=0,
            )
            log.warning("ALERT FIRED [%s] %s - %s", severity.value, title, description)
            if self.on_fire:
                self.on_fire(alert)
            return alert

        updates: dict[str, Any] = {"value": value, "description": description}
        if existing["severity"] != severity.value:
            escalated = SEVERITY_RANK[severity.value] > SEVERITY_RANK[existing["severity"]]
            updates.update(severity=severity.value, title=title, threshold=threshold)
            if escalated:
                # Escalation must be noticed again even if the warning was acknowledged.
                updates.update(acknowledged=0, acknowledged_at=None)
                log.warning("ALERT ESCALATED [%s] %s", severity.value, title)
                if self.on_fire:
                    self.on_fire({**existing, **updates})
        self.db.update_alert(existing["id"], **updates)
        return {**existing, **updates}

    def resolve(self, rule_key: str, value: Optional[float] = None) -> Optional[dict[str, Any]]:
        """Resolve the active alert for `rule_key` if one exists."""
        existing = self.db.get_active_alert(rule_key)
        if existing is None:
            return None
        fields: dict[str, Any] = {"status": "RESOLVED", "resolved_at": utcnow_iso()}
        if value is not None:
            fields["value"] = value
        self.db.update_alert(existing["id"], **fields)
        log.info("ALERT RESOLVED %s", existing["title"])
        return {**existing, **fields}

    def acknowledge(self, alert_id: int) -> Optional[dict[str, Any]]:
        alert = self.db.get_alert(alert_id)
        if alert is None:
            return None
        if not alert["acknowledged"]:
            self.db.update_alert(alert_id, acknowledged=1, acknowledged_at=utcnow_iso())
        return self.db.get_alert(alert_id)

    # ------------------------------------------------------------------
    # System resource rules
    # ------------------------------------------------------------------
    def evaluate_system(self, sample: MetricSample, settings: MonitorSettings) -> None:
        """Apply the CPU / memory / disk threshold rules to one sample.

        Anti-flapping (similar to Prometheus' ``for:`` clause and hysteresis):
          * a breach must persist for ``alert_sustain_samples`` consecutive samples
            before an alert fires, so a single spike does not page anyone;
          * an active alert only resolves once the value drops HYSTERESIS points
            below the warning threshold, so a value hovering at the threshold
            does not fire/resolve repeatedly.
        """
        for metric, (attr, label) in SYSTEM_RULES.items():
            value = float(getattr(sample, attr))
            warning = getattr(settings, f"{metric}_warning")
            critical = getattr(settings, f"{metric}_critical")
            rule_key = f"system:{metric}"

            # --- Normal range: resolve (with hysteresis) -------------------
            if value < warning:
                self._breaches[metric] = 0
                active = self.db.get_active_alert(rule_key)
                if active is None or value <= warning - HYSTERESIS:
                    # Resolve, keeping the last breaching value on the record.
                    self.resolve(rule_key)
                continue

            # --- Breach: fire only once it has been sustained ---------------
            self._breaches[metric] = self._breaches.get(metric, 0) + 1
            if self._breaches[metric] < settings.alert_sustain_samples and self.db.get_active_alert(rule_key) is None:
                continue  # transient spike; wait for confirmation

            if value >= critical:
                self.fire(
                    rule_key,
                    Severity.CRITICAL,
                    f"{label} critical",
                    f"{label} is {value:.1f}%, above the critical threshold of {critical:.0f}%.",
                    resource=f"host/{metric}",
                    value=value,
                    threshold=critical,
                    unit="%",
                )
            else:
                self.fire(
                    rule_key,
                    Severity.WARNING,
                    f"{label} high",
                    f"{label} is {value:.1f}%, above the warning threshold of {warning:.0f}%.",
                    resource=f"host/{metric}",
                    value=value,
                    threshold=warning,
                    unit="%",
                )

    # ------------------------------------------------------------------
    # Application / endpoint rules
    # ------------------------------------------------------------------
    def evaluate_target(self, target: dict[str, Any], settings: MonitorSettings) -> None:
        tid, name = target["id"], target["name"]
        down_key, slow_key = f"target:{tid}:down", f"target:{tid}:slow"
        status = target["status"]
        failures = int(target["consecutive_failures"])
        rt = target.get("response_time_ms")

        if status == "DOWN":
            self.resolve(slow_key)
            if failures >= settings.failure_threshold:
                self.fire(
                    down_key,
                    Severity.CRITICAL,
                    f"{name} is unavailable",
                    f"{target['url']} failed {failures} consecutive health check(s): "
                    f"{target.get('last_error') or 'unknown error'}.",
                    resource=f"target/{name}",
                    value=float(failures),
                    threshold=float(settings.failure_threshold),
                    unit="failures",
                )
            return

        # Target is reachable (UP or DEGRADED)
        resolved = self.resolve(down_key)
        if resolved is not None:
            # Record an informational recovery event in the history.
            self.db.insert_alert(
                rule_key=f"target:{tid}:recovered",
                severity=Severity.INFO.value,
                title=f"{name} recovered",
                description=f"{target['url']} is reachable again (HTTP {target.get('http_status')}).",
                resource=f"target/{name}",
                value=rt,
                threshold=None,
                unit="ms",
                status="RESOLVED",
                acknowledged=1,
                resolved_at=utcnow_iso(),
            )

        if rt is not None and rt > settings.response_time_warning_ms:
            self.fire(
                slow_key,
                Severity.WARNING,
                f"{name} responding slowly",
                f"Response time {rt:.0f} ms exceeds the {settings.response_time_warning_ms:.0f} ms threshold.",
                resource=f"target/{name}",
                value=round(rt, 1),
                threshold=settings.response_time_warning_ms,
                unit="ms",
            )
        else:
            self.resolve(slow_key)
