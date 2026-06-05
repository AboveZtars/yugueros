Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$frontendRoot = Join-Path $projectRoot "frontend"
$wranglerConfig = Join-Path $frontendRoot "wrangler.jsonc"

if (-not (Test-Path $wranglerConfig)) {
  throw "No se encontro frontend/wrangler.jsonc"
}

$wranglerConfigRaw = Get-Content $wranglerConfig -Raw
if ($wranglerConfigRaw -match "REPLACE_WITH_YOUR_D1_DATABASE_ID") {
  throw "Sustituye REPLACE_WITH_YOUR_D1_DATABASE_ID en frontend/wrangler.jsonc antes de desplegar."
}

Push-Location $frontendRoot
try {
  Write-Host "Compilando frontend para Cloudflare"
  npm run cf:build

  Write-Host "Desplegando Worker + assets sin tocar D1"
  npx wrangler deploy
} finally {
  Pop-Location
}
