#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
COMPOSE_FILE="${ROOT_DIR}/infra/pilot/docker-compose.yml"
DEFAULT_ENV_FILE="${ROOT_DIR}/infra/pilot/.env"

ENV_FILE=""
DEMO_MODE="false"
NO_BUILD="false"

usage() {
  cat <<EOF
Usage: $(basename "$0") [--env-file <path>] [--demo] [--no-build]

Options:
  --env-file <path>  Path to env file (defaults to infra/pilot/.env if present)
  --demo             Explicitly start in DEMO mode with fixture generation and demo realm
  --no-build         Skip building container images on startup
  -h, --help         Show this help message
EOF
}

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
    --demo)
      DEMO_MODE="true"
      shift
      ;;
    --no-build)
      NO_BUILD="true"
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Error: Unknown option '$1'." >&2
      usage >&2
      exit 1
      ;;
  esac
done

if [[ -n "${ENV_FILE}" ]]; then
  if [[ ! -f "${ENV_FILE}" ]]; then
    echo "Error: Specified env file not found: ${ENV_FILE}" >&2
    exit 1
  fi
  set -a
  # shellcheck disable=SC1090
  source "${ENV_FILE}"
  set +a
elif [[ -f "${DEFAULT_ENV_FILE}" ]]; then
  ENV_FILE="${DEFAULT_ENV_FILE}"
  set -a
  # shellcheck disable=SC1090
  source "${DEFAULT_ENV_FILE}"
  set +a
fi

is_demo_or_placeholder() {
  local val="${1:-}"
  [[ -z "${val}" || "${val}" == "solutions_pass" || "${val}" == "admin" || "${val}" == "solutions-studio-dev" || "${val}" == CHANGE_ME_* ]]
}

if [[ "${DEMO_MODE}" == "true" ]]; then
  echo "=== Starting Solutions Studio Pilot Environment [DEMO MODE] ==="
  export DEPLOYMENT_MODE="demo"
  export ALLOW_DEMO_CREDENTIALS="true"
  export GENERATION_PROVIDER="${GENERATION_PROVIDER:-fake}"
  export ALLOW_FIXTURE_GENERATION_PROVIDER="true"
  export KEYCLOAK_REALM_FILE="../keycloak/realm-export.json"
  export POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-solutions_pass}"
  export KEYCLOAK_ADMIN_PASSWORD="${KEYCLOAK_ADMIN_PASSWORD:-admin}"
else
  echo "=== Starting Solutions Studio Self-Hosted Stack [LIVE MODE] ==="
  if [[ "${DEPLOYMENT_MODE:-live}" == "demo" || "${ALLOW_DEMO_CREDENTIALS:-false}" == "true" || "${ALLOW_FIXTURE_GENERATION_PROVIDER:-false}" == "true" ]]; then
    echo "Error: Demo or fixture flags are set without --demo. Refusing to start live stack with demo configuration." >&2
    echo "Remediation: Remove demo flags from ${ENV_FILE:-environment}, or pass --demo explicitly." >&2
    exit 1
  fi

  if is_demo_or_placeholder "${POSTGRES_PASSWORD:-}"; then
    echo "Error: POSTGRES_PASSWORD must be set to a strong non-placeholder password for live mode." >&2
    echo "Remediation: Copy infra/pilot/.env.pilot.example to infra/pilot/.env and replace CHANGE_ME_* values." >&2
    exit 1
  fi

  if is_demo_or_placeholder "${KEYCLOAK_ADMIN_PASSWORD:-}"; then
    echo "Error: KEYCLOAK_ADMIN_PASSWORD must be set to a strong non-placeholder password for live mode." >&2
    echo "Remediation: Copy infra/pilot/.env.pilot.example to infra/pilot/.env and replace CHANGE_ME_* values." >&2
    exit 1
  fi

  export DEPLOYMENT_MODE="live"
  export ALLOW_DEMO_CREDENTIALS="false"
  export KEYCLOAK_REALM_FILE="${KEYCLOAK_REALM_FILE:-../keycloak/realm-export.live.json}"
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "Error: docker is required but not installed or not in PATH." >&2
  exit 1
fi

if ! docker compose version >/dev/null 2>&1; then
  echo "Error: docker compose plugin is required." >&2
  exit 1
fi

COMPOSE_ARGS=(-f "${COMPOSE_FILE}")
if [[ -n "${ENV_FILE}" ]]; then
  COMPOSE_ARGS+=(--env-file "${ENV_FILE}")
fi

UP_ARGS=(up -d)
if [[ "${NO_BUILD}" != "true" ]]; then
  UP_ARGS+=(--build)
fi

echo "Deploying topology: postgres, keycloak, orchestrator, web, maintenance-scheduler..."
docker compose "${COMPOSE_ARGS[@]}" "${UP_ARGS[@]}"

ORCH_HOST="${ORCHESTRATOR_BIND_ADDRESS:-${BIND_ADDRESS:-127.0.0.1}}"
WEB_HOST="${WEB_BIND_ADDRESS:-${BIND_ADDRESS:-127.0.0.1}}"
KC_HOST="${KEYCLOAK_BIND_ADDRESS:-${BIND_ADDRESS:-127.0.0.1}}"
ORCH_PORT="${ORCHESTRATOR_PORT:-4000}"
WEB_PORT="${WEB_PORT:-3000}"
KC_PORT="${KEYCLOAK_PORT:-8080}"

echo "Waiting for Orchestrator and Web services to become healthy..."
TIMEOUT="${PILOT_UP_TIMEOUT:-120}"
ELAPSED=0

while [[ "${ELAPSED}" -lt "${TIMEOUT}" ]]; do
  if curl -sf "http://${ORCH_HOST}:${ORCH_PORT}/api/health/live" >/dev/null 2>&1 &&
     curl -sf "http://${WEB_HOST}:${WEB_PORT}/api/health" >/dev/null 2>&1; then
    echo "Orchestrator and Web are live!"
    break
  fi

  sleep 3
  ELAPSED=$((ELAPSED + 3))
done

if [[ "${ELAPSED}" -ge "${TIMEOUT}" ]]; then
  echo "Error: Timeout waiting for Orchestrator and Web to report live within ${TIMEOUT}s." >&2
  docker compose "${COMPOSE_ARGS[@]}" ps >&2
  exit 1
fi

echo ""
echo "=== Solutions Studio Stack is Online ==="
echo "Deployment Mode:    ${DEPLOYMENT_MODE}"
echo "Web UI:             http://${WEB_HOST}:${WEB_PORT}"
echo "Orchestrator API:   http://${ORCH_HOST}:${ORCH_PORT}"
echo "Readiness Health:   http://${ORCH_HOST}:${ORCH_PORT}/api/health/ready"
echo "Metrics Endpoint:   http://${ORCH_HOST}:${ORCH_PORT}/api/metrics"
echo "Keycloak Realm:     http://${KC_HOST}:${KC_PORT}/realms/solutions-studio"

if [[ "${DEMO_MODE}" == "true" ]]; then
  echo ""
  echo "[DEMO MODE] Test Accounts (Password: solutions-studio-dev):"
  echo "  Reviewer:  reviewer.alice"
  echo "  Architect: architect.bob"
  echo "  Admin:     admin.carol"
  echo "  Viewer:    viewer.dave"
else
  echo ""
  echo "Live realm active: create operator user accounts in Keycloak Admin Console (http://${KC_HOST}:${KC_PORT}/admin) before browser login."
fi
