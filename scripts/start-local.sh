#!/usr/bin/env bash
set -euo pipefail

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
frontend_root="$project_root/frontend"
runtime_dir="$project_root/.runtime"
log_dir="$project_root/.codex-logs"
pid_file="$runtime_dir/dashboard-dev.pid"

info() { printf '[INFO] %s\n' "$1"; }
pass() { printf '[PASS] %s\n' "$1"; }
fail() { printf '[FAIL] %s\n' "$1"; exit 1; }

wait_http_ok() {
  local url="$1"
  local timeout="${2:-120}"
  local elapsed=0

  while [ "$elapsed" -lt "$timeout" ]; do
    if curl -fsS "$url" >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
    elapsed=$((elapsed + 2))
  done

  return 1
}

mkdir -p "$runtime_dir" "$log_dir"

info "Starting Docker services..."
(cd "$project_root" && docker compose up -d)

wait_http_ok "http://127.0.0.1:5678" 60 || fail "n8n did not respond on http://127.0.0.1:5678."
pass "n8n is responding."

if curl -fsS "http://127.0.0.1:5174/api/health" >/dev/null 2>&1 && curl -fsS "http://127.0.0.1:5173" >/dev/null 2>&1; then
  pass "Dashboard web and API are already running."
else
  info "Starting dashboard dev stack..."
  (
    cd "$frontend_root"
    nohup npm run dev >"$log_dir/dashboard-dev.out.log" 2>"$log_dir/dashboard-dev.err.log" &
    echo $! >"$pid_file"
  )

  wait_http_ok "http://127.0.0.1:5174/api/health" 60 || fail "Dashboard API did not respond on http://127.0.0.1:5174/api/health."
  wait_http_ok "http://127.0.0.1:5173" 60 || fail "Dashboard web did not respond on http://127.0.0.1:5173."
  pass "Dashboard web and API are running."
fi

printf '\nServices available at:\n'
printf -- '- n8n: http://127.0.0.1:5678\n'
printf -- '- Dashboard web: http://127.0.0.1:5173\n'
printf -- '- Dashboard API: http://127.0.0.1:5174/api/health\n'
printf -- '- SQLite DB: data/crm.sqlite\n'
