$ErrorActionPreference = "Continue"

$ProjectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$Failed = $false
$Warned = $false

function Pass($Message) { Write-Host "[PASS] $Message" }
function Warn($Message) { Write-Host "[WARN] $Message"; $script:Warned = $true }
function Fail($Message) { Write-Host "[FAIL] $Message"; $script:Failed = $true }
function Info($Message) { Write-Host "[INFO] $Message" }

function Test-Command($Name) {
  return [bool](Get-Command $Name -ErrorAction SilentlyContinue)
}

Info "Project root: $ProjectRoot"
Info "Windows: $([Environment]::OSVersion.VersionString)"

if (Test-Command docker) {
  $dockerVersion = (& docker --version 2>&1) -join "`n"
  if ($LASTEXITCODE -eq 0) { Pass "Docker CLI found: $dockerVersion" } else { Fail "Docker CLI error: $dockerVersion" }
} else {
  Fail "Docker CLI not found."
}

if (Test-Command docker) {
  $composeVersion = (& docker compose version 2>&1) -join "`n"
  if ($LASTEXITCODE -eq 0) { Pass "Docker Compose found: $composeVersion" } else { Fail "Docker Compose error: $composeVersion" }

  $dockerInfo = (& docker info 2>&1) -join "`n"
  if ($LASTEXITCODE -eq 0) {
    Pass "Docker daemon is reachable."
  } else {
    Fail "Docker daemon is not reachable. Start Docker Desktop and check Docker permissions."
    ($dockerInfo -split "`n" | Select-Object -First 8) | ForEach-Object { Info "docker: $_" }
  }
}

foreach ($Port in @(5678, 5173, 5174)) {
  $ExpectedContainer = if ($Port -eq 5678) { "inmovilla-n8n" } else { "" }
  try {
    $Connection = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    if ($Connection) {
      $DockerPorts = (& docker ps --format "{{.Names}} {{.Ports}}" 2>$null) -join "`n"
      if ($ExpectedContainer -and $DockerPorts -match [regex]::Escape($ExpectedContainer) -and $DockerPorts -match [regex]::Escape("$Port")) {
        Pass "Port $Port is in use by pilot container $ExpectedContainer."
      } else {
        Fail "Port $Port is already in use by another process."
      }
    } else {
      Pass "Port $Port is available."
    }
  } catch {
    $netstat = netstat -ano | Select-String ":$Port"
    if ($netstat) {
      $DockerPorts = (& docker ps --format "{{.Names}} {{.Ports}}" 2>$null) -join "`n"
      if ($ExpectedContainer -and $DockerPorts -match [regex]::Escape($ExpectedContainer) -and $DockerPorts -match [regex]::Escape("$Port")) {
        Pass "Port $Port is in use by pilot container $ExpectedContainer."
      } else {
        Fail "Port $Port appears in netstat output."
      }
    } else {
      Pass "Port $Port is available."
    }
  }
}

try {
  Add-Type -AssemblyName Microsoft.VisualBasic -ErrorAction Stop
  $ComputerInfo = New-Object Microsoft.VisualBasic.Devices.ComputerInfo
  $RamGb = [math]::Round($ComputerInfo.TotalPhysicalMemory / 1GB, 1)
  Info "Total RAM: $RamGb GB"
  if ($RamGb -ge 2) { Pass "RAM is sufficient for the SQLite pilot." } else { Fail "RAM below 2 GB. n8n + Node may be unstable." }
} catch {
  Fail "Cannot determine total RAM: $($_.Exception.Message)"
}

try {
  $DriveRoot = (Split-Path -Qualifier $ProjectRoot.Path) + "\"
  $Drive = [System.IO.DriveInfo]::GetDrives() | Where-Object { $_.Name -eq $DriveRoot } | Select-Object -First 1
  if (-not $Drive) { throw "Drive $DriveRoot not found." }
  $FreeGb = [math]::Round($Drive.AvailableFreeSpace / 1GB, 1)
  Info "Free disk space on $($Drive.Name): $FreeGb GB"
  if ($FreeGb -ge 10) { Pass "Disk space is sufficient for the pilot." } else { Fail "Less than 10 GB free. Free disk space before running containers." }
} catch {
  Fail "Cannot determine free disk space: $($_.Exception.Message)"
}

$ComposePath = Join-Path $ProjectRoot "docker-compose.yml"
if (Test-Path $ComposePath) {
  $composeConfig = (& docker compose -f $ComposePath config 2>&1) -join "`n"
  if ($LASTEXITCODE -eq 0) {
    Pass "docker-compose.yml is valid."
  } else {
    Fail "docker-compose.yml is not valid."
    ($composeConfig -split "`n" | Select-Object -First 12) | ForEach-Object { Info "compose: $_" }
  }
} else {
  Fail "docker-compose.yml not found."
}

Write-Host ""
if ($Failed) {
  Fail "Diagnosis completed with failures."
  exit 1
}

if ($Warned) {
  Warn "Diagnosis completed with warnings."
  exit 0
}

Pass "Diagnosis completed successfully."
