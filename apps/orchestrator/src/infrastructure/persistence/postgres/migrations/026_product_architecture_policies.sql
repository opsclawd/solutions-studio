-- 026_product_architecture_policies.sql
-- Versioned product architecture policies, immutable revisions, scoped exceptions,
-- idempotency ledger, and architecture-policy anchoring on clarification_proposals (#181).

CREATE TABLE IF NOT EXISTS product_architecture_policies (
    id VARCHAR(255) PRIMARY KEY,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    slug VARCHAR(64) NOT NULL,
    name VARCHAR(200) NOT NULL,
    lifecycle_state VARCHAR(24) NOT NULL CHECK (lifecycle_state IN ('ACTIVE', 'ARCHIVED')),
    active_approved_revision_id VARCHAR(255) NULL,
    latest_revision_number INTEGER NOT NULL CHECK (latest_revision_number >= 0),
    created_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    archived_at TIMESTAMPTZ NULL,
    archived_by VARCHAR(255) NULL,
    archive_rationale TEXT NULL,
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_product_arch_policies_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT'
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_product_architecture_policies_single_active
    ON product_architecture_policies (product_id)
    WHERE lifecycle_state = 'ACTIVE';

CREATE INDEX IF NOT EXISTS idx_product_architecture_policies_product
    ON product_architecture_policies (product_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS architecture_policy_revisions (
    id VARCHAR(255) PRIMARY KEY,
    policy_id VARCHAR(255) NOT NULL REFERENCES product_architecture_policies(id) ON DELETE CASCADE,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
    supersedes_revision_id VARCHAR(255) NULL REFERENCES architecture_policy_revisions(id),
    profile_kind VARCHAR(64) NOT NULL CHECK (
        profile_kind IN (
            'clean-architecture-pragmatic-ddd-modular-monolith',
            'lightweight-layered',
            'preserve-existing',
            'custom'
        )
    ),
    status VARCHAR(24) NOT NULL CHECK (
        status IN ('DRAFT', 'APPROVED', 'SUPERSEDED', 'ARCHIVED')
    ),
    authority_classification VARCHAR(48) NOT NULL CHECK (
        authority_classification IN (
            'suggested-template-proposal',
            'observed-repository-convention',
            'founder-approved-policy',
            'founder-approved-exception',
            'superseded-policy',
            'archived-policy'
        )
    ),
    policy_digest VARCHAR(64) NOT NULL,
    created_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_arch_policy_revisions_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT'
    ),
    CONSTRAINT uq_arch_policy_revisions_number UNIQUE (policy_id, revision_number)
);

CREATE INDEX IF NOT EXISTS idx_arch_policy_revisions_lookup
    ON architecture_policy_revisions (product_id, policy_id, revision_number ASC);

CREATE TABLE IF NOT EXISTS architecture_policy_exceptions (
    id VARCHAR(255) PRIMARY KEY,
    policy_id VARCHAR(255) NOT NULL REFERENCES product_architecture_policies(id) ON DELETE CASCADE,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    base_policy_revision_id VARCHAR(255) NOT NULL REFERENCES architecture_policy_revisions(id),
    base_policy_digest VARCHAR(64) NOT NULL,
    scope_kind VARCHAR(24) NOT NULL CHECK (scope_kind IN ('repository', 'initiative')),
    repository_id VARCHAR(255) NULL REFERENCES registered_repositories(id),
    initiative_id VARCHAR(255) NULL REFERENCES initiatives(id),
    compatible_with_repository_exception_ids JSONB NULL,
    supersedes_repository_rule_keys JSONB NULL,
    status VARCHAR(24) NOT NULL CHECK (
        status IN ('DRAFT', 'APPROVED', 'REVOKED', 'SUPERSEDED', 'STALE')
    ),
    exception_digest VARCHAR(64) NOT NULL,
    expires_at TIMESTAMPTZ NULL,
    created_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_arch_policy_exceptions_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT'
    ),
    CONSTRAINT chk_arch_policy_exceptions_scope_match CHECK (
        (scope_kind = 'repository' AND repository_id IS NOT NULL AND initiative_id IS NULL) OR
        (scope_kind = 'initiative' AND initiative_id IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_arch_policy_exceptions_lookup
    ON architecture_policy_exceptions (product_id, policy_id, created_at ASC);

CREATE TABLE IF NOT EXISTS architecture_policy_idempotency (
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    operation VARCHAR(64) NOT NULL,
    idempotency_key VARCHAR(255) NOT NULL,
    request_digest VARCHAR(64) NOT NULL,
    response_json JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (product_id, operation, idempotency_key),
    CONSTRAINT chk_arch_policy_idempotency_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT'
    )
);

ALTER TABLE clarification_proposals
    ADD COLUMN IF NOT EXISTS affected_architecture_policy_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS architecture_policy_context JSONB NULL,
    ADD COLUMN IF NOT EXISTS architecture_policy_evidence JSONB NOT NULL DEFAULT '[]'::jsonb;
