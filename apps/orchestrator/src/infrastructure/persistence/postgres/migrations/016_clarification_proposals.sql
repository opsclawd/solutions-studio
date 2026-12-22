-- Migration 016: Contextual clarification proposals and non-decision remediation paths

CREATE TABLE IF NOT EXISTS clarification_proposals (
    id VARCHAR(255) PRIMARY KEY,
    version INTEGER NOT NULL DEFAULT 1,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    session_id VARCHAR(255) NULL,
    context_manifest_id VARCHAR(255) NULL,
    context_manifest_hash VARCHAR(64) NULL,
    input_digest VARCHAR(64) NOT NULL,
    group_key VARCHAR(64) NOT NULL,
    status VARCHAR(32) NOT NULL,
    authority_class VARCHAR(64) NOT NULL,
    requires_founder_decision BOOLEAN NOT NULL,
    finding_ids JSONB NOT NULL,
    finding_stable_keys JSONB NULL,
    affected_requirement_revision_ids JSONB NOT NULL,
    affected_scope_summary TEXT NOT NULL,
    question TEXT NOT NULL,
    why_material TEXT NOT NULL,
    alternatives JSONB NOT NULL,
    recommended_alternative_id VARCHAR(128) NOT NULL,
    recommendation_rationale TEXT NOT NULL,
    recommendation_tradeoffs JSONB NOT NULL,
    recommendation_status VARCHAR(32) NOT NULL,
    evidence JSONB NOT NULL,
    established_facts JSONB NOT NULL,
    explicit_assumptions JSONB NOT NULL,
    is_design_related BOOLEAN NOT NULL,
    design_resolution_impact VARCHAR(32) NULL,
    design_references JSONB NOT NULL,
    generation_provenance JSONB NULL,
    priority_rank INTEGER NULL,
    supersedes_proposal_id VARCHAR(255) NULL,
    superseded_by_proposal_id VARCHAR(255) NULL,
    stale_reason TEXT NULL,
    selected_alternative_id VARCHAR(128) NULL,
    modified_decision_content TEXT NULL,
    decision_rationale TEXT NULL,
    answered_by VARCHAR(255) NULL,
    answered_at TIMESTAMPTZ NULL,
    created_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT chk_clarification_proposals_version CHECK (version >= 1),
    CONSTRAINT chk_clarification_proposals_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT' AND initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE'
    ),
    CONSTRAINT chk_clarification_proposals_manifest_pair CHECK (
        (context_manifest_id IS NULL) = (context_manifest_hash IS NULL)
    ),
    CONSTRAINT chk_clarification_proposals_manifest_hash CHECK (
        context_manifest_hash IS NULL OR context_manifest_hash ~ '^[0-9a-f]{64}$'
    ),
    CONSTRAINT chk_clarification_proposals_input_digest CHECK (
        input_digest ~ '^[0-9a-f]{64}$'
    ),
    CONSTRAINT chk_clarification_proposals_group_key CHECK (
        group_key ~ '^[0-9a-f]{64}$'
    ),
    CONSTRAINT chk_clarification_proposals_status CHECK (
        status IN ('OPEN', 'STALE', 'SUPERSEDED', 'ANSWERED', 'DISMISSED')
    ),
    CONSTRAINT chk_clarification_proposals_authority_class CHECK (
        authority_class IN ('material-product-decision', 'engineering-default-proposal')
    ),
    CONSTRAINT chk_clarification_proposals_material_founder CHECK (
        authority_class <> 'material-product-decision' OR requires_founder_decision = TRUE
    ),
    CONSTRAINT chk_clarification_proposals_rec_status CHECK (
        recommendation_status = 'proposed'
    ),
    CONSTRAINT chk_clarification_proposals_design_impact_bicond CHECK (
        is_design_related = (design_resolution_impact IS NOT NULL)
    ),
    CONSTRAINT chk_clarification_proposals_design_impact_enum CHECK (
        design_resolution_impact IS NULL OR design_resolution_impact IN ('visual-intent', 'canonical-behavior', 'both')
    ),
    CONSTRAINT chk_clarification_proposals_priority_rank CHECK (
        priority_rank IS NULL OR priority_rank >= 1
    ),
    CONSTRAINT chk_clarification_proposals_no_self_supersede CHECK (
        superseded_by_proposal_id IS NULL OR superseded_by_proposal_id <> id
    ),
    CONSTRAINT chk_clarification_proposals_superseded_link CHECK (
        (status = 'SUPERSEDED') = (superseded_by_proposal_id IS NOT NULL)
    ),
    CONSTRAINT chk_clarification_proposals_stale_reason CHECK (
        status <> 'STALE' OR (stale_reason IS NOT NULL AND length(btrim(stale_reason)) > 0)
    ),
    CONSTRAINT chk_clarification_proposals_answered CHECK (
        status <> 'ANSWERED' OR (
            (selected_alternative_id IS NOT NULL OR (modified_decision_content IS NOT NULL AND length(btrim(modified_decision_content)) > 0))
            AND decision_rationale IS NOT NULL AND length(btrim(decision_rationale)) > 0
            AND answered_by IS NOT NULL
            AND answered_at IS NOT NULL
        )
    )
);

CREATE INDEX IF NOT EXISTS idx_clarification_proposals_scope_status
    ON clarification_proposals(product_id, initiative_id, status);

CREATE INDEX IF NOT EXISTS idx_clarification_proposals_scope_group
    ON clarification_proposals(product_id, initiative_id, group_key);

CREATE INDEX IF NOT EXISTS idx_clarification_proposals_session
    ON clarification_proposals(product_id, initiative_id, session_id);

CREATE TABLE IF NOT EXISTS clarification_remediation_paths (
    id VARCHAR(255) PRIMARY KEY,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    session_id VARCHAR(255) NULL,
    context_manifest_id VARCHAR(255) NULL,
    context_manifest_hash VARCHAR(64) NULL,
    input_digest VARCHAR(64) NOT NULL,
    finding_id VARCHAR(255) NOT NULL,
    finding_stable_key VARCHAR(200) NULL,
    remediation_kind VARCHAR(64) NOT NULL,
    status VARCHAR(32) NOT NULL,
    action_required TEXT NOT NULL,
    rationale TEXT NOT NULL,
    missing_evidence JSONB NOT NULL,
    evidence JSONB NOT NULL,
    design_references JSONB NOT NULL,
    superseded_by_remediation_path_id VARCHAR(255) NULL,
    resolved_at TIMESTAMPTZ NULL,
    resolution_reason TEXT NULL,
    created_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT chk_remediation_paths_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT' AND initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE'
    ),
    CONSTRAINT chk_remediation_paths_manifest_pair CHECK (
        (context_manifest_id IS NULL) = (context_manifest_hash IS NULL)
    ),
    CONSTRAINT chk_remediation_paths_manifest_hash CHECK (
        context_manifest_hash IS NULL OR context_manifest_hash ~ '^[0-9a-f]{64}$'
    ),
    CONSTRAINT chk_remediation_paths_input_digest CHECK (
        input_digest ~ '^[0-9a-f]{64}$'
    ),
    CONSTRAINT chk_remediation_paths_kind CHECK (
        remediation_kind IN (
            'supply-missing-evidence',
            'confirm-design-observation',
            'refresh-stale-context',
            'resolve-external-dependency'
        )
    ),
    CONSTRAINT chk_remediation_paths_status CHECK (
        status IN ('OPEN', 'RESOLVED', 'SUPERSEDED')
    ),
    CONSTRAINT chk_remediation_paths_no_self_supersede CHECK (
        superseded_by_remediation_path_id IS NULL OR superseded_by_remediation_path_id <> id
    ),
    CONSTRAINT chk_remediation_paths_superseded_link CHECK (
        (status = 'SUPERSEDED') = (superseded_by_remediation_path_id IS NOT NULL)
    ),
    CONSTRAINT chk_remediation_paths_resolved CHECK (
        status <> 'RESOLVED' OR (
            resolved_at IS NOT NULL
            AND resolution_reason IS NOT NULL
            AND length(btrim(resolution_reason)) > 0
        )
    )
);

CREATE INDEX IF NOT EXISTS idx_remediation_paths_scope_status
    ON clarification_remediation_paths(product_id, initiative_id, status);

CREATE INDEX IF NOT EXISTS idx_remediation_paths_session
    ON clarification_remediation_paths(product_id, initiative_id, session_id);
