# Solutions Studio: Deployment, Observability & Pilot Hardening Runbook

## 1. Executive Summary & Runtime Topology

Solutions Studio operates as a requirements control plane that compiles messy enterprise evidence into canonical, immutable baselines, projects them into verified prototypes and schemas, and exports ready user stories to external backlog trackers.

For production and pilot deployments, Solutions Studio provides a self-contained runtime topology that requires **zero paid cloud infrastructure** (e.g. Azure). The reference identity provider is an open-source Keycloak 24 instance pre-configured with the `solutions-studio` realm.

```
                      ┌─────────────────────────────────────────┐
                      │              User Browser               │
                      └────────────────────┬────────────────────┘
                                           │
                        ┌──────────────────┴──────────────────┐
                        │ HTTP 3000                           │ OIDC PKCE
                        ▼                                     ▼
             ┌─────────────────────┐               ┌─────────────────────┐
             │    Web Frontend     │               │    Keycloak IdP     │
             │   (Next.js 15 App)  │               │   (Port 8080)       │
             └──────────┬──────────┘               └──────────┬──────────┘
                        │ HTTP 4000 (Bearer Token)            │
                        ▼                                     │ JWKS / OIDC
             ┌────────────────────────────────────────┐       │ Discovery
             │       Orchestrator Control Plane       │ ◄─────┘
             │           (Fastify 5 API)              │
             └──────────┬──────────────────┬──────────┘
                        │                  │
                        ▼                  ▼
             ┌─────────────────────┐  ┌───────────────────────────────┐
             │   PostgreSQL 16     │  │ Filesystem Object Storage     │
             │   (Port 5432)       │  │ (Docker Volume: /data/blobs)  │
             └─────────────────────┘  └───────────────────────────────┘
```

### Component Breakdown

| Service            | Image / Tech                     | Port     | Role                                                             | Persistent Storage               |
| :----------------- | :------------------------------- | :------- | :--------------------------------------------------------------- | :------------------------------- |
| **`web`**          | Node 22 / Next.js 15             | `3000`   | User review workspace, prototype sandbox                         | Ephemeral                        |
| **`orchestrator`** | Node 22 / Fastify 5              | `4000`   | Core control plane, validation, persistence, export              | Local volumes                    |
| **`postgres`**     | `postgres:16-alpine`             | `5432`   | Relational store for immutable baselines, stories, audit records | `solutions_studio_pgdata`        |
| **`object-store`** | `FilesystemObjectStore`          | Internal | Durable blob store for large source documents and projections    | `solutions_studio_blobs`         |
| **`keycloak`**     | `quay.io/keycloak/keycloak:24.0` | `8080`   | Reference OIDC identity provider with persistent H2 volume       | `solutions_studio_keycloak_data` |

---

## 2. Quickstart Pilot Deployment

### Prerequisites

- Docker Engine 24+ and Docker Compose v2+
- At least 4GB of available RAM and 10GB of disk space
- Host ports `3000`, `4000`, `5432`, and `8080` available

### 1. Live Single-Operator Setup (Local or Private Host)

1. Copy the environment template and replace all `CHANGE_ME_*` placeholders:

   ```bash
   cp infra/pilot/.env.pilot.example infra/pilot/.env
   ```

   Set strong unique values for `POSTGRES_PASSWORD` and `KEYCLOAK_ADMIN_PASSWORD`. Never commit `infra/pilot/.env` or files under `infra/pilot/secrets/` (both are gitignored).

2. Mount provider and GitHub secrets as read-only files under `infra/pilot/secrets/` (mounted into containers at `/run/secrets:ro`), for example:
   - `infra/pilot/secrets/gemini_api_key` -> `GEMINI_API_KEY_FILE=/run/secrets/gemini_api_key`
   - `infra/pilot/secrets/github_read_token` -> `GITHUB_READ_TOKEN_FILE=/run/secrets/github_read_token` (least-privilege read-only PAT)
   - `infra/pilot/secrets/github_export_token` -> `GITHUB_EXPORT_TOKEN_FILE=/run/secrets/github_export_token` (optional separate write PAT; `ALLOW_REAL_BACKLOG_MUTATION=false` by default)

3. **Private-host / VPN binding**:
   - By default, all services bind to `127.0.0.1`.
   - To expose the UI, API, and Keycloak on a private host/VPN interface, set `BIND_ADDRESS=<private-ip>` while keeping `POSTGRES_BIND_ADDRESS=127.0.0.1`.
   - Align `KEYCLOAK_PUBLIC_URL`, `OIDC_ISSUER`, `NEXT_PUBLIC_OIDC_ISSUER`, `NEXT_PUBLIC_ORCHESTRATOR_URL`, and `CORS_ORIGINS` to the private host URL, keeping `OIDC_JWKS_URI=http://keycloak:8080/realms/solutions-studio/protocol/openid-connect/certs` for internal Docker network key retrieval.
   - Because `NEXT_PUBLIC_*` values are baked into the Next.js client bundle at build time, rebuild `web` (`./scripts/pilot-up.sh`) whenever those URLs change.

4. Launch the live stack:

   ```bash
   ./scripts/pilot-up.sh
   ```

   Live mode uses `infra/keycloak/realm-export.live.json` (zero pre-seeded users, `directAccessGrantsEnabled: false`). Create your operator user(s) in the Keycloak Admin Console (`http://localhost:8080/admin`) and assign realm roles (`requirements-reviewer`, `lead-architect`, `solutions-studio-admin`, `delivery-lead`, `solutions-studio-viewer`).

### 2. Explicit Demo Evaluation Mode

For local evaluation with fixture generation and pre-seeded demo users, pass `--demo` explicitly:

```bash
./scripts/pilot-up.sh --demo
```

Demo mode cannot masquerade as live mode: `scripts/pilot-up.sh` and `composeOrchestratorHttpServer` fail closed if demo credentials (`solutions_pass`) or fixture flags are present without explicit demo opt-in.

### 3. Deployment Smoke Procedure

Run the automated deployment smoke procedure (startup, Web/Orchestrator health, `/api/health/ready` issuer & credential checks, unauthenticated `401` check, `maintenance-scheduler` liveness, optional `--verify-restart`, and clean shutdown):

```bash
./scripts/pilot-smoke.sh --env-file infra/pilot/.env --verify-restart
```

For demo mode smoke testing:

```bash
./scripts/pilot-smoke.sh --demo --verify-restart
```

### 4. Stopping the Stack

```bash
./scripts/pilot-down.sh

# To remove persistent data volumes:
./scripts/pilot-down.sh --volumes
```

---

## 3. Configuration & Secrets Management Conventions

Solutions Studio enforces strict separation between public client configurations and confidential backend secrets.

### Environment Variable Matrix

| Variable                            | Service      | Pilot Default                                                                | Production / Entra ID Delta                                              |
| :---------------------------------- | :----------- | :--------------------------------------------------------------------------- | :----------------------------------------------------------------------- |
| `PORT`                              | Orchestrator | `4000`                                                                       | Container port (e.g. `4000` or `8080`)                                   |
| `HOST`                              | Orchestrator | `0.0.0.0`                                                                    | `0.0.0.0`                                                                |
| `NODE_ENV`                          | Both         | `production`                                                                 | `production`                                                             |
| `CORS_ORIGINS`                      | Orchestrator | `http://localhost:3000`                                                      | `https://solutions-studio.enterprise.com`                                |
| `STORAGE_TYPE`                      | Orchestrator | `postgres`                                                                   | `postgres`                                                               |
| `DATABASE_URL`                      | Orchestrator | `postgresql://solutions_user:solutions_pass@postgres:5432/solutions_studio`  | Managed DB connection string with SSL                                    |
| `STORAGE_BACKEND`                   | Orchestrator | `filesystem`                                                                 | `filesystem` or `azure`                                                  |
| `REQUIREMENTS_STORE_DIR`            | Orchestrator | `/data/blobs`                                                                | Persistent mount path                                                    |
| `AUTH_PROVIDER`                     | Orchestrator | `oidc`                                                                       | `oidc`                                                                   |
| `OIDC_ISSUER`                       | Orchestrator | `http://keycloak:8080/realms/solutions-studio`                               | `https://login.microsoftonline.com/<TENANT_ID>/v2.0`                     |
| `OIDC_AUDIENCE`                     | Orchestrator | `solutions-studio-api`                                                       | `api://solutions-studio`                                                 |
| `OIDC_JWKS_URI`                     | Orchestrator | `http://keycloak:8080/realms/solutions-studio/protocol/openid-connect/certs` | `https://login.microsoftonline.com/<TENANT_ID>/discovery/v2.0/keys`      |
| `GENERATION_PROVIDER`               | Orchestrator | `agy`                                                                        | Real CLI provider (`agy` or `opencode`); `fake` requires explicit opt-in |
| `GENERATION_MODEL`                  | Orchestrator | (provider default)                                                           | Validated model identifier (e.g. `gemini-3.8-flash-high`)                |
| `GENERATION_TIMEOUT_MS`             | Orchestrator | `90000`                                                                      | Subprocess timeout in ms (`1000`–`600000`)                               |
| `AGY_BIN_PATH`                      | Orchestrator | `agy`                                                                        | Absolute path to `agy` binary when not on `PATH`                         |
| `OPENCODE_BIN_PATH`                 | Orchestrator | `opencode`                                                                   | Absolute path to `opencode` binary when not on `PATH`                    |
| `ALLOW_FIXTURE_GENERATION_PROVIDER` | Orchestrator | `false`                                                                      | Must be `true` to allow `fake`/`fixture-replay` outside `NODE_ENV=test`  |
| `ALLOW_REAL_BACKLOG_MUTATION`       | Orchestrator | `false`                                                                      | `true` (when connected to target tracker)                                |
| `GITHUB_TOKEN`                      | Orchestrator | (none)                                                                       | Secret tracker token                                                     |
| `NEXT_PUBLIC_ORCHESTRATOR_URL`      | Web          | `http://localhost:4000`                                                      | Public API URL                                                           |
| `NEXT_PUBLIC_OIDC_ISSUER`           | Web          | `http://localhost:8080/realms/solutions-studio`                              | Public IdP issuer for PKCE                                               |
| `NEXT_PUBLIC_OIDC_CLIENT_ID`        | Web          | `solutions-studio-web`                                                       | Client ID registered in IdP                                              |

### Container Secrets & the `_FILE` Convention

In enterprise orchestrated environments (Docker Swarm, Kubernetes, HashiCorp Vault), secrets should be mounted as read-only files on disk rather than passed as raw environment variables.

Solutions Studio supports the `_FILE` convention across all secret settings:

- `DATABASE_URL_FILE=/run/secrets/database_url`
- `GITHUB_TOKEN_FILE=/run/secrets/github_token`
- `GEMINI_API_KEY_FILE=/run/secrets/gemini_api_key`
- `OPENAI_API_KEY_FILE=/run/secrets/openai_api_key`
- `ANTHROPIC_API_KEY_FILE=/run/secrets/anthropic_api_key`

When a variable ending with `_FILE` is detected, the server (and `pnpm smoke:generation`) automatically reads the secret from the referenced disk path at startup.

### Generation Provider Runtime Setup & Smoke Verification

Solutions Studio supports two real generation CLI providers (`agy` and `opencode`) configured entirely via environment variables or CLI flags (`--provider`, `--model`, `--timeout-ms`, `--agy-bin`, `--opencode-bin`) without source edits.

#### Live-Mode Fail-Closed Policy

- In live mode (`NODE_ENV !== 'test'`), `GENERATION_PROVIDER=fake` and `GENERATION_PROVIDER=fixture-replay` fail closed at startup unless `ALLOW_FIXTURE_GENERATION_PROVIDER=true` is explicitly set for demo/evaluation use.
- When `GENERATION_PROVIDER` is unset, the HTTP server defaults to `agy` and never silently falls back to a fixture provider.

#### Host-Native Setup

1. Install and authenticate either `agy` (Antigravity CLI) or `opencode` on the host, or provide provider API keys (e.g. `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`).
2. Configure environment variables:
   ```bash
   export GENERATION_PROVIDER=agy
   export GENERATION_MODEL=gemini-3.8-flash-high
   export GENERATION_TIMEOUT_MS=90000
   ```
3. Verify readiness and generate a validated synthetic artifact using the non-sensitive smoke command:
   ```bash
   pnpm smoke:generation
   ```
   The smoke command checks executable availability and auth prerequisites, generates a Mermaid `process-diagram` from a synthetic 2-requirement baseline, validates it deterministically, and prints the recorded `provider`, `model`, `contentHash`, and `durationMs`.

#### Container-Compatible Setup

- Mount or bake the `agy` or `opencode` binary into the orchestrator container and set `AGY_BIN_PATH` / `OPENCODE_BIN_PATH` if not on `PATH`.
- Mount credentials either via read-only CLI auth directories or `_FILE` secret variables (e.g. `GEMINI_API_KEY_FILE=/run/secrets/gemini_api_key`).
- Run `GET /api/health/ready` to verify `dependencies.generation.available === true` and `dependencies.generation.auth.configured === true` without making billable LLM calls.

### Strict Redaction Invariant

- Fastify logging unconditionally redacts `req.headers.authorization` and `req.headers.Authorization`.
- Telemetry event records reject keys named `token`, `accessToken`, `password`, `secret`, `clientSecret`.
- Source evidence Markdown, legacy schemas, and interview notes are stripped and replaced with safe surrogates (`sourceRevisionId`, `locator`, `contentHash`, `byteLength`).

---

## 4. Health Checks & Observability Guide

### 4.1 Health Endpoints

#### Liveness Probe (`GET /api/health/live`)

- **Status Code**: `200 OK`
- **Response**: `{"status": "ok", "uptime": 124.5, "timestamp": "2026-09-20T12:00:00.000Z"}`
- **Purpose**: Fastify process event loop health; if this times out, container orchestrators restart the container.

#### Readiness Probe (`GET /api/health/ready`)

- **Status Code**: `200 OK` (healthy / degraded) or `503 Service Unavailable` (unhealthy).
- **Checks Performed**:
  1. **Relational Database**: Executes `SELECT 1` and verifies schema migration level.
  2. **Object Storage**: Verifies blob read/write accessibility.
  3. **Identity Provider (OIDC)**: Lightweight probe against OIDC Discovery / JWKS URI.
  4. **Generation Engine**: Validates provider configuration.
  5. **Backlog Tracker**: Validates external tracker configuration.
- **Example Healthy Response**:
  ```json
  {
    "status": "healthy",
    "timestamp": "2026-09-20T12:00:00.000Z",
    "uptime": 124.5,
    "version": "0.1.0",
    "dependencies": {
      "database": {
        "status": "healthy",
        "dialect": "postgresql",
        "currentMigration": 5,
        "latencyMs": 2
      },
      "objectStore": {
        "status": "healthy",
        "backend": "filesystem",
        "latencyMs": 1
      },
      "identity": {
        "status": "healthy",
        "provider": "oidc",
        "issuer": "http://keycloak:8080/realms/solutions-studio",
        "reachable": true,
        "latencyMs": 4
      },
      "generation": {
        "status": "healthy",
        "provider": "fake",
        "available": true
      },
      "backlog": {
        "status": "healthy",
        "provider": "github-issues",
        "reachable": true
      }
    }
  }
  ```

### 4.2 Metrics & Telemetry Scraping

#### Prometheus Endpoint (`GET /api/metrics`)

Formatted according to standard Prometheus text exposition (`text/plain; version=0.0.4`):

```text
# HELP solutions_studio_http_requests_total Total incoming API requests by status code
# TYPE solutions_studio_http_requests_total counter
solutions_studio_http_requests_total{method="GET",route="/api/health/ready",status_code="200"} 42
solutions_studio_http_requests_total{method="POST",route="/api/baselines",status_code="201"} 3

# HELP solutions_studio_http_request_duration_ms Request duration distribution in milliseconds
# TYPE solutions_studio_http_request_duration_ms histogram
solutions_studio_http_request_duration_ms_bucket{method="POST",route="/api/baselines",le="100"} 2
solutions_studio_http_request_duration_ms_sum{method="POST",route="/api/baselines"} 140
solutions_studio_http_request_duration_ms_count{method="POST",route="/api/baselines"} 3

# HELP solutions_studio_auth_failures_total Authentication failures by reason
# TYPE solutions_studio_auth_failures_total counter
solutions_studio_auth_failures_total{reason="TOKEN_EXPIRED"} 1

# HELP solutions_studio_backlog_exports_total Backlog export outcomes by provider and outcome
# TYPE solutions_studio_backlog_exports_total counter
solutions_studio_backlog_exports_total{outcome="created",provider="github-issues"} 12
```

#### JSON Summary Endpoint (`GET /api/telemetry/summary`)

Returns real-time structured counters, gauges, and histograms for automated test harnesses and operational dashboards.

### 4.3 Correlation Tracing Across 8 Touchpoints

Every request carries or generates an `X-Correlation-ID` header. Structured operational events are logged as JSON objects:

1. `http.request.completed` — API ingress / egress
2. `identity.actor.authenticated` — Authenticated actor context (id, actorType, capabilitiesCount)
3. `command.executed` — Application use case dispatch
4. `generation.call.completed` — LLM generation and repair attempt outcomes
5. `validation.executed` — Mermaid, SQL, OpenAPI, Gherkin validation results
6. `persistence.operation.completed` — Relational and blob storage operations
7. `backlog.export.completed` — Backlog sync outcomes (created, updated, unchanged, failed)
8. `governance.approval.recorded` — Candidate promotion GO / REVOKED decisions

---

## 5. Degraded Provider & Incident Triage Runbook

### 5.1 Identity Provider (OIDC / Keycloak / Entra) Outage

- **Symptom**: `/api/health/ready` returns `HTTP 503` with `dependencies.identity.status: "unhealthy"`. Unauthenticated requests to API routes fail.
- **Fail-Closed Invariant**:
  - In-flight tokens signed with keys not yet cached in `JwksCache` cannot be verified.
  - The request hook immediately terminates the request with `HTTP 401 UNAUTHENTICATED`.
  - **Zero Fallback**: The server **never** falls back to `TestAuthenticator` or anonymous mode in production.
  - **Zero Caller-Supplied Identity**: Route handlers **never** trust user-supplied `createdBy` or `actorId` fields in request bodies.
- **Remediation**:
  1. Inspect Keycloak container logs: `docker compose -f infra/pilot/docker-compose.yml logs keycloak`.
  2. Verify network connectivity from orchestrator to Keycloak: `docker compose -f infra/pilot/docker-compose.yml exec orchestrator wget -qO- http://keycloak:8080/health/ready`.
  3. Restart Keycloak: `docker compose -f infra/pilot/docker-compose.yml restart keycloak`.

### 5.2 LLM Generation Engine Degradation

- **Symptom**: `POST /api/baselines/.../projections` returns a typed generation error (`503 GENERATION_EXECUTABLE_NOT_FOUND`, `502 GENERATION_AUTH_OR_CONFIG_ERROR`, `429 GENERATION_QUOTA_EXCEEDED`, `504 GENERATION_TIMEOUT`, `502 GENERATION_MALFORMED_OUTPUT`, `502 GENERATION_PROVIDER_ERROR`, or `502 ARTIFACT_GENERATION_FAILED`).
- **System State Safety**:
  - Canonical requirements, baselines, and engineering decisions are immutable and cannot be corrupted by generation failures.
  - Error responses and default operational logs redact credentials and omit raw CLI stdout/stderr evidence.
- **Failure Taxonomy & Remediation**:

| Error Code                        | HTTP Status | Cause                                      | Remediation                                                                        |
| :-------------------------------- | :---------- | :----------------------------------------- | :--------------------------------------------------------------------------------- |
| `GENERATION_EXECUTABLE_NOT_FOUND` | `503`       | Missing or non-executable CLI binary       | Install `agy`/`opencode` or set `AGY_BIN_PATH` / `OPENCODE_BIN_PATH`.              |
| `GENERATION_AUTH_OR_CONFIG_ERROR` | `502`       | Invalid credentials, model, or config      | Verify CLI login / `_FILE` API key and `GENERATION_PROVIDER` / `GENERATION_MODEL`. |
| `GENERATION_QUOTA_EXCEEDED`       | `429`       | Provider rate limit or quota exhausted     | Wait for `retryAfterSeconds`, switch model, or check provider billing/quota.       |
| `GENERATION_TIMEOUT`              | `504`       | CLI subprocess exceeded timeout            | Increase `GENERATION_TIMEOUT_MS` (up to `600000`) or retry.                        |
| `GENERATION_MALFORMED_OUTPUT`     | `502`       | Non-JSON/NDJSON or empty provider response | Verify `GENERATION_MODEL` compatibility and run `pnpm smoke:generation`.           |
| `GENERATION_PROVIDER_ERROR`       | `502`       | Unexpected non-zero CLI exit               | Run `pnpm smoke:generation` and check `GET /api/health/ready`.                     |

### 5.3 External Backlog Tracker (GitHub Issues) Rate Limiting & 5xx

- **Symptom**: Backlog export operations fail with `PROVIDER_RATE_LIMIT_ERROR` or retryable failure.
- **Idempotency & Lost Acknowledgement Safety**:
  - On `HTTP 429` / `403 secondary`, the adapter parses `Retry-After` or `x-ratelimit-reset` and executes exponential backoff with jitter.
  - On `HTTP 5xx`, the adapter **never** blindly retries issue creation. It queries the target container by deterministic provenance title and comment before re-attempting, guaranteeing zero duplicate issues.
- **Remediation**:
  1. Check tracker token quota and rate-limit headers.
  2. Retry sync: exports are strictly idempotent and can be safely re-run at any time.

### 5.4 Database Connectivity Failure

- **Symptom**: `/api/health/ready` returns `HTTP 503`. Mutations fail fast.
- **Remediation**:
  1. Check PostgreSQL container logs: `docker compose -f infra/pilot/docker-compose.yml logs postgres`.
  2. Restart PostgreSQL: `docker compose -f infra/pilot/docker-compose.yml restart postgres`.
  3. Orchestrator automatically reconnects when the database becomes healthy.

---

## 6. Disaster Recovery: Backup, Tamper Detection & Restore

### 6.1 Database & Blob Backup

Run the backup script to create a cryptographically attested backup snapshot:

```bash
pnpm --filter @solutions-studio/orchestrator exec tsx scripts/run-db-backup.ts /path/to/backups/snapshot-01
```

The backup creates:

- JSON table dumps for Class A, B, C, and E tables.
- Associated blob files from `IObjectStore`.
- `manifest.json` containing table row counts, SHA-256 hashes of every table file and blob, and a root checksum attestation.

### 6.2 Tamper Verification & Restore Drill

To restore from a backup:

```bash
pnpm --filter @solutions-studio/orchestrator exec tsx scripts/run-db-restore.ts /path/to/backups/snapshot-01
```

**Tamper-Evident Safety Invariant**:

- The restore tool re-calculates SHA-256 hashes for all table dumps and blob files and compares them against `manifest.json`.
- If any file has been modified, corrupted, or truncated, the restore **aborts immediately** with `BackupChecksumMismatchError` before modifying the target database.
- Target tables are truncated and restored in strict foreign-key dependency order.

---

## 7. Rollback Procedures

### 7.1 Application Rollback

Solutions Studio services are designed for zero-downtime rolling updates and deterministic rollbacks using explicit immutable image tags:

1. **Automated Rollback Script**:
   Execute `scripts/pilot-rollback.sh` providing the target image tag (or git commit SHA):

   ```bash
   ./scripts/pilot-rollback.sh v1.0.0
   ```

   Or via environment variables:

   ```bash
   IMAGE_TAG=v1.0.0 ./scripts/pilot-rollback.sh
   ```

2. **Manual Compose Redeployment**:
   Override the image tags and redeploy without stopping external dependencies:

   ```bash
   IMAGE_TAG=v1.0.0 docker compose -f infra/pilot/docker-compose.yml up -d --no-deps orchestrator web
   ```

3. **Rollback Verification**:
   The rollback script automatically probes:
   - Live probe: `curl -f http://localhost:4000/api/health/live` (status: `ok`)
   - Ready probe: `curl -f http://localhost:4000/api/health/ready` (status: `ok` or `degraded`)
   - Telemetry endpoint: `curl -f http://localhost:4000/api/metrics`

### 7.2 Database Schema Compatibility & Downgrade Safety

- All PostgreSQL migrations in `src/infrastructure/persistence/postgres/migrations/` follow additive expansion patterns.
- Destructive table or column drops are prohibited during standard upgrades.
- Rollback of application containers does not require rolling back database schema unless a migration introduced incompatible constraints.
- Pre-rollback schema compatibility check: `scripts/pilot-rollback.sh` verifies PostgreSQL connectivity and schema state before cycling application containers to prevent split-brain states.

---

## 8. Operational Retention Pruning (#93)

To comply with enterprise retention policies without endangering immutable Class A baselines:

- **Horizon 1 (14 days)**: Large raw fixture blobs and intermediate evaluation result payloads are pruned.
- **Horizon 2 (90 days)**: Evaluation run summary rows are pruned, unconditionally preserving the last 10 runs.
- **Tier 1 Class A Inviolability**: Baselines, source revisions, requirement revisions, and reconciliation records are Tier 1 immutable data and are **never** pruned (`verifyRetentionSafety()`).

### Maintenance Execution

1. **Automated Docker Compose Scheduler (`maintenance-scheduler`)**:
   `infra/pilot/docker-compose.yml` includes a dedicated `maintenance-scheduler` service driven by `infra/pilot/crontab`:

   ```cron
   # Daily maintenance: Class B transient artifact pruning at 03:00 UTC
   0 3 * * * node /app/apps/orchestrator/dist/scripts/run-retention-cleanup.js >> /var/log/retention.log 2>&1
   ```

   This service mounts `/etc/crontabs/root` and executes daily at 03:00 UTC without operator intervention.

2. **Administrative API Endpoint**:

   ```bash
   curl -X POST http://localhost:4000/api/admin/maintenance/retention \
     -H "Authorization: Bearer <ADMIN_TOKEN>" \
     -H "Content-Type: application/json" \
     -d '{"dryRun": false, "maxRawFixtureAgeDays": 14, "maxSummaryAgeDays": 90, "keepLast": 10}'
   ```

3. **Host-Level Scheduled CLI Cron**:
   Alternatively, add to `/etc/cron.d/solutions-studio-retention`:
   ```cron
   0 3 * * * solutions_user cd /opt/solutions-studio && pnpm --filter @solutions-studio/orchestrator exec tsx scripts/run-retention-cleanup.ts >> /var/log/solutions-studio-retention.log 2>&1
   ```

---

## 9. Enterprise Identity Transition: Keycloak to Microsoft Entra ID

Solutions Studio enforces provider neutrality: **Zero application or domain code changes are required to transition from the reference Keycloak IdP to Microsoft Entra ID.**

### Configuration Delta

| Configuration Parameter      | Reference Pilot (Keycloak)                                                 | Enterprise Production (Microsoft Entra ID)                          |
| :--------------------------- | :------------------------------------------------------------------------- | :------------------------------------------------------------------ |
| `AUTH_PROVIDER`              | `oidc`                                                                     | `oidc`                                                              |
| `OIDC_ISSUER`                | `http://<host>:8080/realms/solutions-studio`                               | `https://login.microsoftonline.com/<TENANT_ID>/v2.0`                |
| `OIDC_AUDIENCE`              | `solutions-studio-api`                                                     | `api://solutions-studio` (Application ID URI)                       |
| `OIDC_JWKS_URI`              | `http://<host>:8080/realms/solutions-studio/protocol/openid-connect/certs` | `https://login.microsoftonline.com/<TENANT_ID>/discovery/v2.0/keys` |
| `NEXT_PUBLIC_OIDC_ISSUER`    | `http://<host>:8080/realms/solutions-studio`                               | `https://login.microsoftonline.com/<TENANT_ID>/v2.0`                |
| `NEXT_PUBLIC_OIDC_CLIENT_ID` | `solutions-studio-web`                                                     | `<WEB_APP_CLIENT_ID>`                                               |

### Claim & Role Mapping

The built-in `ConfigurableClaimMapper` automatically translates Microsoft Entra ID token claims:

- **User Identifier**: Extracted from `preferred_username`, `upn`, `oid`, or `sub`.
- **App Roles**: Entra ID delivers assigned App Roles in the `roles` token claim. `ConfigurableClaimMapper` maps:
  - `SolutionsStudio.Reviewer` ➔ `requirements:reconcile`, `candidate:approve`
  - `SolutionsStudio.Architect` ➔ `engineering-decision:author`, `engineering-decision:approve`, `baseline:create`, `policy-constraint:author`
  - `SolutionsStudio.Admin` ➔ `operator:admin`
  - `SolutionsStudio.Exporter` ➔ `backlog:export`
  - `SolutionsStudio.Viewer` ➔ (Read-only)

---

## 10. CI/CD Pre-Deploy Validation & Exit Gate Checklist

### 10.1 Deterministic CI & Local Regression Gates

Phase 1–4 and founder MVP deterministic gates use fake/fixture providers, without live provider credentials or real external tracker mutations. The following repository checks must pass before candidate verification or deployment:

1. `pnpm lint` — ESLint rules across workspaces.
2. `pnpm format` — Prettier formatting validation.
3. `pnpm boundaries` — Architectural boundary check across domain, contracts, application, and infrastructure layers.
4. `pnpm -r --if-present build` — Workspace build (generates `.next/types/**/*.ts` required for typechecking).
5. `pnpm typecheck` — Strict TypeScript compiler verification.
6. `pnpm -r --if-present test` — Unit test suites across all packages and apps.
7. `pnpm --filter @solutions-studio/orchestrator test:integration` — deterministic orchestrator integration suites, including the cumulative founder MVP integration test; consult the package script for the current explicit file list.
8. `pnpm --filter @solutions-studio/orchestrator test:integration:phase4` — Deterministic Phase 4 integration test suite.
9. `pnpm --filter @solutions-studio/orchestrator exit-gate:phase1` — Requirements kernel & evaluation harness.
10. `pnpm --filter @solutions-studio/orchestrator exit-gate:phase2` — Projections, sandboxes & cross-validation.
11. `pnpm --filter @solutions-studio/orchestrator exit-gate:phase3` — Story readiness, dependency graph & handoff bundles.
12. `pnpm --filter @solutions-studio/orchestrator exit-gate:phase4` — Production persistence, identity, authorization, governance, backup/restore & observability.
13. `pnpm --filter @solutions-studio/web test:browser` — Playwright Chromium browser suite, including founder workflow and legacy regression.

CI runs the checks above. Before a human pilot, additionally run the standalone founder MVP CLI for the selected clean candidate and retain its JSON/Markdown evidence (see [pilot runbook](founder-mvp-pilot-runbook.md)). CI does not currently execute that CLI as a separate step.

### 10.2 Candidate-Specific Real-Provider & Live Deployment Verification Procedure

After deterministic CI passes for a locked release candidate, the human operator must bind verification to the exact candidate SHA and execute real-provider and deployment checks:

```bash
export CANDIDATE_SHA="$(git rev-parse HEAD)"
echo "Verifying candidate SHA: ${CANDIDATE_SHA}"
```

1. **Real generation provider smoke** (requires local/configured `agy` or `opencode` provider CLI):
   ```bash
   pnpm smoke:generation --provider <agy|opencode> --model <model> --json
   # Optional: verify against a running orchestrator instance:
   # pnpm smoke:generation --provider <agy|opencode> --model <model> --server-url http://127.0.0.1:4000 --json
   ```
2. **Optional real-provider Phase 4 exit gate**:
   ```bash
   pnpm --filter @solutions-studio/orchestrator exit-gate:phase4 -- --provider <agy|opencode> --model <model> --candidate-sha "$CANDIDATE_SHA" --runs <N>
   ```
3. **Self-hosted deployment smoke with restart persistence** (logs `Candidate SHA` at startup):
   ```bash
   ./scripts/pilot-smoke.sh --env-file infra/pilot/.env --verify-restart
   # Or for explicit local demo evaluation:
   # ./scripts/pilot-smoke.sh --demo --verify-restart
   ```
4. **Manual authenticated browser/API & GitHub readiness check**:
   - Sign in through the configured OIDC provider (Keycloak/Entra ID) and verify authenticated project/analysis/export workflows in the browser.
   - Confirm `GET /api/health/ready` reports `database`, `objectStore`, `identity`, `generation`, and non-mutating `backlog` (GitHub) readiness without performing external tracker writes.

### 10.3 Historical Founder MVP E1 Candidate Readiness Evidence & Limitations

- **Verified Implementation Baseline SHA (pre-#119 commit):** `ce14ea1b5b141ccdfcfc301d168cbdea984d1e7e` (release operator must lock and record the final release-candidate `HEAD` SHA via `git rev-parse HEAD` when executing operator verification).
- **Automated Gate Provider:** `fake` / deterministic fixtures (zero network calls, zero secrets).
- **Commands & Scope:**
  - CI and full validation runner execute the complete deterministic gate checklist in Section 10.1 (`lint`, `format`, `boundaries`, `build`, `typecheck`, `test`, `test:integration`, `test:integration:phase4`, `exit-gate:phase1`–`4`, `test:browser`).
  - `bash -n scripts/pilot-smoke.sh` validates smoke script syntax.
- **Explicit Limitations:**
  - No live LLM provider execution (`agy` / `opencode`) was performed by automated implementation.
  - No live PostgreSQL/Keycloak/Docker deployment smoke (`./scripts/pilot-smoke.sh`) was performed by automated implementation.
  - No live GitHub API call or external repository mutation was performed by automated implementation.
- **Historical Provenance Note:**
  - Historical Phase 4 `GO` recorded in [`docs/phase-4-candidate-validation-report.md`](phase-4-candidate-validation-report.md) and reconciled in [`docs/phase-4-audit-closeout.json`](phase-4-audit-closeout.json) applies strictly to historical candidate SHA `1d3cd8cffb42f97841f64a66443e6920ca4aeb18` (signed `2026-09-21` by `opsclawd`). It does **not** authorize Founder MVP E1 (`#116`–`#119`).
  - Enterprise pilot `#99` remains `OPEN_DEFERRED` per [`docs/decision-register.md`](decision-register.md) (D-16).

### 10.4 Human-Only Operator Sign-Off (Selected Founder MVP Candidate)

> **Authority Boundary:** No automated agent may mark approval or fabricate operator sign-off. The fields below remain unclaimed until executed and signed by the human operator against a locked candidate SHA.

- [ ] **Cumulative founder MVP CLI report retained (`FIXTURE_ONLY`):** `<actual report location>`
- [ ] **Candidate SHA Locked & Verified:** `<git-rev-parse-HEAD>`
- [ ] **Real-Provider Smoke Executed (`pnpm smoke:generation`):** `<provider / model / actual outcome>`
- [ ] **Deployment Smoke Executed (`./scripts/pilot-smoke.sh --verify-restart`):** `<actual outcome>`
- [ ] **Authenticated Browser & GitHub Readiness Verified:** `<actual outcome>`
- [ ] **Operator Disposition (Human-Only):** `[ ] APPROVED` / `[ ] REJECTED` — Operator: `<name>`, Date: `<YYYY-MM-DD>`

---

## 11. Read-Only GitHub Repository Registration Workflow (Founder MVP 2.5)

Operators can associate one or more allowlisted GitHub repositories with a product in strictly read-only mode without granting planning paths write access.

### 11.1 Credential Isolation & Allowlist Configuration

1. **Read-Only Credential**: Configure `GITHUB_READ_TOKEN` (recommended via `GITHUB_READ_TOKEN_FILE=/run/secrets/github_read_token`) with a least-privilege read-only token, or leave unset to allow public-only GitHub repository reads. The read-only repository adapter never reads `GITHUB_EXPORT_TOKEN` or `GITHUB_TOKEN`.
2. **Explicit Allowlist (Fail-Closed)**: Set `GITHUB_ALLOWED_REPOS` to a comma-separated list of approved `owner/repo` or `owner/*` patterns (e.g. `GITHUB_ALLOWED_REPOS=acme/*,partner/docs`). When unset or empty, all repository registration and verification requests fail closed with HTTP `403` (`REPOSITORY_NOT_ALLOWLISTED`).
3. **Safe Endpoint**: `GITHUB_API_BASE_URL` defaults to `https://api.github.com`. Remote endpoints must use HTTPS; plain HTTP is restricted to strict loopback addresses (`localhost`, `127.0.0.1`, `::1`) for local testing. Redirects (`3xx`) are rejected.

### 11.2 Local Operator Workflow

1. **Register a Repository**: In the **Products** workspace (or via `POST /api/products/:productId/repositories`), enter `owner/repo` and optional default branch. The orchestrator verifies connectivity, resolves the remote `externalRepositoryId` and exact 40-char commit SHA, and persists the association with `accessMode: "read-only"` and `refreshStatus: "VERIFIED"`.
2. **Re-verify & Refresh**: Click **Verify** (or `POST /api/products/:productId/repositories/:repositoryId/verify`) to refresh the default branch commit SHA and confirm the remote `externalRepositoryId` has not changed.
3. **Select Initiative Implementation Target**: On an active initiative in the same product, choose a single active registered repository from the **Target Repository** selector (or `PUT /api/products/:productId/initiatives/:initiativeId/repository` with `{ "repositoryId": "<id>" }` or `{ "repositoryId": null }` to clear). Cross-product or archived repository selections are rejected server-side.
4. **Remove Association**: Click **Remove** (or `DELETE /api/products/:productId/repositories/:repositoryId`) to soft-archive the repository association while preserving audit provenance.
