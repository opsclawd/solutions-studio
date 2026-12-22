-- Migration 020: Existing-Capability and Backlog Alignment (#135)

CREATE TABLE IF NOT EXISTS capability_alignment_runs (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  background_job_id TEXT NOT NULL REFERENCES background_jobs(id),
  requested_repository_id TEXT,
  requested_repository_snapshot_id TEXT,
  requested_feature_ids_json TEXT,
  force_realign BOOLEAN NOT NULL DEFAULT FALSE,
  resolved_repository_id TEXT,
  resolved_repository_snapshot_id TEXT,
  snapshot_availability TEXT NOT NULL CHECK (snapshot_availability IN ('complete', 'partial', 'inaccessible', 'no-repository', 'no-snapshot')),
  input_digest TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
  summary_json TEXT NOT NULL,
  model_metadata_json TEXT NOT NULL,
  uncertainty_disclosures_json TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  error_message TEXT,
  CONSTRAINT chk_carun_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT')
);

CREATE INDEX IF NOT EXISTS idx_carun_product_digest
  ON capability_alignment_runs(product_id, input_digest, status);

CREATE INDEX IF NOT EXISTS idx_carun_product_created
  ON capability_alignment_runs(product_id, created_at DESC);

CREATE TABLE IF NOT EXISTS feature_alignment_records (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  feature_id TEXT NOT NULL,
  repository_key TEXT NOT NULL,
  repository_id TEXT,
  active_revision_id TEXT NOT NULL,
  pending_revision_id TEXT,
  latest_revision_number INTEGER NOT NULL CHECK (latest_revision_number >= 1),
  authority TEXT NOT NULL CHECK (authority IN ('ai-advisory', 'founder-approved')),
  approved_by TEXT,
  approved_by_name TEXT,
  approved_at TIMESTAMPTZ,
  approved_revision_id TEXT,
  version INTEGER NOT NULL CHECK (version >= 1),
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT fk_alignment_feature_product FOREIGN KEY (product_id, feature_id) REFERENCES feature_inventory_items(product_id, id) ON DELETE CASCADE,
  CONSTRAINT uq_feature_alignment_product_feature_repo UNIQUE (product_id, feature_id, repository_key),
  CONSTRAINT uq_feature_alignment_product_id UNIQUE (product_id, id),
  CONSTRAINT chk_feature_alignment_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT')
);

CREATE INDEX IF NOT EXISTS idx_feature_alignment_product_feature
  ON feature_alignment_records(product_id, feature_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS feature_alignment_revisions (
  id TEXT PRIMARY KEY,
  alignment_id TEXT NOT NULL REFERENCES feature_alignment_records(id) ON DELETE CASCADE,
  feature_id TEXT NOT NULL,
  product_id TEXT NOT NULL REFERENCES products(id),
  revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
  supersedes_revision_id TEXT,
  revision_origin TEXT NOT NULL CHECK (revision_origin IN ('ai-aligned', 'founder-overridden')),
  authority TEXT NOT NULL CHECK (authority IN ('ai-advisory', 'founder-approved')),
  classification TEXT NOT NULL CHECK (classification IN ('implemented', 'partial', 'planned', 'new', 'unknown')),
  confidence TEXT NOT NULL CHECK (confidence IN ('high', 'medium', 'low')),
  rationale TEXT NOT NULL,
  gaps_json TEXT NOT NULL,
  suggested_delta TEXT,
  uncertainty_reasons_json TEXT NOT NULL,
  citations_json TEXT NOT NULL,
  disagreements_json TEXT NOT NULL,
  aligned_feature_revision_id TEXT NOT NULL,
  aligned_feature_content_digest TEXT NOT NULL,
  repository_id TEXT,
  repository_snapshot_id TEXT,
  pinned_commit_sha TEXT,
  pinned_issues_snapshot_hash TEXT,
  pinned_pull_requests_snapshot_hash TEXT,
  snapshot_availability TEXT NOT NULL CHECK (snapshot_availability IN ('complete', 'partial', 'inaccessible', 'no-repository', 'no-snapshot')),
  alignment_run_id TEXT REFERENCES capability_alignment_runs(id),
  content_digest TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_by_actor_type TEXT NOT NULL CHECK (created_by_actor_type IN ('human', 'system', 'agent')),
  created_at TIMESTAMPTZ NOT NULL,
  change_summary TEXT,
  CONSTRAINT uq_alignment_revision_number UNIQUE (alignment_id, revision_number),
  CONSTRAINT chk_alignment_revision_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT')
);

CREATE INDEX IF NOT EXISTS idx_alignment_revisions_product_alignment
  ON feature_alignment_revisions(product_id, alignment_id, revision_number DESC);

CREATE TABLE IF NOT EXISTS feature_tracker_overlap_links (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  feature_id TEXT NOT NULL,
  repository_id TEXT NOT NULL,
  alignment_id TEXT NOT NULL,
  alignment_run_id TEXT REFERENCES capability_alignment_runs(id),
  tracker_kind TEXT NOT NULL CHECK (tracker_kind IN ('issue', 'pull_request')),
  tracker_number INTEGER NOT NULL CHECK (tracker_number >= 1),
  tracker_title TEXT NOT NULL,
  tracker_state TEXT NOT NULL,
  tracker_url TEXT NOT NULL,
  tracker_snapshot_hash TEXT,
  relationship_kind TEXT NOT NULL CHECK (relationship_kind IN ('possible-duplicate', 'partial-overlap', 'conflicting-work', 'related-pr', 'closed-issue-unverified')),
  detection_source TEXT NOT NULL CHECK (detection_source IN ('deterministic', 'ai', 'hybrid')),
  similarity_score DOUBLE PRECISION NOT NULL CHECK (similarity_score >= 0 AND similarity_score <= 1),
  ambiguous BOOLEAN NOT NULL DEFAULT FALSE,
  rationale TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'confirmed-overlap', 'kept-separate', 'conflict-acknowledged', 'dismissed')),
  resolved_by TEXT,
  resolved_at TIMESTAMPTZ,
  resolution_rationale TEXT,
  version INTEGER NOT NULL CHECK (version >= 1),
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT fk_tracker_overlap_feature_product FOREIGN KEY (product_id, feature_id) REFERENCES feature_inventory_items(product_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_tracker_overlap_alignment_product FOREIGN KEY (product_id, alignment_id) REFERENCES feature_alignment_records(product_id, id) ON DELETE CASCADE,
  CONSTRAINT uq_tracker_overlap_product_feature_repo_item UNIQUE (product_id, feature_id, repository_id, tracker_kind, tracker_number),
  CONSTRAINT chk_tracker_overlap_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT')
);

CREATE INDEX IF NOT EXISTS idx_tracker_overlaps_product_status
  ON feature_tracker_overlap_links(product_id, status, ambiguous);

CREATE INDEX IF NOT EXISTS idx_tracker_overlaps_alignment
  ON feature_tracker_overlap_links(product_id, alignment_id);
