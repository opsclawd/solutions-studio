-- 027_epic_architecture_foundation.sql
-- Adds revisioned epic architecture foundation specification and greenfield seed evidence persistence for Founder MVP 5.11 (#182).

CREATE TABLE IF NOT EXISTS epic_architecture_foundation_revisions (
    id VARCHAR(255) PRIMARY KEY,
    foundation_id VARCHAR(255) NOT NULL,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    candidate_id VARCHAR(255) NOT NULL REFERENCES epic_compilation_candidates(id) ON DELETE CASCADE,
    revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
    supersedes_revision_id VARCHAR(255) REFERENCES epic_architecture_foundation_revisions(id),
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
            'proposed-foundation',
            'founder-approved-foundation',
            'superseded-foundation'
        )
    ),
    planning_mode VARCHAR(32) NOT NULL CHECK (
        planning_mode IN ('greenfield-foundation', 'brownfield-delta')
    ),
    modeling_profile VARCHAR(48) NOT NULL CHECK (
        modeling_profile IN (
            'pragmatic-ddd-clean-architecture',
            'lightweight-crud-layered',
            'brownfield-preserve-existing',
            'custom'
        )
    ),
    foundation_input_digest VARCHAR(64) NOT NULL,
    domain_model_digest VARCHAR(64) NOT NULL,
    adr_bundle_digest VARCHAR(64) NOT NULL,
    bootstrap_spec_digest VARCHAR(64) NOT NULL,
    foundation_content_digest VARCHAR(64) NOT NULL,
    created_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_epic_arch_foundation_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT' AND initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE'
    ),
    CONSTRAINT uq_epic_arch_foundation_candidate_revision UNIQUE (
        candidate_id,
        revision_number
    )
);

CREATE INDEX IF NOT EXISTS idx_epic_arch_foundation_candidate_rev
    ON epic_architecture_foundation_revisions(product_id, candidate_id, revision_number DESC);

CREATE INDEX IF NOT EXISTS idx_epic_arch_foundation_initiative
    ON epic_architecture_foundation_revisions(product_id, initiative_id, created_at DESC);

CREATE TABLE IF NOT EXISTS epic_greenfield_seed_evidence (
    id VARCHAR(255) PRIMARY KEY,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    candidate_id VARCHAR(255) NOT NULL REFERENCES epic_compilation_candidates(id) ON DELETE CASCADE,
    repository_id VARCHAR(255) NOT NULL,
    repository_snapshot_id VARCHAR(255) NOT NULL,
    commit_sha VARCHAR(40) NOT NULL,
    seed_evidence_digest VARCHAR(64) NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL,
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_epic_greenfield_seed_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT' AND initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE'
    )
);

CREATE INDEX IF NOT EXISTS idx_epic_greenfield_seed_lookup
    ON epic_greenfield_seed_evidence(product_id, candidate_id, repository_id, recorded_at DESC);
