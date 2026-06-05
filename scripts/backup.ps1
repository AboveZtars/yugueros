$ErrorActionPreference = "Stop"

$ProjectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$BackupDir = Join-Path $ProjectRoot "backups"
$Stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$Archive = Join-Path $BackupDir "inmovilla-pilot-backup-$Stamp.zip"

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

if (Get-Command docker -ErrorAction SilentlyContinue) {
  try {
    $PreviousErrorActionPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    $RunningServices = (& docker compose ps --status running --services 2>$null)
    $DockerExitCode = $LASTEXITCODE
    $ErrorActionPreference = $PreviousErrorActionPreference
    if ($DockerExitCode -eq 0 -and $RunningServices) {
      throw "Containers are running: $($RunningServices -join ', '). Stop them before backing up local data: docker compose stop"
    }
    if ($DockerExitCode -ne 0) {
      Write-Warning "Could not check running Docker containers. If backup fails, stop containers with: docker compose stop"
    }
  } catch {
    if ($_.Exception.Message -like "Containers are running:*") {
      throw
    }
    Write-Warning "Could not check running Docker containers. If backup fails, stop containers with: docker compose stop"
  }
}

$Items = @(
  "docker-compose.yml",
  ".env.example",
  "README.md",
  "samples",
  "workflows",
  "data\n8n",
  "data\crm.sqlite",
  "data\crm.sqlite-shm",
  "data\crm.sqlite-wal"
)

if (Test-Path (Join-Path $ProjectRoot ".env")) {
  $Items += ".env"
}

$Paths = foreach ($Item in $Items) {
  $Source = Join-Path $ProjectRoot $Item
  if (Test-Path $Source) {
    $Source
  }
}

if (-not $Paths) {
  throw "No backup paths found."
}

Compress-Archive -LiteralPath $Paths -DestinationPath $Archive -Force
Write-Host "Backup created: $Archive"
