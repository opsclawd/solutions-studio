-- Migration 023: Append-Only Roadmap Approval Audit Records and Initiative Selections (#138)

-- 1. Immutable Roadmap Approval Audit Records
CREATE TABLE IF NOT EXISTS roadmap_approval_audit_records (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  roadmap_id TEXT NOT NULL REFERENCES product_roadmaps(id) ON DELETE CASCADE,
  source_revision_id TEXT NOT NULL REFERENCES roadmap_revisions(id),
  approved_revision_id TEXT NOT NULL REFERENCES roadmap_revisions(id),
  revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
  input_digest TEXT NOT NULL,
  content_digest TEXT NOT NULL,
  graph_digest TEXT NOT NULL,
  approved_by TEXT NOT NULL,
  approved_by_name TEXT NULL,
  actor_type TEXT NOT NULL CHECK (actor_type = 'human'),
  approved_at TIMESTAMPTZ NOT NULL,
  rationale TEXT NULL,
  staleness_checked_at TIMESTAMPTZ NOT NULL,
  blocking_conflict_count INTEGER NOT NULL CHECK (blocking_conflict_count = 0),
  executable_epic_count INTEGER NOT NULL CHECK (executable_epic_count >= 0),
  deferred_feature_count INTEGER NOT NULL CHECK (deferred_feature_count >= 0),
  CONSTRAINT chk_raar_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT')
);

CREATE INDEX IF NOT EXISTS idx_raar_product_approved_at
  ON roadmap_approval_audit_records (product_id, approved_at DESC, id ASC);

-- 2. Immutable Initiative Roadmap & Direct-Epic Selections
CREATE TABLE IF NOT EXISTS initiative_roadmap_selections (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  initiative_id TEXT NOT NULL REFERENCES initiatives(id) ON DELETE CASCADE,
  origin_kind TEXT NOT NULL CHECK (origin_kind IN ('roadmap-epic', 'direct-epic')),
  target_repository_id TEXT NOT NULL REFERENCES registered_repositories(id),
  target_repository_slug TEXT NOT NULL,
  roadmap_id TEXT NULL REFERENCES product_roadmaps(id),
  roadmap_revision_id TEXT NULL REFERENCES roadmap_revisions(id),
  roadmap_revision_number INTEGER NULL CHECK (roadmap_revision_number IS NULL OR roadmap_revision_number >= 1),
  roadmap_content_digest TEXT NULL,
  roadmap_graph_digest TEXT NULL,
  roadmap_approval_audit_id TEXT NULL REFERENCES roadmap_approval_audit_records(id),
  roadmap_epic_id TEXT NULL,
  roadmap_epic_key TEXT NULL,
  roadmap_epic_title TEXT NULL,
  roadmap_epic_outcome TEXT NULL,
  founder_intent_summary TEXT NULL,
  pinned_feature_refs_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  selected_by TEXT NOT NULL,
  selected_by_name TEXT NULL,
  selected_by_actor_type TEXT NOT NULL CHECK (selected_by_actor_type = 'human'),
  selected_at TIMESTAMPTZ NOT NULL,
  rationale TEXT NULL,
  CONSTRAINT chk_irs_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT'),
  CONSTRAINT chk_irs_non_legacy_initiative CHECK (initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE')
);

CREATE INDEX IF NOT EXISTS idx_irs_product_selected_at
  ON initiative_roadmap_selections (product_id, selected_at DESC, id ASC);

CREATE INDEX IF NOT EXISTS idx_irs_product_initiative
  ON initiative_roadmap_selections (product_id, initiative_id, selected_at DESC, id ASC);

CREATE INDEX IF NOT EXISTS idx_irs_product_roadmap_epic
  ON initiative_roadmap_selections (product_id, roadmap_revision_id, roadmap_epic_id);
