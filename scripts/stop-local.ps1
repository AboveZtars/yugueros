$ErrorActionPreference = "Stop"

$ProjectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$RuntimeDir = Join-Path $ProjectRoot ".runtime"
$PidFile = Join-Path $RuntimeDir "dashboard-dev.pid"

function Info($Message) { Write-Host "[INFO] $Message" }
function Pass($Message) { Write-Host "[PASS] $Message" }

if (Test-Path $PidFile) {
  $pidValue = (Get-Content $PidFile | Select-Object -First 1).Trim()
  if ($pidValue) {
    Info "Stopping dashboard dev stack (PID $pidValue)..."
    taskkill /PID $pidValue /T /F | Out-Null
    Pass "Dashboard dev stack stopped."
  }
  Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
} else {
  Info "Dashboard PID file not found. Skipping dashboard stop."
}

Info "Stopping Docker services..."
docker compose down
Pass "Docker services stopped."
