#!/usr/bin/env bash
set -euo pipefail

# Move to the directory containing this script
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "=== Primary Sing — Docker Setup (Linux / macOS) ==="

# 1. Verify Docker CLI is installed
if ! command -v docker >/dev/null 2>&1; then
  echo "Error: Docker is not installed."
  echo "Install Docker Engine / Docker Desktop first: https://docs.docker.com/get-docker/"
  exit 1
fi

# 2. Verify Docker daemon is running
if ! docker info >/dev/null 2>&1; then
  echo "Error: Docker is installed, but the Docker daemon is not running."
  echo "Start the Docker service (e.g. 'sudo systemctl start docker' or open Docker Desktop) and try again."
  exit 1
fi

# 3. Pick Docker Compose command (v2 plugin preferred, v1 fallback)
if docker compose version >/dev/null 2>&1; then
  COMPOSE_CMD=(docker compose)
elif command -v docker-compose >/dev/null 2>&1; then
  COMPOSE_CMD=(docker-compose)
else
  echo "Error: Docker Compose was not found."
  echo "Install the Docker Compose plugin: https://docs.docker.com/compose/install/"
  exit 1
fi

# 4. Initialize .env from .env.example if missing
if [ ! -f .env ] && [ -f .env.example ]; then
  cp .env.example .env
  echo "Created .env from .env.example with default local settings."
fi

# Read PORT from .env if present, defaulting to 3000
APP_PORT=3000
if [ -f .env ]; then
  ENV_PORT=$(grep -E '^PORT=' .env | tail -n 1 | cut -d '=' -f2- | tr -d '[:space:]"' || true)
  if [[ "$ENV_PORT" =~ ^[0-9]+$ ]]; then
    APP_PORT="$ENV_PORT"
  fi
fi

# 5. Build and start the PostgreSQL and App containers
echo "Building and starting containers (PostgreSQL + Primary Sing app)..."
"${COMPOSE_CMD[@]}" up --build -d

echo ""
echo "Primary Sing is running!"
echo "  Open in browser: http://localhost:${APP_PORT}"
echo ""
echo "Useful commands:"
echo "  View logs:       ${COMPOSE_CMD[*]} logs -f"
echo "  Stop containers: ${COMPOSE_CMD[*]} down"
