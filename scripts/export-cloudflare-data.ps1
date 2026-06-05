Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$exportScript = Join-Path $projectRoot "scripts\export-sqlite-to-d1-sql.mjs"

if (-not (Test-Path $exportScript)) {
  throw "No se encontro scripts/export-sqlite-to-d1-sql.mjs"
}

Write-Host "Exportando SQLite actual a outputs/cloudflare/d1-seed.sql"
node $exportScript
