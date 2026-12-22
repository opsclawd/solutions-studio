-- Migration 018: Baseline successor lineage, founder evidence tuple invariant, and iterative reconciliation runs

ALTER TABLE baselines
    ADD COLUMN IF NOT EXISTS supersedes_baseline_id VARCHAR(255) NULL,
    ADD COLUMN IF NOT EXISTS supersession_rationale TEXT NULL,
    ADD COLUMN IF NOT EXISTS context_manifest_id VARCHAR(255) NULL,
    ADD COLUMN IF NOT EXISTS context_manifest_hash VARCHAR(64) NULL,
    ADD COLUMN IF NOT EXISTS pinned_design_revisions JSONB NULL,
    ADD COLUMN IF NOT EXISTS session_id VARCHAR(255) NULL;

ALTER TABLE baselines
    DROP CONSTRAINT IF EXISTS chk_baselines_no_self_supersession,
    DROP CONSTRAINT IF EXISTS chk_baselines_supersession_pair,
    DROP CONSTRAINT IF EXISTS chk_baselines_manifest_pair,
    DROP CONSTRAINT IF EXISTS chk_baselines_manifest_hash;

ALTER TABLE baselines
    ADD CONSTRAINT chk_baselines_no_self_supersession CHECK (
        supersedes_baseline_id IS NULL OR supersedes_baseline_id <> id
    ),
    ADD CONSTRAINT chk_baselines_supersession_pair CHECK (
        (supersedes_baseline_id IS NULL) = (supersession_rationale IS NULL)
        AND (supersession_rationale IS NULL OR length(btrim(supersession_rationale)) > 0)
    ),
    ADD CONSTRAINT chk_baselines_manifest_pair CHECK (
        (context_manifest_id IS NULL) = (context_manifest_hash IS NULL)
    ),
    ADD CONSTRAINT chk_baselines_manifest_hash CHECK (
        context_manifest_hash IS NULL OR context_manifest_hash ~ '^[0-9a-f]{64}$'
    );

CREATE INDEX IF NOT EXISTS idx_baselines_supersedes
    ON baselines (supersedes_baseline_id)
    WHERE supersedes_baseline_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_baselines_session
    ON baselines (session_id)
    WHERE session_id IS NOT NULL;

ALTER TABLE founder_decision_records
    DROP CONSTRAINT IF EXISTS chk_founder_decision_evidence_tuple;

ALTER TABLE founder_decision_records
    ADD CONSTRAINT chk_founder_decision_evidence_tuple CHECK (
        (
            founder_evidence_source_id IS NULL
            AND founder_evidence_source_revision_id IS NULL
            AND founder_evidence_ref IS NULL
        )
        OR (
            founder_evidence_source_id IS NOT NULL
            AND founder_evidence_source_revision_id IS NOT NULL
            AND founder_evidence_ref IS NOT NULL
        )
    );

CREATE TABLE IF NOT EXISTS discovery_reconciliation_runs (
    id VARCHAR(255) PRIMARY KEY,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    session_id VARCHAR(255) NOT NULL,
    idempotency_key VARCHAR(255) NULL,
    input_digest VARCHAR(64) NOT NULL,
    context_manifest_id VARCHAR(255) NULL,
    context_manifest_hash VARCHAR(64) NULL,
    decision_ids JSONB NOT NULL,
    changed_requirements JSONB NOT NULL,
    stale_artifacts JSONB NOT NULL,
    status VARCHAR(32) NOT NULL,
    job_id VARCHAR(255) NULL,
    actor_id VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    completed_at TIMESTAMPTZ NULL,
    CONSTRAINT chk_reconciliation_run_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT' AND initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE'
    ),
    CONSTRAINT chk_reconciliation_run_input_digest CHECK (
        input_digest ~ '^[0-9a-f]{64}$'
    ),
    CONSTRAINT chk_reconciliation_run_manifest_pair CHECK (
        (context_manifest_id IS NULL) = (context_manifest_hash IS NULL)
    ),
    CONSTRAINT chk_reconciliation_run_manifest_hash CHECK (
        context_manifest_hash IS NULL OR context_manifest_hash ~ '^[0-9a-f]{64}$'
    ),
    CONSTRAINT chk_reconciliation_run_status CHECK (
        status IN ('running', 'completed', 'failed')
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_reconciliation_runs_idempotency
    ON discovery_reconciliation_runs (product_id, initiative_id, session_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_reconciliation_runs_session_created
    ON discovery_reconciliation_runs (product_id, initiative_id, session_id, created_at DESC);
