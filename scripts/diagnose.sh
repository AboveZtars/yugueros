#!/usr/bin/env bash
set -u

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FAILED=0
WARNED=0

pass() { printf '[PASS] %s\n' "$1"; }
warn() { printf '[WARN] %s\n' "$1"; WARNED=1; }
fail() { printf '[FAIL] %s\n' "$1"; FAILED=1; }
info() { printf '[INFO] %s\n' "$1"; }

has_cmd() {
  command -v "$1" >/dev/null 2>&1
}

check_os() {
  info "Project root: $PROJECT_ROOT"
  if has_cmd uname; then
    info "OS: $(uname -a)"
  else
    warn "Cannot detect OS with uname."
  fi

  if has_cmd powershell.exe; then
    local winver
    winver="$(powershell.exe -NoProfile -Command "[Environment]::OSVersion.VersionString" 2>/dev/null | tr -d '\r')"
    [ -n "$winver" ] && info "Windows host: $winver"
  fi
}

check_docker() {
  if docker --version >/tmp/inmovilla-docker-version.txt 2>&1; then
    pass "Docker CLI found: $(cat /tmp/inmovilla-docker-version.txt | tr -d '\r')"
  else
    fail "Docker CLI not found or not executable."
    return
  fi

  if docker compose version >/tmp/inmovilla-compose-version.txt 2>&1; then
    pass "Docker Compose found: $(cat /tmp/inmovilla-compose-version.txt | tr -d '\r')"
  else
    fail "Docker Compose v2 not found. Install Docker Desktop or the Compose plugin."
  fi

  if docker info >/tmp/inmovilla-docker-info.txt 2>&1; then
    pass "Docker daemon is reachable."
  else
    fail "Docker daemon is not reachable. Start Docker Desktop and check Docker permissions."
    sed 's/^/[INFO] docker: /' /tmp/inmovilla-docker-info.txt | head -n 8
  fi
}

check_ports() {
  for port in 5678 5173 5174; do
    local busy="false"
    local expected_container=""
    [ "$port" = "5678" ] && expected_container="inmovilla-n8n"

    if has_cmd ss; then
      ss -ltn 2>/dev/null | awk '{print $4}' | grep -Eq "[:.]${port}$" && busy="true"
    elif has_cmd netstat; then
      netstat -ano 2>/dev/null | grep -Eq "[:.]${port}[[:space:]].*(LISTEN|LISTENING)" && busy="true"
    elif has_cmd powershell.exe; then
      powershell.exe -NoProfile -Command "if (Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }" >/dev/null 2>&1 && busy="true"
    else
      warn "Cannot check port $port: ss, netstat, and powershell.exe are unavailable."
      continue
    fi

    if [ "$busy" = "true" ]; then
      if [ -n "$expected_container" ] && docker ps --format '{{.Names}} {{.Ports}}' 2>/dev/null | grep -F "$expected_container" | grep -Fq "$port"; then
        pass "Port $port is in use by pilot container $expected_container."
      else
        fail "Port $port is already in use by another process."
      fi
    else
      pass "Port $port is available."
    fi
  done
}

check_ram() {
  local ram_gb=""
  if [ -r /proc/meminfo ]; then
    ram_gb="$(awk '/MemTotal/ { printf "%.1f", $2 / 1024 / 1024 }' /proc/meminfo)"
  elif has_cmd sysctl; then
    ram_gb="$(sysctl -n hw.memsize 2>/dev/null | awk '{ printf "%.1f", $1 / 1024 / 1024 / 1024 }')"
  elif has_cmd powershell.exe; then
    ram_gb="$(powershell.exe -NoProfile -Command "try { Add-Type -AssemblyName Microsoft.VisualBasic; \$c = New-Object Microsoft.VisualBasic.Devices.ComputerInfo; [math]::Round(\$c.TotalPhysicalMemory / 1GB, 1) } catch { exit 1 }" 2>/dev/null | tr -d '\r')"
  fi

  if [ -z "$ram_gb" ]; then
    fail "Cannot determine total RAM."
  else
    info "Total RAM: ${ram_gb} GB"
    awk -v ram="$ram_gb" 'BEGIN { exit (ram >= 2.0 ? 0 : 1) }' && pass "RAM is sufficient for the SQLite pilot." || fail "RAM below 2 GB. n8n + Node may be unstable."
  fi
}

check_disk() {
  local free_kb=""
  if has_cmd df; then
    free_kb="$(df -Pk "$PROJECT_ROOT" 2>/dev/null | awk 'NR==2 { print $4 }')"
  fi

  if [ -z "$free_kb" ]; then
    fail "Cannot determine free disk space for $PROJECT_ROOT."
    return
  fi

  local free_gb
  free_gb="$(awk -v kb="$free_kb" 'BEGIN { printf "%.1f", kb / 1024 / 1024 }')"
  info "Free disk space: ${free_gb} GB"
  awk -v gb="$free_gb" 'BEGIN { exit (gb >= 10.0 ? 0 : 1) }' && pass "Disk space is sufficient for the pilot." || fail "Less than 10 GB free. Free disk space before running containers."
}

check_compose_file() {
  if [ ! -f "$PROJECT_ROOT/docker-compose.yml" ]; then
    fail "docker-compose.yml not found."
    return
  fi

  if docker compose -f "$PROJECT_ROOT/docker-compose.yml" config >/tmp/inmovilla-compose-config.txt 2>&1; then
    pass "docker-compose.yml is valid."
  else
    fail "docker-compose.yml is not valid."
    sed 's/^/[INFO] compose: /' /tmp/inmovilla-compose-config.txt | head -n 12
  fi
}

main() {
  check_os
  check_docker
  check_ports
  check_ram
  check_disk
  check_compose_file

  printf '\n'
  if [ "$FAILED" -eq 1 ]; then
    fail "Diagnosis completed with failures."
    exit 1
  fi
  if [ "$WARNED" -eq 1 ]; then
    warn "Diagnosis completed with warnings."
    exit 0
  fi
  pass "Diagnosis completed successfully."
}

main "$@"
