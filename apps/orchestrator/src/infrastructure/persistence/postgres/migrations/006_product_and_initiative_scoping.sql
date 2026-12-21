-- Migration 006: Product and Initiative Scoping + Scoped Binary Objects

-- 1. Products & Initiatives
CREATE TABLE IF NOT EXISTS products (
    id VARCHAR(255) PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    slug VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    lifecycle_state VARCHAR(32) NOT NULL CHECK (lifecycle_state IN ('ACTIVE', 'ARCHIVED')),
    is_legacy BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL,
    created_by VARCHAR(255) NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    archived_at TIMESTAMPTZ,
    archived_by VARCHAR(255),
    archive_rationale TEXT
);

CREATE TABLE IF NOT EXISTS initiatives (
    id VARCHAR(255) PRIMARY KEY,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    name VARCHAR(200) NOT NULL,
    slug VARCHAR(100) NOT NULL,
    description TEXT,
    lifecycle_state VARCHAR(32) NOT NULL CHECK (lifecycle_state IN ('DRAFT', 'ACTIVE', 'COMPLETED', 'ARCHIVED')),
    selected_repository_id VARCHAR(255),
    is_legacy BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL,
    created_by VARCHAR(255) NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    archived_at TIMESTAMPTZ,
    archived_by VARCHAR(255),
    archive_rationale TEXT,
    CONSTRAINT uq_initiatives_product_slug UNIQUE (product_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_initiatives_product_id ON initiatives(product_id);

-- 2. Scoped Binary Objects
CREATE TABLE IF NOT EXISTS scoped_binary_objects (
    id VARCHAR(255) PRIMARY KEY,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) REFERENCES initiatives(id),
    scope_kind VARCHAR(32) NOT NULL CHECK (scope_kind IN ('product', 'initiative')),
    object_key VARCHAR(1024) NOT NULL UNIQUE,
    original_path VARCHAR(1024) NOT NULL,
    mime_type VARCHAR(128) NOT NULL,
    byte_count BIGINT NOT NULL CHECK (byte_count > 0),
    content_hash VARCHAR(64) NOT NULL,
    artifact_kind VARCHAR(64),
    source_revision_id VARCHAR(255) REFERENCES source_revisions(id),
    metadata JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL,
    created_by VARCHAR(255) NOT NULL,
    CONSTRAINT chk_scoped_binary_objects_scope_consistency CHECK (
        (scope_kind = 'product' AND initiative_id IS NULL)
        OR (scope_kind = 'initiative' AND initiative_id IS NOT NULL)
    ),
    CONSTRAINT chk_scoped_binary_objects_artifact_scope CHECK (
        artifact_kind IS NULL
        OR (artifact_kind = 'product-design-system' AND scope_kind = 'product')
        OR (artifact_kind = 'initiative-design-package' AND scope_kind = 'initiative')
    ),
    CONSTRAINT chk_scoped_binary_objects_key_prefix CHECK (
        (
            scope_kind = 'product'
            AND object_key LIKE 'products/' || product_id || '/objects/%'
            AND object_key NOT LIKE 'products/' || product_id || '/initiatives/%'
        )
        OR (
            scope_kind = 'initiative'
            AND object_key LIKE 'products/' || product_id || '/initiatives/' || initiative_id || '/%'
        )
    )
);

CREATE INDEX IF NOT EXISTS idx_scoped_binary_objects_scope
    ON scoped_binary_objects(product_id, initiative_id, scope_kind);

-- 3. Idempotent Legacy Workspace Seeding
INSERT INTO products (
    id, name, slug, description, lifecycle_state, is_legacy,
    created_at, created_by, updated_at, archived_at, archived_by, archive_rationale
) VALUES (
    'LEGACY-UNSCOPED-PRODUCT',
    'Legacy Unscoped Product',
    'legacy-unscoped-product',
    'Explicit read-only container for legacy unscoped planning records created prior to Product scoping.',
    'ARCHIVED',
    TRUE,
    '2025-01-01T00:00:00.000Z',
    'system:legacy-migration',
    '2025-01-01T00:00:00.000Z',
    '2025-01-01T00:00:00.000Z',
    'system:legacy-migration',
    'Legacy unscoped records are read-only until explicitly migrated.'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO initiatives (
    id, product_id, name, slug, description, lifecycle_state, is_legacy,
    created_at, created_by, updated_at, archived_at, archived_by, archive_rationale
) VALUES (
    'LEGACY-UNSCOPED-INITIATIVE',
    'LEGACY-UNSCOPED-PRODUCT',
    'Legacy Unscoped Initiative',
    'legacy-unscoped-initiative',
    'Explicit read-only container for legacy unscoped initiative records created prior to Initiative scoping.',
    'ARCHIVED',
    TRUE,
    '2025-01-01T00:00:00.000Z',
    'system:legacy-migration',
    '2025-01-01T00:00:00.000Z',
    '2025-01-01T00:00:00.000Z',
    'system:legacy-migration',
    'Legacy unscoped records are read-only until explicitly migrated.'
) ON CONFLICT (id) DO NOTHING;

-- 4. PlanningScope tables: sources, source_revisions, policy_constraints, policy_constraint_revisions
ALTER TABLE sources
    ADD COLUMN IF NOT EXISTS product_id VARCHAR(255) REFERENCES products(id),
    ADD COLUMN IF NOT EXISTS initiative_id VARCHAR(255) REFERENCES initiatives(id),
    ADD COLUMN IF NOT EXISTS scope_kind VARCHAR(32);

UPDATE sources
SET product_id = 'LEGACY-UNSCOPED-PRODUCT',
    initiative_id = NULL,
    scope_kind = 'product'
WHERE product_id IS NULL OR scope_kind IS NULL;

ALTER TABLE sources
    ALTER COLUMN product_id SET NOT NULL,
    ALTER COLUMN scope_kind SET NOT NULL;

DO $$ BEGIN
    ALTER TABLE sources ADD CONSTRAINT chk_sources_scope_consistency CHECK (
        (scope_kind = 'product' AND initiative_id IS NULL)
        OR (scope_kind = 'initiative' AND initiative_id IS NOT NULL)
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_sources_scope ON sources(product_id, initiative_id, scope_kind);

ALTER TABLE source_revisions
    ADD COLUMN IF NOT EXISTS product_id VARCHAR(255) REFERENCES products(id),
    ADD COLUMN IF NOT EXISTS initiative_id VARCHAR(255) REFERENCES initiatives(id),
    ADD COLUMN IF NOT EXISTS scope_kind VARCHAR(32);

UPDATE source_revisions
SET product_id = 'LEGACY-UNSCOPED-PRODUCT',
    initiative_id = NULL,
    scope_kind = 'product'
WHERE product_id IS NULL OR scope_kind IS NULL;

ALTER TABLE source_revisions
    ALTER COLUMN product_id SET NOT NULL,
    ALTER COLUMN scope_kind SET NOT NULL;

DO $$ BEGIN
    ALTER TABLE source_revisions ADD CONSTRAINT chk_source_revisions_scope_consistency CHECK (
        (scope_kind = 'product' AND initiative_id IS NULL)
        OR (scope_kind = 'initiative' AND initiative_id IS NOT NULL)
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_source_revisions_scope
    ON source_revisions(product_id, initiative_id, scope_kind);

ALTER TABLE policy_constraints
    ADD COLUMN IF NOT EXISTS product_id VARCHAR(255) REFERENCES products(id),
    ADD COLUMN IF NOT EXISTS initiative_id VARCHAR(255) REFERENCES initiatives(id),
    ADD COLUMN IF NOT EXISTS scope_kind VARCHAR(32);

UPDATE policy_constraints
SET product_id = 'LEGACY-UNSCOPED-PRODUCT',
    initiative_id = NULL,
    scope_kind = 'product'
WHERE product_id IS NULL OR scope_kind IS NULL;

ALTER TABLE policy_constraints
    ALTER COLUMN product_id SET NOT NULL,
    ALTER COLUMN scope_kind SET NOT NULL;

DO $$ BEGIN
    ALTER TABLE policy_constraints ADD CONSTRAINT chk_policy_constraints_scope_consistency CHECK (
        (scope_kind = 'product' AND initiative_id IS NULL)
        OR (scope_kind = 'initiative' AND initiative_id IS NOT NULL)
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_policy_constraints_scope
    ON policy_constraints(product_id, initiative_id, scope_kind);

ALTER TABLE policy_constraint_revisions
    ADD COLUMN IF NOT EXISTS product_id VARCHAR(255) REFERENCES products(id),
    ADD COLUMN IF NOT EXISTS initiative_id VARCHAR(255) REFERENCES initiatives(id),
    ADD COLUMN IF NOT EXISTS scope_kind VARCHAR(32);

UPDATE policy_constraint_revisions
SET product_id = 'LEGACY-UNSCOPED-PRODUCT',
    initiative_id = NULL,
    scope_kind = 'product'
WHERE product_id IS NULL OR scope_kind IS NULL;

ALTER TABLE policy_constraint_revisions
    ALTER COLUMN product_id SET NOT NULL,
    ALTER COLUMN scope_kind SET NOT NULL;

DO $$ BEGIN
    ALTER TABLE policy_constraint_revisions ADD CONSTRAINT chk_policy_constraint_revisions_scope_consistency CHECK (
        (scope_kind = 'product' AND initiative_id IS NULL)
        OR (scope_kind = 'initiative' AND initiative_id IS NOT NULL)
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_policy_constraint_revisions_scope
    ON policy_constraint_revisions(product_id, initiative_id, scope_kind);

-- 5. InitiativeScope tables
ALTER TABLE requirements
    ADD COLUMN IF NOT EXISTS product_id VARCHAR(255) REFERENCES products(id),
    ADD COLUMN IF NOT EXISTS initiative_id VARCHAR(255) REFERENCES initiatives(id);

UPDATE requirements
SET product_id = 'LEGACY-UNSCOPED-PRODUCT',
    initiative_id = 'LEGACY-UNSCOPED-INITIATIVE'
WHERE product_id IS NULL OR initiative_id IS NULL;

ALTER TABLE requirements
    ALTER COLUMN product_id SET NOT NULL,
    ALTER COLUMN initiative_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_requirements_scope ON requirements(product_id, initiative_id);

ALTER TABLE requirement_revisions
    ADD COLUMN IF NOT EXISTS product_id VARCHAR(255) REFERENCES products(id),
    ADD COLUMN IF NOT EXISTS initiative_id VARCHAR(255) REFERENCES initiatives(id);

UPDATE requirement_revisions
SET product_id = 'LEGACY-UNSCOPED-PRODUCT',
    initiative_id = 'LEGACY-UNSCOPED-INITIATIVE'
WHERE product_id IS NULL OR initiative_id IS NULL;

ALTER TABLE requirement_revisions
    ALTER COLUMN product_id SET NOT NULL,
    ALTER COLUMN initiative_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_requirement_revisions_scope
    ON requirement_revisions(product_id, initiative_id);

ALTER TABLE candidate_findings
    ADD COLUMN IF NOT EXISTS product_id VARCHAR(255) REFERENCES products(id),
    ADD COLUMN IF NOT EXISTS initiative_id VARCHAR(255) REFERENCES initiatives(id);

UPDATE candidate_findings
SET product_id = 'LEGACY-UNSCOPED-PRODUCT',
    initiative_id = 'LEGACY-UNSCOPED-INITIATIVE'
WHERE product_id IS NULL OR initiative_id IS NULL;

ALTER TABLE candidate_findings
    ALTER COLUMN product_id SET NOT NULL,
    ALTER COLUMN initiative_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_candidate_findings_scope
    ON candidate_findings(product_id, initiative_id);

ALTER TABLE reconciliation_records
    ADD COLUMN IF NOT EXISTS product_id VARCHAR(255) REFERENCES products(id),
    ADD COLUMN IF NOT EXISTS initiative_id VARCHAR(255) REFERENCES initiatives(id);

UPDATE reconciliation_records
SET product_id = 'LEGACY-UNSCOPED-PRODUCT',
    initiative_id = 'LEGACY-UNSCOPED-INITIATIVE'
WHERE product_id IS NULL OR initiative_id IS NULL;

ALTER TABLE reconciliation_records
    ALTER COLUMN product_id SET NOT NULL,
    ALTER COLUMN initiative_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_reconciliation_records_scope
    ON reconciliation_records(product_id, initiative_id);

ALTER TABLE baselines
    ADD COLUMN IF NOT EXISTS product_id VARCHAR(255) REFERENCES products(id),
    ADD COLUMN IF NOT EXISTS initiative_id VARCHAR(255) REFERENCES initiatives(id);

UPDATE baselines
SET product_id = 'LEGACY-UNSCOPED-PRODUCT',
    initiative_id = 'LEGACY-UNSCOPED-INITIATIVE'
WHERE product_id IS NULL OR initiative_id IS NULL;

ALTER TABLE baselines
    ALTER COLUMN product_id SET NOT NULL,
    ALTER COLUMN initiative_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_baselines_scope ON baselines(product_id, initiative_id);

ALTER TABLE engineering_decisions
    ADD COLUMN IF NOT EXISTS product_id VARCHAR(255) REFERENCES products(id),
    ADD COLUMN IF NOT EXISTS initiative_id VARCHAR(255) REFERENCES initiatives(id);

UPDATE engineering_decisions
SET product_id = 'LEGACY-UNSCOPED-PRODUCT',
    initiative_id = 'LEGACY-UNSCOPED-INITIATIVE'
WHERE product_id IS NULL OR initiative_id IS NULL;

ALTER TABLE engineering_decisions
    ALTER COLUMN product_id SET NOT NULL,
    ALTER COLUMN initiative_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_engineering_decisions_scope
    ON engineering_decisions(product_id, initiative_id);

ALTER TABLE projections
    ADD COLUMN IF NOT EXISTS product_id VARCHAR(255) REFERENCES products(id),
    ADD COLUMN IF NOT EXISTS initiative_id VARCHAR(255) REFERENCES initiatives(id);

UPDATE projections
SET product_id = 'LEGACY-UNSCOPED-PRODUCT',
    initiative_id = 'LEGACY-UNSCOPED-INITIATIVE'
WHERE product_id IS NULL OR initiative_id IS NULL;

ALTER TABLE projections
    ALTER COLUMN product_id SET NOT NULL,
    ALTER COLUMN initiative_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_projections_scope ON projections(product_id, initiative_id);

ALTER TABLE stories
    ADD COLUMN IF NOT EXISTS product_id VARCHAR(255) REFERENCES products(id),
    ADD COLUMN IF NOT EXISTS initiative_id VARCHAR(255) REFERENCES initiatives(id);

UPDATE stories
SET product_id = 'LEGACY-UNSCOPED-PRODUCT',
    initiative_id = 'LEGACY-UNSCOPED-INITIATIVE'
WHERE product_id IS NULL OR initiative_id IS NULL;

ALTER TABLE stories
    ALTER COLUMN product_id SET NOT NULL,
    ALTER COLUMN initiative_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_stories_scope ON stories(product_id, initiative_id);

ALTER TABLE backlog_export_mappings
    ADD COLUMN IF NOT EXISTS product_id VARCHAR(255) REFERENCES products(id),
    ADD COLUMN IF NOT EXISTS initiative_id VARCHAR(255) REFERENCES initiatives(id);

UPDATE backlog_export_mappings
SET product_id = 'LEGACY-UNSCOPED-PRODUCT',
    initiative_id = 'LEGACY-UNSCOPED-INITIATIVE'
WHERE product_id IS NULL OR initiative_id IS NULL;

ALTER TABLE backlog_export_mappings
    ALTER COLUMN product_id SET NOT NULL,
    ALTER COLUMN initiative_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_backlog_export_mappings_scope
    ON backlog_export_mappings(product_id, initiative_id);

ALTER TABLE backlog_export_history
    ADD COLUMN IF NOT EXISTS product_id VARCHAR(255) REFERENCES products(id),
    ADD COLUMN IF NOT EXISTS initiative_id VARCHAR(255) REFERENCES initiatives(id);

UPDATE backlog_export_history
SET product_id = 'LEGACY-UNSCOPED-PRODUCT',
    initiative_id = 'LEGACY-UNSCOPED-INITIATIVE'
WHERE product_id IS NULL OR initiative_id IS NULL;

ALTER TABLE backlog_export_history
    ALTER COLUMN product_id SET NOT NULL,
    ALTER COLUMN initiative_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_backlog_export_history_scope
    ON backlog_export_history(product_id, initiative_id);
