"""SQLite persistence layer for monitored targets, alert history and settings.

A single connection guarded by a lock is used. All operations are short and the
workload is tiny, so this is simpler and safer than a connection pool.
"""
from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

SCHEMA = """
CREATE TABLE IF NOT EXISTS targets (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    name                TEXT NOT NULL,
    url                 TEXT NOT NULL UNIQUE,
    status              TEXT NOT NULL DEFAULT 'PENDING',
    http_status         INTEGER,
    response_time_ms    REAL,
    last_checked        TEXT,
    last_success        TEXT,
    last_error          TEXT,
    consecutive_failures INTEGER NOT NULL DEFAULT 0,
    total_checks        INTEGER NOT NULL DEFAULT 0,
    successful_checks   INTEGER NOT NULL DEFAULT 0,
    created_at          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alerts (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    rule_key        TEXT NOT NULL,
    severity        TEXT NOT NULL,
    title           TEXT NOT NULL,
    description     TEXT NOT NULL,
    resource        TEXT NOT NULL,
    value           REAL,
    threshold       REAL,
    unit            TEXT NOT NULL DEFAULT '',
    status          TEXT NOT NULL,
    acknowledged    INTEGER NOT NULL DEFAULT 0,
    acknowledged_at TEXT,
    created_at      TEXT NOT NULL,
    updated_at      TEXT NOT NULL,
    resolved_at     TEXT
);
CREATE INDEX IF NOT EXISTS idx_alerts_status ON alerts(status);
CREATE INDEX IF NOT EXISTS idx_alerts_rule ON alerts(rule_key, status);

CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
"""


def utcnow_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class Database:
    def __init__(self, path: str):
        self.path = path
        if path != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        self._conn = sqlite3.connect(path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._lock = threading.Lock()
        with self._lock:
            self._conn.executescript(SCHEMA)
            if path != ":memory:":
                self._conn.execute("PRAGMA journal_mode=WAL")
            self._conn.commit()

    # -- low level helpers -------------------------------------------------
    def execute(self, sql: str, params: tuple | dict = ()) -> sqlite3.Cursor:
        with self._lock:
            cur = self._conn.execute(sql, params)
            self._conn.commit()
            return cur

    def fetchone(self, sql: str, params: tuple | dict = ()) -> Optional[dict[str, Any]]:
        with self._lock:
            row = self._conn.execute(sql, params).fetchone()
        return dict(row) if row else None

    def fetchall(self, sql: str, params: tuple | dict = ()) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(sql, params).fetchall()
        return [dict(r) for r in rows]

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    # -- settings ----------------------------------------------------------
    def get_setting(self, key: str) -> Optional[Any]:
        row = self.fetchone("SELECT value FROM settings WHERE key = ?", (key,))
        return json.loads(row["value"]) if row else None

    def set_setting(self, key: str, value: Any) -> None:
        self.execute(
            "INSERT INTO settings(key, value) VALUES(?, ?) "
            "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            (key, json.dumps(value)),
        )

    # -- targets -----------------------------------------------------------
    def list_targets(self) -> list[dict[str, Any]]:
        return self.fetchall("SELECT * FROM targets ORDER BY id")

    def get_target(self, target_id: int) -> Optional[dict[str, Any]]:
        return self.fetchone("SELECT * FROM targets WHERE id = ?", (target_id,))

    def get_target_by_url(self, url: str) -> Optional[dict[str, Any]]:
        return self.fetchone("SELECT * FROM targets WHERE url = ?", (url,))

    def create_target(self, name: str, url: str) -> dict[str, Any]:
        cur = self.execute(
            "INSERT INTO targets(name, url, created_at) VALUES(?, ?, ?)", (name, url, utcnow_iso())
        )
        return self.get_target(cur.lastrowid)  # type: ignore[return-value]

    def delete_target(self, target_id: int) -> bool:
        return self.execute("DELETE FROM targets WHERE id = ?", (target_id,)).rowcount > 0

    def update_target_check(self, target_id: int, **fields: Any) -> None:
        if not fields:
            return
        cols = ", ".join(f"{k} = :{k}" for k in fields)
        fields["id"] = target_id
        self.execute(f"UPDATE targets SET {cols} WHERE id = :id", fields)

    # -- alerts ------------------------------------------------------------
    def get_active_alert(self, rule_key: str) -> Optional[dict[str, Any]]:
        return self.fetchone(
            "SELECT * FROM alerts WHERE rule_key = ? AND status = 'ACTIVE' ORDER BY id DESC LIMIT 1",
            (rule_key,),
        )

    def get_alert(self, alert_id: int) -> Optional[dict[str, Any]]:
        return self.fetchone("SELECT * FROM alerts WHERE id = ?", (alert_id,))

    def insert_alert(self, **fields: Any) -> dict[str, Any]:
        now = utcnow_iso()
        fields.setdefault("created_at", now)
        fields.setdefault("updated_at", now)
        cols = ", ".join(fields)
        placeholders = ", ".join(f":{k}" for k in fields)
        cur = self.execute(f"INSERT INTO alerts({cols}) VALUES({placeholders})", fields)
        return self.get_alert(cur.lastrowid)  # type: ignore[return-value]

    def update_alert(self, alert_id: int, **fields: Any) -> None:
        fields["updated_at"] = utcnow_iso()
        cols = ", ".join(f"{k} = :{k}" for k in fields)
        fields["id"] = alert_id
        self.execute(f"UPDATE alerts SET {cols} WHERE id = :id", fields)

    def list_alerts(
        self, status: Optional[str] = None, severity: Optional[str] = None, limit: int = 100
    ) -> list[dict[str, Any]]:
        clauses, params = [], []
        if status:
            clauses.append("status = ?")
            params.append(status)
        if severity:
            clauses.append("severity = ?")
            params.append(severity)
        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        params.append(limit)
        return self.fetchall(
            f"SELECT * FROM alerts {where} "
            "ORDER BY CASE status WHEN 'ACTIVE' THEN 0 ELSE 1 END, id DESC LIMIT ?",
            tuple(params),
        )

    def alert_summary(self) -> dict[str, int]:
        row = self.fetchone(
            """
            SELECT
              SUM(CASE WHEN status='ACTIVE' THEN 1 ELSE 0 END) AS active_total,
              SUM(CASE WHEN status='ACTIVE' AND severity='CRITICAL' THEN 1 ELSE 0 END) AS active_critical,
              SUM(CASE WHEN status='ACTIVE' AND severity='WARNING' THEN 1 ELSE 0 END) AS active_warning,
              SUM(CASE WHEN status='ACTIVE' AND severity='INFO' THEN 1 ELSE 0 END) AS active_info,
              SUM(CASE WHEN status='ACTIVE' AND acknowledged=0 THEN 1 ELSE 0 END) AS unacknowledged,
              COUNT(*) AS total_history
            FROM alerts
            """
        ) or {}
        return {k: int(v or 0) for k, v in row.items()}

    def resolve_alerts_for_prefix(self, prefix: str) -> None:
        """Resolve all active alerts whose rule_key starts with `prefix` (e.g. deleted target)."""
        now = utcnow_iso()
        self.execute(
            "UPDATE alerts SET status='RESOLVED', resolved_at=?, updated_at=? "
            "WHERE status='ACTIVE' AND rule_key LIKE ?",
            (now, now, prefix + "%"),
        )
