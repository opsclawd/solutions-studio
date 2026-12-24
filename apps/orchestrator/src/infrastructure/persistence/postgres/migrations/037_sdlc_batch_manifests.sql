-- 037_sdlc_batch_manifests.sql
-- Persists immutable versioned SDLC release batch manifests (#150).

CREATE TABLE IF NOT EXISTS epic_sdlc_batch_manifests (
    id VARCHAR(255) PRIMARY KEY,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    candidate_id VARCHAR(255) NOT NULL REFERENCES epic_compilation_candidates(id) ON DELETE CASCADE,
    candidate_version INTEGER NOT NULL CHECK (candidate_version >= 1),
    manifest_version INTEGER NOT NULL CHECK (manifest_version >= 1),
    manifest_digest VARCHAR(64) NOT NULL,
    handoff_package_id VARCHAR(255),
    handoff_package_version INTEGER,
    latest_export_run_id VARCHAR(255),
    excluded_tracking_issue_number INTEGER,
    excluded_human_gate_or_tracker_issue_numbers JSONB,
    candidate_digest VARCHAR(64) NOT NULL,
    handoff_package_digest VARCHAR(64) NOT NULL,
    schema_version VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    created_by VARCHAR(255) NOT NULL,
    payload_json JSONB NOT NULL,
    UNIQUE (candidate_id, manifest_digest),
    UNIQUE (candidate_id, manifest_version),
    CONSTRAINT chk_epic_sdlc_batch_manifests_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT' AND initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE'
    )
);

CREATE INDEX IF NOT EXISTS idx_epic_sdlc_batch_manifests_candidate
    ON epic_sdlc_batch_manifests(product_id, candidate_id, manifest_version DESC);
