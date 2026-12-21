-- Migration 007: Product knowledge intake source metadata and immutable revision provenance

ALTER TABLE sources
    ADD COLUMN IF NOT EXISTS title VARCHAR(200),
    ADD COLUMN IF NOT EXISTS category VARCHAR(64),
    ADD COLUMN IF NOT EXISTS description TEXT,
    ADD COLUMN IF NOT EXISTS created_by VARCHAR(255),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS updated_by VARCHAR(255);

DO $$ BEGIN
    ALTER TABLE sources ADD CONSTRAINT chk_sources_category CHECK (
        category IS NULL OR category IN (
            'business-strategy',
            'feature-intent',
            'customer-feedback',
            'policy',
            'architecture',
            'design',
            'other'
        )
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_sources_product_category
    ON sources(product_id, category);

ALTER TABLE source_revisions
    ADD COLUMN IF NOT EXISTS original_filename VARCHAR(255),
    ADD COLUMN IF NOT EXISTS mime_type VARCHAR(128),
    ADD COLUMN IF NOT EXISTS byte_count INTEGER,
    ADD COLUMN IF NOT EXISTS intake_method VARCHAR(32),
    ADD COLUMN IF NOT EXISTS captured_by VARCHAR(255);

DO $$ BEGIN
    ALTER TABLE source_revisions ADD CONSTRAINT chk_source_revisions_intake_method CHECK (
        intake_method IS NULL OR intake_method IN ('paste', 'upload')
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE source_revisions ADD CONSTRAINT chk_source_revisions_byte_count CHECK (
        byte_count IS NULL OR byte_count > 0
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
