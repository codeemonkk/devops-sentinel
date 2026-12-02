// Typed client for the DevOps Sentinel REST API.
// All requests use relative URLs: the Vite dev server (dev), FastAPI (single-port
// mode) or nginx (Docker) forwards /api/* to the backend.

export type Severity = 'INFO' | 'WARNING' | 'CRITICAL'
export type AlertStatus = 'ACTIVE' | 'RESOLVED'
export type TargetStatus = 'UP' | 'DOWN' | 'DEGRADED' | 'PENDING'
export type OverallStatus = 'HEALTHY' | 'WARNING' | 'CRITICAL'

export interface MetricSample {
  timestamp: number
  cpu_percent: number
  cpu_per_core: number[]
  memory_percent: number
  memory_total: number
  memory_used: number
  memory_available: number
  swap_percent: number
  disk_percent: number
  disk_total: number
  disk_used: number
  disk_free: number
  disk_read_bytes_per_sec: number | null
  disk_write_bytes_per_sec: number | null
  net_sent_bytes_per_sec: number
  net_recv_bytes_per_sec: number
  net_bytes_sent_total: number
  net_bytes_recv_total: number
  process_count: number
  load_average: number[] | null
}

export interface SystemInfo {
  hostname: string
  os: string
  os_release: string
  os_version: string
  architecture: string
  python_version: string
  cpu_model: string
  cpu_cores_physical: number | null
  cpu_cores_logical: number
  boot_time: number
  uptime_seconds: number
  disk_path: string
}

export interface Target {
  id: number
  name: string
  url: string
  status: TargetStatus
  http_status: number | null
  response_time_ms: number | null
  last_checked: string | null
  last_success: string | null
  last_error: string | null
  consecutive_failures: number
  total_checks: number
  successful_checks: number
  availability_percent: number | null
  created_at: string
}

export interface ResponseSample {
  timestamp: number
  response_time_ms: number | null
  status: TargetStatus
  http_status: number | null
}

export interface Alert {
  id: number
  rule_key: string
  severity: Severity
  title: string
  description: string
  resource: string
  value: number | null
  threshold: number | null
  unit: string
  status: AlertStatus
  acknowledged: boolean
  acknowledged_at: string | null
  created_at: string
  updated_at: string
  resolved_at: string | null
}

export interface AlertSummary {
  active_total: number
  active_critical: number
  active_warning: number
  active_info: number
  unacknowledged: number
  total_history: number
}

export interface Overview {
  overall_status: OverallStatus
  sample: MetricSample | null
  system: SystemInfo
  targets_total: number
  targets_up: number
  targets_down: number
  targets_degraded: number
  alerts: AlertSummary
  recent_alerts: Alert[]
  last_updated: number
}

export interface MonitorSettings {
  cpu_warning: number
  cpu_critical: number
  memory_warning: number
  memory_critical: number
  disk_warning: number
  disk_critical: number
  response_time_warning_ms: number
  collection_interval_seconds: number
  health_check_interval_seconds: number
  failure_threshold: number
  alert_sustain_samples: number
}

export interface DemoStatus {
  service_mode: 'healthy' | 'slow' | 'down'
  stress: { running: boolean; workers: number; seconds_remaining: number }
}

export interface HealthInfo {
  status: string
  service: string
  version: string
  timestamp: string
  uptime_seconds: number
  auth_required: boolean
}

// Admin token for read-only public deployments. Kept in this browser only.
const TOKEN_KEY = 'sentinel.adminToken'
export const adminToken = {
  get(): string {
    try { return localStorage.getItem(TOKEN_KEY) ?? '' } catch { return '' }
  },
  set(value: string) {
    try { value ? localStorage.setItem(TOKEN_KEY, value) : localStorage.removeItem(TOKEN_KEY) } catch { /* storage unavailable */ }
  },
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, {
      ...init,
      headers: {
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.method && init.method !== 'GET' && adminToken.get() ? { 'X-Admin-Token': adminToken.get() } : {}),
      },
    })
  } catch {
    throw new ApiError(0, 'Cannot reach the DevOps Sentinel backend. It may be starting up - retrying automatically.')
  }
  if (res.status === 204) return undefined as T
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    let msg = `Request failed (HTTP ${res.status})`
    const detail = body?.detail
    if (typeof detail === 'string') msg = detail
    else if (Array.isArray(detail) && detail[0]?.msg) msg = String(detail[0].msg).replace(/^Value error, /, '')
    throw new ApiError(res.status, msg)
  }
  return body as T
}

export const api = {
  health: () => request<HealthInfo>('/api/health'),
  overview: () => request<Overview>('/api/overview'),
  history: (minutes = 15) => request<{ interval_seconds: number; samples: MetricSample[] }>(`/api/metrics/history?minutes=${minutes}`),
  targets: () => request<Target[]>('/api/targets'),
  createTarget: (name: string, url: string) =>
    request<Target>('/api/targets', { method: 'POST', body: JSON.stringify({ name, url }) }),
  deleteTarget: (id: number) => request<void>(`/api/targets/${id}`, { method: 'DELETE' }),
  checkTarget: (id: number) => request<Target>(`/api/targets/${id}/check`, { method: 'POST' }),
  targetHistory: (id: number) => request<{ target_id: number; samples: ResponseSample[] }>(`/api/targets/${id}/history`),
  alerts: (params: { status?: AlertStatus; severity?: Severity; limit?: number } = {}) => {
    const q = new URLSearchParams()
    if (params.status) q.set('status', params.status)
    if (params.severity) q.set('severity', params.severity)
    q.set('limit', String(params.limit ?? 200))
    return request<Alert[]>(`/api/alerts?${q}`)
  },
  acknowledge: (id: number) => request<Alert>(`/api/alerts/${id}/acknowledge`, { method: 'POST' }),
  settings: () => request<MonitorSettings>('/api/settings'),
  saveSettings: (s: MonitorSettings) => request<MonitorSettings>('/api/settings', { method: 'PUT', body: JSON.stringify(s) }),
  resetSettings: () => request<MonitorSettings>('/api/settings/reset', { method: 'POST' }),
  demoStatus: () => request<DemoStatus>('/api/demo/status'),
  setDemoMode: (mode: DemoStatus['service_mode']) =>
    request<{ service_mode: string }>('/api/demo/service', { method: 'PUT', body: JSON.stringify({ mode }) }),
  startStress: (seconds: number) => request<DemoStatus['stress']>('/api/demo/stress', { method: 'POST', body: JSON.stringify({ seconds }) }),
  stopStress: () => request<DemoStatus['stress']>('/api/demo/stress', { method: 'DELETE' }),
}
