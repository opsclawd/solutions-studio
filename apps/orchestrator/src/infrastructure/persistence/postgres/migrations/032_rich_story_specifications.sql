-- 032_rich_story_specifications.sql
-- Adds rich normative story specifications, normative content hashes, and immutable story revision history (#144).

ALTER TABLE stories
    ADD COLUMN IF NOT EXISTS rich_specification JSONB,
    ADD COLUMN IF NOT EXISTS normative_content_hash VARCHAR(64);

CREATE TABLE IF NOT EXISTS story_revisions (
    id VARCHAR(255) PRIMARY KEY,
    story_id VARCHAR(255) NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
    version INTEGER NOT NULL CHECK (version >= 1),
    normative_content_hash VARCHAR(64),
    payload_json JSONB NOT NULL,
    edited_by VARCHAR(255),
    edit_rationale TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    product_id VARCHAR(255) NOT NULL REFERENCES products(id),
    initiative_id VARCHAR(255) NOT NULL REFERENCES initiatives(id),
    CONSTRAINT uq_story_revision_version UNIQUE (story_id, version, product_id, initiative_id)
);

CREATE INDEX IF NOT EXISTS idx_story_revisions_story
    ON story_revisions(product_id, initiative_id, story_id, version DESC);
