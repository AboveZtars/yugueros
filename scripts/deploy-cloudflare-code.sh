#!/usr/bin/env bash
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FRONTEND_ROOT="$PROJECT_ROOT/frontend"
WRANGLER_CONFIG="$FRONTEND_ROOT/wrangler.jsonc"

if [[ ! -f "$WRANGLER_CONFIG" ]]; then
  echo "No se encontro frontend/wrangler.jsonc" >&2
  exit 1
fi

if grep -q "REPLACE_WITH_YOUR_D1_DATABASE_ID" "$WRANGLER_CONFIG"; then
  echo "Sustituye REPLACE_WITH_YOUR_D1_DATABASE_ID en frontend/wrangler.jsonc antes de desplegar." >&2
  exit 1
fi

cd "$FRONTEND_ROOT"

echo "Compilando frontend para Cloudflare"
npm run cf:build

echo "Desplegando Worker + assets sin tocar D1"
npx wrangler deploy
