-- Migration 014: Add nullable evidence_basis to requirement_revisions

ALTER TABLE requirement_revisions
    ADD COLUMN IF NOT EXISTS evidence_basis VARCHAR(64) NULL;

ALTER TABLE requirement_revisions
    DROP CONSTRAINT IF EXISTS chk_requirement_revisions_evidence_basis;

ALTER TABLE requirement_revisions
    ADD CONSTRAINT chk_requirement_revisions_evidence_basis CHECK (
        evidence_basis IS NULL OR evidence_basis IN (
            'explicit-source',
            'inferred-from-evidence',
            'design-observed-element',
            'design-inferred-behavior',
            'proposed-default',
            'assumption'
        )
    );
