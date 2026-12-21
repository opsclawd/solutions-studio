-- Migration 013: Discovery Sessions and Background Job Lifecycle

CREATE TABLE IF NOT EXISTS discovery_sessions (
    id VARCHAR(255) PRIMARY KEY,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) REFERENCES initiatives(id),
    scope_kind VARCHAR(32) NOT NULL CHECK (scope_kind IN ('product', 'initiative')),
    title VARCHAR(255) NOT NULL,
    feature_intent_digest VARCHAR(64) NOT NULL,
    context_manifest_id VARCHAR(255),
    context_manifest_hash VARCHAR(64),
    status VARCHAR(32) NOT NULL CHECK (
        status IN ('active', 'waiting-for-decision', 'completed', 'failed', 'cancelled', 'archived')
    ),
    latest_job_id VARCHAR(255),
    created_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_discovery_sessions_non_legacy CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT'),
    CONSTRAINT chk_discovery_sessions_initiative_scope CHECK (
        (scope_kind = 'product' AND initiative_id IS NULL) OR
        (scope_kind = 'initiative' AND initiative_id IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_discovery_sessions_product_created
    ON discovery_sessions(product_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_discovery_sessions_product_initiative_created
    ON discovery_sessions(product_id, initiative_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_discovery_sessions_product_status
    ON discovery_sessions(product_id, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS background_jobs (
    id VARCHAR(255) PRIMARY KEY,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) REFERENCES initiatives(id),
    scope_kind VARCHAR(32) NOT NULL CHECK (scope_kind IN ('product', 'initiative')),
    session_id VARCHAR(255) REFERENCES discovery_sessions(id),
    kind VARCHAR(64) NOT NULL CHECK (
        kind IN ('discovery', 'requirements-compile', 'roadmap-planning', 'epic-compilation')
    ),
    status VARCHAR(32) NOT NULL CHECK (
        status IN ('queued', 'running', 'waiting-for-decision', 'succeeded', 'failed', 'cancelled')
    ),
    idempotency_key VARCHAR(128),
    idempotency_scope_key VARCHAR(512),
    input_digest VARCHAR(64) NOT NULL,
    attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    max_attempts INTEGER NOT NULL DEFAULT 3 CHECK (max_attempts >= 1 AND max_attempts <= 10),
    current_attempt_id VARCHAR(255),
    claimed_by_worker_id VARCHAR(255),
    lease_expires_at TIMESTAMPTZ,
    next_eligible_at TIMESTAMPTZ,
    cancel_requested_at TIMESTAMPTZ,
    created_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_background_jobs_non_legacy CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT'),
    CONSTRAINT chk_background_jobs_initiative_scope CHECK (
        (scope_kind = 'product' AND initiative_id IS NULL) OR
        (scope_kind = 'initiative' AND initiative_id IS NOT NULL)
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_background_jobs_idempotency_scope_key
    ON background_jobs(idempotency_scope_key)
    WHERE idempotency_scope_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_background_jobs_claim_eligible
    ON background_jobs(status, next_eligible_at, created_at)
    WHERE status = 'queued' AND cancel_requested_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_background_jobs_running_lease
    ON background_jobs(status, lease_expires_at)
    WHERE status = 'running';

CREATE INDEX IF NOT EXISTS idx_background_jobs_product_created
    ON background_jobs(product_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_background_jobs_session_created
    ON background_jobs(session_id, created_at DESC)
    WHERE session_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS background_job_attempts (
    attempt_id VARCHAR(255) PRIMARY KEY,
    job_id VARCHAR(255) NOT NULL REFERENCES background_jobs(id) ON DELETE CASCADE,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    attempt_number INTEGER NOT NULL CHECK (attempt_number >= 1),
    worker_id VARCHAR(255) NOT NULL,
    started_at TIMESTAMPTZ NOT NULL,
    ended_at TIMESTAMPTZ,
    outcome VARCHAR(32) NOT NULL CHECK (
        outcome IN ('active', 'succeeded', 'waiting-for-decision', 'failed', 'cancelled', 'recovered')
    ),
    payload_json JSONB NOT NULL,
    CONSTRAINT uq_background_job_attempts_job_num UNIQUE (job_id, attempt_number)
);

CREATE INDEX IF NOT EXISTS idx_background_job_attempts_job
    ON background_job_attempts(job_id, attempt_number ASC);
