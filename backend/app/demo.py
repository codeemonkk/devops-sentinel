"""Demonstration helpers.

These make it possible to show every monitoring feature live, without relying
on external websites:

* ``DemoService`` — a local endpoint whose behaviour can be switched between
  healthy, slow (2.5 s responses) and down (HTTP 503). The default "Demo
  Service" target points at it, so UP / DEGRADED / DOWN transitions and their
  alerts can be demonstrated on demand.
* ``CpuStress`` — generates REAL CPU load by running short-lived busy-loop
  subprocesses (one per logical core) for a bounded number of seconds, so the
  CPU alert rules can be triggered by genuine measurements.
"""
from __future__ import annotations

import logging
import subprocess
import sys
import time
from typing import Optional

import psutil

log = logging.getLogger("sentinel.demo")

_BUSY_LOOP = "import time\nend=time.time()+{seconds}\nwhile time.time()<end:\n    pass\n"


class DemoService:
    def __init__(self) -> None:
        self.mode = "healthy"
        self.changed_at = time.time()

    def set_mode(self, mode: str) -> None:
        self.mode = mode
        self.changed_at = time.time()


class CpuStress:
    def __init__(self) -> None:
        self.procs: list[subprocess.Popen] = []
        self.ends_at: Optional[float] = None

    @property
    def running(self) -> bool:
        self.procs = [p for p in self.procs if p.poll() is None]
        return bool(self.procs)

    def start(self, seconds: int) -> None:
        if self.running:
            raise RuntimeError("A stress test is already running")
        workers = psutil.cpu_count(logical=True) or 1
        code = _BUSY_LOOP.format(seconds=int(seconds))
        # Bounded: fixed number of workers, each exits by itself after `seconds`.
        self.procs = [subprocess.Popen([sys.executable, "-c", code]) for _ in range(workers)]
        self.ends_at = time.time() + seconds
        log.info("CPU stress started: %d workers for %ds", workers, seconds)

    def stop(self) -> None:
        for p in self.procs:
            if p.poll() is None:
                p.kill()
        for p in self.procs:
            try:
                p.wait(timeout=2)
            except Exception:
                pass
        self.procs = []
        self.ends_at = None

    def status(self) -> dict:
        running = self.running
        return {
            "running": running,
            "workers": len(self.procs),
            "seconds_remaining": max(0, round(self.ends_at - time.time())) if running and self.ends_at else 0,
        }
