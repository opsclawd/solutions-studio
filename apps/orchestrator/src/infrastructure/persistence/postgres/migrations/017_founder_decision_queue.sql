-- Migration 017: Founder decision queue and immutable founder decision ledger

ALTER TABLE clarification_proposals
    ADD COLUMN IF NOT EXISTS latest_decision_id VARCHAR(255) NULL,
    ADD COLUMN IF NOT EXISTS founder_evidence_source_revision_id VARCHAR(255) NULL;

ALTER TABLE clarification_proposals
    DROP CONSTRAINT IF EXISTS chk_clarification_proposals_status;

ALTER TABLE clarification_proposals
    ADD CONSTRAINT chk_clarification_proposals_status CHECK (
        status IN ('OPEN', 'DEFERRED', 'REJECTED', 'STALE', 'SUPERSEDED', 'ANSWERED', 'DISMISSED')
    );

CREATE TABLE IF NOT EXISTS founder_decision_records (
    id VARCHAR(255) PRIMARY KEY,
    decision_revision INTEGER NOT NULL,
    supersedes_decision_id VARCHAR(255) NULL,
    proposal_id VARCHAR(255) NOT NULL REFERENCES clarification_proposals(id),
    proposal_version_before INTEGER NOT NULL,
    proposal_version_after INTEGER NOT NULL,
    proposal_input_digest VARCHAR(64) NOT NULL,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    session_id VARCHAR(255) NULL,
    context_manifest_id VARCHAR(255) NULL,
    context_manifest_hash VARCHAR(64) NULL,
    action VARCHAR(32) NOT NULL,
    authority_class VARCHAR(64) NOT NULL,
    selected_alternative_id VARCHAR(128) NULL,
    decision_content TEXT NOT NULL,
    rationale TEXT NOT NULL,
    actor_id VARCHAR(255) NOT NULL,
    actor_name VARCHAR(255) NOT NULL,
    actor_type VARCHAR(32) NOT NULL,
    decided_at TIMESTAMPTZ NOT NULL,
    finding_ids JSONB NOT NULL,
    affected_requirement_revision_ids JSONB NOT NULL,
    evidence JSONB NOT NULL,
    design_references JSONB NOT NULL,
    recorded_assumptions JSONB NOT NULL,
    is_accepted_assumption BOOLEAN NOT NULL,
    bulk_batch_id VARCHAR(255) NULL,
    founder_evidence_source_id VARCHAR(255) NULL,
    founder_evidence_source_revision_id VARCHAR(255) NULL,
    founder_evidence_ref JSONB NULL,
    CONSTRAINT uq_founder_decision_proposal_rev UNIQUE (proposal_id, decision_revision),
    CONSTRAINT chk_founder_decision_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT' AND initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE'
    ),
    CONSTRAINT chk_founder_decision_human_actor CHECK (
        actor_type = 'human'
    ),
    CONSTRAINT chk_founder_decision_version CHECK (
        proposal_version_before >= 1 AND proposal_version_after = proposal_version_before + 1
    ),
    CONSTRAINT chk_founder_decision_revision CHECK (
        decision_revision >= 1
    ),
    CONSTRAINT chk_founder_decision_input_digest CHECK (
        proposal_input_digest ~ '^[0-9a-f]{64}$'
    ),
    CONSTRAINT chk_founder_decision_action CHECK (
        action IN ('approve-recommended', 'select-alternative', 'modify', 'reject', 'defer')
    ),
    CONSTRAINT chk_founder_decision_authority CHECK (
        authority_class IN ('material-product-decision', 'engineering-default-proposal')
    ),
    CONSTRAINT chk_founder_decision_alt_for_accept CHECK (
        action NOT IN ('approve-recommended', 'select-alternative') OR selected_alternative_id IS NOT NULL
    ),
    CONSTRAINT chk_founder_decision_reject_defer CHECK (
        action NOT IN ('reject', 'defer') OR (selected_alternative_id IS NULL AND is_accepted_assumption = FALSE)
    ),
    CONSTRAINT chk_founder_decision_supersedes_link CHECK (
        (decision_revision = 1) = (supersedes_decision_id IS NULL)
    ),
    CONSTRAINT chk_founder_decision_manifest_pair CHECK (
        (context_manifest_id IS NULL) = (context_manifest_hash IS NULL)
    ),
    CONSTRAINT chk_founder_decision_manifest_hash CHECK (
        context_manifest_hash IS NULL OR context_manifest_hash ~ '^[0-9a-f]{64}$'
    ),
    CONSTRAINT chk_founder_decision_assumptions CHECK (
        action NOT IN ('approve-recommended', 'select-alternative', 'modify')
        OR jsonb_array_length(recorded_assumptions) = 0
        OR is_accepted_assumption = TRUE
    ),
    CONSTRAINT chk_founder_decision_modify_evidence CHECK (
        action <> 'modify'
        OR (
            founder_evidence_source_id IS NOT NULL
            AND founder_evidence_source_revision_id IS NOT NULL
            AND founder_evidence_ref IS NOT NULL
        )
    )
);

CREATE INDEX IF NOT EXISTS idx_founder_decisions_scope_decided
    ON founder_decision_records (product_id, initiative_id, decided_at DESC);

CREATE INDEX IF NOT EXISTS idx_founder_decisions_proposal_rev
    ON founder_decision_records (proposal_id, decision_revision DESC);

CREATE INDEX IF NOT EXISTS idx_founder_decisions_session
    ON founder_decision_records (session_id)
    WHERE session_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_founder_decisions_bulk_batch
    ON founder_decision_records (bulk_batch_id)
    WHERE bulk_batch_id IS NOT NULL;
