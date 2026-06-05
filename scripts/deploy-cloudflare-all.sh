#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LEGACY_SCRIPT="$SCRIPT_DIR/deploy-cloudflare.sh"

if [[ ! -f "$LEGACY_SCRIPT" ]]; then
  echo "No se encontro scripts/deploy-cloudflare.sh" >&2
  exit 1
fi

bash "$LEGACY_SCRIPT"
