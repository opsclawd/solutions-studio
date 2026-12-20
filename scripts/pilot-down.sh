#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
COMPOSE_FILE="${ROOT_DIR}/infra/pilot/docker-compose.yml"
DEFAULT_ENV_FILE="${ROOT_DIR}/infra/pilot/.env"

ENV_FILE=""
VOLUMES="false"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --env-file)
      if [[ -z "${2:-}" ]]; then
        echo "Error: --env-file requires a path argument." >&2
        exit 1
      fi
      ENV_FILE="$2"
      shift 2
      ;;
    -v|--volumes)
      VOLUMES="true"
      shift
      ;;
    *)
      echo "Error: Unknown option '$1'." >&2
      exit 1
      ;;
  esac
done

echo "=== Stopping Solutions Studio Pilot Environment ==="

if ! command -v docker >/dev/null 2>&1; then
  echo "Error: docker is required." >&2
  exit 1
fi

COMPOSE_ARGS=(-f "${COMPOSE_FILE}")
ACTIVE_ENV_FILE=""
if [[ -n "${ENV_FILE}" && -f "${ENV_FILE}" ]]; then
  ACTIVE_ENV_FILE="${ENV_FILE}"
elif [[ -f "${DEFAULT_ENV_FILE}" ]]; then
  ACTIVE_ENV_FILE="${DEFAULT_ENV_FILE}"
fi

if [[ -n "${ACTIVE_ENV_FILE}" ]]; then
  COMPOSE_ARGS+=(--env-file "${ACTIVE_ENV_FILE}")
  set -a
  # shellcheck disable=SC1090
  source "${ACTIVE_ENV_FILE}"
  set +a
fi

export POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-unused-for-down}"
export KEYCLOAK_ADMIN_PASSWORD="${KEYCLOAK_ADMIN_PASSWORD:-unused-for-down}"

DOWN_ARGS=(down)
if [[ "${VOLUMES}" == "true" ]]; then
  echo "Stopping and deleting persistent volumes..."
  DOWN_ARGS+=(-v)
fi

docker compose "${COMPOSE_ARGS[@]}" "${DOWN_ARGS[@]}"
echo "=== Pilot Environment Successfully Stopped ==="
