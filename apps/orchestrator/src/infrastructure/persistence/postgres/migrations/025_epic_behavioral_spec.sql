-- 025_epic_behavioral_spec.sql
-- Adds revisioned epic behavioral specification persistence for Founder MVP 5.2 (#140).

CREATE TABLE IF NOT EXISTS epic_behavioral_spec_revisions (
    id VARCHAR(255) PRIMARY KEY,
    spec_id VARCHAR(255) NOT NULL,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    candidate_id VARCHAR(255) NOT NULL REFERENCES epic_compilation_candidates(id) ON DELETE CASCADE,
    revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
    supersedes_revision_id VARCHAR(255) REFERENCES epic_behavioral_spec_revisions(id),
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
            'proposed-specification',
            'founder-approved-specification',
            'superseded-specification'
        )
    ),
    planning_mode VARCHAR(32) NOT NULL CHECK (
        planning_mode IN ('greenfield-planning-only', 'brownfield-delta')
    ),
    ui_applicability VARCHAR(24) NOT NULL CHECK (
        ui_applicability IN ('applicable', 'not-applicable')
    ),
    spec_input_digest VARCHAR(64) NOT NULL,
    spec_content_digest VARCHAR(64) NOT NULL,
    created_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_epic_behavioral_spec_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT' AND initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE'
    ),
    CONSTRAINT uq_epic_behavioral_spec_candidate_revision UNIQUE (
        candidate_id,
        revision_number
    )
);

CREATE INDEX IF NOT EXISTS idx_epic_behavioral_spec_candidate_rev
    ON epic_behavioral_spec_revisions(product_id, candidate_id, revision_number DESC);

CREATE INDEX IF NOT EXISTS idx_epic_behavioral_spec_initiative
    ON epic_behavioral_spec_revisions(product_id, initiative_id, created_at DESC);

CREATE TABLE IF NOT EXISTS epic_candidate_confirmed_observations (
    candidate_id VARCHAR(255) NOT NULL REFERENCES epic_compilation_candidates(id) ON DELETE CASCADE,
    observation_id VARCHAR(255) NOT NULL,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    confirmed_at TIMESTAMPTZ NOT NULL,
    payload_json JSONB NOT NULL,
    PRIMARY KEY (candidate_id, observation_id),
    CONSTRAINT chk_epic_candidate_obs_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT'
    )
);

CREATE INDEX IF NOT EXISTS idx_epic_candidate_obs_lookup
    ON epic_candidate_confirmed_observations(product_id, candidate_id, confirmed_at ASC);
