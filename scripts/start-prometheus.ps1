<#
  Starts a local Prometheus (no Docker needed) that scrapes the backend on :8000.
  Downloads Prometheus v2.55.1 for Windows into .\tools on first use.
  UI: http://localhost:9090   (Status > Targets, Alerts, Graph)
#>
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$version = "2.55.1"
$dir = Join-Path $root "tools\prometheus-$version.windows-amd64"
$exe = Join-Path $dir "prometheus.exe"

if (-not (Test-Path $exe)) {
    $zip = Join-Path $root "tools\download\prometheus.zip"
    if (-not (Test-Path $zip)) {
        New-Item -ItemType Directory -Force (Split-Path $zip) | Out-Null
        Write-Host "Downloading Prometheus $version..." -ForegroundColor Yellow
        Invoke-WebRequest "https://github.com/prometheus/prometheus/releases/download/v$version/prometheus-$version.windows-amd64.zip" -OutFile $zip
    }
    Expand-Archive $zip -DestinationPath (Join-Path $root "tools") -Force
}

$config = Join-Path $root "monitoring\prometheus\prometheus.local.yml"
$data = Join-Path $root "tools\prometheus-data"
Write-Host "Starting Prometheus on http://localhost:9090 (scraping http://127.0.0.1:8000/metrics)" -ForegroundColor Green
Start-Process -FilePath $exe -ArgumentList @("--config.file=$config", "--storage.tsdb.path=$data", "--web.listen-address=127.0.0.1:9090") -WindowStyle Minimized
