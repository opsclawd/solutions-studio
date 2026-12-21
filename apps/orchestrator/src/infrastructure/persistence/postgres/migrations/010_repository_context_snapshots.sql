-- Migration 010: Repository Context Snapshots & Staleness Observation Fields

ALTER TABLE registered_repositories
    ADD COLUMN IF NOT EXISTS last_observed_commit_sha VARCHAR(40),
    ADD COLUMN IF NOT EXISTS last_observed_issues_snapshot_hash VARCHAR(64),
    ADD COLUMN IF NOT EXISTS last_observed_pull_requests_snapshot_hash VARCHAR(64),
    ADD COLUMN IF NOT EXISTS last_staleness_checked_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS repository_context_snapshots (
    id VARCHAR(255) PRIMARY KEY,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    repository_id VARCHAR(255) NOT NULL REFERENCES registered_repositories(id),
    provider VARCHAR(32) NOT NULL CHECK (provider IN ('github', 'gitlab', 'bitbucket', 'local', 'other')),
    repository_slug VARCHAR(255) NOT NULL,
    branch VARCHAR(255) NOT NULL,
    commit_sha VARCHAR(40) NOT NULL,
    sequence_number INTEGER NOT NULL CHECK (sequence_number >= 1),
    previous_snapshot_id VARCHAR(255) REFERENCES repository_context_snapshots(id),
    captured_at TIMESTAMPTZ NOT NULL,
    captured_by VARCHAR(255) NOT NULL,
    manifest_digest VARCHAR(64) NOT NULL,
    completeness VARCHAR(16) NOT NULL CHECK (completeness IN ('complete', 'partial')),
    design_evidence_status VARCHAR(32) NOT NULL CHECK (design_evidence_status IN ('present', 'partial', 'missing', 'contradictory')),
    analysis_mode VARCHAR(32) NOT NULL CHECK (analysis_mode IN ('generation', 'deterministic_fallback', 'structural_only')),
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_repo_snapshots_non_legacy CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT'),
    CONSTRAINT uq_repo_snapshots_repo_seq UNIQUE (repository_id, sequence_number)
);

CREATE INDEX IF NOT EXISTS idx_repo_snapshots_product_repo_seq
    ON repository_context_snapshots(product_id, repository_id, sequence_number DESC);

CREATE INDEX IF NOT EXISTS idx_repo_snapshots_commit_sha
    ON repository_context_snapshots(repository_id, commit_sha);
