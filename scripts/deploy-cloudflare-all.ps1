Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$legacyScript = Join-Path $PSScriptRoot "deploy-cloudflare.ps1"

if (-not (Test-Path $legacyScript)) {
  throw "No se encontro scripts/deploy-cloudflare.ps1"
}

powershell -ExecutionPolicy Bypass -File $legacyScript
