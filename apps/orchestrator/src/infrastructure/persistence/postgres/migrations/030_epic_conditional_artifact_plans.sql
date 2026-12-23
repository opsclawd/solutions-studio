-- 030_epic_conditional_artifact_plans.sql
-- Adds revisioned conditional validated artifact plans for epic compilation (#142).

CREATE TABLE IF NOT EXISTS epic_conditional_artifact_plan_revisions (
    id VARCHAR(255) PRIMARY KEY,
    plan_id VARCHAR(255) NOT NULL,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    candidate_id VARCHAR(255) NOT NULL REFERENCES epic_compilation_candidates(id) ON DELETE CASCADE,
    revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
    supersedes_revision_id VARCHAR(255) REFERENCES epic_conditional_artifact_plan_revisions(id),
    status VARCHAR(32) NOT NULL CHECK (
        status IN (
            'DRAFT',
            'PENDING_DECISIONS',
            'READY_FOR_APPROVAL',
            'APPROVED',
            'STALE',
            'SUPERSEDED'
        )
    ),
    authority_classification VARCHAR(48) NOT NULL CHECK (
        authority_classification IN (
            'proposed-artifact-plan',
            'founder-approved-artifact-plan',
            'superseded-artifact-plan'
        )
    ),
    input_digest VARCHAR(64) NOT NULL,
    plan_content_digest VARCHAR(64) NOT NULL,
    artifacts_digest VARCHAR(64) NOT NULL,
    downstream_bundle_digest VARCHAR(64) NOT NULL,
    created_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_epic_conditional_artifact_plan_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT' AND initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE'
    ),
    CONSTRAINT uq_epic_conditional_artifact_plan_candidate_revision UNIQUE (
        candidate_id,
        revision_number
    )
);

CREATE INDEX IF NOT EXISTS idx_epic_conditional_artifact_plan_candidate_rev
    ON epic_conditional_artifact_plan_revisions(product_id, candidate_id, revision_number DESC);
