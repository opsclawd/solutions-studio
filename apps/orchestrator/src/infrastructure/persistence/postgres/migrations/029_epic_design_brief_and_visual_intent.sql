-- 029_epic_design_brief_and_visual_intent.sql
-- Adds revisioned epic design brief, visual inspection + consent records, and visual intent contract persistence (#161).

CREATE TABLE IF NOT EXISTS epic_design_brief_revisions (
    id VARCHAR(255) PRIMARY KEY,
    brief_id VARCHAR(255) NOT NULL,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    candidate_id VARCHAR(255) NOT NULL REFERENCES epic_compilation_candidates(id) ON DELETE CASCADE,
    revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
    supersedes_revision_id VARCHAR(255) REFERENCES epic_design_brief_revisions(id),
    status VARCHAR(32) NOT NULL CHECK (status IN ('ACTIVE', 'SUPERSEDED', 'STALE')),
    input_digest VARCHAR(64) NOT NULL,
    brief_content_digest VARCHAR(64) NOT NULL,
    created_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_epic_design_brief_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT' AND initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE'
    ),
    CONSTRAINT uq_epic_design_brief_candidate_revision UNIQUE (candidate_id, revision_number)
);

CREATE INDEX IF NOT EXISTS idx_epic_design_brief_candidate_rev
    ON epic_design_brief_revisions(product_id, candidate_id, revision_number DESC);

CREATE TABLE IF NOT EXISTS epic_visual_inspection_records (
    id VARCHAR(255) PRIMARY KEY,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    candidate_id VARCHAR(255) NOT NULL REFERENCES epic_compilation_candidates(id) ON DELETE CASCADE,
    design_revision_id VARCHAR(255) NOT NULL,
    provider_name VARCHAR(255) NOT NULL,
    provider_mode VARCHAR(16) NOT NULL CHECK (provider_mode IN ('live', 'fixture')),
    consent_record_id VARCHAR(255) NOT NULL,
    consent_json JSONB NOT NULL,
    created_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_epic_visual_inspection_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT' AND initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE'
    )
);

CREATE INDEX IF NOT EXISTS idx_epic_visual_inspection_candidate
    ON epic_visual_inspection_records(product_id, candidate_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_epic_visual_inspection_consent
    ON epic_visual_inspection_records(product_id, consent_record_id);

CREATE TABLE IF NOT EXISTS epic_visual_intent_contract_revisions (
    id VARCHAR(255) PRIMARY KEY,
    contract_id VARCHAR(255) NOT NULL,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    candidate_id VARCHAR(255) NOT NULL REFERENCES epic_compilation_candidates(id) ON DELETE CASCADE,
    revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
    supersedes_revision_id VARCHAR(255) REFERENCES epic_visual_intent_contract_revisions(id),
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
            'proposed-visual-intent-contract',
            'founder-approved-visual-intent-contract',
            'superseded-visual-intent-contract'
        )
    ),
    applicability VARCHAR(32) NOT NULL CHECK (
        applicability IN ('applicable', 'skipped-no-design')
    ),
    input_digest VARCHAR(64) NOT NULL,
    screens_digest VARCHAR(64) NOT NULL,
    contract_content_digest VARCHAR(64) NOT NULL,
    downstream_bundle_digest VARCHAR(64) NOT NULL,
    created_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_epic_visual_intent_contract_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT' AND initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE'
    ),
    CONSTRAINT uq_epic_visual_intent_contract_candidate_revision UNIQUE (
        candidate_id,
        revision_number
    )
);

CREATE INDEX IF NOT EXISTS idx_epic_visual_intent_contract_candidate_rev
    ON epic_visual_intent_contract_revisions(product_id, candidate_id, revision_number DESC);
