"""Real system metrics collection using psutil.

Every value reported here comes from the operating system. Rates (network and
disk throughput) are derived from the difference between two consecutive
cumulative counters divided by the elapsed wall-clock time.
"""
from __future__ import annotations

import logging
import os
import platform
import socket
import threading
import time
from collections import deque
from typing import Optional

import psutil

from .schemas import MetricSample, SystemInfo

log = logging.getLogger("sentinel.collector")


def _cpu_model() -> str:
    """Best-effort human readable CPU model name across platforms."""
    try:
        if platform.system() == "Linux":
            with open("/proc/cpuinfo", encoding="utf-8") as fh:
                for line in fh:
                    if line.lower().startswith("model name"):
                        return line.split(":", 1)[1].strip()
        elif platform.system() == "Darwin":
            import subprocess

            out = subprocess.run(
                ["sysctl", "-n", "machdep.cpu.brand_string"], capture_output=True, text=True, timeout=2
            )
            if out.stdout.strip():
                return out.stdout.strip()
    except Exception:  # pragma: no cover - platform specific
        pass
    return platform.processor() or platform.machine() or "Unknown CPU"


class MetricsCollector:
    """Collects samples and keeps a bounded in-memory history (ring buffer)."""

    def __init__(self, history_size: int = 1200, disk_path: Optional[str] = None):
        self.history: deque[MetricSample] = deque(maxlen=history_size)
        self.disk_path = disk_path or os.path.abspath(os.sep)
        self._lock = threading.Lock()
        self._cpu_model = _cpu_model()
        self._prev_time: Optional[float] = None
        self._prev_net = None
        self._prev_disk = None
        # psutil.cpu_percent(interval=None) compares against the previous call;
        # the very first call always returns 0.0, so prime it now.
        psutil.cpu_percent(interval=None)
        psutil.cpu_percent(interval=None, percpu=True)
        self._primed_at = time.monotonic()

    # ------------------------------------------------------------------
    def _safe_disk_io(self):
        try:
            return psutil.disk_io_counters()  # may be None (e.g. some containers)
        except Exception:
            return None

    def _safe_disk_usage(self):
        try:
            return psutil.disk_usage(self.disk_path)
        except Exception as exc:  # invalid path → fall back to filesystem root
            log.warning("disk_usage(%s) failed: %s", self.disk_path, exc)
            self.disk_path = os.path.abspath(os.sep)
            return psutil.disk_usage(self.disk_path)

    def collect(self) -> MetricSample:
        """Take one real measurement and append it to the history."""
        # Ensure a meaningful CPU window on the first measurement.
        if self._prev_time is None and time.monotonic() - self._primed_at < 0.5:
            time.sleep(0.5)

        now = time.time()
        cpu = psutil.cpu_percent(interval=None)
        per_core = psutil.cpu_percent(interval=None, percpu=True)
        mem = psutil.virtual_memory()
        try:
            swap_pct = psutil.swap_memory().percent
        except Exception:
            swap_pct = 0.0
        disk = self._safe_disk_usage()
        net = psutil.net_io_counters()
        dio = self._safe_disk_io()

        sent_rate = recv_rate = 0.0
        read_rate: Optional[float] = None
        write_rate: Optional[float] = None
        if self._prev_time is not None:
            elapsed = max(now - self._prev_time, 1e-6)
            if self._prev_net is not None:
                # max(0, …) guards against counter resets (e.g. interface restart).
                sent_rate = max(0, net.bytes_sent - self._prev_net.bytes_sent) / elapsed
                recv_rate = max(0, net.bytes_recv - self._prev_net.bytes_recv) / elapsed
            if dio is not None and self._prev_disk is not None:
                read_rate = max(0, dio.read_bytes - self._prev_disk.read_bytes) / elapsed
                write_rate = max(0, dio.write_bytes - self._prev_disk.write_bytes) / elapsed
        elif dio is not None:
            read_rate = write_rate = 0.0

        try:
            load = [round(x, 2) for x in psutil.getloadavg()]
        except Exception:
            load = None

        try:
            procs = len(psutil.pids())
        except Exception:
            procs = 0

        sample = MetricSample(
            timestamp=now,
            cpu_percent=round(cpu, 1),
            cpu_per_core=[round(c, 1) for c in per_core],
            memory_percent=round(mem.percent, 1),
            memory_total=mem.total,
            memory_used=mem.total - mem.available,
            memory_available=mem.available,
            swap_percent=round(swap_pct, 1),
            disk_percent=round(disk.percent, 1),
            disk_total=disk.total,
            disk_used=disk.used,
            disk_free=disk.free,
            disk_read_bytes_per_sec=None if read_rate is None else round(read_rate, 1),
            disk_write_bytes_per_sec=None if write_rate is None else round(write_rate, 1),
            net_sent_bytes_per_sec=round(sent_rate, 1),
            net_recv_bytes_per_sec=round(recv_rate, 1),
            net_bytes_sent_total=net.bytes_sent,
            net_bytes_recv_total=net.bytes_recv,
            process_count=procs,
            load_average=load,
        )

        self._prev_time, self._prev_net, self._prev_disk = now, net, dio
        with self._lock:
            self.history.append(sample)
        return sample

    # ------------------------------------------------------------------
    def latest(self) -> Optional[MetricSample]:
        with self._lock:
            return self.history[-1] if self.history else None

    def get_history(self, since: Optional[float] = None, limit: Optional[int] = None) -> list[MetricSample]:
        with self._lock:
            items = list(self.history)
        if since is not None:
            items = [s for s in items if s.timestamp >= since]
        if limit is not None and limit > 0:
            items = items[-limit:]
        return items

    def system_info(self) -> SystemInfo:
        boot = psutil.boot_time()
        uname = platform.uname()
        return SystemInfo(
            hostname=socket.gethostname(),
            os=uname.system,
            os_release=uname.release,
            os_version=uname.version,
            architecture=uname.machine,
            python_version=platform.python_version(),
            cpu_model=self._cpu_model,
            cpu_cores_physical=psutil.cpu_count(logical=False),
            cpu_cores_logical=psutil.cpu_count(logical=True) or 1,
            boot_time=boot,
            uptime_seconds=max(0.0, time.time() - boot),
            disk_path=self.disk_path,
        )
