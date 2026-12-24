-- 036_epic_export_runs_and_mapping_lineage.sql
-- Adds epic export lineage/markers on backlog_export_mappings & backlog_export_history,
-- drops story_id FK constraints so finalIntegrationStory mappings persist cleanly,
-- and creates epic_export_runs audit table (#149).

ALTER TABLE backlog_export_mappings
    DROP CONSTRAINT IF EXISTS backlog_export_mappings_story_id_fkey;

ALTER TABLE backlog_export_history
    DROP CONSTRAINT IF EXISTS backlog_export_history_story_id_fkey;

ALTER TABLE backlog_export_mappings
    ADD COLUMN IF NOT EXISTS target_repository_id VARCHAR(255),
    ADD COLUMN IF NOT EXISTS epic_export_lineage JSONB,
    ADD COLUMN IF NOT EXISTS export_marker VARCHAR(512);

CREATE INDEX IF NOT EXISTS idx_backlog_export_mappings_marker
    ON backlog_export_mappings(provider, external_container, export_marker);

ALTER TABLE backlog_export_history
    ADD COLUMN IF NOT EXISTS target_repository_id VARCHAR(255),
    ADD COLUMN IF NOT EXISTS epic_export_lineage JSONB,
    ADD COLUMN IF NOT EXISTS export_marker VARCHAR(512);

CREATE TABLE IF NOT EXISTS epic_export_runs (
    id VARCHAR(255) PRIMARY KEY,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    candidate_id VARCHAR(255) NOT NULL REFERENCES epic_compilation_candidates(id) ON DELETE CASCADE,
    candidate_version INTEGER NOT NULL CHECK (candidate_version >= 1),
    candidate_digest VARCHAR(64) NOT NULL,
    handoff_package_digest VARCHAR(64) NOT NULL,
    disclosure_preview_digest VARCHAR(64) NOT NULL,
    conflict_preview_digest VARCHAR(64),
    operation_mode VARCHAR(32) NOT NULL CHECK (
        operation_mode IN ('initial-or-resume', 'authorized-update')
    ),
    status VARCHAR(32) NOT NULL CHECK (
        status IN ('blocked', 'completed', 'partial', 'failed')
    ),
    target_repository_id VARCHAR(255),
    target_container VARCHAR(255) NOT NULL,
    target_commit_sha VARCHAR(64),
    seed_evidence_id VARCHAR(255),
    seed_evidence_digest VARCHAR(64),
    authorized_by VARCHAR(255) NOT NULL,
    authorized_at TIMESTAMPTZ NOT NULL,
    all_required_mappings_verified BOOLEAN NOT NULL,
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_epic_export_runs_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT' AND initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE'
    )
);

CREATE INDEX IF NOT EXISTS idx_epic_export_runs_candidate
    ON epic_export_runs(product_id, candidate_id, authorized_at DESC);
