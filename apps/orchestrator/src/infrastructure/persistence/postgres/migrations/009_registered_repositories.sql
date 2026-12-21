-- Migration 009: Read-only Registered Repositories

CREATE TABLE IF NOT EXISTS registered_repositories (
    id VARCHAR(255) PRIMARY KEY,
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    provider VARCHAR(32) NOT NULL CHECK (provider IN ('github', 'gitlab', 'bitbucket', 'local', 'other')),
    repository_slug VARCHAR(255) NOT NULL,
    external_repository_id VARCHAR(255),
    default_branch VARCHAR(255),
    visibility VARCHAR(32) CHECK (visibility IS NULL OR visibility IN ('public', 'private', 'unknown')),
    access_mode VARCHAR(32) NOT NULL CHECK (access_mode = 'read-only'),
    status VARCHAR(32) NOT NULL CHECK (status IN ('ACTIVE', 'ARCHIVED')),
    refresh_status VARCHAR(32) NOT NULL DEFAULT 'PENDING' CHECK (refresh_status IN ('PENDING', 'VERIFIED', 'FAILED', 'STALE')),
    last_verified_at TIMESTAMPTZ,
    last_refreshed_at TIMESTAMPTZ,
    last_verified_commit_sha VARCHAR(40),
    last_refresh_error_code VARCHAR(128),
    last_refresh_error_message TEXT,
    registered_at TIMESTAMPTZ NOT NULL,
    registered_by VARCHAR(255) NOT NULL,
    archived_at TIMESTAMPTZ,
    archived_by VARCHAR(255),
    archive_rationale TEXT,
    CONSTRAINT chk_registered_repositories_non_legacy CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT'),
    CONSTRAINT chk_registered_repositories_archive_consistency CHECK (
        (status = 'ACTIVE' AND archived_at IS NULL AND archived_by IS NULL)
        OR (status = 'ARCHIVED' AND archived_at IS NOT NULL AND archived_by IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_registered_repositories_product_id
    ON registered_repositories(product_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_registered_repositories_active_slug
    ON registered_repositories(product_id, provider, LOWER(repository_slug))
    WHERE status = 'ACTIVE';
