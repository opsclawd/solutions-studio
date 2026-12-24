-- 035_epic_handoff_packages.sql
-- Adds external design asset locators, approved source disclosure excerpts, and immutable versioned epic handoff packages (#147).

CREATE TABLE IF NOT EXISTS epic_external_design_asset_locators (
    id VARCHAR(255) PRIMARY KEY,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    candidate_id VARCHAR(255) NOT NULL REFERENCES epic_compilation_candidates(id) ON DELETE CASCADE,
    design_artifact_id VARCHAR(255) NOT NULL,
    design_revision_id VARCHAR(255) NOT NULL,
    asset_relative_path VARCHAR(255) NOT NULL,
    expected_content_hash VARCHAR(64) NOT NULL,
    pinned_at TIMESTAMPTZ NOT NULL,
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_epic_ext_locator_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT' AND initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE'
    ),
    CONSTRAINT uq_epic_ext_locator_asset UNIQUE (
        candidate_id,
        design_revision_id,
        asset_relative_path
    )
);

CREATE INDEX IF NOT EXISTS idx_epic_ext_locators_candidate
    ON epic_external_design_asset_locators(product_id, candidate_id, asset_relative_path ASC);

CREATE TABLE IF NOT EXISTS epic_approved_source_excerpts (
    id VARCHAR(255) PRIMARY KEY,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    candidate_id VARCHAR(255) NOT NULL REFERENCES epic_compilation_candidates(id) ON DELETE CASCADE,
    source_id VARCHAR(255) NOT NULL,
    source_revision_id VARCHAR(255) NOT NULL,
    excerpt_hash VARCHAR(64) NOT NULL,
    approved_at TIMESTAMPTZ NOT NULL,
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_epic_approved_excerpt_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT' AND initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE'
    )
);

CREATE INDEX IF NOT EXISTS idx_epic_approved_excerpts_candidate
    ON epic_approved_source_excerpts(product_id, candidate_id, approved_at DESC);

CREATE TABLE IF NOT EXISTS epic_handoff_packages (
    id VARCHAR(255) PRIMARY KEY,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    candidate_id VARCHAR(255) NOT NULL REFERENCES epic_compilation_candidates(id) ON DELETE CASCADE,
    candidate_version INTEGER NOT NULL CHECK (candidate_version >= 1),
    package_version INTEGER NOT NULL CHECK (package_version >= 1),
    package_kind VARCHAR(48) NOT NULL CHECK (
        package_kind IN ('executable-handoff-package', 'planning-only-specification')
    ),
    is_export_ready BOOLEAN NOT NULL,
    package_digest VARCHAR(64) NOT NULL,
    archive_object_key VARCHAR(512) NOT NULL,
    archive_sha256 VARCHAR(64) NOT NULL,
    archive_byte_count INTEGER NOT NULL CHECK (archive_byte_count >= 0),
    disclosure_preview_digest VARCHAR(64) NOT NULL,
    rendered_at TIMESTAMPTZ NOT NULL,
    rendered_by VARCHAR(255) NOT NULL,
    payload_json JSONB NOT NULL,
    CONSTRAINT chk_epic_handoff_pkg_non_legacy CHECK (
        product_id <> 'LEGACY-UNSCOPED-PRODUCT' AND initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE'
    ),
    CONSTRAINT uq_epic_handoff_pkg_digest UNIQUE (
        candidate_id,
        package_digest
    ),
    CONSTRAINT uq_epic_handoff_pkg_version UNIQUE (
        candidate_id,
        package_version
    )
);

CREATE INDEX IF NOT EXISTS idx_epic_handoff_pkg_candidate_ver
    ON epic_handoff_packages(product_id, candidate_id, package_version DESC);
