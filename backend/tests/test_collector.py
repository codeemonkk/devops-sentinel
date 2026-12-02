"""Tests for the psutil based collector."""
import psutil

from app.collector import MetricsCollector


def test_collect_returns_real_values():
    c = MetricsCollector(history_size=10)
    s = c.collect()
    assert 0 <= s.cpu_percent <= 100
    assert len(s.cpu_per_core) == psutil.cpu_count(logical=True)
    assert s.memory_total == psutil.virtual_memory().total
    assert 0 < s.disk_percent <= 100
    assert s.net_bytes_sent_total >= 0
    assert s.process_count > 0


def test_rates_computed_from_deltas():
    c = MetricsCollector(history_size=10)
    c.collect()
    s2 = c.collect()
    assert s2.net_sent_bytes_per_sec >= 0
    assert s2.net_recv_bytes_per_sec >= 0


def test_history_is_bounded():
    c = MetricsCollector(history_size=3)
    for _ in range(6):
        c.collect()
    assert len(c.get_history()) == 3
    assert len(c.get_history(limit=2)) == 2
    assert c.latest() is c.get_history()[-1]


def test_system_info():
    info = MetricsCollector().system_info()
    assert info.cpu_cores_logical >= 1
    assert info.uptime_seconds > 0
    assert info.os


def test_invalid_disk_path_falls_back():
    c = MetricsCollector(disk_path="/definitely/not/a/real/path/xyz")
    s = c.collect()
    assert s.disk_total > 0
