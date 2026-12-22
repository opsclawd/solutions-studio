-- Migration 021: Business-Value Priorities, Prerequisite Dependencies, and Product-Scoped Decision Queue (#136)

-- 1. Widen clarification_proposals & founder_decision_records to support ProductScope (initiative_id IS NULL)
ALTER TABLE clarification_proposals
  ALTER COLUMN initiative_id DROP NOT NULL;

ALTER TABLE clarification_proposals
  DROP CONSTRAINT IF EXISTS chk_clarification_proposals_non_legacy;

ALTER TABLE clarification_proposals
  ADD CONSTRAINT chk_clarification_proposals_non_legacy CHECK (
    product_id <> 'LEGACY-UNSCOPED-PRODUCT'
    AND (initiative_id IS NULL OR initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE')
  );

ALTER TABLE clarification_proposals
  ADD COLUMN IF NOT EXISTS affected_feature_ids JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_clarification_proposals_product_scope_status
  ON clarification_proposals (product_id, status)
  WHERE initiative_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_clarification_proposals_product_scope_group
  ON clarification_proposals (product_id, group_key)
  WHERE initiative_id IS NULL;

ALTER TABLE founder_decision_records
  ALTER COLUMN initiative_id DROP NOT NULL;

ALTER TABLE founder_decision_records
  DROP CONSTRAINT IF EXISTS chk_founder_decision_non_legacy;

ALTER TABLE founder_decision_records
  ADD CONSTRAINT chk_founder_decision_non_legacy CHECK (
    product_id <> 'LEGACY-UNSCOPED-PRODUCT'
    AND (initiative_id IS NULL OR initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE')
  );

ALTER TABLE founder_decision_records
  ADD COLUMN IF NOT EXISTS affected_feature_ids JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_founder_decision_records_product_scope
  ON founder_decision_records (product_id, decided_at DESC)
  WHERE initiative_id IS NULL;

-- 2. Founder-supplied product business goals
CREATE TABLE IF NOT EXISTS product_business_goals (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  target_outcome TEXT NOT NULL,
  importance TEXT NOT NULL CHECK (importance IN ('primary', 'secondary', 'supporting')),
  rank INTEGER NOT NULL CHECK (rank >= 1),
  explicit_constraints_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  source_evidence_ref_json JSONB NULL,
  lifecycle_state TEXT NOT NULL CHECK (lifecycle_state IN ('active', 'archived')),
  version INTEGER NOT NULL CHECK (version >= 1),
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  archived_at TIMESTAMPTZ NULL,
  archived_by TEXT NULL,
  archive_rationale TEXT NULL,
  CONSTRAINT chk_pbg_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT')
);

CREATE INDEX IF NOT EXISTS idx_pbg_product_state_rank
  ON product_business_goals (product_id, lifecycle_state, rank ASC, id ASC);

-- 3. Priority & dependency proposal runs
CREATE TABLE IF NOT EXISTS priority_proposal_runs (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  background_job_id TEXT NULL REFERENCES background_jobs(id),
  context_manifest_id TEXT NOT NULL,
  context_manifest_hash TEXT NOT NULL,
  pinned_goal_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  pinned_feature_revision_map_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  pinned_alignment_run_id TEXT NULL,
  input_digest TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
  summary TEXT NOT NULL,
  model_provider TEXT NULL,
  model_id TEXT NULL,
  omission_disclosures_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  missing_evidence_disclosures_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  emitted_proposal_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  graph_digest TEXT NULL,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ NULL,
  CONSTRAINT chk_ppr_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT')
);

CREATE INDEX IF NOT EXISTS idx_ppr_product_digest
  ON priority_proposal_runs (product_id, input_digest, status);

CREATE INDEX IF NOT EXISTS idx_ppr_product_created
  ON priority_proposal_runs (product_id, created_at DESC);

-- 4. Feature priority records & immutable revisions
CREATE TABLE IF NOT EXISTS feature_priority_records (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  feature_id TEXT NOT NULL,
  active_revision_id TEXT NOT NULL,
  pending_revision_id TEXT NULL,
  latest_ai_revision_id TEXT NULL,
  latest_revision_number INTEGER NOT NULL CHECK (latest_revision_number >= 1),
  authority TEXT NOT NULL CHECK (authority IN ('ai-advisory', 'founder-approved')),
  approved_by TEXT NULL,
  approved_by_name TEXT NULL,
  approved_at TIMESTAMPTZ NULL,
  approved_revision_id TEXT NULL,
  version INTEGER NOT NULL CHECK (version >= 1),
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT fk_fpr_feature_product FOREIGN KEY (product_id, feature_id) REFERENCES feature_inventory_items(product_id, id) ON DELETE CASCADE,
  CONSTRAINT uq_fpr_product_feature UNIQUE (product_id, feature_id),
  CONSTRAINT uq_fpr_product_id UNIQUE (product_id, id),
  CONSTRAINT chk_fpr_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT')
);

CREATE INDEX IF NOT EXISTS idx_fpr_product_updated
  ON feature_priority_records (product_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS feature_priority_revisions (
  id TEXT PRIMARY KEY,
  priority_id TEXT NOT NULL REFERENCES feature_priority_records(id) ON DELETE CASCADE,
  feature_id TEXT NOT NULL,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
  supersedes_revision_id TEXT NULL,
  revision_origin TEXT NOT NULL CHECK (revision_origin IN ('ai-recommended', 'founder-set', 'founder-approved-ai', 'founder-deferred')),
  authority TEXT NOT NULL CHECK (authority IN ('ai-advisory', 'founder-approved')),
  priority_tier TEXT NOT NULL CHECK (priority_tier IN ('must-have', 'high', 'medium', 'low', 'deferred')),
  proposed_rank INTEGER NULL CHECK (proposed_rank IS NULL OR proposed_rank >= 1),
  qualitative_effort TEXT NOT NULL CHECK (qualitative_effort IN ('xs', 's', 'm', 'l', 'xl', 'unknown')),
  uncertainty_level TEXT NOT NULL CHECK (uncertainty_level IN ('low', 'medium', 'high')),
  confidence TEXT NOT NULL CHECK (confidence IN ('high', 'medium', 'low')),
  rationale TEXT NOT NULL,
  scoring_dimensions_json JSONB NOT NULL,
  missing_evidence_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  explicit_assumptions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  source_priority_snapshot_json JSONB NULL,
  pinned_feature_revision_id TEXT NOT NULL,
  pinned_feature_content_digest TEXT NOT NULL,
  pinned_alignment_revision_id TEXT NULL,
  context_manifest_id TEXT NULL,
  proposal_run_id TEXT NULL,
  content_digest TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_by_actor_type TEXT NOT NULL CHECK (created_by_actor_type IN ('human', 'system', 'agent')),
  created_at TIMESTAMPTZ NOT NULL,
  change_summary TEXT NULL,
  CONSTRAINT fk_fprev_priority_product FOREIGN KEY (product_id, priority_id) REFERENCES feature_priority_records(product_id, id) ON DELETE CASCADE,
  CONSTRAINT uq_fprev_priority_revnum UNIQUE (priority_id, revision_number),
  CONSTRAINT chk_fprev_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT')
);

CREATE INDEX IF NOT EXISTS idx_fprev_priority_rev
  ON feature_priority_revisions (priority_id, revision_number DESC);

-- 5. Typed directed dependency edges & immutable revisions
CREATE TABLE IF NOT EXISTS feature_dependency_edges (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  prerequisite_feature_id TEXT NOT NULL,
  dependent_feature_id TEXT NOT NULL,
  edge_type TEXT NOT NULL CHECK (edge_type IN ('hard-prerequisite', 'enabling-capability', 'data-or-contract', 'policy-or-compliance', 'soft-synergy')),
  status TEXT NOT NULL CHECK (status IN ('proposed', 'accepted', 'rejected', 'superseded')),
  authority TEXT NOT NULL CHECK (authority IN ('ai-advisory', 'founder-approved')),
  active_revision_id TEXT NOT NULL,
  latest_revision_number INTEGER NOT NULL CHECK (latest_revision_number >= 1),
  approved_by TEXT NULL,
  approved_at TIMESTAMPTZ NULL,
  version INTEGER NOT NULL CHECK (version >= 1),
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT fk_fde_prereq_feature FOREIGN KEY (product_id, prerequisite_feature_id) REFERENCES feature_inventory_items(product_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_fde_dep_feature FOREIGN KEY (product_id, dependent_feature_id) REFERENCES feature_inventory_items(product_id, id) ON DELETE CASCADE,
  CONSTRAINT chk_fde_no_self_edge CHECK (prerequisite_feature_id <> dependent_feature_id),
  CONSTRAINT uq_fde_product_id UNIQUE (product_id, id),
  CONSTRAINT chk_fde_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT')
);

CREATE INDEX IF NOT EXISTS idx_fde_product_status
  ON feature_dependency_edges (product_id, status, prerequisite_feature_id, dependent_feature_id);

CREATE TABLE IF NOT EXISTS feature_dependency_edge_revisions (
  id TEXT PRIMARY KEY,
  edge_id TEXT NOT NULL REFERENCES feature_dependency_edges(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
  supersedes_revision_id TEXT NULL,
  revision_origin TEXT NOT NULL CHECK (revision_origin IN ('ai-proposed', 'founder-authored', 'founder-reviewed')),
  authority TEXT NOT NULL CHECK (authority IN ('ai-advisory', 'founder-approved')),
  status TEXT NOT NULL CHECK (status IN ('proposed', 'accepted', 'rejected', 'superseded')),
  edge_type TEXT NOT NULL CHECK (edge_type IN ('hard-prerequisite', 'enabling-capability', 'data-or-contract', 'policy-or-compliance', 'soft-synergy')),
  rationale TEXT NOT NULL,
  evidence_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  missing_evidence_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  confidence TEXT NOT NULL CHECK (confidence IN ('high', 'medium', 'low')),
  proposal_run_id TEXT NULL,
  content_digest TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_by_actor_type TEXT NOT NULL CHECK (created_by_actor_type IN ('human', 'system', 'agent')),
  created_at TIMESTAMPTZ NOT NULL,
  change_summary TEXT NULL,
  CONSTRAINT fk_fderev_edge_product FOREIGN KEY (product_id, edge_id) REFERENCES feature_dependency_edges(product_id, id) ON DELETE CASCADE,
  CONSTRAINT uq_fderev_edge_revnum UNIQUE (edge_id, revision_number),
  CONSTRAINT chk_fderev_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT')
);

CREATE INDEX IF NOT EXISTS idx_fderev_edge_rev
  ON feature_dependency_edge_revisions (edge_id, revision_number DESC);

-- 6. Priority & dependency conflicts
CREATE TABLE IF NOT EXISTS priority_conflict_records (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  proposal_run_id TEXT NULL,
  conflict_kind TEXT NOT NULL CHECK (conflict_kind IN ('cycle-detected', 'priority-goal-conflict', 'source-priority-conflict', 'prerequisite-ordering-conflict', 'unsupported-financial-assumption')),
  status TEXT NOT NULL CHECK (status IN ('open', 'resolved', 'dismissed')),
  affected_feature_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  affected_edge_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  cycle_path_json JSONB NULL,
  title TEXT NOT NULL,
  rationale TEXT NOT NULL,
  remediation_options_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  linked_decision_proposal_id TEXT NULL,
  resolution_notes TEXT NULL,
  resolved_by TEXT NULL,
  resolved_at TIMESTAMPTZ NULL,
  version INTEGER NOT NULL CHECK (version >= 1),
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT chk_pcr_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT')
);

CREATE INDEX IF NOT EXISTS idx_pcr_product_status
  ON priority_conflict_records (product_id, status, created_at DESC);
