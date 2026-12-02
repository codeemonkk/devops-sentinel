# DevOps Sentinel: Architecture

## 1. High-level architecture

```mermaid
flowchart TB
    subgraph Client["Presentation layer"]
        UI["React + TypeScript dashboard<br/>(Vite, Tailwind, Recharts)"]
        GRAF["Grafana 11<br/>provisioned dashboard"]
    end

    subgraph App["Application layer: FastAPI backend"]
        direction TB
        MW["HTTP middleware<br/>(request count & latency)"]
        API["REST routers<br/>system · metrics · targets · alerts · settings · demo"]
        SVC["MonitorService<br/>(owns components + 2 background tasks)"]
        COL["MetricsCollector<br/>psutil → ring buffer (deque, maxlen)"]
        HC["HealthChecker<br/>httpx.AsyncClient, semaphore(10)"]
        AE["AlertEngine<br/>rules · dedup · escalation · hysteresis"]
        PROMX["/metrics exporter<br/>custom collector"]
    end

    subgraph Data["Data layer"]
        DB[("SQLite<br/>targets · alerts · settings")]
        TSDB[("Prometheus TSDB<br/>+ alert_rules.yml")]
    end

    OS[("Host OS")] --> COL
    HC -->|HTTP GET| EXT["Monitored endpoints"]
    UI -->|"JSON (polling)"| MW --> API --> SVC
    SVC --> COL & HC & AE
    COL --> AE
    HC --> AE
    AE --> DB
    HC --> DB
    TSDB -->|"scrape /metrics (5 s)"| PROMX
    PROMX --> COL & DB
    GRAF -->|PromQL| TSDB
```

The backend follows a **layered, modular design**:

| Module | Layer | Responsibility |
|---|---|---|
| `api/*.py` | Interface | HTTP routing, validation (Pydantic), status codes |
| `monitor.py` | Service | Lifecycle, background loops, runtime settings |
| `collector.py`, `health_checker.py`, `alert_engine.py` | Domain | Monitoring logic |
| `database.py` | Persistence | SQLite access behind a lock |
| `prometheus.py` | Integration | Prometheus exposition |
| `config.py`, `schemas.py` | Cross-cutting | Configuration and data contracts |

## 2. Background processing model

Exactly **two** long-lived `asyncio` tasks are created at startup (inside FastAPI's `lifespan`) and cancelled on shutdown. No task is ever created per request, so background work cannot grow out of control.

```mermaid
sequenceDiagram
    autonumber
    participant L as metrics-loop
    participant C as MetricsCollector
    participant E as AlertEngine
    participant D as SQLite
    loop every collection_interval (3 s)
        L->>C: collect() in worker thread
        C-->>L: MetricSample (real psutil values)
        L->>E: evaluate_system(sample, settings)
        alt value ≥ threshold for N samples
            E->>D: INSERT alert (or UPDATE existing ACTIVE one)
        else value back below threshold − hysteresis
            E->>D: UPDATE status = RESOLVED
        end
    end
```

```mermaid
sequenceDiagram
    autonumber
    participant H as health-loop
    participant K as HealthChecker
    participant T as Target URL
    participant E as AlertEngine
    participant D as SQLite
    loop every health_check_interval (10 s)
        H->>K: check_all()
        par for each target (max 10 concurrent)
            K->>T: GET url (timeout 5 s)
            T-->>K: status code / timeout / connection error
        end
        K->>D: update status, response time, failures, availability
        K->>E: evaluate_target()
        E->>D: fire DOWN / SLOW alert, or resolve + INFO "recovered"
    end
```

## 3. Alert life cycle

```mermaid
stateDiagram-v2
    [*] --> Normal
    Normal --> Pending: value ≥ warning
    Pending --> Normal: drops before N samples
    Pending --> ACTIVE_WARNING: sustained N samples
    Pending --> ACTIVE_CRITICAL: sustained N samples and ≥ critical
    ACTIVE_WARNING --> ACTIVE_CRITICAL: escalation (ack cleared)
    ACTIVE_CRITICAL --> ACTIVE_WARNING: de-escalation
    ACTIVE_WARNING --> ACTIVE_WARNING: value updated (no duplicate)
    ACTIVE_WARNING --> RESOLVED: value < warning − 3
    ACTIVE_CRITICAL --> RESOLVED: value < warning − 3
    RESOLVED --> [*]
```

Key design decisions:

* **Stable `rule_key`** (`system:cpu`, `target:3:down`, `target:3:slow`) together with "at most one ACTIVE alert per rule_key" gives **de-duplication**.
* **Sustained-breach window** (`alert_sustain_samples`, default 2) works like Prometheus' `for:` clause.
* **Hysteresis** (3 percentage points) stops an alert from flapping when a value hovers at the threshold.
* **Acknowledgement** is independent of status: an acknowledged alert remains ACTIVE until the condition clears. Escalation clears the acknowledgement.
* Resolved alerts keep their **last breaching value**, so the history shows how bad things got.

## 4. Target status classification

| Probe result | Status | Counts as success |
|---|---|---|
| HTTP 2xx/3xx and time ≤ slow threshold | **UP** | yes |
| HTTP 2xx/3xx and time > slow threshold | **DEGRADED** | yes |
| HTTP ≥ 400 | **DOWN** | no |
| Timeout / connection error / other transport error | **DOWN** | no |

Availability = successful checks ÷ total checks × 100. A CRITICAL "unavailable" alert fires after `failure_threshold` consecutive failures (default 2).

## 5. Data model (SQLite)

```mermaid
erDiagram
    TARGETS {
        int id PK
        text name
        text url UK
        text status
        int http_status
        real response_time_ms
        text last_checked
        text last_success
        text last_error
        int consecutive_failures
        int total_checks
        int successful_checks
        text created_at
    }
    ALERTS {
        int id PK
        text rule_key
        text severity
        text title
        text description
        text resource
        real value
        real threshold
        text unit
        text status
        int acknowledged
        text acknowledged_at
        text created_at
        text updated_at
        text resolved_at
    }
    SETTINGS {
        text key PK
        text value "JSON"
    }
    TARGETS ||--o{ ALERTS : "rule_key target:{id}:*"
```

Metric samples are deliberately **not** stored in SQLite. They live in a bounded in-memory ring buffer for the dashboard, and long-term retention is Prometheus's job, the right tool for time-series data.

## 6. Deployment architecture (Docker Compose)

```mermaid
flowchart LR
    B((Browser))
    subgraph net["Docker network: monitoring (bridge)"]
        FE["frontend<br/>nginx:1.27 :80"]
        BE["backend<br/>python:3.11-slim :8000<br/>non-root user"]
        PR["prometheus<br/>v2.55.1 :9090"]
        GF["grafana<br/>11.3.1 :3000"]
    end
    V1[("sentinel-data")]
    V2[("prometheus-data")]
    V3[("grafana-data")]

    B -->|":3000"| FE
    B -->|":8000"| BE
    B -->|":9090"| PR
    B -->|":3001"| GF
    FE -->|"/api → http://backend:8000"| BE
    PR -->|"scrape backend:8000/metrics"| BE
    GF -->|"http://prometheus:9090"| PR
    BE --- V1
    PR --- V2
    GF --- V3
```

* Services reach each other by **DNS service name** on the bridge network. `localhost` inside a container means that container only.
* `depends_on: condition: service_healthy` starts services in order: backend → frontend/prometheus → grafana.
* Every service has a **health check** and `restart: unless-stopped`.

## 7. Request path in the three run modes

| Mode | Browser → | Static files | `/api/*` |
|---|---|---|---|
| Single-port (`start.ps1`) | `:8000` | FastAPI serves `frontend/dist` | same process |
| Development | `:5173` | Vite dev server | Vite proxy → `:8000` |
| Docker | `:3000` | nginx | nginx `proxy_pass http://backend:8000` |

Because the frontend always uses **relative URLs**, the same build works in all three modes with no CORS configuration in production. CORS is enabled only for the dev origins.

## 8. CI pipeline

```mermaid
flowchart LR
    P[push / PR] --> A[backend: pytest]
    P --> B[frontend: tsc + vite build]
    P --> C[promtool check config/rules<br/>docker compose config]
    A --> D[docker build both images<br/>+ container smoke test]
    B --> D
```

## 9. Security considerations

* All input is validated with Pydantic. Monitored URLs must be `http`/`https`, have a host, and contain no embedded credentials or whitespace, so `javascript:`, `file:` and `ftp:` are rejected.
* SQL uses only parameterised queries. Column names in dynamic UPDATEs come from code, never from users.
* Health checks have strict timeouts and a concurrency limit of 10. There are at most 50 targets.
* The CPU stress demo is bounded: one process per core, 5–120 s, one run at a time, auto-exit. It can be disabled with `SENTINEL_ENABLE_DEMO_ENDPOINTS=false`.
* The SPA file server prevents path traversal outside `dist/`.
* No secrets are in the repository. The Grafana password comes from the `.env` file (`.env` is git-ignored).
* The container runs as a non-root user (UID 10001).
* Authentication can be added in `api/deps.py` as a FastAPI dependency without touching endpoint code.
