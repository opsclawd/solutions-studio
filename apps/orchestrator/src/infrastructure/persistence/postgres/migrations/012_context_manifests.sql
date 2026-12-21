-- Migration 012: Context Manifests for Scoped Product Knowledge & Context Assembly

CREATE TABLE IF NOT EXISTS context_manifests (
    id VARCHAR(255) PRIMARY KEY,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) REFERENCES initiatives(id),
    scope_kind VARCHAR(32) NOT NULL CHECK (scope_kind IN ('product', 'initiative')),
    operation_type VARCHAR(64) NOT NULL CHECK (operation_type IN ('discovery', 'requirements-compile', 'roadmap-planning', 'epic-compilation')),
    context_hash VARCHAR(64) NOT NULL,
    completeness VARCHAR(16) NOT NULL CHECK (completeness IN ('complete', 'partial')),
    total_included_bytes INTEGER NOT NULL CHECK (total_included_bytes >= 0),
    created_at TIMESTAMPTZ NOT NULL,
    created_by VARCHAR(255) NOT NULL,
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_context_manifests_non_legacy CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT'),
    CONSTRAINT chk_context_manifests_initiative_scope CHECK (
        (scope_kind = 'product' AND initiative_id IS NULL) OR
        (scope_kind = 'initiative' AND initiative_id IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_context_manifests_product_created
    ON context_manifests(product_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_context_manifests_product_initiative_created
    ON context_manifests(product_id, initiative_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_context_manifests_product_operation_created
    ON context_manifests(product_id, operation_type, created_at DESC);
