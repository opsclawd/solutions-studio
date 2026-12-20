#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
COMPOSE_FILE="${ROOT_DIR}/infra/pilot/docker-compose.yml"
DEFAULT_ENV_FILE="${ROOT_DIR}/infra/pilot/.env"

ENV_FILE=""
DEMO_MODE="false"
NO_BUILD="false"
VERIFY_RESTART="false"
KEEP_RUNNING="false"

usage() {
  cat <<EOF
Usage: $(basename "$0") [--env-file <path>] [--demo] [--no-build] [--verify-restart] [--keep-running]

Runs an end-to-end deployment smoke check:
  1. Starts the stack via scripts/pilot-up.sh
  2. Verifies Web /api/health and Orchestrator /api/health/live
  3. Verifies Orchestrator /api/health/ready (DB, object store, OIDC issuer consistency, generation mode, GitHub non-mutating readiness)
  4. Verifies unauthenticated requests to /api/auth/me fail closed (401)
  5. Verifies maintenance-scheduler container is running
  6. Optionally restarts services (--verify-restart) and re-verifies readiness
  7. Shuts down the stack cleanly (unless --keep-running)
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
    --verify-restart)
      VERIFY_RESTART="true"
      shift
      ;;
    --keep-running)
      KEEP_RUNNING="true"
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

for bin in docker curl node; do
  if ! command -v "${bin}" >/dev/null 2>&1; then
    echo "Error: '${bin}' is required for deployment smoke verification." >&2
    exit 1
  fi
done

ACTIVE_ENV_FILE="${ENV_FILE:-${DEFAULT_ENV_FILE}}"
if [[ -f "${ACTIVE_ENV_FILE}" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "${ACTIVE_ENV_FILE}"
  set +a
fi

COMPOSE_ARGS=(-f "${COMPOSE_FILE}")
if [[ -f "${ACTIVE_ENV_FILE}" ]]; then
  COMPOSE_ARGS+=(--env-file "${ACTIVE_ENV_FILE}")
fi

if [[ "${DEMO_MODE}" == "true" ]]; then
  export POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-solutions_pass}"
  export KEYCLOAK_ADMIN_PASSWORD="${KEYCLOAK_ADMIN_PASSWORD:-admin}"
fi

UP_FLAGS=()
DOWN_FLAGS=()
if [[ -n "${ENV_FILE}" ]]; then
  UP_FLAGS+=(--env-file "${ENV_FILE}")
  DOWN_FLAGS+=(--env-file "${ENV_FILE}")
fi
if [[ "${DEMO_MODE}" == "true" ]]; then
  UP_FLAGS+=(--demo)
fi
if [[ "${NO_BUILD}" == "true" ]]; then
  UP_FLAGS+=(--no-build)
fi

cleanup_on_exit() {
  local exit_code=$?
  if [[ ${exit_code} -ne 0 ]]; then
    echo "" >&2
    echo "=== Smoke Check Failed (exit ${exit_code}) ===" >&2
    docker compose "${COMPOSE_ARGS[@]}" ps >&2 || true
    docker compose "${COMPOSE_ARGS[@]}" logs --tail=30 orchestrator maintenance-scheduler >&2 || true
  fi
  if [[ "${KEEP_RUNNING}" != "true" ]]; then
    "${SCRIPT_DIR}/pilot-down.sh" "${DOWN_FLAGS[@]}" || true
  fi
  exit ${exit_code}
}
trap cleanup_on_exit EXIT

CANDIDATE_SHA="$(git -C "${ROOT_DIR}" rev-parse HEAD 2>/dev/null || echo "unknown")"
echo "Candidate SHA: ${CANDIDATE_SHA}"

"${SCRIPT_DIR}/pilot-up.sh" "${UP_FLAGS[@]}"

ORCH_HOST="${ORCHESTRATOR_BIND_ADDRESS:-${BIND_ADDRESS:-127.0.0.1}}"
WEB_HOST="${WEB_BIND_ADDRESS:-${BIND_ADDRESS:-127.0.0.1}}"
ORCH_PORT="${ORCHESTRATOR_PORT:-4000}"
WEB_PORT="${WEB_PORT:-3000}"
EXPECTED_ISSUER="${NEXT_PUBLIC_OIDC_ISSUER:-http://localhost:8080/realms/solutions-studio}"

verify_endpoints() {
  echo "Checking Web /api/health..."
  curl -sf "http://${WEB_HOST}:${WEB_PORT}/api/health" >/dev/null || {
    echo "Error: Web /api/health check failed on http://${WEB_HOST}:${WEB_PORT}/api/health." >&2
    return 1
  }

  echo "Checking Orchestrator /api/health/live..."
  curl -sf "http://${ORCH_HOST}:${ORCH_PORT}/api/health/live" >/dev/null || {
    echo "Error: Orchestrator /api/health/live check failed." >&2
    return 1
  }

  echo "Checking Orchestrator /api/health/ready..."
  local ready_json
  ready_json="$(curl -s "http://${ORCH_HOST}:${ORCH_PORT}/api/health/ready")" || {
    echo "Error: Failed to query /api/health/ready." >&2
    return 1
  }

  node -e '
    const body = JSON.parse(process.argv[1]);
    const expectedIssuer = process.argv[2];
    const expectedMutation = process.argv[3] === "true";
    if (!body || !body.dependencies) {
      throw new Error("Missing dependencies in /api/health/ready response");
    }
    if (body.dependencies.database?.status !== "healthy") {
      throw new Error(`Database not healthy: ${JSON.stringify(body.dependencies.database)}`);
    }
    if (body.dependencies.objectStore?.status !== "healthy") {
      throw new Error(`Object store not healthy: ${JSON.stringify(body.dependencies.objectStore)}`);
    }
    if (body.dependencies.identity?.status !== "healthy") {
      throw new Error(`Identity provider not healthy: ${JSON.stringify(body.dependencies.identity)}`);
    }
    if (body.dependencies.identity?.issuer !== expectedIssuer) {
      throw new Error(`OIDC issuer mismatch: orchestrator=${body.dependencies.identity?.issuer} expected=${expectedIssuer}`);
    }
    if (body.dependencies.backlog?.writeEnabled !== undefined && body.dependencies.backlog.writeEnabled !== expectedMutation) {
      throw new Error(`Unexpected backlog writeEnabled=${body.dependencies.backlog.writeEnabled}`);
    }
    console.log(
      `Readiness OK: status=${body.status} deploymentMode=${body.deploymentMode} generation=${body.dependencies.generation?.status}(${body.dependencies.generation?.mode || "unknown"}) backlog=${body.dependencies.backlog?.status}`
    );
  ' "${ready_json}" "${EXPECTED_ISSUER}" "${ALLOW_REAL_BACKLOG_MUTATION:-false}"

  echo "Checking fail-closed unauthenticated /api/auth/me..."
  local auth_code
  auth_code="$(curl -s -o /dev/null -w "%{http_code}" "http://${ORCH_HOST}:${ORCH_PORT}/api/auth/me")"
  if [[ "${auth_code}" != "401" ]]; then
    echo "Error: Expected HTTP 401 from unauthenticated /api/auth/me, got ${auth_code}." >&2
    return 1
  fi

  echo "Checking maintenance-scheduler container state..."
  local running_services
  running_services="$(docker compose "${COMPOSE_ARGS[@]}" ps --filter "status=running" --format "{{.Service}}")" || {
    echo "Error: Failed to query running services via docker compose ps." >&2
    return 1
  }
  if ! printf '%s\n' "${running_services}" | grep -qx "maintenance-scheduler"; then
    echo "Error: maintenance-scheduler container is not running. Check crond configuration." >&2
    return 1
  fi
}

wait_for_restart_readiness() {
  local timeout="${PILOT_RESTART_TIMEOUT:-120}"
  local elapsed=0
  echo "Waiting for restarted services to become ready (timeout ${timeout}s)..."
  while [[ "${elapsed}" -lt "${timeout}" ]]; do
    if curl -sf "http://${ORCH_HOST}:${ORCH_PORT}/api/health/live" >/dev/null 2>&1 &&
       curl -sf "http://${WEB_HOST}:${WEB_PORT}/api/health" >/dev/null 2>&1 &&
       curl -sf "http://${ORCH_HOST}:${ORCH_PORT}/api/health/ready" >/dev/null 2>&1; then
      echo "Restarted services are ready (${elapsed}s)."
      return 0
    fi
    sleep 3
    elapsed=$((elapsed + 3))
  done
  echo "Error: Timeout waiting for restarted services to become ready within ${timeout}s." >&2
  return 1
}

verify_endpoints

if [[ "${VERIFY_RESTART}" == "true" ]]; then
  echo "Verifying restart persistence..."
  docker compose "${COMPOSE_ARGS[@]}" restart postgres keycloak orchestrator web maintenance-scheduler
  wait_for_restart_readiness
  verify_endpoints
fi

echo "=== Deployment Smoke Check Passed ==="
