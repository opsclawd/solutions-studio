-- 031_epic_story_sets.sql
-- Adds revisioned whole-epic decomposition plans and staged/promoted story sets (#143).

CREATE TABLE IF NOT EXISTS epic_story_set_revisions (
    id VARCHAR(255) PRIMARY KEY,
    story_set_id VARCHAR(255) NOT NULL,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    candidate_id VARCHAR(255) NOT NULL REFERENCES epic_compilation_candidates(id) ON DELETE CASCADE,
    revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
    supersedes_revision_id VARCHAR(255) REFERENCES epic_story_set_revisions(id),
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
            'proposed-story-set',
            'founder-approved-story-set',
            'superseded-story-set'
        )
    ),
    promotion_status VARCHAR(16) NOT NULL CHECK (
        promotion_status IN ('staged', 'promoted')
    ),
    story_set_input_digest VARCHAR(64) NOT NULL,
    decomposition_plan_digest VARCHAR(64) NOT NULL,
    staged_stories_digest VARCHAR(64) NOT NULL,
    story_set_content_digest VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_epic_story_set_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT' AND initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE'
    ),
    CONSTRAINT uq_epic_story_set_candidate_revision UNIQUE (
        candidate_id,
        revision_number
    )
);

CREATE INDEX IF NOT EXISTS idx_epic_story_set_candidate_rev
    ON epic_story_set_revisions(product_id, candidate_id, revision_number DESC);
