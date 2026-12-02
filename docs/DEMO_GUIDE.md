# Demo Guide (3–5 minutes)

A step-by-step script for presenting DevOps Sentinel at a university evaluation.

## Before the evaluators arrive (2 minutes)

1. Open a terminal in the project folder and run:
   ```powershell
   .\start.bat
   ```
   Wait for `Uvicorn running on http://127.0.0.1:8000`.
2. Open **http://localhost:8000** in the browser. Wait about 30 seconds so the charts have some history.
3. Open these extra tabs: **http://localhost:8000/docs** and **http://localhost:8000/metrics**.
   (If Docker is installed and you prefer it: `docker compose up -d --build`, then use http://localhost:3000, http://localhost:9090 and http://localhost:3001.)
4. Go to **Settings** and make sure the Demo Service is **Healthy** and no stress test is running.
5. Optional: open VS Code with `backend/app/alert_engine.py` ready to show.

> Tip: to make the "unavailable" alert appear faster, set **Health check interval** to `3` seconds on the Settings page before the demo. Change it back afterwards.

---

## The demo

### 0:00 – 0:30 · Introduction (Overview page)
> "DevOps Sentinel is an automated monitoring system. It collects real metrics from this machine, checks applications over HTTP, detects problems with a rule-based alert engine, and shows everything here. It also integrates with Prometheus, Grafana, Docker and GitHub Actions."

Point at:
* the **status pill** at the top left and the **health banner**, which show overall health at a glance;
* **Last updated**, which ticks every 3 seconds. The data is live.

### 0:30 – 1:15 · Real system monitoring (System page)
* Show the **CPU / Memory / Disk gauges** and **host information** (hostname, OS, cores, uptime).
* Show the **historical charts** with the dashed **warning/critical threshold lines**.
* Switch the time range: **5m / 15m / 1h**.
> "These are not random numbers. They come from the operating system through psutil. For example, memory matches Task Manager." (Open Task Manager next to it if possible.)

### 1:15 – 2:15 · Application monitoring and a real outage (Applications + Settings)
1. On **Applications**, show the two targets, **Sentinel API** and **Demo Service**: status, HTTP code, response time, availability %.
2. **Add a target** live, for example name `Broken service`, URL `http://127.0.0.1:9/`. It turns **DOWN** immediately with "Connection failed".
   * Also try `ftp://example.com` to show **input validation** (rejected).
3. Go to **Settings → Demonstration controls** and click **Down**.
4. Return to **Applications**. Within one or two check intervals the Demo Service becomes **DOWN (HTTP 503)** and the sidebar alert badge turns red.
> "The health checker probes every endpoint periodically with timeouts. After 2 consecutive failures the alert engine raises a CRITICAL alert."

### 2:15 – 3:15 · Alert engine (Alerts page)
1. Open **Alerts** and show the **CRITICAL "Demo Service is unavailable"** alert with its value, threshold, resource and timestamp.
2. Click **Acknowledge**.
3. Go back to Settings, click **Slow**, wait for the next check: a **WARNING "responding slowly"** alert appears (2.5 s > 2000 ms threshold) and the DOWN alert **auto-resolves**.
4. Click **Healthy**: everything resolves and an **INFO "recovered"** event is recorded.
5. Point out the **filters** (Active/Resolved, severity) and the **history** stored in SQLite.
> "Alerts are de-duplicated: one alert per condition, updated in place, never repeated every few seconds. A breach must be sustained, like Prometheus' `for:` clause, and hysteresis prevents flapping."

**Optional (CPU alert with real load):** Settings → **Start 45 s CPU stress**. On the Overview page CPU climbs to about 100% and a CPU CRITICAL alert fires, then resolves on its own when the test ends.
*Faster alternative:* set **CPU warning = 5**, **critical = 10**, **Save**. An alert fires within a few seconds. Then click **Restore defaults**.

### 3:15 – 4:15 · DevOps integration
* **/metrics tab:** "This is the Prometheus exposition format: `devops_cpu_usage_percent`, `devops_application_up`, `devops_http_requests_total` and others."
* **/docs tab:** the auto-generated OpenAPI documentation for the REST API.
* **Prometheus** (if running, http://localhost:9090): *Status → Targets* shows the `devops-sentinel` target **UP**. Query `devops_cpu_usage_percent` in *Graph*. *Alerts* shows the rules from `alert_rules.yml`.
* **Grafana** (Docker only, http://localhost:3001): the **DevOps Sentinel** dashboard is provisioned automatically.
* In VS Code, show **`docker-compose.yml`** (4 services, health checks, volumes) and **`.github/workflows/ci.yml`** (tests, build, promtool, Docker smoke test).

### 4:15 – 5:00 · Wrap-up
* Run the tests live: `cd backend; .venv\Scripts\python -m pytest -q` → **40 passed**.
> "To summarise: real metrics, application health checks, an automated alert engine with persistent history, a real-time dashboard, and Prometheus, Grafana, Docker and CI integration. That covers the monitoring side of a DevOps pipeline."

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `start.bat` says Python is not found | Install Python 3.10+ and tick "Add to PATH" |
| Port 8000 already in use | Close the other program, or run `uvicorn app.main:app --port 8001` from `backend/` (then update the `SENTINEL_SELF_BASE_URL` env var) |
| Dashboard shows "Backend offline" | The backend is not running. Start it again |
| Charts say "Collecting data…" | Wait 6–10 seconds after starting; charts need at least 2 real samples |
| Old dashboard after code changes | `.\start.ps1 -Rebuild` |
| Want a clean slate | Stop the server and delete `backend/data/sentinel.db` |
