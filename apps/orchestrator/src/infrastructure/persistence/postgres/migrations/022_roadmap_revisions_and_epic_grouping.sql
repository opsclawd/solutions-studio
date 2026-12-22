-- Migration 022: Append-Only Roadmap Revisions, Coherent Epic Grouping, and Cross-Repo Invariants (#137)

-- 1. Roadmap Generation Runs
CREATE TABLE IF NOT EXISTS roadmap_generation_runs (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  background_job_id TEXT NULL REFERENCES background_jobs(id),
  context_manifest_id TEXT NOT NULL,
  context_manifest_hash TEXT NOT NULL,
  pinned_feature_revision_map_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  pinned_priority_revision_map_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  pinned_dependency_edge_revision_map_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  pinned_alignment_run_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  pinned_alignment_revision_map_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  pinned_goal_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  pinned_repository_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  pinned_existing_initiative_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  input_digest TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
  summary TEXT NOT NULL,
  model_provider TEXT NULL,
  model_id TEXT NULL,
  omission_disclosures_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  missing_evidence_disclosures_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  emitted_proposal_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  produced_revision_id TEXT NULL,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ NULL,
  CONSTRAINT chk_rgr_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT')
);

CREATE INDEX IF NOT EXISTS idx_rgr_product_digest
  ON roadmap_generation_runs (product_id, input_digest, status);

CREATE INDEX IF NOT EXISTS idx_rgr_product_created
  ON roadmap_generation_runs (product_id, created_at DESC, id ASC);

-- 2. Product Roadmaps (single product-scoped pointer record with optimistic concurrency)
CREATE TABLE IF NOT EXISTS product_roadmaps (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL UNIQUE REFERENCES products(id) ON DELETE CASCADE,
  active_revision_id TEXT NOT NULL,
  approved_revision_id TEXT NULL,
  pending_revision_id TEXT NULL,
  latest_ai_revision_id TEXT NULL,
  latest_revision_number INTEGER NOT NULL CHECK (latest_revision_number >= 1),
  authority TEXT NOT NULL CHECK (authority IN ('ai-advisory', 'founder-approved')),
  approved_by TEXT NULL,
  approved_by_name TEXT NULL,
  approved_at TIMESTAMPTZ NULL,
  version INTEGER NOT NULL CHECK (version >= 1),
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT chk_pr_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT')
);

-- 3. Strictly Append-Only Immutable Roadmap Revisions (no mutable status column)
CREATE TABLE IF NOT EXISTS roadmap_revisions (
  id TEXT PRIMARY KEY,
  roadmap_id TEXT NOT NULL REFERENCES product_roadmaps(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
  supersedes_revision_id TEXT NULL REFERENCES roadmap_revisions(id),
  revision_origin TEXT NOT NULL CHECK (revision_origin IN ('ai-generated', 'founder-revised', 'founder-approved')),
  authority TEXT NOT NULL CHECK (authority IN ('ai-advisory', 'founder-approved')),
  generation_run_id TEXT NULL REFERENCES roadmap_generation_runs(id),
  context_manifest_id TEXT NULL,
  context_manifest_hash TEXT NULL,
  input_digest TEXT NOT NULL,
  content_digest TEXT NOT NULL,
  graph_digest TEXT NOT NULL,
  pinned_priority_revision_map_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  pinned_dependency_edge_revision_map_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  pinned_alignment_revision_map_json JSONB NULL,
  coverage_summary_json JSONB NOT NULL,
  created_by TEXT NOT NULL,
  created_by_actor_type TEXT NOT NULL CHECK (created_by_actor_type IN ('human', 'system', 'agent')),
  created_at TIMESTAMPTZ NOT NULL,
  change_summary TEXT NULL,
  CONSTRAINT uq_rr_roadmap_rev_num UNIQUE (roadmap_id, revision_number),
  CONSTRAINT chk_rr_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT'),
  CONSTRAINT chk_rr_supersedes_consistency CHECK (
    (revision_number = 1 AND supersedes_revision_id IS NULL)
    OR (revision_number > 1 AND supersedes_revision_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_rr_product_rev
  ON roadmap_revisions (product_id, revision_number DESC, id ASC);

-- 4. Roadmap Epics (each executable epic has exactly one registered target repository)
CREATE TABLE IF NOT EXISTS roadmap_epics (
  id TEXT NOT NULL,
  revision_id TEXT NOT NULL REFERENCES roadmap_revisions(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  initiative_id TEXT NOT NULL,
  initiative_binding TEXT NOT NULL CHECK (initiative_binding IN ('existing-initiative', 'proposed-new-initiative')),
  epic_key TEXT NOT NULL,
  title TEXT NOT NULL,
  outcome TEXT NOT NULL,
  rationale TEXT NOT NULL,
  epic_kind TEXT NOT NULL CHECK (epic_kind IN ('shared-foundation', 'feature-delivery', 'enabling-platform', 'hardening-or-compliance')),
  executability TEXT NOT NULL CHECK (executability IN ('executable', 'blocked-missing-repo', 'blocked-cross-repo')),
  target_repository_id TEXT NULL REFERENCES registered_repositories(id),
  target_repository_slug TEXT NULL,
  sequence_order INTEGER NOT NULL CHECK (sequence_order >= 1),
  release_wave INTEGER NOT NULL CHECK (release_wave >= 1),
  risk_level TEXT NOT NULL CHECK (risk_level IN ('low', 'medium', 'high')),
  risk_summary TEXT NOT NULL,
  source_evidence_refs_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  PRIMARY KEY (revision_id, id),
  CONSTRAINT uq_re_rev_initiative UNIQUE (revision_id, initiative_id),
  CONSTRAINT uq_re_rev_epic_key UNIQUE (revision_id, epic_key),
  CONSTRAINT uq_re_rev_sequence UNIQUE (revision_id, sequence_order),
  CONSTRAINT chk_re_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT'),
  CONSTRAINT chk_re_non_legacy_initiative CHECK (initiative_id <> 'LEGACY-UNSCOPED-INITIATIVE'),
  CONSTRAINT chk_re_executability_repo CHECK (
    (executability = 'executable' AND target_repository_id IS NOT NULL AND target_repository_slug IS NOT NULL)
    OR (executability <> 'executable' AND target_repository_id IS NULL AND target_repository_slug IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_re_revision_seq
  ON roadmap_epics (revision_id, sequence_order ASC);

-- 5. Feature-to-Epic Mappings (each feature mapped at most once per revision)
CREATE TABLE IF NOT EXISTS roadmap_epic_feature_mappings (
  id TEXT PRIMARY KEY,
  revision_id TEXT NOT NULL REFERENCES roadmap_revisions(id) ON DELETE CASCADE,
  epic_id TEXT NOT NULL,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  feature_id TEXT NOT NULL,
  feature_revision_id TEXT NOT NULL,
  feature_content_digest TEXT NOT NULL,
  role_in_epic TEXT NOT NULL CHECK (role_in_epic IN ('primary', 'supporting', 'foundation')),
  rationale TEXT NOT NULL,
  FOREIGN KEY (revision_id, epic_id) REFERENCES roadmap_epics(revision_id, id) ON DELETE CASCADE,
  CONSTRAINT uq_refm_rev_feature UNIQUE (revision_id, feature_id),
  CONSTRAINT chk_refm_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT')
);

CREATE INDEX IF NOT EXISTS idx_refm_epic
  ON roadmap_epic_feature_mappings (revision_id, epic_id);

-- 6. Epic-Level Dependencies (cross-repo dependencies cannot share execution batch)
CREATE TABLE IF NOT EXISTS roadmap_epic_dependencies (
  id TEXT PRIMARY KEY,
  revision_id TEXT NOT NULL REFERENCES roadmap_revisions(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  prerequisite_epic_id TEXT NOT NULL,
  dependent_epic_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('hard-prerequisite', 'shared-foundation', 'enabling-capability', 'data-or-contract', 'policy-or-compliance')),
  is_cross_repository BOOLEAN NOT NULL,
  can_share_execution_batch BOOLEAN NOT NULL,
  rationale TEXT NOT NULL,
  derived_from_feature_edge_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  derived_from_feature_edge_revision_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  FOREIGN KEY (revision_id, prerequisite_epic_id) REFERENCES roadmap_epics(revision_id, id) ON DELETE CASCADE,
  FOREIGN KEY (revision_id, dependent_epic_id) REFERENCES roadmap_epics(revision_id, id) ON DELETE CASCADE,
  CONSTRAINT chk_red_no_self_edge CHECK (prerequisite_epic_id <> dependent_epic_id),
  CONSTRAINT chk_red_cross_repo_batch CHECK (NOT (is_cross_repository AND can_share_execution_batch)),
  CONSTRAINT chk_red_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT')
);

CREATE INDEX IF NOT EXISTS idx_red_revision
  ON roadmap_epic_dependencies (revision_id);

-- 7. Unassigned / Deferred Features
CREATE TABLE IF NOT EXISTS roadmap_unassigned_features (
  id TEXT PRIMARY KEY,
  revision_id TEXT NOT NULL REFERENCES roadmap_revisions(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  feature_id TEXT NOT NULL,
  feature_revision_id TEXT NOT NULL,
  feature_content_digest TEXT NOT NULL,
  reason_kind TEXT NOT NULL CHECK (reason_kind IN ('deferred-in-inventory', 'deferred-by-priority', 'cross-repo-split-required', 'missing-target-repository', 'insufficient-evidence', 'unmapped-by-proposal')),
  rationale TEXT NOT NULL,
  blocking_conflict_id TEXT NULL,
  CONSTRAINT uq_ruf_rev_feature UNIQUE (revision_id, feature_id),
  CONSTRAINT chk_ruf_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT')
);

-- 8. Cross-Repository Work Flags
CREATE TABLE IF NOT EXISTS roadmap_cross_repo_flags (
  id TEXT PRIMARY KEY,
  revision_id TEXT NOT NULL REFERENCES roadmap_revisions(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('multi-repo-feature-split-required', 'cross-repo-epic-dependency', 'ambiguous-repository-target')),
  feature_id TEXT NULL,
  epic_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  repository_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  summary TEXT NOT NULL,
  remediation_guidance TEXT NOT NULL,
  CONSTRAINT chk_rcrf_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT')
);

-- 9. Roadmap Conflicts
CREATE TABLE IF NOT EXISTS roadmap_conflicts (
  id TEXT PRIMARY KEY,
  revision_id TEXT NOT NULL REFERENCES roadmap_revisions(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('multi-repo-feature-split-required', 'unassigned-prerequisite-dependency', 'feature-induced-epic-cycle', 'epic-dependency-cycle', 'sequence-order-inversion', 'missing-target-repository', 'cross-repo-epic-split-required')),
  severity TEXT NOT NULL CHECK (severity IN ('blocking', 'warning')),
  message TEXT NOT NULL,
  affected_epic_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  affected_feature_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  affected_edge_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  cycle_path_json JSONB NULL,
  remediation_options_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  clarification_proposal_id TEXT NULL,
  CONSTRAINT chk_rc_non_legacy_product CHECK (product_id <> 'LEGACY-UNSCOPED-PRODUCT')
);
