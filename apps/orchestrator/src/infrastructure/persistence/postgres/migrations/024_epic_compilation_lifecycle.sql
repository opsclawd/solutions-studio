-- 024_epic_compilation_lifecycle.sql
-- Extends background_jobs / background_job_attempts waiting states and adds
-- epic_compilation_candidates and epic_compilation_stage_outputs.

ALTER TABLE background_jobs
    DROP CONSTRAINT IF EXISTS background_jobs_status_check;

ALTER TABLE background_jobs
    ADD CONSTRAINT background_jobs_status_check CHECK (
        status IN (
            'queued',
            'running',
            'waiting-for-decision',
            'waiting-for-design',
            'waiting-for-bootstrap-evidence',
            'succeeded',
            'failed',
            'cancelled'
        )
    );

ALTER TABLE background_job_attempts
    DROP CONSTRAINT IF EXISTS background_job_attempts_outcome_check;

ALTER TABLE background_job_attempts
    ADD CONSTRAINT background_job_attempts_outcome_check CHECK (
        outcome IN (
            'active',
            'succeeded',
            'waiting-for-decision',
            'waiting-for-design',
            'waiting-for-bootstrap-evidence',
            'failed',
            'cancelled',
            'recovered'
        )
    );

CREATE TABLE IF NOT EXISTS epic_compilation_candidates (
    id VARCHAR(255) PRIMARY KEY,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    candidate_version INTEGER NOT NULL CHECK (candidate_version >= 1),
    supersedes_candidate_id VARCHAR(255) REFERENCES epic_compilation_candidates(id),
    job_id VARCHAR(255) NOT NULL UNIQUE REFERENCES background_jobs(id),
    origin_kind VARCHAR(32) NOT NULL CHECK (origin_kind IN ('roadmap-epic', 'direct-epic')),
    selection_id VARCHAR(255) REFERENCES initiative_roadmap_selections(id),
    target_mode VARCHAR(32) NOT NULL CHECK (
        target_mode IN ('registered-execution', 'greenfield-planning-only')
    ),
    target_status VARCHAR(48) NOT NULL CHECK (
        target_status IN (
            'pinned-verified',
            'blocked-stale',
            'blocked-unknown',
            'prospective-unseeded',
            'registered-unseeded',
            'seeded-pending-revalidation'
        )
    ),
    lifecycle_status VARCHAR(48) NOT NULL CHECK (
        lifecycle_status IN (
            'queued',
            'running',
            'waiting-for-decision',
            'waiting-for-design',
            'waiting-for-bootstrap-evidence',
            'compiled-planning-only',
            'compiled-blocked',
            'compiled-ready',
            'failed',
            'cancelled',
            'superseded'
        )
    ),
    approval_status VARCHAR(24) NOT NULL CHECK (
        approval_status IN ('unapproved', 'approved', 'stale')
    ),
    input_digest VARCHAR(64) NOT NULL,
    candidate_digest VARCHAR(64),
    active_attempt_id VARCHAR(255),
    created_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_epic_compilation_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT' AND initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE'
    ),
    CONSTRAINT uq_epic_compilation_initiative_version UNIQUE (
        product_id,
        initiative_id,
        candidate_version
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_epic_compilation_active_initiative
    ON epic_compilation_candidates(product_id, initiative_id)
    WHERE lifecycle_status IN (
        'queued',
        'running',
        'waiting-for-decision',
        'waiting-for-design',
        'waiting-for-bootstrap-evidence'
    );

CREATE INDEX IF NOT EXISTS idx_epic_compilation_candidates_initiative_created
    ON epic_compilation_candidates(product_id, initiative_id, candidate_version DESC);

CREATE TABLE IF NOT EXISTS epic_compilation_stage_outputs (
    id VARCHAR(255) PRIMARY KEY,
    candidate_id VARCHAR(255) NOT NULL REFERENCES epic_compilation_candidates(id) ON DELETE CASCADE,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    stage_key VARCHAR(64) NOT NULL,
    stage_order INTEGER NOT NULL CHECK (stage_order >= 0),
    stage_input_digest VARCHAR(64) NOT NULL,
    output_digest VARCHAR(64) NOT NULL,
    status VARCHAR(48) NOT NULL,
    attempt_id VARCHAR(255) NOT NULL,
    committed_at TIMESTAMPTZ NOT NULL,
    payload_json JSONB NOT NULL,
    CONSTRAINT uq_epic_compilation_stage_output_digest UNIQUE (
        candidate_id,
        stage_key,
        stage_input_digest
    )
);

CREATE INDEX IF NOT EXISTS idx_epic_compilation_stage_outputs_candidate
    ON epic_compilation_stage_outputs(candidate_id, stage_order ASC);
