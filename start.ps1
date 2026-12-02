<#
  DevOps Sentinel - one-command local start (Windows PowerShell).

  Usage:   .\start.ps1              # install if needed, build dashboard if needed, run
           .\start.ps1 -Rebuild     # force a fresh dashboard build
           .\start.ps1 -Prometheus  # also start local Prometheus on :9090 (if downloaded)

  Then open http://localhost:8000
#>
param([switch]$Rebuild, [switch]$Prometheus)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root "backend"
$frontend = Join-Path $root "frontend"
$py = Join-Path $backend ".venv\Scripts\python.exe"

Write-Host "`n=== DevOps Sentinel ===" -ForegroundColor Cyan

if (-not (Test-Path $py)) {
    Write-Host "[1/3] Creating Python virtual environment and installing backend dependencies..." -ForegroundColor Yellow
    python -m venv (Join-Path $backend ".venv")
    & $py -m pip install --upgrade pip -q
    & $py -m pip install -r (Join-Path $backend "requirements-dev.txt") -q
} else { Write-Host "[1/3] Backend dependencies OK" -ForegroundColor Green }

$dist = Join-Path $frontend "dist\index.html"
if ($Rebuild -or -not (Test-Path $dist)) {
    Write-Host "[2/3] Building the React dashboard..." -ForegroundColor Yellow
    Push-Location $frontend
    if (-not (Test-Path "node_modules")) { npm install --no-audit --no-fund }
    npm run build
    Pop-Location
} else { Write-Host "[2/3] Dashboard build OK (use -Rebuild to rebuild)" -ForegroundColor Green }

if ($Prometheus) {
    & (Join-Path $root "scripts\start-prometheus.ps1")
}

Write-Host "[3/3] Starting backend + dashboard on port 8000" -ForegroundColor Yellow
Write-Host ""
Write-Host "  Dashboard   : http://localhost:8000" -ForegroundColor Cyan
Write-Host "  API docs    : http://localhost:8000/docs" -ForegroundColor Cyan
Write-Host "  Prom metrics: http://localhost:8000/metrics" -ForegroundColor Cyan
if ($Prometheus) { Write-Host "  Prometheus  : http://localhost:9090" -ForegroundColor Cyan }
Write-Host "  Press Ctrl+C to stop.`n"

Push-Location $backend
try { & $py -m uvicorn app.main:app --host 127.0.0.1 --port 8000 }
finally { Pop-Location }
