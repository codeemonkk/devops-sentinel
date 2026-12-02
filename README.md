# DevOps Sentinel

### Development of a DevOps-Based Automated Monitoring System

DevOps Sentinel is an automated monitoring platform. It continuously collects **real** system metrics, checks the health of web applications over HTTP, detects abnormal conditions with a rule-based **alert engine**, and shows everything on a centralised, real-time **web dashboard**. It also exposes Prometheus-compatible metrics, ships a provisioned Grafana dashboard, runs in Docker Compose, and is validated by a GitHub Actions CI pipeline.

[![CI](https://github.com/codeemonkk/devops-sentinel/actions/workflows/ci.yml/badge.svg)](https://github.com/codeemonkk/devops-sentinel/actions/workflows/ci.yml) [![Uptime](https://github.com/codeemonkk/devops-sentinel/actions/workflows/uptime.yml/badge.svg)](https://github.com/codeemonkk/devops-sentinel/actions/workflows/uptime.yml) ![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB) ![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688) ![React](https://img.shields.io/badge/React-18-61DAFB) ![Prometheus](https://img.shields.io/badge/Prometheus-2.55-E6522C) ![Grafana](https://img.shields.io/badge/Grafana-11-F46800) ![Docker](https://img.shields.io/badge/Docker-Compose-2496ED) ![Tests](https://img.shields.io/badge/tests-42%20passing-0aac23)

**Live demo:** [devops-sentinel-nine.vercel.app](https://devops-sentinel-nine.vercel.app) · **API:** [devops-sentinel-api.onrender.com/docs](https://devops-sentinel-api.onrender.com/docs)

> The live demo runs on free tiers: the dashboard on Vercel, the backend on Render (monitoring its own cloud container). It is **read-only for visitors**; changes need the admin token. The first request after idle can take ~50 s while the backend wakes up.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/codeemonkk/devops-sentinel)

---

## Table of contents

1. [Abstract](#1-abstract)
2. [Introduction](#2-introduction)
3. [Problem statement](#3-problem-statement)
4. [Objectives](#4-objectives)
5. [Proposed solution](#5-proposed-solution)
6. [Technologies used](#6-technologies-used)
7. [System architecture](#7-system-architecture)
8. [Data flow](#8-data-flow)
9. [Features](#9-features)
10. [Installation](#10-installation)
11. [Local development](#11-local-development)
12. [Docker deployment](#12-docker-deployment)
    - [Cloud deployment (Vercel + Render)](#cloud-deployment-vercel--render)
13. [API documentation](#13-api-documentation)
14. [Screenshots](#14-screenshots)
15. [Testing](#15-testing)
16. [Limitations](#16-limitations)
17. [Future scope](#17-future-scope)
18. [Conclusion](#18-conclusion)

---

## 1. Abstract

Modern software runs on infrastructure that can fail at any moment: CPUs saturate, memory leaks, disks fill up and services stop responding. Without continuous monitoring these failures are discovered by users rather than by engineers. **DevOps Sentinel** addresses this by automating the *observe → detect → alert → visualise* loop. A Python FastAPI backend samples host metrics with `psutil` every few seconds, probes registered HTTP endpoints, and evaluates every sample against configurable threshold rules. Alerts are de-duplicated, escalated, auto-resolved and persisted in SQLite. The data is presented on a React dashboard and exported in the Prometheus exposition format, so the industry-standard Prometheus + Grafana stack can scrape, store and chart it. The whole environment is containerised with Docker Compose and checked by a GitHub Actions CI workflow. The result is a small but complete observability platform that shows how monitoring, automation, containerisation and continuous integration fit together in DevOps practice.

## 2. Introduction

DevOps combines software development (Dev) and IT operations (Ops) to shorten delivery cycles while keeping systems reliable. **Monitoring** is one of its pillars: you cannot improve, or even keep running, what you cannot measure. Production teams rely on tools such as Prometheus, Grafana, Datadog and New Relic to collect metrics, raise alerts and give operators shared visibility.

This project builds a working, self-contained monitoring system from first principles and integrates it with those standard tools. It is designed to be easy to run on a single laptop for demonstration, while following the same architectural patterns as production observability platforms.

## 3. Problem statement

* System failures (CPU saturation, memory exhaustion, full disks) and application outages often go unnoticed until users are affected.
* Manually checking servers and websites is slow, error-prone and does not scale.
* Raw metrics without thresholds and alerting do not tell an operator *when to act*.
* Naive alerting produces **alert storms** (the same alert every few seconds) and **flapping** (fire/resolve cycles), which train operators to ignore alerts.
* Monitoring data is often scattered across tools instead of being visible in one place.

**Goal:** build an automated system that continuously monitors resources and application availability, detects abnormal conditions, raises meaningful (non-duplicated) alerts, and presents everything on one centralised dashboard, packaged with DevOps tooling.

## 4. Objectives

1. Collect **real** host metrics (CPU, memory, disk, disk I/O, network, uptime, OS info) at a configurable interval.
2. Monitor the availability and response time of user-defined HTTP endpoints.
3. Implement a **rule-based alert engine** with severities, de-duplication, escalation, acknowledgement, automatic resolution and persistent history.
4. Provide a professional, responsive **real-time dashboard** with historical charts.
5. Expose a **Prometheus-compatible `/metrics`** endpoint and provide Prometheus alert rules and a provisioned **Grafana** dashboard.
6. **Containerise** the system with Docker and orchestrate it with Docker Compose.
7. Automate quality checks with a **GitHub Actions CI** pipeline and an automated test suite.

## 5. Proposed solution

DevOps Sentinel is made of five cooperating parts:

| Component | Responsibility |
|---|---|
| **Metrics collector** | Samples the OS through `psutil` every *N* seconds into a bounded ring buffer (no unbounded memory growth). |
| **Health checker** | Sends asynchronous HTTP probes to each target and classifies it **UP / DEGRADED / DOWN** with timeouts and error classification. |
| **Alert engine** | Evaluates every sample and check against thresholds; one ACTIVE alert per condition, escalation, hysteresis, a sustained-breach window and auto-resolution; history kept in SQLite. |
| **REST API + `/metrics`** | FastAPI endpoints for the dashboard, plus a Prometheus exposition endpoint. |
| **Dashboard** | React + TypeScript single-page app with live status, charts, alert management and settings. |

Prometheus scrapes `/metrics`, evaluates its own alert rules and stores long-term time series; Grafana visualises them.

## 6. Technologies used

| Layer | Technology | Why |
|---|---|---|
| Backend | **Python 3.10+, FastAPI, Uvicorn** | Async, fast, automatic OpenAPI docs, Pydantic validation |
| Metrics | **psutil** | Cross-platform access to real OS metrics |
| HTTP probing | **httpx** (async) | Concurrent health checks with precise timeouts |
| Persistence | **SQLite** | Zero-configuration, file-based, durable alert history |
| Instrumentation | **prometheus-client** | Standard Prometheus exposition format |
| Frontend | **React 18, TypeScript, Vite** | Type-safe, fast builds |
| Styling / UI | **Tailwind CSS, Lucide icons, Framer Motion** | Consistent design system, subtle animation |
| Charts | **Recharts** | Interactive SVG time-series charts |
| Monitoring stack | **Prometheus 2.55, Grafana 11** | Industry-standard metrics storage, alerting and visualisation |
| Containers | **Docker, Docker Compose, nginx** | Reproducible multi-service deployment |
| CI | **GitHub Actions** | Automated tests, builds and config validation on every push |
| Testing | **pytest, pytest-asyncio, httpx MockTransport** | 40 automated backend tests |

## 7. System architecture

```mermaid
flowchart LR
    subgraph Host["Monitored host"]
        OS[(Operating system<br/>CPU · RAM · Disk · Network)]
    end

    subgraph Backend["DevOps Sentinel backend (FastAPI)"]
        COL[Metrics collector<br/>psutil · ring buffer]
        HC[Health checker<br/>async httpx]
        AE[Alert engine<br/>rules · dedup · hysteresis]
        DB[(SQLite<br/>targets · alerts · settings)]
        API[REST API /api/*]
        PM[/metrics<br/>Prometheus exporter/]
    end

    subgraph Targets["Monitored applications"]
        T1[Websites / APIs]
        T2[Demo Service]
    end

    UI[React dashboard]
    PROM[(Prometheus<br/>TSDB + alert rules)]
    GRAF[Grafana dashboards]

    OS --> COL
    HC -- HTTP GET --> T1
    HC -- HTTP GET --> T2
    COL --> AE
    HC --> AE
    AE --> DB
    HC --> DB
    COL --> API
    DB --> API
    API -- JSON polling --> UI
    COL --> PM
    DB --> PM
    PROM -- scrape every 5 s --> PM
    GRAF -- PromQL --> PROM
```

More detail, including sequence and deployment diagrams, is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## 8. Data flow

1. **Collect:** every `collection_interval_seconds` (default 3 s) the collector reads CPU, memory, disk, I/O and network counters through `psutil`. Throughput is computed from the difference between two cumulative counters divided by the elapsed time. Samples go into a bounded `deque` (1200 samples ≈ 1 hour).
2. **Probe:** every `health_check_interval_seconds` (default 10 s) the health checker sends concurrent HTTP GET requests to all targets, measures response time and records status, HTTP code, consecutive failures and availability.
3. **Evaluate:** each sample and check result is passed to the alert engine, which fires, updates, escalates or resolves alerts in SQLite.
4. **Serve:** the dashboard polls the REST API (overview, history, targets, alerts) at the collection interval, and Prometheus scrapes `/metrics` every 5 s.
5. **Visualise:** the React dashboard and Grafana render the same real data.

## 9. Features

**Real-time system monitoring**
* CPU % (overall and per core), RAM % with total/used/available, swap, disk % and free space
* Disk read/write throughput, network upload/download throughput (shows *n/a* where the OS does not support a counter)
* Uptime, boot time, process count, load average, CPU model, physical/logical cores, OS, architecture
* Handles the `psutil` first-sample CPU quirk (the first reading is primed and discarded) and counter resets

**Application health monitoring**
* Add or remove any `http://` / `https://` endpoint from the UI; it is checked immediately
* Status **UP / DEGRADED / DOWN**, HTTP code, response time, last success, consecutive failures, availability %
* Detects connection failures, HTTP 4xx/5xx errors, timeouts and slow responses
* Ships with two local default targets (`Sentinel API` and `Demo Service`), so the demo never depends on the internet

**Automated alert engine**

| Rule | Severity |
|---|---|
| CPU > 80% / > 90% | WARNING / CRITICAL |
| RAM > 85% / > 95% | WARNING / CRITICAL |
| Disk > 90% / > 95% | WARNING / CRITICAL |
| Endpoint unavailable (N consecutive failures) | CRITICAL |
| Response time > 2000 ms | WARNING |
| Endpoint recovered | INFO (history event) |

* One ACTIVE alert per condition (**de-duplication**). While the condition lasts, its value is updated in place.
* **Escalation:** WARNING → CRITICAL updates the same alert and clears its acknowledgement.
* **Sustained-breach window** (like Prometheus `for:`) ignores one-off spikes, and **3-point hysteresis** prevents flapping.
* **Acknowledge** from the UI or API, and **automatic resolution** when the metric returns to normal.
* All thresholds and intervals can be changed at runtime from the Settings page and are persisted in SQLite.

**Dashboard:** sidebar navigation; Overview / System / Applications / Alerts / Settings pages; global health status indicator; last-updated timestamp; metric cards with sparklines; gauges; historical charts with threshold lines and crosshair tooltips; loading skeletons, empty states and error banners; responsive layout for mobile and desktop.

**Demo controls:** switch the Demo Service between *healthy / slow / down*, and start a bounded **real CPU stress test** (one busy process per core for 45 s), so every alert type can be shown live.

**DevOps integration:** Prometheus `/metrics`, Prometheus alert rules, a provisioned Grafana datasource and 17-panel dashboard, Dockerfiles, Docker Compose with health checks, volumes and restart policies, and a GitHub Actions CI pipeline.

## 10. Installation

**Prerequisites:** Python **3.10+**, Node.js **18+** (20 or 22 recommended), and Git. Docker Desktop is optional.

```bash
git clone <your-repo-url> devops-sentinel
cd devops-sentinel
```

### One-command start (recommended for the demo)

**Windows:**
```powershell
.\start.bat          # or: powershell -ExecutionPolicy Bypass -File .\start.ps1
```
**Linux / macOS / Git Bash:**
```bash
./start.sh
```

The script creates the Python virtual environment, installs dependencies, builds the dashboard (first run only) and starts the server.

| URL | What |
|---|---|
| **http://localhost:8000** | Dashboard |
| http://localhost:8000/docs | Interactive API documentation (Swagger UI) |
| http://localhost:8000/metrics | Prometheus metrics |

> Optional local Prometheus without Docker (Windows): `.\start.ps1 -Prometheus`, or run `scripts\start-prometheus.ps1` while the backend is running. It downloads Prometheus 2.55.1 into `tools\` and serves it at http://localhost:9090.

## 11. Local development

Run the backend and the Vite dev server (hot reload) in two terminals:

```bash
# Terminal 1 – backend
cd backend
python -m venv .venv
.venv\Scripts\activate            # Linux/macOS: source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000
```

```bash
# Terminal 2 – frontend
cd frontend
npm install
npm run dev                        # http://localhost:5173 (proxies /api to :8000)
```

**Configuration:** all backend settings are environment variables prefixed with `SENTINEL_` (see [.env.example](.env.example)). Alert thresholds and intervals are changed at runtime on the Settings page.

### Project structure

```
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI app, middleware, /metrics, SPA hosting
│   │   ├── config.py          # Environment configuration (pydantic-settings)
│   │   ├── schemas.py         # Pydantic request/response models & validation
│   │   ├── database.py        # SQLite persistence (targets, alerts, settings)
│   │   ├── collector.py       # psutil metrics collector + ring buffer
│   │   ├── health_checker.py  # Async HTTP health checks
│   │   ├── alert_engine.py    # Rule engine: dedup, escalation, hysteresis, resolution
│   │   ├── monitor.py         # Service container & background loops
│   │   ├── prometheus.py      # Prometheus metrics & custom collector
│   │   ├── demo.py            # Demo service + bounded CPU stress generator
│   │   └── api/               # REST routers (system, metrics, targets, alerts, settings, demo)
│   ├── tests/                 # 40 pytest tests
│   └── Dockerfile
├── frontend/
│   ├── src/{pages,components,lib}/
│   ├── nginx.conf
│   └── Dockerfile
├── monitoring/
│   ├── prometheus/{prometheus.yml, prometheus.local.yml, alert_rules.yml}
│   └── grafana/{provisioning/, dashboards/devops-sentinel.json}
├── docs/                      # Report, architecture, viva questions, demo guide
├── .github/workflows/ci.yml
├── docker-compose.yml
└── start.ps1 / start.bat / start.sh
```

## 12. Docker deployment

Secrets are never committed. Create your local `.env` from the template first and set a strong Grafana password; Compose refuses to start without it.

```bash
cp .env.example .env              # then edit GRAFANA_ADMIN_USER / GRAFANA_ADMIN_PASSWORD
docker compose up -d --build
docker compose ps                 # all services should become "healthy"
```

| Service | URL | Notes |
|---|---|---|
| Dashboard (nginx) | http://localhost:3000 | proxies `/api` to `backend:8000` on the internal network |
| Backend API | http://localhost:8000 | `/docs`, `/metrics` |
| Prometheus | http://localhost:9090 | *Status → Targets* shows `devops-sentinel` **UP**; *Alerts* shows the rules |
| Grafana | http://localhost:3001 | log in with `GRAFANA_ADMIN_USER` / `GRAFANA_ADMIN_PASSWORD` from your `.env`; the dashboard is provisioned automatically |

Containers talk to each other by **service name** (`backend`, `prometheus`), never `localhost`. Data persists in named volumes (`sentinel-data`, `prometheus-data`, `grafana-data`). Stop with `docker compose down` (add `-v` to delete the data).

> Inside a container `psutil` reports the container's view of the host (shared kernel CPU and memory, the container filesystem for disk). For bare-metal host metrics, run the backend directly on the host as in section 10.

### Cloud deployment (Vercel + Render)

```mermaid
flowchart LR
    U[Browser] -->|static SPA| V[Vercel CDN<br/>frontend/]
    V -->|rewrite /api/*, /metrics, /docs| R[Render web service<br/>backend/ Docker image]
    GH[GitHub Actions<br/>uptime.yml every 10 min] -->|synthetic probe| V
    GH --> R
```

| Piece | Where | Config |
|---|---|---|
| Dashboard | Vercel (root directory `frontend`, Vite preset) | [frontend/vercel.json](frontend/vercel.json) - API rewrites, SPA fallback, immutable asset caching, security headers |
| Backend | Render free web service, Docker runtime, Singapore region | [render.yaml](render.yaml) Blueprint - health check `/api/health`, auto-deploy on `backend/**` changes |
| Write protection | `SENTINEL_ADMIN_TOKEN` (generated by Render) | POST/PUT/DELETE under `/api` return 401 without the `X-Admin-Token` header; reads stay public |
| External uptime check | GitHub Actions | [.github/workflows/uptime.yml](.github/workflows/uptime.yml) - fails (and emails) if either site is down |

Because the dashboard calls the API on its own origin and Vercel proxies it, the browser never makes a cross-origin request: no CORS configuration and no API URL baked into the build. The same image runs unchanged anywhere that injects `$PORT` (Render, Railway, Fly.io, Cloud Run). The backend runs a single worker on purpose, so the collection loops run exactly once.

**Deploy your own:** click *Deploy to Render* above, then import the repo on Vercel with root directory `frontend` and change the backend URL in `frontend/vercel.json` if Render gave your service a different name.

**Free-tier caveats:** Render's free instance has an ephemeral filesystem (alert history resets on redeploy) and sleeps after 15 min without traffic; the uptime workflow keeps it awake in practice.

## 13. API documentation

Interactive OpenAPI docs are generated automatically at **`/docs`** (Swagger) and **`/redoc`**.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Liveness probe: status, version, uptime |
| GET | `/api/overview` | Aggregated status for the dashboard (overall health, latest sample, counts, recent alerts) |
| GET | `/api/metrics/current` | Latest real metrics sample + system information |
| GET | `/api/metrics/history?minutes=15&limit=N` | Recent samples for charts |
| GET | `/api/targets` | List monitored endpoints |
| POST | `/api/targets` | Add an endpoint `{ "name": "...", "url": "https://..." }` (201; 409 duplicate; 422 invalid) |
| GET | `/api/targets/{id}` | One endpoint |
| GET | `/api/targets/{id}/history` | Response-time history |
| POST | `/api/targets/{id}/check` | Run a health check now |
| DELETE | `/api/targets/{id}` | Stop monitoring (204; resolves its alerts) |
| GET | `/api/alerts?status=ACTIVE&severity=CRITICAL&limit=200` | Alert history, active first |
| GET | `/api/alerts/summary` | Counts by severity |
| POST | `/api/alerts/{id}/acknowledge` | Acknowledge an alert |
| GET | `/api/settings` | Current thresholds and intervals |
| PUT | `/api/settings` | Update them (validated: warning < critical, ranges) |
| POST | `/api/settings/reset` | Restore defaults |
| GET/PUT | `/api/demo/service` | Demo target / set mode `healthy\|slow\|down` |
| POST/DELETE | `/api/demo/stress` | Start / stop the bounded CPU stress test |
| GET | `/metrics` | Prometheus exposition format |

**Exported Prometheus metrics:** `devops_cpu_usage_percent`, `devops_memory_usage_percent`, `devops_memory_used_bytes`, `devops_memory_total_bytes`, `devops_disk_usage_percent`, `devops_network_bytes_sent_total`, `devops_network_bytes_received_total`, `devops_network_send_rate_bytes`, `devops_network_receive_rate_bytes`, `devops_process_count`, `devops_system_uptime_seconds`, `devops_cpu_cores`, `devops_application_up{target,url}`, `devops_endpoint_response_time_seconds{target,url}`, `devops_endpoint_availability_ratio{target,url}`, `devops_active_alerts{severity}`, `devops_alerts_fired_total{severity}`, `devops_health_checks_total{target,result}`, `devops_http_requests_total{method,path,status}`, `devops_http_request_duration_seconds` (histogram).

Example:
```bash
curl http://localhost:8000/api/metrics/current
curl -X POST http://localhost:8000/api/targets -H "Content-Type: application/json" \
     -d '{"name":"Example","url":"https://example.com"}'
```

## 14. Screenshots

Screenshots are in [`docs/screenshots/`](docs/screenshots/).

| Overview | System monitoring |
|---|---|
| ![Overview](docs/screenshots/overview.png) | ![System](docs/screenshots/system.png) |
| **Applications** | **Alerts** |
| ![Applications](docs/screenshots/applications.png) | ![Alerts](docs/screenshots/alerts.png) |
| **Settings & demo controls** | **Grafana (Docker)** |
| ![Settings](docs/screenshots/settings.png) | *Add `docs/screenshots/grafana.png` after running Docker Compose* |

## 15. Testing

```bash
cd backend
.venv\Scripts\python -m pytest -v      # Linux/macOS: .venv/bin/python -m pytest -v
cd ../frontend && npm run build        # type-check + production build
```

The **40 backend tests** cover:

| File | Covers |
|---|---|
| `test_api.py` | health endpoint, metrics endpoints, `/metrics` content, settings validation, alert generation via threshold change, acknowledgement, target validation (unsafe schemes, credentials, blanks), CRUD, DOWN detection against a closed port, 404/422 error handling, demo modes |
| `test_collector.py` | real psutil values, throughput derived from deltas, bounded history, system info, invalid disk-path fallback |
| `test_alert_engine.py` | default thresholds, de-duplication, escalation and re-acknowledgement, auto-resolution, custom thresholds, failure threshold, recovery INFO event, slow-response warning, sustained-breach window, hysteresis |
| `test_health_checker.py` | UP, HTTP 500, connection failure, timeout, DEGRADED slow response, consecutive failures and availability %, deleted-target race |
| `test_monitoring_config.py` | every metric used in Prometheus alert rules and Grafana panels is actually exported; Docker networking uses service names; Compose services and volumes |

**CI** ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs on every push and pull request with four jobs: backend tests, frontend type-check and build, `promtool` validation of the Prometheus config and rules plus `docker compose config`, and a Docker image build with a container smoke test.

## 16. Limitations

* Monitors a **single host**, the machine running the backend. There are no remote agents.
* Alert notifications appear in the dashboard, logs and Prometheus. There is no email, Slack or SMS delivery yet.
* Metric history in the custom dashboard is in-memory (about 1 hour) and resets on restart. Long-term history is kept by Prometheus.
* No authentication. It is intended for a trusted local network or demo; the API is structured (`api/deps.py`) so an auth dependency can be added.
* SQLite fits a single instance but not horizontally scaled deployments.
* The health checker allows private and loopback addresses by design, because monitoring internal services is a core use case. Exposed publicly, this would need SSRF restrictions.

## 17. Future scope

* Lightweight agents to monitor multiple servers, with host labels
* Notification channels: email (SMTP), Slack or Microsoft Teams webhooks, and integration with Prometheus Alertmanager
* User accounts with role-based access (JWT/OAuth2)
* PostgreSQL / TimescaleDB for long-term storage; Kubernetes deployment with Helm
* Anomaly detection (moving averages or ML) instead of static thresholds
* Container-level monitoring (Docker stats, cAdvisor), log aggregation (Loki/ELK) and tracing (OpenTelemetry)
* SLO / error-budget tracking and a public status page

## 18. Conclusion

DevOps Sentinel shows a complete automated monitoring life cycle: real metric collection, application health checking, intelligent rule-based alerting with de-duplication and anti-flapping, persistent history and real-time visualisation. Combined with Prometheus, Grafana, Docker and CI, the project shows how observability and automation help teams find problems early, shorten recovery time and run reliable systems. These are core goals of DevOps.

---

**Further documentation:** [Project report](docs/PROJECT_REPORT.md) · [Architecture](docs/ARCHITECTURE.md) · [Viva questions](docs/VIVA_QUESTIONS.md) · [Demo guide](docs/DEMO_GUIDE.md)
