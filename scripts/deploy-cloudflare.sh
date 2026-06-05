#!/usr/bin/env bash
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FRONTEND_ROOT="$PROJECT_ROOT/frontend"
WRANGLER_CONFIG="$FRONTEND_ROOT/wrangler.jsonc"
EXPORT_SCRIPT="$PROJECT_ROOT/scripts/export-sqlite-to-d1-sql.mjs"

LOCAL_MODE=false
SKIP_SEED=false

for arg in "$@"; do
  case "$arg" in
    --local) LOCAL_MODE=true ;;
    --skip-seed) SKIP_SEED=true ;;
    *)
      echo "Uso: bash scripts/deploy-cloudflare.sh [--local] [--skip-seed]" >&2
      exit 1
      ;;
  esac
done

if [[ ! -f "$WRANGLER_CONFIG" ]]; then
  echo "No se encontro frontend/wrangler.jsonc" >&2
  exit 1
fi

if grep -q "REPLACE_WITH_YOUR_D1_DATABASE_ID" "$WRANGLER_CONFIG"; then
  echo "Sustituye REPLACE_WITH_YOUR_D1_DATABASE_ID en frontend/wrangler.jsonc antes de desplegar." >&2
  exit 1
fi

if [[ "$SKIP_SEED" != true ]]; then
  echo "Exportando SQLite actual a outputs/cloudflare/d1-seed.sql"
  node "$EXPORT_SCRIPT"
fi

cd "$FRONTEND_ROOT"

echo "Compilando frontend para Cloudflare"
npm run cf:build

if [[ "$LOCAL_MODE" == true ]]; then
  echo "Aplicando migraciones D1 locales"
  npm run cf:d1:migrate:local

  if [[ "$SKIP_SEED" != true ]]; then
    echo "Importando datos en D1 local"
    npm run cf:d1:seed:local
  fi

  echo "Arrancando wrangler dev"
  npx wrangler dev
else
  echo "Aplicando migraciones D1 remotas"
  npm run cf:d1:migrate:remote

  if [[ "$SKIP_SEED" != true ]]; then
    echo "Importando datos en D1 remoto"
    npm run cf:d1:seed:remote
  fi

  echo "Desplegando Worker + assets"
  npx wrangler deploy
fi
