-- Migration 008: Knowledge source revision lineage, active selection, and lifecycle archival

ALTER TABLE sources
    ADD COLUMN IF NOT EXISTS lifecycle_state VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN IF NOT EXISTS active_revision_id VARCHAR(255) REFERENCES source_revisions(id),
    ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS archived_by VARCHAR(255),
    ADD COLUMN IF NOT EXISTS archive_rationale TEXT;

DO $$ BEGIN
    ALTER TABLE sources ADD CONSTRAINT chk_sources_lifecycle_state CHECK (
        lifecycle_state IN ('ACTIVE', 'ARCHIVED')
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

UPDATE sources s
SET active_revision_id = (
    SELECT sr.id
    FROM source_revisions sr
    WHERE sr.source_id = s.id
    ORDER BY sr.revision DESC
    LIMIT 1
)
WHERE s.active_revision_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_sources_product_lifecycle
    ON sources(product_id, lifecycle_state);
