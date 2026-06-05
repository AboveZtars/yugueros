$ErrorActionPreference = "Stop"

$ProjectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$FrontendRoot = Join-Path $ProjectRoot "frontend"
$RuntimeDir = Join-Path $ProjectRoot ".runtime"
$LogDir = Join-Path $ProjectRoot ".codex-logs"
$PidFile = Join-Path $RuntimeDir "dashboard-dev.pid"

function Info($Message) { Write-Host "[INFO] $Message" }
function Pass($Message) { Write-Host "[PASS] $Message" }
function Fail($Message) { Write-Host "[FAIL] $Message" }

function Wait-HttpOk {
  param(
    [Parameter(Mandatory = $true)][string]$Url,
    [int]$TimeoutSeconds = 120
  )

  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)

  while ((Get-Date) -lt $deadline) {
    try {
      $response = Invoke-WebRequest -UseBasicParsing $Url -TimeoutSec 5
      if ($response.StatusCode -ge 200 -and $response.StatusCode -lt 400) {
        return $true
      }
    } catch {
      Start-Sleep -Seconds 2
      continue
    }
  }

  return $false
}

function Test-DashboardRunning {
  try {
    $api = Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:5174/api/health" -TimeoutSec 5
    $web = Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:5173" -TimeoutSec 5
    return ($api.StatusCode -eq 200 -and $web.StatusCode -eq 200)
  } catch {
    return $false
  }
}

New-Item -ItemType Directory -Force -Path $RuntimeDir | Out-Null
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

Info "Starting Docker services..."
docker compose up -d

if (-not (Wait-HttpOk -Url "http://127.0.0.1:5678" -TimeoutSeconds 60)) {
  Fail "n8n did not respond on http://127.0.0.1:5678."
  exit 1
}
Pass "n8n is responding."

if (Test-DashboardRunning) {
  Pass "Dashboard web and API are already running."
} else {
  $stdout = Join-Path $LogDir "dashboard-dev.out.log"
  $stderr = Join-Path $LogDir "dashboard-dev.err.log"

  Info "Starting dashboard dev stack..."
  $process = Start-Process -FilePath "cmd.exe" `
    -ArgumentList "/c", "npm.cmd run dev" `
    -WorkingDirectory $FrontendRoot `
    -WindowStyle Hidden `
    -RedirectStandardOutput $stdout `
    -RedirectStandardError $stderr `
    -PassThru

  Set-Content -Path $PidFile -Value $process.Id

  if (-not (Wait-HttpOk -Url "http://127.0.0.1:5174/api/health" -TimeoutSeconds 60)) {
    Fail "Dashboard API did not respond on http://127.0.0.1:5174/api/health."
    exit 1
  }

  if (-not (Wait-HttpOk -Url "http://127.0.0.1:5173" -TimeoutSeconds 60)) {
    Fail "Dashboard web did not respond on http://127.0.0.1:5173."
    exit 1
  }

  Pass "Dashboard web and API are running."
}

Write-Host ""
Write-Host "Services available at:"
Write-Host "- n8n: http://127.0.0.1:5678"
Write-Host "- Dashboard web: http://127.0.0.1:5173"
Write-Host "- Dashboard API: http://127.0.0.1:5174/api/health"
Write-Host "- SQLite DB: data\crm.sqlite"
