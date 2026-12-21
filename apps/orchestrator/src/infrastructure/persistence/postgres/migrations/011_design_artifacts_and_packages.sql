-- Migration 011: Product Design System & External Design Package Intake

CREATE TABLE IF NOT EXISTS design_artifacts (
    id VARCHAR(255) PRIMARY KEY,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) REFERENCES initiatives(id),
    scope_kind VARCHAR(32) NOT NULL CHECK (scope_kind IN ('product', 'initiative')),
    artifact_kind VARCHAR(64) NOT NULL CHECK (artifact_kind IN ('product-design-system', 'initiative-design-package')),
    applicability VARCHAR(32) NOT NULL CHECK (applicability IN ('product-default', 'initiative-override')),
    title VARCHAR(200) NOT NULL,
    description TEXT,
    companion_source_id VARCHAR(255) NOT NULL REFERENCES sources(id),
    lifecycle_state VARCHAR(32) NOT NULL CHECK (lifecycle_state IN ('ACTIVE', 'ARCHIVED')),
    active_revision_id VARCHAR(255),
    approved_revision_id VARCHAR(255),
    latest_revision_number INTEGER NOT NULL CHECK (latest_revision_number >= 0),
    archived_at TIMESTAMPTZ,
    archived_by VARCHAR(255),
    archive_rationale TEXT,
    created_at TIMESTAMPTZ NOT NULL,
    created_by VARCHAR(255) NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    updated_by VARCHAR(255) NOT NULL,
    CONSTRAINT chk_design_artifacts_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT'
        AND (initiative_id IS NULL OR initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE')
    ),
    CONSTRAINT chk_design_artifacts_scope_kind CHECK (
        (
            scope_kind = 'product'
            AND initiative_id IS NULL
            AND artifact_kind = 'product-design-system'
            AND applicability = 'product-default'
        )
        OR (
            scope_kind = 'initiative'
            AND initiative_id IS NOT NULL
            AND artifact_kind = 'initiative-design-package'
            AND applicability = 'initiative-override'
        )
    )
);

CREATE INDEX IF NOT EXISTS idx_design_artifacts_product_scope
    ON design_artifacts(product_id, scope_kind, initiative_id, lifecycle_state);

CREATE TABLE IF NOT EXISTS design_artifact_revisions (
    id VARCHAR(255) PRIMARY KEY,
    design_artifact_id VARCHAR(255) NOT NULL REFERENCES design_artifacts(id),
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) REFERENCES initiatives(id),
    scope_kind VARCHAR(32) NOT NULL CHECK (scope_kind IN ('product', 'initiative')),
    artifact_kind VARCHAR(64) NOT NULL CHECK (artifact_kind IN ('product-design-system', 'initiative-design-package')),
    revision INTEGER NOT NULL CHECK (revision >= 1),
    supersedes VARCHAR(255) REFERENCES design_artifact_revisions(id),
    companion_source_revision_id VARCHAR(255) NOT NULL REFERENCES source_revisions(id),
    manifest_digest VARCHAR(64) NOT NULL,
    source_tool VARCHAR(32) NOT NULL CHECK (source_tool IN ('claude-design', 'google-stitch', 'figma-export', 'manual', 'other')),
    visual_intent_status VARCHAR(32) NOT NULL CHECK (visual_intent_status IN ('PROPOSED_REFERENCE', 'APPROVED_VISUAL_INTENT', 'SUPERSEDED')),
    authority_classification VARCHAR(64) NOT NULL CHECK (authority_classification IN ('proposed-visual-reference', 'founder-approved-visual-intent', 'superseded-visual-reference')),
    total_byte_count INTEGER NOT NULL CHECK (total_byte_count > 0),
    payload_json JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    created_by VARCHAR(255) NOT NULL,
    CONSTRAINT uq_design_artifact_revisions_num UNIQUE (design_artifact_id, revision),
    CONSTRAINT uq_design_artifact_revisions_digest UNIQUE (design_artifact_id, manifest_digest)
);

CREATE INDEX IF NOT EXISTS idx_design_artifact_revisions_artifact
    ON design_artifact_revisions(design_artifact_id, revision DESC);

CREATE INDEX IF NOT EXISTS idx_design_artifact_revisions_product
    ON design_artifact_revisions(product_id, scope_kind, initiative_id);
