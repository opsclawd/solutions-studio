-- Migration 019: Grounded Feature Inventory & Deduplication (#134)

CREATE TABLE IF NOT EXISTS feature_extraction_runs (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  background_job_id TEXT NOT NULL REFERENCES background_jobs(id),
  context_manifest_id TEXT NOT NULL,
  context_manifest_hash TEXT NOT NULL,
  input_digest TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
  chunk_count INTEGER NOT NULL CHECK (chunk_count >= 0),
  processed_chunks INTEGER NOT NULL CHECK (processed_chunks >= 0),
  omission_disclosures_json TEXT NOT NULL,
  incomplete_evidence_warnings_json TEXT NOT NULL,
  summary_json TEXT NOT NULL,
  model_runtime_json TEXT,
  extractor_version TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  error_message TEXT,
  CONSTRAINT chk_ferun_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT')
);

CREATE INDEX IF NOT EXISTS idx_ferun_product_digest
  ON feature_extraction_runs(product_id, input_digest, status);

CREATE INDEX IF NOT EXISTS idx_ferun_product_created
  ON feature_extraction_runs(product_id, created_at DESC);

CREATE TABLE IF NOT EXISTS feature_inventory_items (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  stable_key TEXT NOT NULL,
  active_revision_id TEXT NOT NULL,
  pending_revision_id TEXT,
  latest_revision_number INTEGER NOT NULL CHECK (latest_revision_number >= 1),
  lifecycle_state TEXT NOT NULL CHECK (lifecycle_state IN ('proposed', 'accepted', 'deferred', 'rejected')),
  authority TEXT NOT NULL CHECK (authority IN ('ai-advisory', 'founder-approved')),
  approved_by TEXT,
  approved_by_name TEXT,
  approved_at TIMESTAMPTZ,
  approved_revision_id TEXT,
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  archived_at TIMESTAMPTZ,
  archived_by TEXT,
  archive_rationale TEXT,
  version INTEGER NOT NULL CHECK (version >= 1),
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT uq_feature_inventory_product_stable_key UNIQUE (product_id, stable_key),
  CONSTRAINT uq_feature_inventory_product_id UNIQUE (product_id, id),
  CONSTRAINT chk_feature_inventory_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT')
);

CREATE INDEX IF NOT EXISTS idx_feature_inventory_product_listing
  ON feature_inventory_items(product_id, archived, lifecycle_state, updated_at DESC);

CREATE TABLE IF NOT EXISTS feature_revisions (
  id TEXT PRIMARY KEY,
  feature_id TEXT NOT NULL REFERENCES feature_inventory_items(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id),
  revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
  supersedes_revision_id TEXT,
  revision_origin TEXT NOT NULL CHECK (revision_origin IN ('ai-extracted', 'founder-authored', 'founder-edited', 'founder-merged')),
  authority TEXT NOT NULL CHECK (authority IN ('ai-advisory', 'founder-approved')),
  title TEXT NOT NULL,
  concise_outcome TEXT NOT NULL,
  target_users_json TEXT NOT NULL,
  proposed_group TEXT,
  source_priority_json TEXT,
  confidence TEXT NOT NULL CHECK (confidence IN ('high', 'medium', 'low')),
  unknowns_json TEXT NOT NULL,
  evidence_json TEXT NOT NULL,
  extraction_run_id TEXT REFERENCES feature_extraction_runs(id),
  context_manifest_id TEXT,
  content_digest TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_by_actor_type TEXT NOT NULL CHECK (created_by_actor_type IN ('human', 'system', 'agent')),
  created_at TIMESTAMPTZ NOT NULL,
  change_summary TEXT,
  CONSTRAINT uq_feature_revision_number UNIQUE (feature_id, revision_number),
  CONSTRAINT chk_feature_revision_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT')
);

CREATE INDEX IF NOT EXISTS idx_feature_revisions_product_feature
  ON feature_revisions(product_id, feature_id, revision_number DESC);

CREATE TABLE IF NOT EXISTS feature_overlap_candidates (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  source_feature_id TEXT NOT NULL,
  target_feature_id TEXT NOT NULL,
  relationship_kind TEXT NOT NULL CHECK (relationship_kind IN ('exact-duplicate', 'near-duplicate', 'partial-overlap', 'conflicting-intent')),
  status TEXT NOT NULL CHECK (status IN ('open', 'confirmed-duplicate', 'merged', 'kept-separate', 'conflict-acknowledged', 'dismissed')),
  detection_source TEXT NOT NULL CHECK (detection_source IN ('deterministic-lexical', 'ai-semantic', 'hybrid', 'founder-flagged')),
  similarity_score DOUBLE PRECISION,
  rationale TEXT NOT NULL,
  evidence_json TEXT NOT NULL,
  extraction_run_id TEXT REFERENCES feature_extraction_runs(id),
  detected_at TIMESTAMPTZ NOT NULL,
  resolved_by TEXT,
  resolved_at TIMESTAMPTZ,
  resolution_rationale TEXT,
  CONSTRAINT fk_overlap_source_product FOREIGN KEY (product_id, source_feature_id) REFERENCES feature_inventory_items(product_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_overlap_target_product FOREIGN KEY (product_id, target_feature_id) REFERENCES feature_inventory_items(product_id, id) ON DELETE CASCADE,
  CONSTRAINT chk_overlap_distinct_features CHECK (source_feature_id <> target_feature_id),
  CONSTRAINT chk_overlap_canonical_pair CHECK (source_feature_id < target_feature_id),
  CONSTRAINT uq_overlap_product_pair_kind UNIQUE (product_id, source_feature_id, target_feature_id, relationship_kind),
  CONSTRAINT chk_overlap_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT')
);

CREATE INDEX IF NOT EXISTS idx_feature_overlaps_product_status
  ON feature_overlap_candidates(product_id, status, relationship_kind);
