#!/usr/bin/env bash
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKUP_DIR="$PROJECT_ROOT/backups"
STAMP="$(date +%Y%m%d-%H%M%S)"
ARCHIVE="$BACKUP_DIR/inmovilla-pilot-backup-$STAMP.tar.gz"

mkdir -p "$BACKUP_DIR"

cd "$PROJECT_ROOT"

if command -v docker >/dev/null 2>&1; then
  running_services="$(docker compose ps --status running --services 2>/dev/null || true)"
  if [ -n "$running_services" ]; then
    printf 'Containers are running: %s\n' "$running_services" >&2
    printf 'Stop them before backing up local data: docker compose stop\n' >&2
    exit 1
  fi
fi

items=(
  "docker-compose.yml"
  ".env.example"
  "README.md"
  "samples"
  "workflows"
  "data/n8n"
  "data/crm.sqlite"
  "data/crm.sqlite-shm"
  "data/crm.sqlite-wal"
)

if [ -f ".env" ]; then
  items+=(".env")
fi

tar \
  --exclude='backups' \
  --exclude='*.log' \
  --exclude='*.tmp' \
  -czf "$ARCHIVE" \
  "${items[@]}"

printf 'Backup created: %s\n' "$ARCHIVE"
