#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

if docker compose version >/dev/null 2>&1; then
  COMPOSE=(docker compose)
elif command -v docker-compose >/dev/null 2>&1; then
  COMPOSE=(docker-compose)
else
  echo "Error: Docker Compose is not installed or not in PATH." >&2
  exit 1
fi

if [[ "${1:-}" == "--down" ]]; then
  shift
  exec "${COMPOSE[@]}" down "$@"
fi

exec "${COMPOSE[@]}" up "$@"
