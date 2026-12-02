# Viva Questions & Answers

Concise, technically accurate answers for the project viva, grouped by topic.

---

## A. DevOps fundamentals

**1. What is DevOps?**
DevOps is a culture and set of practices that combine software development and IT operations. It aims to deliver software faster and more reliably through automation, continuous integration/delivery, infrastructure as code, monitoring and shared ownership. The usual loop is *plan → code → build → test → release → deploy → operate → monitor*, with monitoring feeding back into planning.

**2. Where does monitoring fit in the DevOps life cycle?**
It sits in the *operate/monitor* phase and closes the feedback loop. Monitoring detects failures and performance regressions early, measures the effect of deployments, and supplies the data for incident response and improvement. Without it, continuous delivery would mean shipping changes blindly.

**3. What is the difference between monitoring and observability?**
Monitoring tracks **known** failure modes with predefined metrics and alerts ("is CPU above 90%?"). Observability is the ability to understand **unknown** problems from a system's outputs, usually through the three pillars of **metrics, logs and traces**. This project implements the metrics pillar and alerting.

**4. What are MTTD and MTTR, and how does this project improve them?**
Mean Time To Detect and Mean Time To Recover. Automated checks every 3–10 seconds and immediate alerts cut MTTD from "when a user complains" to seconds. The dashboard shows the affected resource, value and threshold, which shortens diagnosis and so reduces MTTR.

## B. Monitoring & metrics

**5. What metrics does DevOps Sentinel collect, and how?**
CPU % (total and per core), memory (%, used, available, total), swap, disk usage, disk read/write throughput, network upload/download throughput and totals, process count, load average, uptime, boot time and OS/CPU information. All of it comes from the real OS through the **psutil** library.

**6. Why does the first `psutil.cpu_percent()` call return 0, and how did you handle it?**
With `interval=None`, `cpu_percent` compares CPU times against the **previous call**. The first call has no reference, so it returns 0.0. The collector "primes" it during initialisation and makes sure at least 0.5 s pass before the first real reading.

**7. How do you compute network and disk throughput?**
psutil exposes **cumulative counters** (total bytes since boot). Throughput = (current − previous) ÷ elapsed seconds between two samples. Negative differences (counter resets) are clamped to 0.

**8. How do you stop memory from growing without limit as samples are collected?**
Samples go into a `collections.deque(maxlen=1200)`, a **bounded ring buffer**. When it is full, the oldest sample is discarded automatically. Per-target response histories are bounded the same way. Long-term storage is delegated to Prometheus.

**9. Explain the four "golden signals".**
Latency, traffic, errors and saturation (Google SRE). The project measures latency (endpoint response time, API latency histogram), traffic (`devops_http_requests_total`), errors (DOWN status, HTTP error codes, failures) and saturation (CPU, memory, disk).

**10. What are the metric types in Prometheus?**
**Counter** (only increases, e.g. `devops_http_requests_total`), **Gauge** (goes up and down, e.g. `devops_cpu_usage_percent`), **Histogram** (bucketed observations, e.g. `devops_http_request_duration_seconds`) and **Summary** (client-side quantiles).

## C. Prometheus

**11. What is Prometheus and how does it collect data?**
Prometheus is an open-source monitoring system with a time-series database. It uses a **pull model**: it periodically **scrapes** HTTP endpoints (here `/metrics` every 5 s) that expose metrics in a text format, stores the samples, and evaluates alerting rules with **PromQL**.

**12. Pull vs push model: why does Prometheus pull?**
Pulling lets Prometheus control the scrape rate, detect a dead target automatically (`up == 0`), and keeps applications simple because they only serve their current state. Push (e.g. StatsD, Pushgateway) suits short-lived batch jobs that may finish before a scrape.

**13. Why are the network metrics exported as `_total` counters?**
psutil's byte counts are cumulative, which is exactly a Prometheus counter. The custom collector yields a `CounterMetricFamily`, so the series is `devops_network_bytes_sent_total`, and PromQL `rate(devops_network_bytes_sent_total[1m])` computes throughput correctly even across counter resets.

**14. What is the `for:` clause in a Prometheus alert rule?**
It sets how long a condition must stay true before the alert moves from *pending* to *firing*, which avoids alerts on brief spikes. Our engine has the same idea in `alert_sustain_samples`.

**15. Write a PromQL query for API requests per second by route.**
`sum by (path) (rate(devops_http_requests_total[1m]))`. For 95th-percentile latency:
`histogram_quantile(0.95, sum by (le) (rate(devops_http_request_duration_seconds_bucket[5m])))`.

**16. Why do you label HTTP metrics with the route template rather than the actual URL?**
To keep **label cardinality** bounded. Each unique label combination is a separate time series. `/api/targets/{target_id}` is one series; raw paths like `/api/targets/1`, `/api/targets/2` … would create unbounded series and exhaust Prometheus memory.

## D. Grafana

**17. What is Grafana, and how is it configured here?**
Grafana is an open-source visualisation platform that queries data sources such as Prometheus. We use **provisioning as code**: `datasource.yml` registers Prometheus at `http://prometheus:9090`, and `dashboards.yml` loads `devops-sentinel.json` (17 panels) automatically at start-up. No manual clicking is needed, and the setup is reproducible.

**18. Why build a custom dashboard if Grafana exists?**
The custom dashboard is the **control plane**: adding targets, acknowledging alerts, editing thresholds and running demo actions are things Grafana does not do for our domain. Grafana provides **long-term, ad-hoc analysis** over Prometheus data. Real platforms (e.g. Datadog) offer both.

## E. Docker & containers

**19. What is Docker, and how is a container different from a virtual machine?**
Docker packages an application with its dependencies into an **image** and runs it as an isolated **container**. Containers share the host kernel (isolated with namespaces and cgroups), so they start in seconds and are lightweight. VMs virtualise hardware and run a full guest OS.

**20. Explain your `docker-compose.yml`.**
It defines four services, **backend, frontend (nginx), prometheus and grafana**, on a private bridge network with named volumes for persistence (`sentinel-data`, `prometheus-data`, `grafana-data`). It also has health checks, `restart: unless-stopped`, environment variables, and `depends_on: condition: service_healthy` so services start in the right order.

**21. Why must containers not use `localhost` to talk to each other?**
Inside a container, `localhost` refers to **that container itself**. Containers on a Compose network reach each other by **service name**, resolved by Docker's internal DNS. That is why Prometheus scrapes `backend:8000` and nginx proxies to `http://backend:8000`.

**22. Why is the frontend Dockerfile multi-stage?**
Stage 1 (`node:20-alpine`) installs dependencies and builds static files. Stage 2 (`nginx:alpine`) copies only `dist/`. The final image has no Node.js or `node_modules`, so it is small and has a reduced attack surface.

**23. What security practices did you apply in the containers?**
The backend runs as a **non-root user**, uses a slim base image, has pinned versions and a `.dockerignore` (no venv, tests or secrets in the image), and keeps secrets in environment variables (`GRAFANA_ADMIN_PASSWORD` in a git-ignored `.env`).

## F. CI/CD

**24. What is CI/CD?**
**Continuous Integration** automatically builds and tests every change merged into a shared repository, so defects are caught early. **Continuous Delivery/Deployment** automatically releases validated builds to environments. Our GitHub Actions workflow implements CI.

**25. What does your GitHub Actions pipeline do?**
On every push and pull request: (1) installs Python dependencies and runs the **40 pytest tests**; (2) runs `npm ci` and the **TypeScript type-check + production build**; (3) validates the Prometheus config and rules with **promtool** and checks `docker compose config`; (4) **builds both Docker images** and smoke-tests the backend container by curling `/api/health` and `/metrics`. Any failing step fails the workflow.

## G. Alerting design

**26. How does your alert engine prevent duplicate alerts?**
Each condition has a stable **`rule_key`** (e.g. `system:cpu`, `target:3:down`). At most one alert per key can be **ACTIVE**. While the condition persists, the existing row is **updated** (current value, severity) instead of a new row being inserted every 3 seconds.

**27. What is alert flapping, and how do you prevent it?**
Flapping is an alert repeatedly firing and resolving when a value hovers around the threshold. We use two techniques: a **sustained-breach window** (the threshold must be exceeded for N consecutive samples before firing) and **hysteresis** (an alert resolves only when the value drops 3 points *below* the warning threshold).

**28. What happens when a WARNING becomes CRITICAL?**
The same alert is **escalated**: its severity, title and threshold are updated and its acknowledgement is **cleared**, so the on-call engineer is notified again. The Prometheus counter `devops_alerts_fired_total` is also incremented.

**29. How is an endpoint classified as UP, DEGRADED or DOWN?**
UP is HTTP 2xx/3xx within the slow threshold. DEGRADED is 2xx/3xx slower than the threshold (default 2000 ms). DOWN is HTTP ≥ 400, a timeout, or a connection/transport error. A CRITICAL alert fires after `failure_threshold` (default 2) consecutive failures, which avoids alerts on a single dropped packet.

**30. Why are alerts stored in SQLite but metrics are not?**
Alerts are low-volume **events** that need durability and querying (history, filters, acknowledgement), which is a good fit for a relational table. Metrics are high-volume **time series**, best kept in a bounded in-memory buffer for live charts and in Prometheus' purpose-built TSDB for the long term.

## H. API & implementation

**31. Why FastAPI?**
It is asynchronous (good for concurrent I/O such as health checks), very fast, validates requests and responses through **Pydantic type hints**, and generates **OpenAPI/Swagger documentation** at `/docs` automatically.

**32. How do the background tasks work without blocking the API?**
Two `asyncio` tasks are created in the FastAPI **lifespan** handler at start-up and cancelled at shutdown. Health checks use the async `httpx` client, so waiting for a slow website does not block the event loop. psutil collection runs in a worker thread with `asyncio.to_thread`.

**33. How did you validate user input and secure the API?**
Pydantic models validate every request. URLs must be `http`/`https` with a host, no embedded credentials and no whitespace, which blocks `javascript:`, `file:` and `ftp:`. Thresholds are range-checked, and warning must be lower than critical. SQL uses parameterised queries. CORS is limited to the development origins. The target count is capped and concurrency is limited. Authentication can be plugged in as a FastAPI dependency in `api/deps.py`.

**34. Which HTTP status codes does the API use?**
200 OK, **201 Created** (new target), **204 No Content** (delete), **404 Not Found**, **409 Conflict** (duplicate URL or a stress test already running), **422 Unprocessable Entity** (validation errors), 500 (unexpected, logged and returned as a generic message) and 503 (no metrics yet / demo service down).

**35. How did you test the project?**
40 pytest tests: API tests with FastAPI's `TestClient` (isolated temporary SQLite DB per test), unit tests of the alert engine with synthetic samples, health-checker tests with **`httpx.MockTransport`** that simulates 200/500/timeouts/connection errors without a network, collector tests against real psutil, and config-consistency tests that check every metric used by Prometheus rules and Grafana panels is actually exported.

**36. How does the dashboard get real-time updates?**
It **polls** the REST API at the configured collection interval (3 s) through a shared React context, so every page and the status indicator stay consistent. Polling pauses while the browser tab is hidden. WebSockets or Server-Sent Events would be an alternative for push updates (see Future scope).

**37. What are the main limitations, and how would you scale the system?**
It is a single host, has no notification channels or authentication, and uses SQLite. To scale: deploy lightweight agents on each server that push or expose metrics, use Prometheus federation or remote storage (Thanos/Mimir), route alerts through Alertmanager to email/Slack/PagerDuty, replace SQLite with PostgreSQL, add JWT authentication, and deploy on Kubernetes.
