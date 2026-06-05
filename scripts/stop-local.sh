#!/usr/bin/env bash
set -euo pipefail

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
runtime_dir="$project_root/.runtime"
pid_file="$runtime_dir/dashboard-dev.pid"

info() { printf '[INFO] %s\n' "$1"; }
pass() { printf '[PASS] %s\n' "$1"; }

if [ -f "$pid_file" ]; then
  pid="$(head -n 1 "$pid_file" | tr -d '[:space:]')"
  if [ -n "$pid" ] && kill -0 "$pid" >/dev/null 2>&1; then
    info "Stopping dashboard dev stack (PID $pid)..."
    kill "$pid"
    pass "Dashboard dev stack stopped."
  fi
  rm -f "$pid_file"
else
  info "Dashboard PID file not found. Skipping dashboard stop."
fi

info "Stopping Docker services..."
(cd "$project_root" && docker compose down)
pass "Docker services stopped."
