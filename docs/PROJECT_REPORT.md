# PROJECT REPORT

## DevOps Sentinel: Development of a DevOps-Based Automated Monitoring System

**Submitted in partial fulfilment of the requirements for the degree of**
**Bachelor of Technology in Computer Science and Engineering**

| | |
|---|---|
| **Project type** | Minor Project |
| **Student name** | *[Your Name]* |
| **Roll number** | *[Roll No.]* |
| **Guide** | *[Guide Name]* |
| **Department** | Computer Science and Engineering |
| **Institution** | *[University / College Name]* |
| **Academic year** | 2026–27 |

---

## Certificate

*This is to certify that the project entitled "DevOps Sentinel: Development of a DevOps-Based Automated Monitoring System" is a bona fide work carried out by [Student Name] under my supervision, in partial fulfilment of the requirements for the award of the degree of Bachelor of Technology in Computer Science and Engineering.*

*Signature of Guide:* ____________________   *Signature of HOD:* ____________________

## Declaration

*I hereby declare that the work presented in this report is my own and has not been submitted elsewhere for the award of any degree. All sources used have been acknowledged.*

*Signature:* ____________________   *Date:* ____________________

## Acknowledgement

*I express my sincere gratitude to my project guide [Guide Name] for their guidance and encouragement, to the Head of the Department and faculty members of the Department of Computer Science and Engineering for their support, and to my family and friends for their constant motivation.*

---

## Table of Contents

1. Abstract
2. Introduction
3. Literature Survey
4. Problem Definition and Objectives
5. System Requirements
6. System Analysis and Design
7. Implementation
8. Testing
9. Results and Discussion
10. Limitations and Future Scope
11. Conclusion
12. References
13. Appendix

---

## 1. Abstract

Modern software is deployed continuously onto infrastructure that can degrade without warning. Processor saturation, memory exhaustion, full disks and unresponsive services cause outages that, without automation, are often found by end users before engineers. This project presents **DevOps Sentinel**, an automated monitoring system that continuously observes system resources and application availability, detects abnormal conditions with a rule-based alert engine, and shows operational data on a centralised real-time web dashboard.

The backend is implemented in Python with the FastAPI framework. It collects genuine operating-system metrics with the `psutil` library, performs concurrent HTTP health checks with `httpx`, and evaluates each observation against configurable thresholds. The alert engine supports three severity levels, de-duplication, escalation, acknowledgement, automatic resolution and anti-flapping (a sustained-breach window and hysteresis), and stores the full alert history in SQLite. A React and TypeScript dashboard displays live metrics, historical charts, application status and alerts. The system exposes a Prometheus-compatible `/metrics` endpoint and includes Prometheus alert rules, a provisioned Grafana dashboard, Docker containerisation with Docker Compose orchestration, and a GitHub Actions continuous-integration pipeline. Forty automated tests verify the system. The project shows how monitoring, automation, containerisation and CI combine into a practical DevOps observability solution.

**Keywords:** DevOps, monitoring, observability, alerting, Prometheus, Grafana, Docker, CI/CD, FastAPI, React.

---

## 2. Introduction

### 2.1 Background

The DevOps movement brought software development and IT operations together to deliver software rapidly *and* reliably. Practices such as continuous integration, continuous delivery, infrastructure as code and automated testing have greatly increased deployment frequency. More frequent change also means more opportunities for failure, which makes **continuous monitoring** essential. Industry frameworks such as Google's Site Reliability Engineering (SRE) treat monitoring as the foundation of service reliability: it underpins incident response, capacity planning and the measurement of service-level objectives.

### 2.2 Motivation

Commercial observability platforms (Datadog, New Relic, Dynatrace) are powerful, but they are proprietary and costly, and they hide their internal mechanisms. Open-source stacks such as Prometheus and Grafana are widely adopted but need integration work. Building a monitoring system from first principles, and integrating it with these standard tools, gives a deep understanding of how metrics are collected, how alerts are designed so they do not overwhelm operators, and how monitoring fits into an automated DevOps tool chain.

### 2.3 Scope

The project covers a single monitored host (the machine running the backend) and any number of HTTP(S) endpoints, up to 50. It includes metric collection, health checking, alerting, persistence, visualisation, a Prometheus/Grafana integration, containerisation and CI. Multi-host agents, notification delivery (email/SMS) and authentication are outside the scope of this phase and are discussed as future work.

---

## 3. Literature Survey

| # | System / work | Key idea | Relevance to this project |
|---|---|---|---|
| 1 | **Nagios** (1999) | Check-based monitoring with plugins and host/service states (OK / WARNING / CRITICAL) | Inspired the UP/DEGRADED/DOWN states and the three-level severity model |
| 2 | **Zabbix** | Agent-based metric collection with triggers and problem acknowledgement | Inspired the acknowledgement workflow and trigger thresholds |
| 3 | **Prometheus** (SoundCloud, 2012; CNCF 2016) | Pull-based metrics, dimensional data model, PromQL, `for:` clause in alert rules | Used directly; the sustained-breach window mirrors `for:` |
| 4 | **Grafana** | Data-source-agnostic visualisation; dashboards as code | Used directly through provisioning |
| 5 | Beyer et al., *Site Reliability Engineering* (Google, 2016) | Four golden signals; alerts must be actionable; avoid alert fatigue | Guided the choice of metrics and the de-duplication/anti-flapping design |
| 6 | **Datadog / New Relic** (SaaS) | Unified observability UI, status at a glance | Guided the dashboard UX (health banner, cards, charts) |
| 7 | Kim et al., *The DevOps Handbook* (2016) | The "Three Ways": flow, feedback, continual learning | Monitoring is the feedback mechanism of DevOps |

**Gap identified:** existing tools are either heavyweight enterprise products or low-level components that need integration. An educational yet functional system that shows the *whole* pipeline (collection → detection → alerting → visualisation → containerised deployment → CI) in one understandable codebase is valuable for learning and for small teams.

---

## 4. Problem Definition and Objectives

### 4.1 Problem statement

To design and develop an automated system that continuously monitors system resources and the availability of web applications, collects performance metrics, detects abnormal conditions, generates meaningful (non-duplicated) alerts, and presents all monitoring information through a centralised web dashboard, deployable with standard DevOps tooling.

### 4.2 Objectives

1. Collect real CPU, memory, disk, disk-I/O, network, uptime and OS metrics at a configurable interval.
2. Monitor HTTP endpoints for availability, status code and response time, computing availability percentage and consecutive failures.
3. Implement an automated, configurable, rule-based alert engine with persistent history.
4. Build a professional, responsive, real-time web dashboard with historical charts.
5. Expose metrics in Prometheus format and integrate Prometheus and Grafana.
6. Containerise the system and orchestrate it with Docker Compose.
7. Automate testing and build validation with a CI pipeline.

---

## 5. System Requirements

### 5.1 Functional requirements

| ID | Requirement |
|---|---|
| FR1 | The system shall sample host metrics every 1–60 s (default 3 s). |
| FR2 | The system shall let users add, list, check and remove HTTP(S) targets. |
| FR3 | The system shall classify targets as UP, DEGRADED or DOWN and track response time, availability and failures. |
| FR4 | The system shall raise alerts when thresholds are exceeded, with severities INFO, WARNING and CRITICAL. |
| FR5 | The system shall not create duplicate alerts for an ongoing condition. |
| FR6 | The system shall resolve alerts automatically when conditions return to normal. |
| FR7 | Users shall be able to acknowledge alerts and view the alert history. |
| FR8 | Users shall be able to change thresholds and intervals at runtime. |
| FR9 | The system shall expose a Prometheus-compatible `/metrics` endpoint. |
| FR10 | The dashboard shall display live metrics, charts, application status and alerts. |

### 5.2 Non-functional requirements

| Category | Requirement |
|---|---|
| Performance | API responses under 100 ms; health checks run concurrently; monitoring overhead under 1% CPU |
| Reliability | A failing check or collection error never stops the background loops |
| Scalability of memory | Bounded in-memory history (ring buffer) |
| Security | Input validation, safe URL schemes only, parameterised SQL, no committed secrets, non-root container |
| Usability | First screen communicates overall health; responsive on mobile and laptop |
| Portability | Runs on Windows, Linux and macOS, natively or in Docker |
| Maintainability | Modular layered code, type hints, automated tests, CI |

### 5.3 Hardware and software requirements

| Item | Minimum |
|---|---|
| Processor / RAM | Dual-core CPU, 4 GB RAM |
| OS | Windows 10/11, Linux or macOS |
| Software | Python 3.10+, Node.js 18+, Git; optionally Docker Desktop |
| Browser | Any modern browser (Chrome, Edge, Firefox) |

---

## 6. System Analysis and Design

### 6.1 Architecture

The system follows a layered architecture: presentation (React dashboard, Grafana), application (FastAPI with service and domain modules), and data (SQLite, Prometheus TSDB).

```mermaid
flowchart LR
    OS[(Host OS)] --> COL[Metrics Collector]
    HC[Health Checker] -->|HTTP| T[Monitored Apps]
    COL --> AE[Alert Engine]
    HC --> AE
    AE --> DB[(SQLite)]
    HC --> DB
    COL --> API[REST API]
    DB --> API
    API --> UI[React Dashboard]
    COL --> M[/metrics/]
    DB --> M
    P[(Prometheus)] -->|scrape| M
    G[Grafana] --> P
```

### 6.2 Module description

| Module | Description |
|---|---|
| **MetricsCollector** (`collector.py`) | Reads psutil counters, derives throughput from counter deltas, handles platform differences (missing disk I/O counters, invalid disk path, first-sample CPU), and stores samples in a `deque` with a fixed maximum length. |
| **HealthChecker** (`health_checker.py`) | Sends asynchronous GET requests with a timeout through a shared `httpx.AsyncClient`, limited by a semaphore (10 concurrent). Classifies the results and updates statistics. |
| **AlertEngine** (`alert_engine.py`) | Applies threshold rules; manages the alert life cycle (fire, update, escalate, resolve); applies the sustained-breach window and hysteresis; records recovery events. |
| **MonitorService** (`monitor.py`) | Composition root: builds components, loads runtime settings, seeds default targets, and owns the two background tasks. |
| **Database** (`database.py`) | Thread-safe SQLite wrapper (single connection + lock, WAL mode). |
| **Prometheus exporter** (`prometheus.py`) | HTTP request counter and latency histogram via middleware; a custom collector exports gauges and counters from the latest real sample at scrape time. |
| **REST API** (`api/`) | Routers for system, metrics, targets, alerts, settings and demo, with Pydantic schemas. |
| **Dashboard** (`frontend/`) | Pages: Overview, System, Applications, Alerts, Settings. Shared polling context, typed API client, reusable component library. |

### 6.3 Alert life cycle (state diagram)

```mermaid
stateDiagram-v2
    [*] --> Normal
    Normal --> Pending: value ≥ warning
    Pending --> Normal: recovers before N samples
    Pending --> Active: breach sustained for N samples
    Active --> Active: value updated (no duplicate)
    Active --> Active: escalation WARNING → CRITICAL (ack cleared)
    Active --> Resolved: value < warning − hysteresis
    Resolved --> [*]
```

### 6.4 Use-case summary

| Actor | Use cases |
|---|---|
| Operator | View system health · view metric history · add/remove targets · run a check now · view/filter alerts · acknowledge an alert · change thresholds |
| Prometheus | Scrape `/metrics` · evaluate alert rules |
| Scheduler (internal) | Collect metrics · run health checks · evaluate rules |

### 6.5 Database design

Three tables: **targets** (endpoint definition and the latest check statistics), **alerts** (full event history with severity, value, threshold, status, acknowledgement and timestamps), and **settings** (JSON key/value pairs for runtime configuration). Indexes on `alerts(status)` and `alerts(rule_key, status)` make the "find the active alert for this rule" lookup fast; it runs on every evaluation. The ER diagram is in `docs/ARCHITECTURE.md`.

---

## 7. Implementation

### 7.1 Technology stack

Python 3.10 · FastAPI 0.115 · Uvicorn · psutil 6 · httpx 0.28 · Pydantic 2 · prometheus-client · SQLite · React 18 · TypeScript 5.6 · Vite 5 · Tailwind CSS 3 · Recharts · Framer Motion · Lucide · Prometheus 2.55 · Grafana 11 · Docker · Docker Compose · nginx · GitHub Actions · pytest.

### 7.2 Metric collection

```python
# collector.py (simplified)
psutil.cpu_percent(interval=None)          # prime: first call always returns 0.0
...
net = psutil.net_io_counters()
elapsed = now - self._prev_time
sent_rate = max(0, net.bytes_sent - self._prev_net.bytes_sent) / elapsed
self.history.append(sample)                # deque(maxlen=1200) – bounded memory
```

The collector runs in a worker thread (`asyncio.to_thread`) so blocking system calls never stall the event loop that serves API requests.

### 7.3 Health checking

Each probe records `time.perf_counter()` before and after the request. Exceptions are mapped to precise causes: `httpx.TimeoutException` becomes *"Timed out after 5s"*, `httpx.ConnectError` becomes *"Connection failed"*, and other `httpx.HTTPError`s keep their class name. HTTP status ≥ 400 means DOWN, and a successful response slower than the threshold means DEGRADED. Statistics (`total_checks`, `successful_checks`, `consecutive_failures`) are updated atomically in SQLite.

### 7.4 Alert engine

```python
# alert_engine.py (simplified)
if value < warning:
    self._breaches[metric] = 0
    if active is None or value <= warning - HYSTERESIS:
        self.resolve(rule_key)              # auto-resolution with hysteresis
    continue
self._breaches[metric] += 1
if self._breaches[metric] < settings.alert_sustain_samples and no_active_alert:
    continue                                # transient spike – like Prometheus 'for:'
self.fire(rule_key, CRITICAL if value >= critical else WARNING, ...)
```

`fire()` inserts a new alert only if no ACTIVE alert exists for the `rule_key`. Otherwise it updates the existing one and escalates it if the severity increased. This one invariant ("at most one active alert per condition") gives de-duplication.

### 7.5 Prometheus integration

A middleware increments `devops_http_requests_total{method,path,status}` and observes `devops_http_request_duration_seconds`, using the **route template** as the path label so cardinality stays bounded. A custom collector registered in the default registry yields gauges (CPU, memory, disk, application up, response time, availability, active alerts) and counters (network bytes) at scrape time. Prometheus scrapes every 5 s, and `alert_rules.yml` defines nine alerting rules with `for:` durations.

### 7.6 Dashboard

The React app uses a `MonitoringProvider` context that polls `/api/overview` and `/api/metrics/history` at the collection interval, so every component shows consistent data. Its design system has a dark navy palette, reserved status colours (green / amber / red, always paired with an icon and label), and a fixed-order categorical palette for chart series. It includes loading skeletons, empty states, error banners and a responsive sidebar that becomes a drawer on mobile. Charts plot only real samples, with dashed threshold lines and crosshair tooltips.

### 7.7 Containerisation and CI

* **Backend image:** `python:3.11-slim`, dependency layer cached, non-root user, built-in `HEALTHCHECK`.
* **Frontend image:** multi-stage, a Node build stage followed by an nginx runtime that proxies `/api` to `backend:8000`.
* **Compose:** four services, a bridge network, three named volumes, health checks and ordered start-up.
* **GitHub Actions:** backend tests, frontend type-check and build, promtool and compose validation, image builds and a container smoke test.

### 7.8 Demonstration features

A built-in **Demo Service** endpoint can be switched to *healthy*, *slow* (2.5 s) or *down* (HTTP 503), and a bounded **CPU stress generator** runs one busy-loop process per core for 45 s. Together they let every alert type be triggered with genuine measured conditions during a presentation, without depending on external websites.

---

## 8. Testing

### 8.1 Strategy

| Level | Tooling | Examples |
|---|---|---|
| Unit | pytest | Alert engine rules, collector behaviour |
| Component (mocked I/O) | `httpx.MockTransport` | Health classification for 200, 500, timeout, connection refused, slow |
| API / integration | FastAPI `TestClient`, temporary SQLite per test | CRUD, validation, error codes, alert generation and resolution through the API |
| Configuration consistency | PyYAML + live `/metrics` | Every metric used in Prometheus rules and Grafana panels is actually exported |
| Build | `tsc` + Vite | Type safety of the whole frontend |
| End-to-end (manual and scripted) | Live server | DOWN → SLOW → HEALTHY transitions, alert fire/resolve, acknowledgement |

### 8.2 Selected test cases

| ID | Test case | Input | Expected | Result |
|---|---|---|---|---|
| TC1 | Health endpoint | GET `/api/health` | 200, `status: ok` | Pass |
| TC2 | Real metrics in range | GET `/api/metrics/current` | 0 ≤ cpu, mem, disk ≤ 100; used + available = total | Pass |
| TC3 | Prometheus exposition | GET `/metrics` | Contains all custom `devops_*` metrics | Pass |
| TC4 | Default CPU warning | cpu = 85 | One WARNING alert, threshold 80 | Pass |
| TC5 | De-duplication | cpu = 91, 93, 97, 92 | Exactly 1 alert, value 92 | Pass |
| TC6 | Escalation | 82 → ack → 95 | Same alert CRITICAL, ack cleared | Pass |
| TC7 | Auto-resolution | 95 → 20 | Alert RESOLVED with `resolved_at` | Pass |
| TC8 | Sustained breach | 3-sample window, 2 breaches | No alert until the 3rd | Pass |
| TC9 | Hysteresis | 82, 79, 81, 78.5, 83, 70 | One alert, resolved only at 70 | Pass |
| TC10 | Unsafe URL | `javascript:alert(1)`, `file:///etc/passwd`, `ftp://…` | 422 | Pass |
| TC11 | Duplicate target | Same URL twice | 409 | Pass |
| TC12 | Connection refused | `http://127.0.0.1:9/` | DOWN, CRITICAL after 2 failures | Pass |
| TC13 | Timeout | Mocked ReadTimeout | DOWN, "Timed out" | Pass |
| TC14 | Slow response | 50 ms vs 10 ms threshold | DEGRADED + WARNING | Pass |
| TC15 | Availability | 2 OK + 3 failures | 40%, 3 consecutive failures, 1 alert | Pass |
| TC16 | Settings validation | warning 95 > critical 90 | 422 | Pass |
| TC17 | Bounded history | 6 samples, maxlen 3 | Length 3 | Pass |
| TC18 | Config consistency | Alert rules and Grafana JSON | All metrics exported | Pass |

**Result: 40 / 40 automated tests pass.** The frontend type-checks and builds without errors.

### 8.3 End-to-end verification (live system)

The running system was exercised with a script against the real server:

| Step | Observed |
|---|---|
| Metrics refresh | New timestamp every 3 s; CPU values changed between samples |
| Demo Service → down | Status **DOWN**, HTTP 503, 3 consecutive failures, **CRITICAL "Demo Service is unavailable"** |
| Demo Service → slow | Status **DEGRADED**, 2522 ms, **WARNING "responding slowly"**; DOWN alert auto-resolved; INFO "recovered" event logged |
| Demo Service → healthy | Status **UP**, 22.8 ms; all target alerts resolved; availability 95.08% |
| Acknowledge | `acknowledged: true` persisted |
| `/metrics` | `devops_application_up`, `devops_alerts_fired_total`, response-time gauges reflected the same state |
| Real host load | Building the frontend drove CPU to ~100% on the 4-core test machine, and the engine raised a genuine CPU CRITICAL alert |

---

## 9. Results and Discussion

The system meets all functional requirements. Key observations:

1. **Real data:** all values on the dashboard come from the OS and match Task Manager / `top`. During testing, the machine's memory genuinely sat at about 88%, and the system correctly kept a WARNING alert active. This shows the tool reports real conditions rather than demo values.
2. **Alert quality:** early testing showed alert **flapping** when CPU hovered around 80% (four fire/resolve cycles in two minutes). Adding a sustained-breach window and 3-point hysteresis removed this, which shows why production systems use Prometheus' `for:` clause.
3. **Low overhead:** sampling every 3 s and checking every 10 s uses a negligible amount of CPU. API responses are served in milliseconds.
4. **Integration:** the same metrics are available to the custom dashboard and, through `/metrics`, to Prometheus and Grafana. Automated tests verify that the alert rules and Grafana panels reference real metrics.

**Screenshots:** see `docs/screenshots/` (Overview, System, Applications, Alerts, Settings).

---

## 10. Limitations and Future Scope

### Limitations
* Single-host monitoring, with no remote agents.
* No outbound notifications (email/Slack/SMS) yet.
* Dashboard history is in memory (about 1 hour); long-term data needs Prometheus.
* No authentication or multi-user support.
* SQLite limits the system to a single instance.

### Future scope
* Multi-host agents and service discovery.
* Alertmanager integration and notification channels (email, Slack, Teams, PagerDuty).
* JWT/OAuth2 authentication with role-based access.
* PostgreSQL/TimescaleDB storage; Kubernetes deployment with Helm charts.
* ML-based anomaly detection and forecasting (for example, predicting when a disk will be full).
* Log aggregation (Loki) and distributed tracing (OpenTelemetry), completing the three pillars of observability.
* WebSocket push updates and SLO/error-budget dashboards.

---

## 11. Conclusion

DevOps Sentinel delivers a complete, working automated monitoring system. It collects real system metrics, monitors application availability and performance, and detects abnormal conditions with a rule engine that prevents duplicate and flapping alerts. It stores alert history persistently and presents everything on a modern real-time dashboard. Integration with Prometheus, Grafana, Docker Compose and GitHub Actions places it in a realistic DevOps tool chain. The project shows that automated monitoring is the feedback loop of DevOps: it reduces the time to detect and recover from failures, and it gives teams the visibility they need to operate reliable systems.

---

## 12. References

1. B. Beyer, C. Jones, J. Petoff, N. R. Murphy, *Site Reliability Engineering: How Google Runs Production Systems*, O'Reilly Media, 2016.
2. G. Kim, J. Humble, P. Debois, J. Willis, *The DevOps Handbook*, IT Revolution Press, 2016.
3. J. Humble and D. Farley, *Continuous Delivery*, Addison-Wesley, 2010.
4. B. Brazil, *Prometheus: Up & Running*, O'Reilly Media, 2018.
5. Prometheus documentation: https://prometheus.io/docs/
6. Grafana documentation: https://grafana.com/docs/
7. FastAPI documentation: https://fastapi.tiangolo.com/
8. psutil documentation: https://psutil.readthedocs.io/
9. Docker documentation: https://docs.docker.com/
10. GitHub Actions documentation: https://docs.github.com/actions
11. React documentation: https://react.dev/

---

## 13. Appendix

### A. How to run
See `README.md` §10–12 and `docs/DEMO_GUIDE.md`. Quick start: `.\start.bat` (Windows) or `./start.sh`, then open http://localhost:8000.

### B. Repository layout
See `README.md` §11 (Project structure).

### C. Configuration reference

| Setting | Default | Where |
|---|---|---|
| CPU warning / critical | 80 / 90 % | Settings page |
| Memory warning / critical | 85 / 95 % | Settings page |
| Disk warning / critical | 90 / 95 % | Settings page |
| Slow response | 2000 ms | Settings page |
| Failures before DOWN alert | 2 | Settings page |
| Sustained breach window | 2 samples | Settings page |
| Collection / health-check interval | 3 s / 10 s | Settings page |
| History size | 1200 samples | `SENTINEL_HISTORY_SIZE` |
| Request timeout | 5 s | `SENTINEL_REQUEST_TIMEOUT_SECONDS` |
