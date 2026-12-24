-- 034_epic_acceptance_contracts_and_approvals.sql
-- Adds versioned epic acceptance contracts, final integration story specs, and founder candidate approvals (#146).

CREATE TABLE IF NOT EXISTS epic_acceptance_contracts (
    id VARCHAR(255) PRIMARY KEY,
    contract_id VARCHAR(255) NOT NULL,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    candidate_id VARCHAR(255) NOT NULL REFERENCES epic_compilation_candidates(id) ON DELETE CASCADE,
    revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
    supersedes_revision_id VARCHAR(255) REFERENCES epic_acceptance_contracts(id),
    idempotency_key VARCHAR(255),
    status VARCHAR(32) NOT NULL CHECK (
        status IN ('DRAFT', 'READY', 'FROZEN', 'STALE', 'SUPERSEDED')
    ),
    acceptance_contract_digest VARCHAR(64) NOT NULL,
    final_integration_story_id VARCHAR(255) NOT NULL,
    final_integration_story_hash VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    created_by VARCHAR(255) NOT NULL,
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_epic_acceptance_contract_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT' AND initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE'
    ),
    CONSTRAINT uq_epic_acceptance_contract_candidate_rev UNIQUE (
        candidate_id,
        revision_number
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_epic_acceptance_contract_idempotency
    ON epic_acceptance_contracts(candidate_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_epic_acceptance_contract_candidate_rev
    ON epic_acceptance_contracts(product_id, candidate_id, revision_number DESC);

CREATE TABLE IF NOT EXISTS epic_candidate_approvals (
    id VARCHAR(255) PRIMARY KEY,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    candidate_id VARCHAR(255) NOT NULL REFERENCES epic_compilation_candidates(id) ON DELETE CASCADE,
    candidate_version INTEGER NOT NULL CHECK (candidate_version >= 1),
    candidate_digest VARCHAR(64) NOT NULL,
    acceptance_contract_revision_id VARCHAR(255) NOT NULL REFERENCES epic_acceptance_contracts(id),
    acceptance_contract_digest VARCHAR(64) NOT NULL,
    actor_id VARCHAR(255) NOT NULL,
    actor_type VARCHAR(16) NOT NULL CHECK (actor_type = 'human'),
    decided_at TIMESTAMPTZ NOT NULL,
    status VARCHAR(16) NOT NULL CHECK (status IN ('ACTIVE', 'SUPERSEDED', 'REVOKED')),
    supersedes_approval_id VARCHAR(255) REFERENCES epic_candidate_approvals(id),
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_epic_candidate_approval_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT' AND initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE'
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_epic_candidate_active_approval
    ON epic_candidate_approvals(candidate_id)
    WHERE status = 'ACTIVE';

CREATE INDEX IF NOT EXISTS idx_epic_candidate_approvals_candidate
    ON epic_candidate_approvals(product_id, candidate_id, decided_at DESC);
