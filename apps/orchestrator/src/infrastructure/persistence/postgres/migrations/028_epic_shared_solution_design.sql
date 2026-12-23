-- 028_epic_shared_solution_design.sql
-- Adds revisioned epic shared solution design persistence for Founder MVP 5.3 (#141).

CREATE TABLE IF NOT EXISTS epic_shared_solution_design_revisions (
    id VARCHAR(255) PRIMARY KEY,
    design_id VARCHAR(255) NOT NULL,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    candidate_id VARCHAR(255) NOT NULL REFERENCES epic_compilation_candidates(id) ON DELETE CASCADE,
    revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
    supersedes_revision_id VARCHAR(255) REFERENCES epic_shared_solution_design_revisions(id),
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
            'proposed-shared-design',
            'founder-approved-shared-design',
            'superseded-shared-design'
        )
    ),
    design_input_digest VARCHAR(64) NOT NULL,
    contracts_digest VARCHAR(64) NOT NULL,
    ui_constraints_digest VARCHAR(64) NOT NULL,
    downstream_bundle_digest VARCHAR(64) NOT NULL,
    design_content_digest VARCHAR(64) NOT NULL,
    created_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_epic_shared_solution_design_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT' AND initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE'
    ),
    CONSTRAINT uq_epic_shared_solution_design_candidate_revision UNIQUE (
        candidate_id,
        revision_number
    )
);

CREATE INDEX IF NOT EXISTS idx_epic_shared_solution_design_candidate_rev
    ON epic_shared_solution_design_revisions(product_id, candidate_id, revision_number DESC);

CREATE INDEX IF NOT EXISTS idx_epic_shared_solution_design_initiative
    ON epic_shared_solution_design_revisions(product_id, initiative_id, created_at DESC);
