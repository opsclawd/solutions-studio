-- Migration 015: Add cross-source gap analysis metadata and supersession columns to candidate_findings

ALTER TABLE candidate_findings
    ADD COLUMN IF NOT EXISTS severity VARCHAR(32) NULL,
    ADD COLUMN IF NOT EXISTS impact TEXT NULL,
    ADD COLUMN IF NOT EXISTS missing_evidence JSONB NULL,
    ADD COLUMN IF NOT EXISTS stable_key VARCHAR(64) NULL,
    ADD COLUMN IF NOT EXISTS input_digest VARCHAR(64) NULL,
    ADD COLUMN IF NOT EXISTS priority_rank INT NULL,
    ADD COLUMN IF NOT EXISTS analysis_source VARCHAR(32) NULL,
    ADD COLUMN IF NOT EXISTS supersedes_finding_id VARCHAR(255) NULL,
    ADD COLUMN IF NOT EXISTS superseded_by_finding_id VARCHAR(255) NULL;

ALTER TABLE candidate_findings
    DROP CONSTRAINT IF EXISTS chk_candidate_findings_severity,
    DROP CONSTRAINT IF EXISTS chk_candidate_findings_analysis_source,
    DROP CONSTRAINT IF EXISTS chk_candidate_findings_stable_key,
    DROP CONSTRAINT IF EXISTS chk_candidate_findings_input_digest,
    DROP CONSTRAINT IF EXISTS chk_candidate_findings_priority_rank,
    DROP CONSTRAINT IF EXISTS chk_candidate_findings_no_self_supersedes,
    DROP CONSTRAINT IF EXISTS chk_candidate_findings_no_self_superseded_by,
    DROP CONSTRAINT IF EXISTS chk_candidate_findings_superseded_link;

ALTER TABLE candidate_findings
    ADD CONSTRAINT chk_candidate_findings_severity CHECK (
        severity IS NULL OR severity IN ('blocker', 'advisory')
    ),
    ADD CONSTRAINT chk_candidate_findings_analysis_source CHECK (
        analysis_source IS NULL OR analysis_source IN (
            'deterministic',
            'independent-model',
            'compilation-model',
            'human'
        )
    ),
    ADD CONSTRAINT chk_candidate_findings_stable_key CHECK (
        stable_key IS NULL OR stable_key ~ '^[0-9a-f]{64}$'
    ),
    ADD CONSTRAINT chk_candidate_findings_input_digest CHECK (
        input_digest IS NULL OR input_digest ~ '^[0-9a-f]{64}$'
    ),
    ADD CONSTRAINT chk_candidate_findings_priority_rank CHECK (
        priority_rank IS NULL OR priority_rank >= 1
    ),
    ADD CONSTRAINT chk_candidate_findings_no_self_supersedes CHECK (
        supersedes_finding_id IS NULL OR supersedes_finding_id <> id
    ),
    ADD CONSTRAINT chk_candidate_findings_no_self_superseded_by CHECK (
        superseded_by_finding_id IS NULL OR superseded_by_finding_id <> id
    ),
    ADD CONSTRAINT chk_candidate_findings_superseded_link CHECK (
        (disposition = 'SUPERSEDED') = (superseded_by_finding_id IS NOT NULL)
    );

CREATE INDEX IF NOT EXISTS idx_candidate_findings_scope_stable_key
    ON candidate_findings(product_id, initiative_id, stable_key);
