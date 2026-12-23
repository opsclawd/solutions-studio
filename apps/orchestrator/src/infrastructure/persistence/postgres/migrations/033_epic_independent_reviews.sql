-- 033_epic_independent_reviews.sql
-- Adds durable whole-epic independent reviews, findings, bounded remediation attempts, and escalations (#145).

CREATE TABLE IF NOT EXISTS epic_independent_reviews (
    id VARCHAR(255) PRIMARY KEY,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    candidate_id VARCHAR(255) NOT NULL REFERENCES epic_compilation_candidates(id) ON DELETE CASCADE,
    review_number INTEGER NOT NULL CHECK (review_number >= 1),
    supersedes_review_id VARCHAR(255) REFERENCES epic_independent_reviews(id),
    idempotency_key VARCHAR(255),
    story_set_id VARCHAR(255) NOT NULL,
    initial_story_set_revision_id VARCHAR(255) NOT NULL,
    initial_review_input_digest VARCHAR(64) NOT NULL,
    final_story_set_revision_id VARCHAR(255) NOT NULL,
    final_story_set_content_digest VARCHAR(64) NOT NULL,
    final_review_input_digest VARCHAR(64) NOT NULL,
    status VARCHAR(32) NOT NULL CHECK (
        status IN (
            'PASSED',
            'BLOCKED_FINDINGS',
            'ESCALATED_TO_FOUNDER',
            'BLOCKED_EXHAUSTED'
        )
    ),
    convergence_status VARCHAR(48) NOT NULL CHECK (
        convergence_status IN (
            'not-started',
            'converged',
            'in-progress',
            'nonconvergent-repeated-findings',
            'exhausted',
            'escalated-material'
        )
    ),
    review_content_digest VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_epic_independent_review_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT' AND initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE'
    ),
    CONSTRAINT uq_epic_independent_review_candidate_num UNIQUE (
        candidate_id,
        review_number
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_epic_independent_review_idempotency
    ON epic_independent_reviews(candidate_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_epic_independent_review_candidate_num
    ON epic_independent_reviews(product_id, candidate_id, review_number DESC);

CREATE INDEX IF NOT EXISTS idx_epic_independent_review_initial_digest
    ON epic_independent_reviews(candidate_id, product_id, initial_story_set_revision_id, initial_review_input_digest);

CREATE INDEX IF NOT EXISTS idx_epic_independent_review_final_digest
    ON epic_independent_reviews(candidate_id, product_id, final_story_set_revision_id, final_review_input_digest);
