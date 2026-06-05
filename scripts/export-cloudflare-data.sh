#!/usr/bin/env bash
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EXPORT_SCRIPT="$PROJECT_ROOT/scripts/export-sqlite-to-d1-sql.mjs"

if [[ ! -f "$EXPORT_SCRIPT" ]]; then
  echo "No se encontro scripts/export-sqlite-to-d1-sql.mjs" >&2
  exit 1
fi

echo "Exportando SQLite actual a outputs/cloudflare/d1-seed.sql"
node "$EXPORT_SCRIPT"
