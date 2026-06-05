param(
  [switch]$Local,
  [switch]$SkipSeed
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$frontendRoot = Join-Path $projectRoot "frontend"
$wranglerConfig = Join-Path $frontendRoot "wrangler.jsonc"
$exportScript = Join-Path $projectRoot "scripts\export-sqlite-to-d1-sql.mjs"

if (-not (Test-Path $wranglerConfig)) {
  throw "No se encontro frontend/wrangler.jsonc"
}

$wranglerConfigRaw = Get-Content $wranglerConfig -Raw
if ($wranglerConfigRaw -match "REPLACE_WITH_YOUR_D1_DATABASE_ID") {
  throw "Sustituye REPLACE_WITH_YOUR_D1_DATABASE_ID en frontend/wrangler.jsonc antes de desplegar."
}

if (-not $SkipSeed) {
  Write-Host "Exportando SQLite actual a outputs/cloudflare/d1-seed.sql"
  node $exportScript
}

Push-Location $frontendRoot
try {
  Write-Host "Compilando frontend para Cloudflare"
  npm run cf:build

  if ($Local) {
    Write-Host "Aplicando migraciones D1 locales"
    npm run cf:d1:migrate:local

    if (-not $SkipSeed) {
      Write-Host "Importando datos en D1 local"
      npm run cf:d1:seed:local
    }

    Write-Host "Arrancando wrangler dev"
    npx wrangler dev
  } else {
    Write-Host "Aplicando migraciones D1 remotas"
    npm run cf:d1:migrate:remote

    if (-not $SkipSeed) {
      Write-Host "Importando datos en D1 remoto"
      npm run cf:d1:seed:remote
    }

    Write-Host "Desplegando Worker + assets"
    npx wrangler deploy
  }
} finally {
  Pop-Location
}
