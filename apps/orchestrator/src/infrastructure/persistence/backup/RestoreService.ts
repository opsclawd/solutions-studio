import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import type { ISqlDatabaseClient } from '../../../application/ports/persistence/ISqlDatabaseClient.js';
import type { IObjectStore } from '../../../application/ports/persistence/IObjectStore.js';
import type { IRequirementsRepository } from '../../../application/ports/persistence/IRequirementsRepository.js';
import { type BackupManifest, resolveSafeBlobPath } from './BackupService.js';
import {
  createRequirementRevisionId,
  createSourceRevisionId,
  createStoryId,
  createRequirementsBaselineId,
  createProductScope,
  LEGACY_PRODUCT_ID,
  LEGACY_INITIATIVE_ID
} from '@solutions-studio/domain';
import { columnsToInitiativeScope, columnsToPlanningScope } from '../scopePersistenceHelpers.js';

export interface RestoreOptions {
  readonly db: ISqlDatabaseClient;
  readonly objectStore: IObjectStore;
  readonly backupDir: string;
  readonly repo: IRequirementsRepository;
}

export interface RestoreVerificationResult {
  readonly verified: boolean;
  readonly checksumsVerified: boolean;
  readonly baselineCount: number;
  readonly verifiedProducts?: readonly string[];
  readonly verifiedInitiatives?: readonly string[];
  readonly verifiedScopedBinaryObjects?: readonly string[];
  readonly verifiedBaselines: readonly string[];
  readonly verifiedSourceRevisions: readonly string[];
  readonly verifiedProjections: readonly string[];
  readonly verifiedStories: readonly string[];
  readonly verifiedBacklogExportMappings?: readonly string[];
  readonly verifiedValidationRuns?: readonly string[];
  readonly verifiedGovernanceApprovals?: readonly string[];
  readonly errors: readonly string[];
}

export class BackupChecksumMismatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackupChecksumMismatchError';
  }
}

export class RestoreService {
  private readonly db: ISqlDatabaseClient;
  private readonly objectStore: IObjectStore;
  private readonly backupDir: string;
  private readonly repo: IRequirementsRepository;

  constructor(options: RestoreOptions) {
    this.db = options.db;
    this.objectStore = options.objectStore;
    this.backupDir = options.backupDir;
    this.repo = options.repo;
  }

  private async readManifest(): Promise<BackupManifest> {
    const manifestPath = path.join(this.backupDir, 'manifest.json');
    const text = await fs.readFile(manifestPath, 'utf8');
    return JSON.parse(text) as BackupManifest;
  }

  async verifyBackupIntegrity(): Promise<void> {
    const manifest = await this.readManifest();

    // 0. Verify manifest sha256Attestation
    const manifestPayload = {
      version: manifest.version,
      timestamp: manifest.timestamp,
      tables: manifest.tables,
      blobs: manifest.blobs
    };
    const computedAttestation = crypto
      .createHash('sha256')
      .update(JSON.stringify(manifestPayload))
      .digest('hex');
    if (computedAttestation !== manifest.sha256Attestation) {
      throw new BackupChecksumMismatchError(
        `Manifest attestation mismatch: expected '${manifest.sha256Attestation}', actual '${computedAttestation}'`
      );
    }

    // 1. Verify tables checksums and row counts
    for (const [tableName, meta] of Object.entries(manifest.tables)) {
      const tableFile = path.join(this.backupDir, 'tables', `${tableName}.json`);
      let text: string;
      try {
        text = await fs.readFile(tableFile, 'utf8');
      } catch (err) {
        throw new BackupChecksumMismatchError(
          `Backup table file missing for '${tableName}': ${(err as Error).message}`
        );
      }
      const actualSha256 = crypto.createHash('sha256').update(text).digest('hex');
      if (actualSha256 !== meta.sha256) {
        throw new BackupChecksumMismatchError(
          `Checksum mismatch for table '${tableName}': expected '${meta.sha256}', actual '${actualSha256}'`
        );
      }
      const parsedRows = JSON.parse(text);
      if (!Array.isArray(parsedRows) || parsedRows.length !== meta.count) {
        throw new BackupChecksumMismatchError(
          `Row count mismatch for table '${tableName}': expected ${meta.count}, actual ${parsedRows?.length}`
        );
      }
    }

    // 2. Verify blobs checksums and sizes with containment check
    for (const blobMeta of manifest.blobs) {
      const blobFile = resolveSafeBlobPath(path.join(this.backupDir, 'blobs'), blobMeta.key);
      let buf: Buffer;
      try {
        buf = await fs.readFile(blobFile);
      } catch (err) {
        throw new BackupChecksumMismatchError(
          `Backup blob file missing for '${blobMeta.key}': ${(err as Error).message}`
        );
      }
      const actualSha256 = crypto.createHash('sha256').update(buf).digest('hex');
      if (actualSha256 !== blobMeta.sha256) {
        throw new BackupChecksumMismatchError(
          `Checksum mismatch for blob '${blobMeta.key}': expected '${blobMeta.sha256}', actual '${actualSha256}'`
        );
      }
      if (buf.byteLength !== blobMeta.size) {
        throw new BackupChecksumMismatchError(
          `Size mismatch for blob '${blobMeta.key}': expected ${blobMeta.size} bytes, actual ${buf.byteLength} bytes`
        );
      }
    }
  }

  async restore(): Promise<RestoreVerificationResult> {
    // Step 1: Pre-restore verification
    let integrityVerified = false;
    await this.verifyBackupIntegrity();
    integrityVerified = true;
    const manifest = await this.readManifest();

    // Step 2: Phase 1 - Restore Blobs to ObjectStore (with containment and integrity verification)
    for (const blobMeta of manifest.blobs) {
      const blobFile = resolveSafeBlobPath(path.join(this.backupDir, 'blobs'), blobMeta.key);
      const buf = await fs.readFile(blobFile);
      await this.objectStore.putObject(blobMeta.key, buf);
    }

    // Step 3: Phase 2 - Restore Relational Database within a transaction
    // Truncate / delete all tables in reverse order
    await this.db.transaction(async (tx) => {
      await tx.exec(`
        DELETE FROM architecture_policy_idempotency;
        DELETE FROM architecture_policy_exceptions;
        DELETE FROM architecture_policy_revisions;
        DELETE FROM product_architecture_policies;
        DELETE FROM epic_sdlc_batch_manifests;
        DELETE FROM epic_export_runs;
        DELETE FROM epic_handoff_packages;
        DELETE FROM epic_approved_source_excerpts;
        DELETE FROM epic_external_design_asset_locators;
        DELETE FROM epic_candidate_approvals;
        DELETE FROM epic_acceptance_contracts;
        DELETE FROM epic_independent_reviews;
        DELETE FROM epic_story_set_revisions;
        DELETE FROM epic_conditional_artifact_plan_revisions;
        DELETE FROM epic_visual_intent_contract_revisions;
        DELETE FROM epic_visual_inspection_records;
        DELETE FROM epic_design_brief_revisions;
        DELETE FROM epic_shared_solution_design_revisions;
        DELETE FROM epic_greenfield_seed_evidence;
        DELETE FROM epic_architecture_foundation_revisions;
        DELETE FROM backlog_export_history;
        DELETE FROM backlog_export_mappings;
        DELETE FROM epic_candidate_confirmed_observations;
        DELETE FROM epic_behavioral_spec_revisions;
        DELETE FROM epic_compilation_stage_outputs;
        DELETE FROM epic_compilation_candidates;
        DELETE FROM initiative_roadmap_selections;
        DELETE FROM roadmap_approval_audit_records;
        DELETE FROM roadmap_conflicts;
        DELETE FROM roadmap_cross_repo_flags;
        DELETE FROM roadmap_unassigned_features;
        DELETE FROM roadmap_epic_dependencies;
        DELETE FROM roadmap_epic_feature_mappings;
        DELETE FROM roadmap_epics;
        DELETE FROM roadmap_revisions;
        DELETE FROM product_roadmaps;
        DELETE FROM roadmap_generation_runs;
        DELETE FROM priority_conflict_records;
        DELETE FROM feature_dependency_edge_revisions;
        DELETE FROM feature_dependency_edges;
        DELETE FROM feature_priority_revisions;
        DELETE FROM feature_priority_records;
        DELETE FROM priority_proposal_runs;
        DELETE FROM product_business_goals;
        DELETE FROM feature_tracker_overlap_links;
        DELETE FROM feature_alignment_revisions;
        DELETE FROM feature_alignment_records;
        DELETE FROM capability_alignment_runs;
        DELETE FROM feature_overlap_candidates;
        DELETE FROM feature_revisions;
        DELETE FROM feature_inventory_items;
        DELETE FROM feature_extraction_runs;
        DELETE FROM governance_approvals;
        DELETE FROM validation_runs;
        DELETE FROM evaluation_runs;
        DELETE FROM story_revisions;
        DELETE FROM stories;
        DELETE FROM projections;
        DELETE FROM engineering_decisions;
        DELETE FROM policy_constraint_revisions;
        DELETE FROM policy_constraints;
        DELETE FROM baselines;
        DELETE FROM discovery_reconciliation_runs;
        DELETE FROM reconciliation_records;
        DELETE FROM founder_decision_records;
        DELETE FROM clarification_remediation_paths;
        DELETE FROM clarification_proposals;
        DELETE FROM candidate_findings;
        DELETE FROM requirement_revisions;
        DELETE FROM requirements;
        DELETE FROM background_job_attempts;
        DELETE FROM background_jobs;
        DELETE FROM discovery_sessions;
        DELETE FROM context_manifests;
        DELETE FROM design_artifact_revisions;
        DELETE FROM design_artifacts;
        DELETE FROM scoped_binary_objects;
        UPDATE sources SET active_revision_id = NULL;
        DELETE FROM source_revisions;
        DELETE FROM sources;
        DELETE FROM initiatives;
        DELETE FROM repository_context_snapshots;
        DELETE FROM registered_repositories;
        DELETE FROM products;
        DELETE FROM schema_migrations;
      `);

      const tablesDir = path.join(this.backupDir, 'tables');

      // Helper to read table rows
      const loadRows = async (name: string): Promise<Record<string, unknown>[]> => {
        const p = path.join(tablesDir, `${name}.json`);
        try {
          const content = await fs.readFile(p, 'utf8');
          return JSON.parse(content) as Record<string, unknown>[];
        } catch {
          return [];
        }
      };

      // Helper to format jsonb columns
      const jsonCol = (val: unknown) =>
        val !== null && val !== undefined
          ? typeof val === 'object'
            ? JSON.stringify(val)
            : val
          : null;

      // 1. schema_migrations
      for (const row of await loadRows('schema_migrations')) {
        await tx.query(
          `INSERT INTO schema_migrations (version, name, checksum, applied_at)
           VALUES ($1, $2, $3, $4);`,
          [row.version, row.name, row.checksum, row.applied_at]
        );
      }

      // 1b. products
      const productRows = await loadRows('products');
      for (const row of productRows) {
        await tx.query(
          `INSERT INTO products (
             id, name, slug, description, lifecycle_state, is_legacy,
             created_at, created_by, updated_at, archived_at, archived_by, archive_rationale
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12);`,
          [
            row.id,
            row.name,
            row.slug,
            row.description ?? null,
            row.lifecycle_state,
            Boolean(row.is_legacy),
            row.created_at,
            row.created_by,
            row.updated_at,
            row.archived_at ?? null,
            row.archived_by ?? null,
            row.archive_rationale ?? null
          ]
        );
      }
      if (productRows.length === 0) {
        await tx.query(
          `INSERT INTO products (
             id, name, slug, description, lifecycle_state, is_legacy,
             created_at, created_by, updated_at, archived_at, archived_by, archive_rationale
           ) VALUES (
             'LEGACY-UNSCOPED-PRODUCT', 'Legacy Unscoped Product', 'legacy-unscoped-product',
             'Explicit read-only container for legacy unscoped planning records created prior to Product scoping.',
             'ARCHIVED', TRUE, '2025-01-01T00:00:00.000Z', 'system:legacy-migration',
             '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z', 'system:legacy-migration',
             'Legacy unscoped records are read-only until explicitly migrated.'
           ) ON CONFLICT (id) DO NOTHING;`
        );
      }

      // 1c. registered_repositories
      const registeredRepoRows = await loadRows('registered_repositories');
      for (const row of registeredRepoRows) {
        await tx.query(
          `INSERT INTO registered_repositories (
             id, product_id, provider, repository_slug, external_repository_id,
             default_branch, visibility, access_mode, status, refresh_status,
             last_verified_at, last_refreshed_at, last_verified_commit_sha,
             last_observed_commit_sha, last_observed_issues_snapshot_hash,
             last_observed_pull_requests_snapshot_hash, last_staleness_checked_at,
             last_refresh_error_code, last_refresh_error_message,
             registered_at, registered_by, archived_at, archived_by, archive_rationale
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24);`,
          [
            row.id,
            row.product_id,
            row.provider,
            row.repository_slug,
            row.external_repository_id ?? null,
            row.default_branch ?? null,
            row.visibility ?? null,
            row.access_mode ?? 'read-only',
            row.status,
            row.refresh_status ?? 'PENDING',
            row.last_verified_at ?? null,
            row.last_refreshed_at ?? null,
            row.last_verified_commit_sha ?? null,
            row.last_observed_commit_sha ?? null,
            row.last_observed_issues_snapshot_hash ?? null,
            row.last_observed_pull_requests_snapshot_hash ?? null,
            row.last_staleness_checked_at ?? null,
            row.last_refresh_error_code ?? null,
            row.last_refresh_error_message ?? null,
            row.registered_at,
            row.registered_by,
            row.archived_at ?? null,
            row.archived_by ?? null,
            row.archive_rationale ?? null
          ]
        );
      }

      // 1c-2. repository_context_snapshots (insert ancestors before children)
      const repoSnapshotRows = [...(await loadRows('repository_context_snapshots'))].sort(
        (a, b) => Number(a.sequence_number) - Number(b.sequence_number)
      );
      for (const row of repoSnapshotRows) {
        await tx.query(
          `INSERT INTO repository_context_snapshots (
             id, product_id, repository_id, provider, repository_slug, branch,
             commit_sha, sequence_number, previous_snapshot_id, captured_at, captured_by,
             manifest_digest, completeness, design_evidence_status, analysis_mode, payload_json
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::jsonb);`,
          [
            row.id,
            row.product_id,
            row.repository_id,
            row.provider,
            row.repository_slug,
            row.branch,
            row.commit_sha,
            row.sequence_number,
            row.previous_snapshot_id ?? null,
            row.captured_at,
            row.captured_by,
            row.manifest_digest,
            row.completeness,
            row.design_evidence_status,
            row.analysis_mode,
            jsonCol(row.payload_json)
          ]
        );
      }

      // 1d. initiatives
      const initiativeRows = await loadRows('initiatives');
      for (const row of initiativeRows) {
        await tx.query(
          `INSERT INTO initiatives (
             id, product_id, name, slug, description, lifecycle_state, selected_repository_id,
             is_legacy, created_at, created_by, updated_at, archived_at, archived_by, archive_rationale
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14);`,
          [
            row.id,
            row.product_id,
            row.name,
            row.slug,
            row.description ?? null,
            row.lifecycle_state,
            row.selected_repository_id ?? null,
            Boolean(row.is_legacy),
            row.created_at,
            row.created_by,
            row.updated_at,
            row.archived_at ?? null,
            row.archived_by ?? null,
            row.archive_rationale ?? null
          ]
        );
      }
      if (initiativeRows.length === 0) {
        await tx.query(
          `INSERT INTO initiatives (
             id, product_id, name, slug, description, lifecycle_state, is_legacy,
             created_at, created_by, updated_at, archived_at, archived_by, archive_rationale
           ) VALUES (
             'LEGACY-UNSCOPED-INITIATIVE', 'LEGACY-UNSCOPED-PRODUCT', 'Legacy Unscoped Initiative',
             'legacy-unscoped-initiative',
             'Explicit read-only container for legacy unscoped initiative records created prior to Initiative scoping.',
             'ARCHIVED', TRUE, '2025-01-01T00:00:00.000Z', 'system:legacy-migration',
             '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z', 'system:legacy-migration',
             'Legacy unscoped records are read-only until explicitly migrated.'
           ) ON CONFLICT (id) DO NOTHING;`
        );
      }

      // 2. sources (two-phase active_revision_id to satisfy circular FK with source_revisions)
      const sourceRows = await loadRows('sources');
      for (const row of sourceRows) {
        await tx.query(
          `INSERT INTO sources (
             id, source_type, product_id, initiative_id, scope_kind,
             title, category, description, lifecycle_state, active_revision_id,
             archived_at, archived_by, archive_rationale,
             created_at, created_by, updated_at, updated_by
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NULL, $10, $11, $12, COALESCE($13, NOW()), $14, $15, $16);`,
          [
            row.id,
            row.source_type,
            row.product_id ?? LEGACY_PRODUCT_ID,
            row.initiative_id ?? null,
            row.scope_kind ?? 'product',
            row.title ?? null,
            row.category ?? null,
            row.description ?? null,
            row.lifecycle_state ?? 'ACTIVE',
            row.archived_at ?? null,
            row.archived_by ?? null,
            row.archive_rationale ?? null,
            row.created_at ?? null,
            row.created_by ?? null,
            row.updated_at ?? null,
            row.updated_by ?? null
          ]
        );
      }

      // 3. source_revisions
      for (const row of await loadRows('source_revisions')) {
        await tx.query(
          `INSERT INTO source_revisions (
             id, source_id, revision, content_hash, captured_at, verified_at,
             supersedes, source_type, raw_text, payload_ref, locator_index,
             product_id, initiative_id, scope_kind,
             original_filename, mime_type, byte_count, intake_method, captured_by
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19);`,
          [
            row.id,
            row.source_id,
            row.revision,
            row.content_hash,
            row.captured_at,
            row.verified_at ?? null,
            row.supersedes ?? null,
            row.source_type ?? null,
            row.raw_text,
            row.payload_ref ?? null,
            jsonCol(row.locator_index),
            row.product_id ?? LEGACY_PRODUCT_ID,
            row.initiative_id ?? null,
            row.scope_kind ?? 'product',
            row.original_filename ?? null,
            row.mime_type ?? null,
            row.byte_count ?? null,
            row.intake_method ?? null,
            row.captured_by ?? null
          ]
        );
      }

      for (const row of sourceRows) {
        if (row.active_revision_id) {
          await tx.query(`UPDATE sources SET active_revision_id = $2 WHERE id = $1;`, [
            row.id,
            row.active_revision_id
          ]);
        }
      }

      // 3b. scoped_binary_objects
      for (const row of await loadRows('scoped_binary_objects')) {
        await tx.query(
          `INSERT INTO scoped_binary_objects (
             id, product_id, initiative_id, scope_kind, object_key, original_path,
             mime_type, byte_count, content_hash, artifact_kind, source_revision_id,
             metadata, created_at, created_by
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14);`,
          [
            row.id,
            row.product_id,
            row.initiative_id ?? null,
            row.scope_kind,
            row.object_key,
            row.original_path,
            row.mime_type,
            row.byte_count,
            row.content_hash,
            row.artifact_kind ?? null,
            row.source_revision_id ?? null,
            jsonCol(row.metadata ?? {}),
            row.created_at,
            row.created_by
          ]
        );
      }

      // 3c. design_artifacts
      for (const row of await loadRows('design_artifacts')) {
        await tx.query(
          `INSERT INTO design_artifacts (
             id, product_id, initiative_id, scope_kind, artifact_kind, applicability,
             title, description, companion_source_id, lifecycle_state,
             active_revision_id, approved_revision_id, latest_revision_number,
             archived_at, archived_by, archive_rationale,
             created_at, created_by, updated_at, updated_by
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20);`,
          [
            row.id,
            row.product_id,
            row.initiative_id ?? null,
            row.scope_kind,
            row.artifact_kind,
            row.applicability,
            row.title,
            row.description ?? null,
            row.companion_source_id,
            row.lifecycle_state,
            row.active_revision_id ?? null,
            row.approved_revision_id ?? null,
            row.latest_revision_number,
            row.archived_at ?? null,
            row.archived_by ?? null,
            row.archive_rationale ?? null,
            row.created_at,
            row.created_by,
            row.updated_at,
            row.updated_by
          ]
        );
      }

      // 3d. design_artifact_revisions (insert ancestors before children)
      const designRevRows = [...(await loadRows('design_artifact_revisions'))].sort(
        (a, b) => Number(a.revision) - Number(b.revision)
      );
      for (const row of designRevRows) {
        await tx.query(
          `INSERT INTO design_artifact_revisions (
             id, design_artifact_id, product_id, initiative_id, scope_kind, artifact_kind,
             revision, supersedes, companion_source_revision_id, manifest_digest,
             source_tool, visual_intent_status, authority_classification,
             total_byte_count, payload_json, created_at, created_by
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16,$17);`,
          [
            row.id,
            row.design_artifact_id,
            row.product_id,
            row.initiative_id ?? null,
            row.scope_kind,
            row.artifact_kind,
            row.revision,
            row.supersedes ?? null,
            row.companion_source_revision_id,
            row.manifest_digest,
            row.source_tool,
            row.visual_intent_status,
            row.authority_classification,
            row.total_byte_count,
            jsonCol(row.payload_json),
            row.created_at,
            row.created_by
          ]
        );
      }

      // 3e. context_manifests
      for (const row of await loadRows('context_manifests')) {
        await tx.query(
          `INSERT INTO context_manifests (
             id, product_id, initiative_id, scope_kind, operation_type, context_hash,
             completeness, total_included_bytes, created_at, created_by, payload_json
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb);`,
          [
            row.id,
            row.product_id,
            row.initiative_id ?? null,
            row.scope_kind,
            row.operation_type,
            row.context_hash,
            row.completeness,
            row.total_included_bytes,
            row.created_at,
            row.created_by,
            jsonCol(row.payload_json)
          ]
        );
      }

      // 3f. discovery_sessions
      for (const row of await loadRows('discovery_sessions')) {
        await tx.query(
          `INSERT INTO discovery_sessions (
             id, product_id, initiative_id, scope_kind, title, feature_intent_digest,
             context_manifest_id, context_manifest_hash, status, latest_job_id,
             created_by, created_at, updated_at, version, payload_json
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb);`,
          [
            row.id,
            row.product_id,
            row.initiative_id ?? null,
            row.scope_kind,
            row.title,
            row.feature_intent_digest,
            row.context_manifest_id ?? null,
            row.context_manifest_hash ?? null,
            row.status,
            row.latest_job_id ?? null,
            row.created_by,
            row.created_at,
            row.updated_at,
            row.version,
            jsonCol(row.payload_json)
          ]
        );
      }

      // 3g. background_jobs
      for (const row of await loadRows('background_jobs')) {
        await tx.query(
          `INSERT INTO background_jobs (
             id, product_id, initiative_id, scope_kind, session_id, kind, status,
             idempotency_key, idempotency_scope_key, input_digest, attempt_count, max_attempts,
             current_attempt_id, claimed_by_worker_id, lease_expires_at, next_eligible_at,
             cancel_requested_at, created_by, created_at, updated_at, started_at, completed_at,
             version, payload_json
           ) VALUES (
             $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24::jsonb
           );`,
          [
            row.id,
            row.product_id,
            row.initiative_id ?? null,
            row.scope_kind,
            row.session_id ?? null,
            row.kind,
            row.status,
            row.idempotency_key ?? null,
            row.idempotency_scope_key ?? null,
            row.input_digest,
            row.attempt_count,
            row.max_attempts,
            row.current_attempt_id ?? null,
            row.claimed_by_worker_id ?? null,
            row.lease_expires_at ?? null,
            row.next_eligible_at ?? null,
            row.cancel_requested_at ?? null,
            row.created_by,
            row.created_at,
            row.updated_at,
            row.started_at ?? null,
            row.completed_at ?? null,
            row.version,
            jsonCol(row.payload_json)
          ]
        );
      }

      // 3h. background_job_attempts
      for (const row of await loadRows('background_job_attempts')) {
        await tx.query(
          `INSERT INTO background_job_attempts (
             attempt_id, job_id, product_id, attempt_number, worker_id,
             started_at, ended_at, outcome, payload_json
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb);`,
          [
            row.attempt_id,
            row.job_id,
            row.product_id,
            row.attempt_number,
            row.worker_id,
            row.started_at,
            row.ended_at ?? null,
            row.outcome,
            jsonCol(row.payload_json)
          ]
        );
      }

      // 4. requirements
      for (const row of await loadRows('requirements')) {
        await tx.query(
          `INSERT INTO requirements (id, product_id, initiative_id) VALUES ($1, $2, $3);`,
          [row.id, row.product_id ?? LEGACY_PRODUCT_ID, row.initiative_id ?? LEGACY_INITIATIVE_ID]
        );
      }

      // 5. requirement_revisions
      for (const row of await loadRows('requirement_revisions')) {
        await tx.query(
          `INSERT INTO requirement_revisions (
             id, requirement_id, revision, statement, category, origin, evidence_basis,
             review_state, resolution_state, evidence, rationale, actor_id,
             baseline_id, originating_projection_id, affected_actors, dependencies, supersedes,
             product_id, initiative_id
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19);`,
          [
            row.id,
            row.requirement_id,
            row.revision,
            row.statement,
            row.category,
            row.origin,
            row.evidence_basis ?? null,
            row.review_state,
            row.resolution_state,
            jsonCol(row.evidence),
            row.rationale,
            row.actor_id ?? null,
            row.baseline_id ?? null,
            row.originating_projection_id ?? null,
            jsonCol(row.affected_actors),
            jsonCol(row.dependencies),
            row.supersedes ?? null,
            row.product_id ?? LEGACY_PRODUCT_ID,
            row.initiative_id ?? LEGACY_INITIATIVE_ID
          ]
        );
      }

      // 6. candidate_findings
      for (const row of await loadRows('candidate_findings')) {
        await tx.query(
          `INSERT INTO candidate_findings (
             id, type, affected_requirement_revisions, evidence, discovered_by,
             disposition, rationale, actor_id, baseline_id, originating_projection_id,
             severity, impact, missing_evidence, stable_key, input_digest,
             priority_rank, analysis_source, supersedes_finding_id, superseded_by_finding_id,
             version, product_id, initiative_id
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22);`,
          [
            row.id,
            row.type,
            jsonCol(row.affected_requirement_revisions),
            jsonCol(row.evidence),
            row.discovered_by,
            row.disposition,
            row.rationale ?? null,
            row.actor_id ?? null,
            row.baseline_id ?? null,
            row.originating_projection_id ?? null,
            row.severity ?? null,
            row.impact ?? null,
            row.missing_evidence !== null && row.missing_evidence !== undefined
              ? jsonCol(row.missing_evidence)
              : null,
            row.stable_key ?? null,
            row.input_digest ?? null,
            row.priority_rank ?? null,
            row.analysis_source ?? null,
            row.supersedes_finding_id ?? null,
            row.superseded_by_finding_id ?? null,
            row.version ?? 1,
            row.product_id ?? LEGACY_PRODUCT_ID,
            row.initiative_id ?? LEGACY_INITIATIVE_ID
          ]
        );
      }

      // 6b. clarification_proposals
      for (const row of await loadRows('clarification_proposals')) {
        await tx.query(
          `INSERT INTO clarification_proposals (
             id, version, product_id, initiative_id, session_id,
             context_manifest_id, context_manifest_hash, input_digest, group_key,
             status, authority_class, requires_founder_decision,
             finding_ids, affected_feature_ids, finding_stable_keys, affected_requirement_revision_ids,
             affected_scope_summary, question, why_material, alternatives,
             recommended_alternative_id, recommendation_rationale, recommendation_tradeoffs,
             recommendation_status, evidence, established_facts, explicit_assumptions,
             is_design_related, design_resolution_impact, design_references,
             generation_provenance, priority_rank, supersedes_proposal_id,
             superseded_by_proposal_id, stale_reason, selected_alternative_id,
             modified_decision_content, decision_rationale, answered_by, answered_at,
             latest_decision_id, founder_evidence_source_revision_id,
             affected_architecture_policy_ids, architecture_policy_context, architecture_policy_evidence,
             created_by, created_at, updated_at
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6, $7, $8, $9,
             $10, $11, $12,
             $13, $14, $15, $16,
             $17, $18, $19, $20,
             $21, $22, $23,
             $24, $25, $26, $27,
             $28, $29, $30,
             $31, $32, $33,
             $34, $35, $36,
             $37, $38, $39, $40,
             $41, $42,
             $43, $44, $45,
             $46, $47, $48
           );`,
          [
            row.id,
            row.version ?? 1,
            row.product_id,
            row.initiative_id ?? null,
            row.session_id ?? null,
            row.context_manifest_id ?? null,
            row.context_manifest_hash ?? null,
            row.input_digest,
            row.group_key,
            row.status,
            row.authority_class,
            row.requires_founder_decision,
            jsonCol(row.finding_ids),
            jsonCol(row.affected_feature_ids ?? []),
            row.finding_stable_keys !== null && row.finding_stable_keys !== undefined
              ? jsonCol(row.finding_stable_keys)
              : null,
            jsonCol(row.affected_requirement_revision_ids),
            row.affected_scope_summary,
            row.question,
            row.why_material,
            jsonCol(row.alternatives),
            row.recommended_alternative_id,
            row.recommendation_rationale,
            jsonCol(row.recommendation_tradeoffs),
            row.recommendation_status,
            jsonCol(row.evidence),
            jsonCol(row.established_facts),
            jsonCol(row.explicit_assumptions),
            row.is_design_related,
            row.design_resolution_impact ?? null,
            jsonCol(row.design_references),
            row.generation_provenance !== null && row.generation_provenance !== undefined
              ? jsonCol(row.generation_provenance)
              : null,
            row.priority_rank ?? null,
            row.supersedes_proposal_id ?? null,
            row.superseded_by_proposal_id ?? null,
            row.stale_reason ?? null,
            row.selected_alternative_id ?? null,
            row.modified_decision_content ?? null,
            row.decision_rationale ?? null,
            row.answered_by ?? null,
            row.answered_at ?? null,
            row.latest_decision_id ?? null,
            row.founder_evidence_source_revision_id ?? null,
            jsonCol(row.affected_architecture_policy_ids ?? []),
            row.architecture_policy_context !== null &&
            row.architecture_policy_context !== undefined
              ? jsonCol(row.architecture_policy_context)
              : null,
            jsonCol(row.architecture_policy_evidence ?? []),
            row.created_by,
            row.created_at,
            row.updated_at
          ]
        );
      }

      // 6b2. founder_decision_records
      for (const row of await loadRows('founder_decision_records')) {
        await tx.query(
          `INSERT INTO founder_decision_records (
             id, decision_revision, supersedes_decision_id, proposal_id,
             proposal_version_before, proposal_version_after, proposal_input_digest,
             product_id, initiative_id, session_id,
             context_manifest_id, context_manifest_hash,
             action, authority_class, selected_alternative_id,
             decision_content, rationale,
             actor_id, actor_name, actor_type, decided_at,
             finding_ids, affected_feature_ids, affected_requirement_revision_ids,
             evidence, design_references, recorded_assumptions, is_accepted_assumption,
             bulk_batch_id, founder_evidence_source_id, founder_evidence_source_revision_id,
             founder_evidence_ref
           ) VALUES (
             $1, $2, $3, $4,
             $5, $6, $7,
             $8, $9, $10,
             $11, $12,
             $13, $14, $15,
             $16, $17,
             $18, $19, $20, $21,
             $22, $23, $24,
             $25, $26, $27, $28,
             $29, $30, $31,
             $32
           );`,
          [
            row.id,
            row.decision_revision,
            row.supersedes_decision_id ?? null,
            row.proposal_id,
            row.proposal_version_before,
            row.proposal_version_after,
            row.proposal_input_digest,
            row.product_id,
            row.initiative_id ?? null,
            row.session_id ?? null,
            row.context_manifest_id ?? null,
            row.context_manifest_hash ?? null,
            row.action,
            row.authority_class,
            row.selected_alternative_id ?? null,
            row.decision_content,
            row.rationale,
            row.actor_id,
            row.actor_name,
            row.actor_type,
            row.decided_at,
            jsonCol(row.finding_ids),
            jsonCol(row.affected_feature_ids ?? []),
            jsonCol(row.affected_requirement_revision_ids),
            jsonCol(row.evidence),
            jsonCol(row.design_references),
            jsonCol(row.recorded_assumptions),
            row.is_accepted_assumption,
            row.bulk_batch_id ?? null,
            row.founder_evidence_source_id ?? null,
            row.founder_evidence_source_revision_id ?? null,
            row.founder_evidence_ref !== null && row.founder_evidence_ref !== undefined
              ? jsonCol(row.founder_evidence_ref)
              : null
          ]
        );
      }

      // 6c. clarification_remediation_paths
      for (const row of await loadRows('clarification_remediation_paths')) {
        await tx.query(
          `INSERT INTO clarification_remediation_paths (
             id, product_id, initiative_id, session_id,
             context_manifest_id, context_manifest_hash, input_digest,
             finding_id, finding_stable_key, remediation_kind, status,
             action_required, rationale, missing_evidence, evidence, design_references,
             superseded_by_remediation_path_id, resolved_at, resolution_reason,
             created_by, created_at, updated_at
           ) VALUES (
             $1, $2, $3, $4,
             $5, $6, $7,
             $8, $9, $10, $11,
             $12, $13, $14, $15, $16,
             $17, $18, $19,
             $20, $21, $22
           );`,
          [
            row.id,
            row.product_id,
            row.initiative_id,
            row.session_id ?? null,
            row.context_manifest_id ?? null,
            row.context_manifest_hash ?? null,
            row.input_digest,
            row.finding_id,
            row.finding_stable_key ?? null,
            row.remediation_kind,
            row.status,
            row.action_required,
            row.rationale,
            jsonCol(row.missing_evidence),
            jsonCol(row.evidence),
            jsonCol(row.design_references),
            row.superseded_by_remediation_path_id ?? null,
            row.resolved_at ?? null,
            row.resolution_reason ?? null,
            row.created_by,
            row.created_at,
            row.updated_at
          ]
        );
      }

      // 6d. discovery_reconciliation_runs
      for (const row of await loadRows('discovery_reconciliation_runs')) {
        await tx.query(
          `INSERT INTO discovery_reconciliation_runs (
             id, product_id, initiative_id, session_id, idempotency_key, input_digest,
             context_manifest_id, context_manifest_hash, decision_ids, changed_requirements,
             stale_artifacts, status, job_id, actor_id, created_at, completed_at
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9, $10,
             $11, $12, $13, $14, $15, $16
           );`,
          [
            row.id,
            row.product_id,
            row.initiative_id,
            row.session_id,
            row.idempotency_key ?? null,
            row.input_digest,
            row.context_manifest_id ?? null,
            row.context_manifest_hash ?? null,
            jsonCol(row.decision_ids),
            jsonCol(row.changed_requirements),
            jsonCol(row.stale_artifacts),
            row.status,
            row.job_id ?? null,
            row.actor_id,
            row.created_at,
            row.completed_at ?? null
          ]
        );
      }

      // 7. reconciliation_records
      for (const row of await loadRows('reconciliation_records')) {
        await tx.query(
          `INSERT INTO reconciliation_records (
             id, entity_type, entity_id, requirement_revision_id, action,
             previous_review_state, new_review_state, previous_resolution_state,
             new_resolution_state, previous_disposition, new_disposition,
             rationale, actor_id, recorded_at, product_id, initiative_id
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16);`,
          [
            row.id,
            row.entity_type,
            row.entity_id,
            row.requirement_revision_id ?? null,
            row.action ?? null,
            row.previous_review_state ?? null,
            row.new_review_state ?? null,
            row.previous_resolution_state ?? null,
            row.new_resolution_state ?? null,
            row.previous_disposition ?? null,
            row.new_disposition ?? null,
            row.rationale,
            row.actor_id ?? null,
            row.recorded_at,
            row.product_id ?? LEGACY_PRODUCT_ID,
            row.initiative_id ?? LEGACY_INITIATIVE_ID
          ]
        );
      }

      // 8. baselines
      for (const row of await loadRows('baselines')) {
        await tx.query(
          `INSERT INTO baselines (
             id, requirement_revisions, policy_constraint_revisions, created_at, created_by,
             product_id, initiative_id, supersedes_baseline_id, supersession_rationale,
             context_manifest_id, context_manifest_hash, pinned_design_revisions, session_id
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13);`,
          [
            row.id,
            jsonCol(row.requirement_revisions),
            jsonCol(row.policy_constraint_revisions),
            row.created_at,
            row.created_by,
            row.product_id ?? LEGACY_PRODUCT_ID,
            row.initiative_id ?? LEGACY_INITIATIVE_ID,
            row.supersedes_baseline_id ?? null,
            row.supersession_rationale ?? null,
            row.context_manifest_id ?? null,
            row.context_manifest_hash ?? null,
            row.pinned_design_revisions !== null && row.pinned_design_revisions !== undefined
              ? jsonCol(row.pinned_design_revisions)
              : null,
            row.session_id ?? null
          ]
        );
      }

      // 9. policy_constraints
      for (const row of await loadRows('policy_constraints')) {
        await tx.query(
          `INSERT INTO policy_constraints (id, product_id, initiative_id, scope_kind)
           VALUES ($1, $2, $3, $4);`,
          [
            row.id,
            row.product_id ?? LEGACY_PRODUCT_ID,
            row.initiative_id ?? null,
            row.scope_kind ?? 'product'
          ]
        );
      }

      // 10. policy_constraint_revisions
      for (const row of await loadRows('policy_constraint_revisions')) {
        await tx.query(
          `INSERT INTO policy_constraint_revisions (
             id, policy_constraint_id, revision, statement, authority_reference,
             state, created_at, created_by, supersedes, product_id, initiative_id, scope_kind
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12);`,
          [
            row.id,
            row.policy_constraint_id,
            row.revision,
            row.statement,
            row.authority_reference,
            row.state,
            row.created_at,
            row.created_by,
            row.supersedes ?? null,
            row.product_id ?? LEGACY_PRODUCT_ID,
            row.initiative_id ?? null,
            row.scope_kind ?? 'product'
          ]
        );
      }

      // 11. engineering_decisions
      for (const row of await loadRows('engineering_decisions')) {
        await tx.query(
          `INSERT INTO engineering_decisions (
             id, baseline_id, statement, rationale, requirement_revision_ids,
             policy_constraint_revision_ids, state, created_at, created_by,
             accepted_by, accepted_at, supersedes, transition_rationale, version,
             product_id, initiative_id
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16);`,
          [
            row.id,
            row.baseline_id,
            row.statement,
            row.rationale,
            jsonCol(row.requirement_revision_ids),
            jsonCol(row.policy_constraint_revision_ids),
            row.state,
            row.created_at,
            row.created_by,
            row.accepted_by ?? null,
            row.accepted_at ?? null,
            row.supersedes ?? null,
            row.transition_rationale ?? null,
            row.version ?? 1,
            row.product_id ?? LEGACY_PRODUCT_ID,
            row.initiative_id ?? LEGACY_INITIATIVE_ID
          ]
        );
      }

      // 12. projections
      for (const row of await loadRows('projections')) {
        await tx.query(
          `INSERT INTO projections (
             id, baseline_id, requirement_revision_ids, policy_constraint_revision_ids,
             engineering_decision_ids, artifact_type, content, payload_ref, metadata,
             created_at, version, product_id, initiative_id
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13);`,
          [
            row.id,
            row.baseline_id,
            jsonCol(row.requirement_revision_ids),
            jsonCol(row.policy_constraint_revision_ids),
            jsonCol(row.engineering_decision_ids),
            row.artifact_type,
            row.content,
            row.payload_ref ?? null,
            jsonCol(row.metadata),
            row.created_at,
            row.version ?? 1,
            row.product_id ?? LEGACY_PRODUCT_ID,
            row.initiative_id ?? LEGACY_INITIATIVE_ID
          ]
        );
      }

      // 13. stories
      for (const row of await loadRows('stories')) {
        await tx.query(
          `INSERT INTO stories (
             id, baseline_id, projection_id, title, narrative, requirement_revision_ids,
             policy_constraint_revision_ids, scenarios, acceptance_criteria, gherkin_text,
             metadata, created_at, dependencies, version, rich_specification, normative_content_hash,
             product_id, initiative_id
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18);`,
          [
            row.id,
            row.baseline_id,
            row.projection_id,
            row.title,
            jsonCol(row.narrative),
            jsonCol(row.requirement_revision_ids),
            jsonCol(row.policy_constraint_revision_ids),
            jsonCol(row.scenarios),
            jsonCol(row.acceptance_criteria),
            row.gherkin_text ?? '',
            jsonCol(row.metadata),
            row.created_at,
            jsonCol(row.dependencies),
            row.version ?? 1,
            jsonCol(row.rich_specification),
            row.normative_content_hash ?? null,
            row.product_id ?? LEGACY_PRODUCT_ID,
            row.initiative_id ?? LEGACY_INITIATIVE_ID
          ]
        );
      }

      // 13b. story_revisions
      for (const row of await loadRows('story_revisions')) {
        await tx.query(
          `INSERT INTO story_revisions (
             id, story_id, version, normative_content_hash, payload_json,
             edited_by, edit_rationale, created_at, product_id, initiative_id
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10);`,
          [
            row.id,
            row.story_id,
            row.version,
            row.normative_content_hash ?? null,
            jsonCol(row.payload_json),
            row.edited_by ?? null,
            row.edit_rationale ?? null,
            row.created_at,
            row.product_id ?? LEGACY_PRODUCT_ID,
            row.initiative_id ?? LEGACY_INITIATIVE_ID
          ]
        );
      }

      // 14. backlog_export_mappings
      for (const row of await loadRows('backlog_export_mappings')) {
        await tx.query(
          `INSERT INTO backlog_export_mappings (
             id, story_id, baseline_id, provider, external_container,
             external_work_item_id, external_url, export_content_hash,
             exported_at, exported_by, metadata, export_version, story_version,
             requirement_revision_ids, policy_constraint_revision_ids, history,
             export_content_hash_version, prerequisite_export_versions,
             target_repository_id, epic_export_lineage, export_marker,
             product_id, initiative_id, created_at, updated_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25);`,
          [
            row.id,
            row.story_id,
            row.baseline_id,
            row.provider,
            row.external_container,
            row.external_work_item_id,
            row.external_url ?? null,
            row.export_content_hash,
            row.exported_at,
            row.exported_by,
            jsonCol(row.metadata),
            row.export_version ?? 1,
            row.story_version ?? 1,
            jsonCol(row.requirement_revision_ids ?? []),
            row.policy_constraint_revision_ids ? jsonCol(row.policy_constraint_revision_ids) : null,
            jsonCol(row.history ?? []),
            row.export_content_hash_version ?? 1,
            jsonCol(row.prerequisite_export_versions ?? {}),
            row.target_repository_id ?? null,
            row.epic_export_lineage ? jsonCol(row.epic_export_lineage) : null,
            row.export_marker ?? null,
            row.product_id ?? LEGACY_PRODUCT_ID,
            row.initiative_id ?? LEGACY_INITIATIVE_ID,
            row.created_at ?? new Date().toISOString(),
            row.updated_at ?? new Date().toISOString()
          ]
        );
      }

      // 14b. backlog_export_history
      for (const row of await loadRows('backlog_export_history')) {
        await tx.query(
          `INSERT INTO backlog_export_history (
             id, mapping_id, export_version, baseline_id, story_id,
             story_version, requirement_revision_ids, policy_constraint_revision_ids,
             export_content_hash, exported_at, exported_by, external_work_item_id,
             external_url, update_rationale, export_content_hash_version,
             prerequisite_export_versions, target_repository_id, epic_export_lineage, export_marker,
             product_id, initiative_id, created_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22);`,
          [
            row.id,
            row.mapping_id,
            row.export_version,
            row.baseline_id,
            row.story_id,
            row.story_version ?? 1,
            jsonCol(row.requirement_revision_ids ?? []),
            row.policy_constraint_revision_ids ? jsonCol(row.policy_constraint_revision_ids) : null,
            row.export_content_hash,
            row.exported_at,
            row.exported_by,
            row.external_work_item_id,
            row.external_url ?? null,
            row.update_rationale ?? null,
            row.export_content_hash_version ?? 1,
            jsonCol(row.prerequisite_export_versions ?? {}),
            row.target_repository_id ?? null,
            row.epic_export_lineage ? jsonCol(row.epic_export_lineage) : null,
            row.export_marker ?? null,
            row.product_id ?? LEGACY_PRODUCT_ID,
            row.initiative_id ?? LEGACY_INITIATIVE_ID,
            row.created_at ?? new Date().toISOString()
          ]
        );
      }

      // 15. evaluation_runs
      for (const row of await loadRows('evaluation_runs')) {
        await tx.query(
          `INSERT INTO evaluation_runs (
             id, corpus_version, executed_at, fixture_results, report, payload_ref
           ) VALUES ($1, $2, $3, $4, $5, $6);`,
          [
            row.id,
            row.corpus_version,
            row.executed_at,
            jsonCol(row.fixture_results),
            jsonCol(row.report),
            row.payload_ref ?? null
          ]
        );
      }

      // 15. validation_runs
      for (const row of await loadRows('validation_runs')) {
        await tx.query(
          `INSERT INTO validation_runs (
             id, candidate_sha, executed_at, executed_by, phase, execution_mode,
             provider, model, artifacts, evidence_digest, proposed_disposition,
             summary, payload_ref, created_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14);`,
          [
            row.id,
            row.candidate_sha,
            row.executed_at,
            row.executed_by,
            row.phase,
            row.execution_mode,
            row.provider,
            row.model ?? null,
            jsonCol(row.artifacts),
            row.evidence_digest,
            row.proposed_disposition ?? null,
            jsonCol(row.summary),
            row.payload_ref ?? null,
            row.created_at ?? new Date().toISOString()
          ]
        );
      }

      // 16. governance_approvals
      const approvalRows = await loadRows('governance_approvals');
      for (const row of approvalRows) {
        await tx.query(
          `INSERT INTO governance_approvals (
             id, candidate_sha, validation_run_id, evidence_digest, decision,
             actor_id, actor_name, actor_email, actor_type, decided_at,
             rationale, supersedes, status, revocation, created_at, updated_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NULL, $12, $13, $14, $15);`,
          [
            row.id,
            row.candidate_sha,
            row.validation_run_id,
            row.evidence_digest,
            row.decision,
            row.actor_id,
            row.actor_name,
            row.actor_email ?? null,
            row.actor_type,
            row.decided_at,
            row.rationale,
            row.status,
            jsonCol(row.revocation),
            row.created_at ?? new Date().toISOString(),
            row.updated_at ?? new Date().toISOString()
          ]
        );
      }
      for (const row of approvalRows) {
        if (row.supersedes) {
          await tx.query(`UPDATE governance_approvals SET supersedes = $1 WHERE id = $2;`, [
            row.supersedes,
            row.id
          ]);
        }
      }

      // 17. feature_extraction_runs
      for (const row of await loadRows('feature_extraction_runs')) {
        await tx.query(
          `INSERT INTO feature_extraction_runs (
             id, product_id, background_job_id, context_manifest_id, context_manifest_hash,
             input_digest, status, chunk_count, processed_chunks,
             omission_disclosures_json, incomplete_evidence_warnings_json, summary_json,
             model_runtime_json, extractor_version, prompt_version,
             created_by, created_at, updated_at, completed_at, error_message
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6, $7, $8, $9,
             $10, $11, $12,
             $13, $14, $15,
             $16, $17, $18, $19, $20
           );`,
          [
            row.id,
            row.product_id,
            row.background_job_id,
            row.context_manifest_id,
            row.context_manifest_hash,
            row.input_digest,
            row.status,
            row.chunk_count,
            row.processed_chunks,
            row.omission_disclosures_json,
            row.incomplete_evidence_warnings_json,
            row.summary_json,
            row.model_runtime_json ?? null,
            row.extractor_version,
            row.prompt_version,
            row.created_by,
            row.created_at,
            row.updated_at,
            row.completed_at ?? null,
            row.error_message ?? null
          ]
        );
      }

      // 18. feature_inventory_items
      for (const row of await loadRows('feature_inventory_items')) {
        await tx.query(
          `INSERT INTO feature_inventory_items (
             id, product_id, stable_key, active_revision_id, pending_revision_id,
             latest_revision_number, lifecycle_state, authority,
             approved_by, approved_by_name, approved_at, approved_revision_id,
             archived, archived_at, archived_by, archive_rationale,
             version, created_by, created_at, updated_by, updated_at
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6, $7, $8,
             $9, $10, $11, $12,
             $13, $14, $15, $16,
             $17, $18, $19, $20, $21
           );`,
          [
            row.id,
            row.product_id,
            row.stable_key,
            row.active_revision_id,
            row.pending_revision_id ?? null,
            row.latest_revision_number,
            row.lifecycle_state,
            row.authority,
            row.approved_by ?? null,
            row.approved_by_name ?? null,
            row.approved_at ?? null,
            row.approved_revision_id ?? null,
            row.archived ?? false,
            row.archived_at ?? null,
            row.archived_by ?? null,
            row.archive_rationale ?? null,
            row.version ?? 1,
            row.created_by,
            row.created_at,
            row.updated_by,
            row.updated_at
          ]
        );
      }

      // 19. feature_revisions
      for (const row of await loadRows('feature_revisions')) {
        await tx.query(
          `INSERT INTO feature_revisions (
             id, feature_id, product_id, revision_number, supersedes_revision_id,
             revision_origin, authority, title, concise_outcome,
             target_users_json, proposed_group, source_priority_json,
             confidence, unknowns_json, evidence_json,
             extraction_run_id, context_manifest_id, content_digest,
             created_by, created_by_actor_type, created_at, change_summary
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6, $7, $8, $9,
             $10, $11, $12,
             $13, $14, $15,
             $16, $17, $18,
             $19, $20, $21, $22
           );`,
          [
            row.id,
            row.feature_id,
            row.product_id,
            row.revision_number,
            row.supersedes_revision_id ?? null,
            row.revision_origin,
            row.authority,
            row.title,
            row.concise_outcome,
            row.target_users_json,
            row.proposed_group ?? null,
            row.source_priority_json ?? null,
            row.confidence,
            row.unknowns_json,
            row.evidence_json,
            row.extraction_run_id ?? null,
            row.context_manifest_id ?? null,
            row.content_digest,
            row.created_by,
            row.created_by_actor_type,
            row.created_at,
            row.change_summary ?? null
          ]
        );
      }

      // 20. feature_overlap_candidates
      for (const row of await loadRows('feature_overlap_candidates')) {
        await tx.query(
          `INSERT INTO feature_overlap_candidates (
             id, product_id, source_feature_id, target_feature_id,
             relationship_kind, status, detection_source, similarity_score,
             rationale, evidence_json, extraction_run_id, detected_at,
             resolved_by, resolved_at, resolution_rationale
           ) VALUES (
             $1, $2, $3, $4,
             $5, $6, $7, $8,
             $9, $10, $11, $12,
             $13, $14, $15
           );`,
          [
            row.id,
            row.product_id,
            row.source_feature_id,
            row.target_feature_id,
            row.relationship_kind,
            row.status,
            row.detection_source,
            row.similarity_score ?? null,
            row.rationale,
            row.evidence_json,
            row.extraction_run_id ?? null,
            row.detected_at,
            row.resolved_by ?? null,
            row.resolved_at ?? null,
            row.resolution_rationale ?? null
          ]
        );
      }

      // 21. capability_alignment_runs
      for (const row of await loadRows('capability_alignment_runs')) {
        await tx.query(
          `INSERT INTO capability_alignment_runs (
             id, product_id, background_job_id,
             requested_repository_id, requested_repository_snapshot_id, requested_feature_ids_json, force_realign,
             resolved_repository_id, resolved_repository_snapshot_id, snapshot_availability,
             input_digest, status, summary_json, model_metadata_json, uncertainty_disclosures_json,
             created_by, created_at, updated_at, completed_at, error_message
           ) VALUES (
             $1, $2, $3,
             $4, $5, $6, $7,
             $8, $9, $10,
             $11, $12, $13, $14, $15,
             $16, $17, $18, $19, $20
           );`,
          [
            row.id,
            row.product_id,
            row.background_job_id,
            row.requested_repository_id ?? null,
            row.requested_repository_snapshot_id ?? null,
            row.requested_feature_ids_json ?? null,
            row.force_realign,
            row.resolved_repository_id ?? null,
            row.resolved_repository_snapshot_id ?? null,
            row.snapshot_availability,
            row.input_digest,
            row.status,
            row.summary_json,
            row.model_metadata_json,
            row.uncertainty_disclosures_json,
            row.created_by,
            row.created_at,
            row.updated_at,
            row.completed_at ?? null,
            row.error_message ?? null
          ]
        );
      }

      // 22. feature_alignment_records
      for (const row of await loadRows('feature_alignment_records')) {
        await tx.query(
          `INSERT INTO feature_alignment_records (
             id, product_id, feature_id, repository_key, repository_id,
             active_revision_id, pending_revision_id, latest_revision_number, authority,
             approved_by, approved_by_name, approved_at, approved_revision_id,
             version, created_by, created_at, updated_by, updated_at
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6, $7, $8, $9,
             $10, $11, $12, $13,
             $14, $15, $16, $17, $18
           );`,
          [
            row.id,
            row.product_id,
            row.feature_id,
            row.repository_key,
            row.repository_id ?? null,
            row.active_revision_id,
            row.pending_revision_id ?? null,
            row.latest_revision_number,
            row.authority,
            row.approved_by ?? null,
            row.approved_by_name ?? null,
            row.approved_at ?? null,
            row.approved_revision_id ?? null,
            row.version,
            row.created_by,
            row.created_at,
            row.updated_by,
            row.updated_at
          ]
        );
      }

      // 23. feature_alignment_revisions
      for (const row of await loadRows('feature_alignment_revisions')) {
        await tx.query(
          `INSERT INTO feature_alignment_revisions (
             id, alignment_id, feature_id, product_id, revision_number, supersedes_revision_id,
             revision_origin, authority, classification, confidence, rationale, gaps_json,
             suggested_delta, uncertainty_reasons_json, citations_json, disagreements_json,
             aligned_feature_revision_id, aligned_feature_content_digest,
             repository_id, repository_snapshot_id, pinned_commit_sha,
             pinned_issues_snapshot_hash, pinned_pull_requests_snapshot_hash,
             snapshot_availability, alignment_run_id, content_digest,
             created_by, created_by_actor_type, created_at, change_summary
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9, $10, $11, $12,
             $13, $14, $15, $16,
             $17, $18,
             $19, $20, $21,
             $22, $23,
             $24, $25, $26,
             $27, $28, $29, $30
           );`,
          [
            row.id,
            row.alignment_id,
            row.feature_id,
            row.product_id,
            row.revision_number,
            row.supersedes_revision_id ?? null,
            row.revision_origin,
            row.authority,
            row.classification,
            row.confidence,
            row.rationale,
            row.gaps_json,
            row.suggested_delta ?? null,
            row.uncertainty_reasons_json,
            row.citations_json,
            row.disagreements_json,
            row.aligned_feature_revision_id,
            row.aligned_feature_content_digest,
            row.repository_id ?? null,
            row.repository_snapshot_id ?? null,
            row.pinned_commit_sha ?? null,
            row.pinned_issues_snapshot_hash ?? null,
            row.pinned_pull_requests_snapshot_hash ?? null,
            row.snapshot_availability,
            row.alignment_run_id ?? null,
            row.content_digest,
            row.created_by,
            row.created_by_actor_type,
            row.created_at,
            row.change_summary ?? null
          ]
        );
      }

      // 24. feature_tracker_overlap_links
      for (const row of await loadRows('feature_tracker_overlap_links')) {
        await tx.query(
          `INSERT INTO feature_tracker_overlap_links (
             id, product_id, feature_id, repository_id, alignment_id, alignment_run_id,
             tracker_kind, tracker_number, tracker_title, tracker_state, tracker_url,
             tracker_snapshot_hash, relationship_kind, detection_source, similarity_score,
             ambiguous, rationale, status, resolved_by, resolved_at, resolution_rationale,
             version, created_at, updated_at
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9, $10, $11,
             $12, $13, $14, $15,
             $16, $17, $18, $19, $20, $21,
             $22, $23, $24
           );`,
          [
            row.id,
            row.product_id,
            row.feature_id,
            row.repository_id,
            row.alignment_id,
            row.alignment_run_id ?? null,
            row.tracker_kind,
            row.tracker_number,
            row.tracker_title,
            row.tracker_state,
            row.tracker_url,
            row.tracker_snapshot_hash ?? null,
            row.relationship_kind,
            row.detection_source,
            row.similarity_score,
            row.ambiguous,
            row.rationale,
            row.status,
            row.resolved_by ?? null,
            row.resolved_at ?? null,
            row.resolution_rationale ?? null,
            row.version,
            row.created_at,
            row.updated_at
          ]
        );
      }

      // 25. product_business_goals
      for (const row of await loadRows('product_business_goals')) {
        await tx.query(
          `INSERT INTO product_business_goals (
             id, product_id, title, description, target_outcome, importance, rank,
             explicit_constraints_json, source_evidence_ref_json, lifecycle_state,
             version, created_by, created_at, updated_by, updated_at,
             archived_at, archived_by, archive_rationale
           ) VALUES (
             $1, $2, $3, $4, $5, $6, $7,
             $8, $9, $10,
             $11, $12, $13, $14, $15,
             $16, $17, $18
           );`,
          [
            row.id,
            row.product_id,
            row.title,
            row.description,
            row.target_outcome,
            row.importance,
            row.rank,
            jsonCol(row.explicit_constraints_json ?? []),
            row.source_evidence_ref_json !== null && row.source_evidence_ref_json !== undefined
              ? jsonCol(row.source_evidence_ref_json)
              : null,
            row.lifecycle_state,
            row.version,
            row.created_by,
            row.created_at,
            row.updated_by,
            row.updated_at,
            row.archived_at ?? null,
            row.archived_by ?? null,
            row.archive_rationale ?? null
          ]
        );
      }

      // 26. priority_proposal_runs
      for (const row of await loadRows('priority_proposal_runs')) {
        await tx.query(
          `INSERT INTO priority_proposal_runs (
             id, product_id, background_job_id, context_manifest_id, context_manifest_hash,
             pinned_goal_ids_json, pinned_feature_revision_map_json, pinned_alignment_run_id,
             input_digest, status, summary, model_provider, model_id,
             omission_disclosures_json, missing_evidence_disclosures_json,
             emitted_proposal_ids_json, graph_digest,
             created_by, created_at, updated_at, completed_at
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6, $7, $8,
             $9, $10, $11, $12, $13,
             $14, $15,
             $16, $17,
             $18, $19, $20, $21
           );`,
          [
            row.id,
            row.product_id,
            row.background_job_id ?? null,
            row.context_manifest_id,
            row.context_manifest_hash,
            jsonCol(row.pinned_goal_ids_json ?? []),
            jsonCol(row.pinned_feature_revision_map_json ?? {}),
            row.pinned_alignment_run_id ?? null,
            row.input_digest,
            row.status,
            row.summary,
            row.model_provider ?? null,
            row.model_id ?? null,
            jsonCol(row.omission_disclosures_json ?? []),
            jsonCol(row.missing_evidence_disclosures_json ?? []),
            jsonCol(row.emitted_proposal_ids_json ?? []),
            row.graph_digest ?? null,
            row.created_by,
            row.created_at,
            row.updated_at,
            row.completed_at ?? null
          ]
        );
      }

      // 27. feature_priority_records
      for (const row of await loadRows('feature_priority_records')) {
        await tx.query(
          `INSERT INTO feature_priority_records (
             id, product_id, feature_id, active_revision_id, pending_revision_id,
             latest_ai_revision_id, latest_revision_number, authority,
             approved_by, approved_by_name, approved_at, approved_revision_id,
             version, created_by, created_at, updated_by, updated_at
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6, $7, $8,
             $9, $10, $11, $12,
             $13, $14, $15, $16, $17
           );`,
          [
            row.id,
            row.product_id,
            row.feature_id,
            row.active_revision_id,
            row.pending_revision_id ?? null,
            row.latest_ai_revision_id ?? null,
            row.latest_revision_number,
            row.authority,
            row.approved_by ?? null,
            row.approved_by_name ?? null,
            row.approved_at ?? null,
            row.approved_revision_id ?? null,
            row.version,
            row.created_by,
            row.created_at,
            row.updated_by,
            row.updated_at
          ]
        );
      }

      // 28. feature_priority_revisions
      for (const row of await loadRows('feature_priority_revisions')) {
        await tx.query(
          `INSERT INTO feature_priority_revisions (
             id, priority_id, feature_id, product_id, revision_number, supersedes_revision_id,
             revision_origin, authority, priority_tier, proposed_rank,
             qualitative_effort, uncertainty_level, confidence, rationale,
             scoring_dimensions_json, missing_evidence_json, explicit_assumptions_json,
             source_priority_snapshot_json, pinned_feature_revision_id, pinned_feature_content_digest,
             pinned_alignment_revision_id, context_manifest_id, proposal_run_id,
             content_digest, created_by, created_by_actor_type, created_at, change_summary
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9, $10,
             $11, $12, $13, $14,
             $15, $16, $17,
             $18, $19, $20,
             $21, $22, $23,
             $24, $25, $26, $27, $28
           );`,
          [
            row.id,
            row.priority_id,
            row.feature_id,
            row.product_id,
            row.revision_number,
            row.supersedes_revision_id ?? null,
            row.revision_origin,
            row.authority,
            row.priority_tier,
            row.proposed_rank ?? null,
            row.qualitative_effort,
            row.uncertainty_level,
            row.confidence,
            row.rationale,
            jsonCol(row.scoring_dimensions_json),
            jsonCol(row.missing_evidence_json ?? []),
            jsonCol(row.explicit_assumptions_json ?? []),
            row.source_priority_snapshot_json !== null &&
            row.source_priority_snapshot_json !== undefined
              ? jsonCol(row.source_priority_snapshot_json)
              : null,
            row.pinned_feature_revision_id,
            row.pinned_feature_content_digest,
            row.pinned_alignment_revision_id ?? null,
            row.context_manifest_id ?? null,
            row.proposal_run_id ?? null,
            row.content_digest,
            row.created_by,
            row.created_by_actor_type,
            row.created_at,
            row.change_summary ?? null
          ]
        );
      }

      // 29. feature_dependency_edges
      for (const row of await loadRows('feature_dependency_edges')) {
        await tx.query(
          `INSERT INTO feature_dependency_edges (
             id, product_id, prerequisite_feature_id, dependent_feature_id, edge_type,
             status, authority, active_revision_id, latest_revision_number,
             approved_by, approved_at, version, created_by, created_at, updated_by, updated_at
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6, $7, $8, $9,
             $10, $11, $12, $13, $14, $15, $16
           );`,
          [
            row.id,
            row.product_id,
            row.prerequisite_feature_id,
            row.dependent_feature_id,
            row.edge_type,
            row.status,
            row.authority,
            row.active_revision_id,
            row.latest_revision_number,
            row.approved_by ?? null,
            row.approved_at ?? null,
            row.version,
            row.created_by,
            row.created_at,
            row.updated_by,
            row.updated_at
          ]
        );
      }

      // 30. feature_dependency_edge_revisions
      for (const row of await loadRows('feature_dependency_edge_revisions')) {
        await tx.query(
          `INSERT INTO feature_dependency_edge_revisions (
             id, edge_id, product_id, revision_number, supersedes_revision_id,
             revision_origin, authority, status, edge_type, rationale,
             evidence_json, missing_evidence_json, confidence, proposal_run_id,
             content_digest, created_by, created_by_actor_type, created_at, change_summary
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6, $7, $8, $9, $10,
             $11, $12, $13, $14,
             $15, $16, $17, $18, $19
           );`,
          [
            row.id,
            row.edge_id,
            row.product_id,
            row.revision_number,
            row.supersedes_revision_id ?? null,
            row.revision_origin,
            row.authority,
            row.status,
            row.edge_type,
            row.rationale,
            jsonCol(row.evidence_json ?? []),
            jsonCol(row.missing_evidence_json ?? []),
            row.confidence,
            row.proposal_run_id ?? null,
            row.content_digest,
            row.created_by,
            row.created_by_actor_type,
            row.created_at,
            row.change_summary ?? null
          ]
        );
      }

      // 31. priority_conflict_records
      for (const row of await loadRows('priority_conflict_records')) {
        await tx.query(
          `INSERT INTO priority_conflict_records (
             id, product_id, proposal_run_id, conflict_kind, status,
             affected_feature_ids_json, affected_edge_ids_json, cycle_path_json,
             title, rationale, remediation_options_json, linked_decision_proposal_id,
             resolution_notes, resolved_by, resolved_at,
             version, created_by, created_at, updated_at
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6, $7, $8,
             $9, $10, $11, $12,
             $13, $14, $15,
             $16, $17, $18, $19
           );`,
          [
            row.id,
            row.product_id,
            row.proposal_run_id ?? null,
            row.conflict_kind,
            row.status,
            jsonCol(row.affected_feature_ids_json ?? []),
            jsonCol(row.affected_edge_ids_json ?? []),
            row.cycle_path_json !== null && row.cycle_path_json !== undefined
              ? jsonCol(row.cycle_path_json)
              : null,
            row.title,
            row.rationale,
            jsonCol(row.remediation_options_json ?? []),
            row.linked_decision_proposal_id ?? null,
            row.resolution_notes ?? null,
            row.resolved_by ?? null,
            row.resolved_at ?? null,
            row.version,
            row.created_by,
            row.created_at,
            row.updated_at
          ]
        );
      }

      // 32. roadmap_generation_runs
      for (const row of await loadRows('roadmap_generation_runs')) {
        await tx.query(
          `INSERT INTO roadmap_generation_runs (
             id, product_id, background_job_id, context_manifest_id, context_manifest_hash,
             pinned_feature_revision_map_json, pinned_priority_revision_map_json,
             pinned_dependency_edge_revision_map_json, pinned_alignment_run_ids_json,
             pinned_alignment_revision_map_json, pinned_goal_ids_json,
             pinned_repository_ids_json, pinned_existing_initiative_ids_json,
             input_digest, status, summary, model_provider, model_id,
             omission_disclosures_json, missing_evidence_disclosures_json,
             emitted_proposal_ids_json, produced_revision_id,
             created_by, created_at, updated_at, completed_at
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6, $7, $8, $9,
             $10, $11, $12, $13,
             $14, $15, $16, $17, $18,
             $19, $20, $21, $22,
             $23, $24, $25, $26
           );`,
          [
            row.id,
            row.product_id,
            row.background_job_id ?? null,
            row.context_manifest_id,
            row.context_manifest_hash,
            jsonCol(row.pinned_feature_revision_map_json ?? {}),
            jsonCol(row.pinned_priority_revision_map_json ?? {}),
            jsonCol(row.pinned_dependency_edge_revision_map_json ?? {}),
            jsonCol(row.pinned_alignment_run_ids_json ?? []),
            jsonCol(row.pinned_alignment_revision_map_json ?? {}),
            jsonCol(row.pinned_goal_ids_json ?? []),
            jsonCol(row.pinned_repository_ids_json ?? []),
            jsonCol(row.pinned_existing_initiative_ids_json ?? []),
            row.input_digest,
            row.status,
            row.summary,
            row.model_provider ?? null,
            row.model_id ?? null,
            jsonCol(row.omission_disclosures_json ?? []),
            jsonCol(row.missing_evidence_disclosures_json ?? []),
            jsonCol(row.emitted_proposal_ids_json ?? []),
            row.produced_revision_id ?? null,
            row.created_by,
            row.created_at,
            row.updated_at,
            row.completed_at ?? null
          ]
        );
      }

      // 33. product_roadmaps
      for (const row of await loadRows('product_roadmaps')) {
        await tx.query(
          `INSERT INTO product_roadmaps (
             id, product_id, active_revision_id, approved_revision_id, pending_revision_id,
             latest_ai_revision_id, latest_revision_number, authority,
             approved_by, approved_by_name, approved_at, version,
             created_by, created_at, updated_by, updated_at
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6, $7, $8,
             $9, $10, $11, $12,
             $13, $14, $15, $16
           );`,
          [
            row.id,
            row.product_id,
            row.active_revision_id,
            row.approved_revision_id ?? null,
            row.pending_revision_id ?? null,
            row.latest_ai_revision_id ?? null,
            row.latest_revision_number,
            row.authority,
            row.approved_by ?? null,
            row.approved_by_name ?? null,
            row.approved_at ?? null,
            row.version,
            row.created_by,
            row.created_at,
            row.updated_by,
            row.updated_at
          ]
        );
      }

      // 34. roadmap_revisions (sort parent revisions before child revisions)
      const roadmapRevisionRows = [...(await loadRows('roadmap_revisions'))].sort(
        (a, b) => Number(a.revision_number) - Number(b.revision_number)
      );
      for (const row of roadmapRevisionRows) {
        await tx.query(
          `INSERT INTO roadmap_revisions (
             id, roadmap_id, product_id, revision_number, supersedes_revision_id,
             revision_origin, authority, generation_run_id,
             context_manifest_id, context_manifest_hash,
             input_digest, content_digest, graph_digest,
             pinned_priority_revision_map_json, pinned_dependency_edge_revision_map_json,
             pinned_alignment_revision_map_json, coverage_summary_json,
             created_by, created_by_actor_type, created_at, change_summary
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6, $7, $8,
             $9, $10,
             $11, $12, $13,
             $14, $15,
             $16, $17,
             $18, $19, $20, $21
           );`,
          [
            row.id,
            row.roadmap_id,
            row.product_id,
            row.revision_number,
            row.supersedes_revision_id ?? null,
            row.revision_origin,
            row.authority,
            row.generation_run_id ?? null,
            row.context_manifest_id ?? null,
            row.context_manifest_hash ?? null,
            row.input_digest,
            row.content_digest,
            row.graph_digest,
            jsonCol(row.pinned_priority_revision_map_json ?? {}),
            jsonCol(row.pinned_dependency_edge_revision_map_json ?? {}),
            row.pinned_alignment_revision_map_json !== null &&
            row.pinned_alignment_revision_map_json !== undefined
              ? jsonCol(row.pinned_alignment_revision_map_json)
              : null,
            jsonCol(row.coverage_summary_json ?? {}),
            row.created_by,
            row.created_by_actor_type,
            row.created_at,
            row.change_summary ?? null
          ]
        );
      }

      // 35. roadmap_epics
      for (const row of await loadRows('roadmap_epics')) {
        await tx.query(
          `INSERT INTO roadmap_epics (
             id, revision_id, product_id, initiative_id, initiative_binding,
             epic_key, title, outcome, rationale, epic_kind, executability,
             target_repository_id, target_repository_slug,
             sequence_order, release_wave, risk_level, risk_summary,
             source_evidence_refs_json
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6, $7, $8, $9, $10, $11,
             $12, $13,
             $14, $15, $16, $17,
             $18
           );`,
          [
            row.id,
            row.revision_id,
            row.product_id,
            row.initiative_id,
            row.initiative_binding,
            row.epic_key,
            row.title,
            row.outcome,
            row.rationale,
            row.epic_kind,
            row.executability,
            row.target_repository_id ?? null,
            row.target_repository_slug ?? null,
            row.sequence_order,
            row.release_wave,
            row.risk_level,
            row.risk_summary,
            jsonCol(row.source_evidence_refs_json ?? [])
          ]
        );
      }

      // 36. roadmap_epic_feature_mappings
      for (const row of await loadRows('roadmap_epic_feature_mappings')) {
        await tx.query(
          `INSERT INTO roadmap_epic_feature_mappings (
             id, revision_id, epic_id, product_id,
             feature_id, feature_revision_id, feature_content_digest,
             role_in_epic, rationale
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9);`,
          [
            row.id,
            row.revision_id,
            row.epic_id,
            row.product_id,
            row.feature_id,
            row.feature_revision_id,
            row.feature_content_digest,
            row.role_in_epic,
            row.rationale
          ]
        );
      }

      // 37. roadmap_epic_dependencies
      for (const row of await loadRows('roadmap_epic_dependencies')) {
        await tx.query(
          `INSERT INTO roadmap_epic_dependencies (
             id, revision_id, product_id, prerequisite_epic_id, dependent_epic_id,
             kind, is_cross_repository, can_share_execution_batch, rationale,
             derived_from_feature_edge_ids_json, derived_from_feature_edge_revision_ids_json
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11);`,
          [
            row.id,
            row.revision_id,
            row.product_id,
            row.prerequisite_epic_id,
            row.dependent_epic_id,
            row.kind,
            row.is_cross_repository,
            row.can_share_execution_batch,
            row.rationale,
            jsonCol(row.derived_from_feature_edge_ids_json ?? []),
            jsonCol(row.derived_from_feature_edge_revision_ids_json ?? [])
          ]
        );
      }

      // 38. roadmap_unassigned_features
      for (const row of await loadRows('roadmap_unassigned_features')) {
        await tx.query(
          `INSERT INTO roadmap_unassigned_features (
             id, revision_id, product_id, feature_id, feature_revision_id,
             feature_content_digest, reason_kind, rationale, blocking_conflict_id
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9);`,
          [
            row.id,
            row.revision_id,
            row.product_id,
            row.feature_id,
            row.feature_revision_id,
            row.feature_content_digest,
            row.reason_kind,
            row.rationale,
            row.blocking_conflict_id ?? null
          ]
        );
      }

      // 39. roadmap_cross_repo_flags
      for (const row of await loadRows('roadmap_cross_repo_flags')) {
        await tx.query(
          `INSERT INTO roadmap_cross_repo_flags (
             id, revision_id, product_id, kind, feature_id,
             epic_ids_json, repository_ids_json, summary, remediation_guidance
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9);`,
          [
            row.id,
            row.revision_id,
            row.product_id,
            row.kind,
            row.feature_id ?? null,
            jsonCol(row.epic_ids_json ?? []),
            jsonCol(row.repository_ids_json ?? []),
            row.summary,
            row.remediation_guidance
          ]
        );
      }

      // 40. roadmap_conflicts
      for (const row of await loadRows('roadmap_conflicts')) {
        await tx.query(
          `INSERT INTO roadmap_conflicts (
             id, revision_id, product_id, kind, severity, message,
             affected_epic_ids_json, affected_feature_ids_json, affected_edge_ids_json,
             cycle_path_json, remediation_options_json, clarification_proposal_id
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12);`,
          [
            row.id,
            row.revision_id,
            row.product_id,
            row.kind,
            row.severity,
            row.message,
            jsonCol(row.affected_epic_ids_json ?? []),
            jsonCol(row.affected_feature_ids_json ?? []),
            jsonCol(row.affected_edge_ids_json ?? []),
            row.cycle_path_json !== null && row.cycle_path_json !== undefined
              ? jsonCol(row.cycle_path_json)
              : null,
            jsonCol(row.remediation_options_json ?? []),
            row.clarification_proposal_id ?? null
          ]
        );
      }

      // 41. roadmap_approval_audit_records
      for (const row of await loadRows('roadmap_approval_audit_records')) {
        await tx.query(
          `INSERT INTO roadmap_approval_audit_records (
             id, product_id, roadmap_id, source_revision_id, approved_revision_id,
             revision_number, input_digest, content_digest, graph_digest,
             approved_by, approved_by_name, actor_type, approved_at, rationale,
             staleness_checked_at, blocking_conflict_count, executable_epic_count, deferred_feature_count
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18);`,
          [
            row.id,
            row.product_id,
            row.roadmap_id,
            row.source_revision_id,
            row.approved_revision_id,
            row.revision_number,
            row.input_digest,
            row.content_digest,
            row.graph_digest,
            row.approved_by,
            row.approved_by_name ?? null,
            row.actor_type,
            row.approved_at,
            row.rationale ?? null,
            row.staleness_checked_at,
            row.blocking_conflict_count,
            row.executable_epic_count,
            row.deferred_feature_count
          ]
        );
      }

      // 42. initiative_roadmap_selections
      for (const row of await loadRows('initiative_roadmap_selections')) {
        await tx.query(
          `INSERT INTO initiative_roadmap_selections (
             id, product_id, initiative_id, origin_kind, target_repository_id, target_repository_slug,
             roadmap_id, roadmap_revision_id, roadmap_revision_number, roadmap_content_digest,
             roadmap_graph_digest, roadmap_approval_audit_id, roadmap_epic_id, roadmap_epic_key,
             roadmap_epic_title, roadmap_epic_outcome, founder_intent_summary,
             pinned_feature_refs_json, selected_by, selected_by_name, selected_by_actor_type,
             selected_at, rationale
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9, $10,
             $11, $12, $13, $14,
             $15, $16, $17,
             $18, $19, $20, $21,
             $22, $23
           );`,
          [
            row.id,
            row.product_id,
            row.initiative_id,
            row.origin_kind,
            row.target_repository_id,
            row.target_repository_slug,
            row.roadmap_id ?? null,
            row.roadmap_revision_id ?? null,
            row.roadmap_revision_number ?? null,
            row.roadmap_content_digest ?? null,
            row.roadmap_graph_digest ?? null,
            row.roadmap_approval_audit_id ?? null,
            row.roadmap_epic_id ?? null,
            row.roadmap_epic_key ?? null,
            row.roadmap_epic_title ?? null,
            row.roadmap_epic_outcome ?? null,
            row.founder_intent_summary ?? null,
            jsonCol(row.pinned_feature_refs_json ?? []),
            row.selected_by,
            row.selected_by_name ?? null,
            row.selected_by_actor_type,
            row.selected_at,
            row.rationale ?? null
          ]
        );
      }

      // 43. epic_compilation_candidates (sort by candidate_version ASC so supersedes_candidate_id FK is satisfied)
      const epicCompilationCandidates = [...(await loadRows('epic_compilation_candidates'))].sort(
        (a, b) => Number(a.candidate_version) - Number(b.candidate_version)
      );
      for (const row of epicCompilationCandidates) {
        await tx.query(
          `INSERT INTO epic_compilation_candidates (
             id, product_id, initiative_id, candidate_version, supersedes_candidate_id,
             job_id, origin_kind, selection_id, target_mode, target_status,
             lifecycle_status, approval_status, input_digest, candidate_digest,
             active_attempt_id, created_by, created_at, updated_at, version, payload_json
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6, $7, $8, $9, $10,
             $11, $12, $13, $14,
             $15, $16, $17, $18, $19, $20::jsonb
           );`,
          [
            row.id,
            row.product_id,
            row.initiative_id,
            row.candidate_version,
            row.supersedes_candidate_id ?? null,
            row.job_id,
            row.origin_kind,
            row.selection_id ?? null,
            row.target_mode,
            row.target_status,
            row.lifecycle_status,
            row.approval_status,
            row.input_digest,
            row.candidate_digest ?? null,
            row.active_attempt_id ?? null,
            row.created_by,
            row.created_at,
            row.updated_at,
            row.version,
            jsonCol(row.payload_json)
          ]
        );
      }

      // 44. epic_compilation_stage_outputs
      for (const row of await loadRows('epic_compilation_stage_outputs')) {
        await tx.query(
          `INSERT INTO epic_compilation_stage_outputs (
             id, candidate_id, product_id, initiative_id, stage_key, stage_order,
             stage_input_digest, output_digest, status, attempt_id, committed_at, payload_json
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9, $10, $11, $12::jsonb
           );`,
          [
            row.id,
            row.candidate_id,
            row.product_id,
            row.initiative_id,
            row.stage_key,
            row.stage_order,
            row.stage_input_digest,
            row.output_digest,
            row.status,
            row.attempt_id,
            row.committed_at,
            jsonCol(row.payload_json)
          ]
        );
      }

      // 45. epic_behavioral_spec_revisions (sort by revision_number ASC so supersedes_revision_id FK is satisfied)
      const behavioralSpecRevisions = [...(await loadRows('epic_behavioral_spec_revisions'))].sort(
        (a, b) => Number(a.revision_number) - Number(b.revision_number)
      );
      for (const row of behavioralSpecRevisions) {
        await tx.query(
          `INSERT INTO epic_behavioral_spec_revisions (
             id, spec_id, product_id, initiative_id, candidate_id, revision_number,
             supersedes_revision_id, status, authority_classification, planning_mode,
             ui_applicability, spec_input_digest, spec_content_digest,
             created_by, created_at, updated_at, payload_json
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9, $10,
             $11, $12, $13,
             $14, $15, $16, $17::jsonb
           );`,
          [
            row.id,
            row.spec_id,
            row.product_id,
            row.initiative_id,
            row.candidate_id,
            row.revision_number,
            row.supersedes_revision_id ?? null,
            row.status,
            row.authority_classification,
            row.planning_mode,
            row.ui_applicability,
            row.spec_input_digest,
            row.spec_content_digest,
            row.created_by,
            row.created_at,
            row.updated_at,
            jsonCol(row.payload_json)
          ]
        );
      }

      // 46. epic_candidate_confirmed_observations
      for (const row of await loadRows('epic_candidate_confirmed_observations')) {
        await tx.query(
          `INSERT INTO epic_candidate_confirmed_observations (
             candidate_id, observation_id, product_id, confirmed_at, payload_json
           ) VALUES ($1, $2, $3, $4, $5::jsonb);`,
          [
            row.candidate_id,
            row.observation_id,
            row.product_id,
            row.confirmed_at,
            jsonCol(row.payload_json)
          ]
        );
      }

      // 47. epic_architecture_foundation_revisions (sort by revision_number ASC so supersedes_revision_id FK is satisfied)
      const foundationRevisions = [
        ...(await loadRows('epic_architecture_foundation_revisions'))
      ].sort((a, b) => Number(a.revision_number) - Number(b.revision_number));
      for (const row of foundationRevisions) {
        await tx.query(
          `INSERT INTO epic_architecture_foundation_revisions (
             id, foundation_id, product_id, initiative_id, candidate_id, revision_number,
             supersedes_revision_id, status, authority_classification, planning_mode,
             modeling_profile, foundation_input_digest, domain_model_digest,
             adr_bundle_digest, bootstrap_spec_digest, foundation_content_digest,
             created_by, created_at, payload_json
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9, $10,
             $11, $12, $13,
             $14, $15, $16,
             $17, $18, $19::jsonb
           );`,
          [
            row.id,
            row.foundation_id,
            row.product_id,
            row.initiative_id,
            row.candidate_id,
            row.revision_number,
            row.supersedes_revision_id ?? null,
            row.status,
            row.authority_classification,
            row.planning_mode,
            row.modeling_profile,
            row.foundation_input_digest,
            row.domain_model_digest,
            row.adr_bundle_digest,
            row.bootstrap_spec_digest,
            row.foundation_content_digest,
            row.created_by,
            row.created_at,
            jsonCol(row.payload_json)
          ]
        );
      }

      // 48. epic_greenfield_seed_evidence
      for (const row of await loadRows('epic_greenfield_seed_evidence')) {
        await tx.query(
          `INSERT INTO epic_greenfield_seed_evidence (
             id, product_id, initiative_id, candidate_id,
             repository_id, repository_snapshot_id, commit_sha,
             seed_evidence_digest, recorded_at, payload_json
           ) VALUES (
             $1, $2, $3, $4,
             $5, $6, $7,
             $8, $9, $10::jsonb
           );`,
          [
            row.id,
            row.product_id,
            row.initiative_id,
            row.candidate_id,
            row.repository_id,
            row.repository_snapshot_id,
            row.commit_sha,
            row.seed_evidence_digest,
            row.recorded_at,
            jsonCol(row.payload_json)
          ]
        );
      }

      // 47. product_architecture_policies
      for (const row of await loadRows('product_architecture_policies')) {
        await tx.query(
          `INSERT INTO product_architecture_policies (
             id, product_id, slug, name, lifecycle_state,
             active_approved_revision_id, latest_revision_number,
             created_by, created_at, updated_at,
             archived_at, archived_by, archive_rationale, payload_json
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6, $7,
             $8, $9, $10,
             $11, $12, $13, $14::jsonb
           );`,
          [
            row.id,
            row.product_id,
            row.slug,
            row.name,
            row.lifecycle_state,
            row.active_approved_revision_id ?? null,
            row.latest_revision_number,
            row.created_by,
            row.created_at,
            row.updated_at,
            row.archived_at ?? null,
            row.archived_by ?? null,
            row.archive_rationale ?? null,
            jsonCol(row.payload_json)
          ]
        );
      }

      // 48. architecture_policy_revisions (sort by revision_number ASC for supersedes_revision_id FK)
      const archPolicyRevisions = [...(await loadRows('architecture_policy_revisions'))].sort(
        (a, b) => Number(a.revision_number) - Number(b.revision_number)
      );
      for (const row of archPolicyRevisions) {
        await tx.query(
          `INSERT INTO architecture_policy_revisions (
             id, policy_id, product_id, revision_number, supersedes_revision_id,
             profile_kind, status, authority_classification, policy_digest,
             created_by, created_at, payload_json
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6, $7, $8, $9,
             $10, $11, $12::jsonb
           );`,
          [
            row.id,
            row.policy_id,
            row.product_id,
            row.revision_number,
            row.supersedes_revision_id ?? null,
            row.profile_kind,
            row.status,
            row.authority_classification,
            row.policy_digest,
            row.created_by,
            row.created_at,
            jsonCol(row.payload_json)
          ]
        );
      }

      // 49. architecture_policy_exceptions
      for (const row of await loadRows('architecture_policy_exceptions')) {
        await tx.query(
          `INSERT INTO architecture_policy_exceptions (
             id, policy_id, product_id, base_policy_revision_id, base_policy_digest,
             scope_kind, repository_id, initiative_id,
             compatible_with_repository_exception_ids, supersedes_repository_rule_keys,
             status, exception_digest, expires_at, created_by, created_at, payload_json
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6, $7, $8,
             $9::jsonb, $10::jsonb,
             $11, $12, $13, $14, $15, $16::jsonb
           );`,
          [
            row.id,
            row.policy_id,
            row.product_id,
            row.base_policy_revision_id,
            row.base_policy_digest,
            row.scope_kind,
            row.repository_id ?? null,
            row.initiative_id ?? null,
            row.compatible_with_repository_exception_ids !== null &&
            row.compatible_with_repository_exception_ids !== undefined
              ? jsonCol(row.compatible_with_repository_exception_ids)
              : null,
            row.supersedes_repository_rule_keys !== null &&
            row.supersedes_repository_rule_keys !== undefined
              ? jsonCol(row.supersedes_repository_rule_keys)
              : null,
            row.status,
            row.exception_digest,
            row.expires_at ?? null,
            row.created_by,
            row.created_at,
            jsonCol(row.payload_json)
          ]
        );
      }

      // 50. architecture_policy_idempotency
      for (const row of await loadRows('architecture_policy_idempotency')) {
        await tx.query(
          `INSERT INTO architecture_policy_idempotency (
             product_id, operation, idempotency_key, request_digest, response_json, created_at
           ) VALUES ($1, $2, $3, $4, $5::jsonb, $6);`,
          [
            row.product_id,
            row.operation,
            row.idempotency_key,
            row.request_digest,
            jsonCol(row.response_json),
            row.created_at
          ]
        );
      }
      // 49. epic_shared_solution_design_revisions (sort by revision_number ASC so supersedes_revision_id FK is satisfied)
      const sharedSolutionDesignRevisions = [
        ...(await loadRows('epic_shared_solution_design_revisions'))
      ].sort((a, b) => Number(a.revision_number) - Number(b.revision_number));
      for (const row of sharedSolutionDesignRevisions) {
        await tx.query(
          `INSERT INTO epic_shared_solution_design_revisions (
             id, design_id, product_id, initiative_id, candidate_id, revision_number,
             supersedes_revision_id, status, authority_classification,
             design_input_digest, contracts_digest, ui_constraints_digest,
             downstream_bundle_digest, design_content_digest,
             created_by, created_at, payload_json
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9,
             $10, $11, $12,
             $13, $14,
             $15, $16, $17::jsonb
           );`,
          [
            row.id,
            row.design_id,
            row.product_id,
            row.initiative_id,
            row.candidate_id,
            row.revision_number,
            row.supersedes_revision_id ?? null,
            row.status,
            row.authority_classification,
            row.design_input_digest,
            row.contracts_digest,
            row.ui_constraints_digest,
            row.downstream_bundle_digest,
            row.design_content_digest,
            row.created_by,
            row.created_at,
            jsonCol(row.payload_json)
          ]
        );
      }
      // 50. epic_design_brief_revisions
      const designBriefRevisions = [...(await loadRows('epic_design_brief_revisions'))].sort(
        (a, b) => Number(a.revision_number) - Number(b.revision_number)
      );
      for (const row of designBriefRevisions) {
        await tx.query(
          `INSERT INTO epic_design_brief_revisions (
             id, brief_id, product_id, initiative_id, candidate_id, revision_number,
             supersedes_revision_id, status, input_digest, brief_content_digest,
             created_by, created_at, payload_json
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb);`,
          [
            row.id,
            row.brief_id,
            row.product_id,
            row.initiative_id,
            row.candidate_id,
            row.revision_number,
            row.supersedes_revision_id ?? null,
            row.status,
            row.input_digest,
            row.brief_content_digest,
            row.created_by,
            row.created_at,
            jsonCol(row.payload_json)
          ]
        );
      }
      // 51. epic_visual_inspection_records
      for (const row of await loadRows('epic_visual_inspection_records')) {
        await tx.query(
          `INSERT INTO epic_visual_inspection_records (
             id, product_id, initiative_id, candidate_id, design_revision_id,
             provider_name, provider_mode, consent_record_id, consent_json,
             created_by, created_at, payload_json
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12::jsonb);`,
          [
            row.id,
            row.product_id,
            row.initiative_id,
            row.candidate_id,
            row.design_revision_id,
            row.provider_name,
            row.provider_mode,
            row.consent_record_id,
            jsonCol(row.consent_json),
            row.created_by,
            row.created_at,
            jsonCol(row.payload_json)
          ]
        );
      }
      // 52. epic_visual_intent_contract_revisions
      const visualIntentRevisions = [
        ...(await loadRows('epic_visual_intent_contract_revisions'))
      ].sort((a, b) => Number(a.revision_number) - Number(b.revision_number));
      for (const row of visualIntentRevisions) {
        await tx.query(
          `INSERT INTO epic_visual_intent_contract_revisions (
             id, contract_id, product_id, initiative_id, candidate_id, revision_number,
             supersedes_revision_id, status, authority_classification, applicability,
             input_digest, screens_digest, contract_content_digest, downstream_bundle_digest,
             created_by, created_at, payload_json
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9, $10,
             $11, $12, $13, $14,
             $15, $16, $17::jsonb
           );`,
          [
            row.id,
            row.contract_id,
            row.product_id,
            row.initiative_id,
            row.candidate_id,
            row.revision_number,
            row.supersedes_revision_id ?? null,
            row.status,
            row.authority_classification,
            row.applicability,
            row.input_digest,
            row.screens_digest,
            row.contract_content_digest,
            row.downstream_bundle_digest,
            row.created_by,
            row.created_at,
            jsonCol(row.payload_json)
          ]
        );
      }
      // 53. epic_conditional_artifact_plan_revisions
      const conditionalArtifactPlanRevisions = [
        ...(await loadRows('epic_conditional_artifact_plan_revisions'))
      ].sort((a, b) => Number(a.revision_number) - Number(b.revision_number));
      for (const row of conditionalArtifactPlanRevisions) {
        await tx.query(
          `INSERT INTO epic_conditional_artifact_plan_revisions (
             id, plan_id, product_id, initiative_id, candidate_id, revision_number,
             supersedes_revision_id, status, authority_classification,
             input_digest, plan_content_digest, artifacts_digest, downstream_bundle_digest,
             created_by, created_at, payload_json
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9,
             $10, $11, $12, $13,
             $14, $15, $16::jsonb
           );`,
          [
            row.id,
            row.plan_id,
            row.product_id,
            row.initiative_id,
            row.candidate_id,
            row.revision_number,
            row.supersedes_revision_id ?? null,
            row.status,
            row.authority_classification,
            row.input_digest,
            row.plan_content_digest,
            row.artifacts_digest,
            row.downstream_bundle_digest,
            row.created_by,
            row.created_at,
            jsonCol(row.payload_json)
          ]
        );
      }
      // 54. epic_story_set_revisions
      const storySetRevisions = [...(await loadRows('epic_story_set_revisions'))].sort(
        (a, b) => Number(a.revision_number) - Number(b.revision_number)
      );
      for (const row of storySetRevisions) {
        await tx.query(
          `INSERT INTO epic_story_set_revisions (
             id, story_set_id, product_id, initiative_id, candidate_id, revision_number,
             supersedes_revision_id, status, authority_classification, promotion_status,
             story_set_input_digest, decomposition_plan_digest, staged_stories_digest,
             story_set_content_digest, created_at, updated_at, payload_json
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9, $10,
             $11, $12, $13,
             $14, $15, $16, $17::jsonb
           );`,
          [
            row.id,
            row.story_set_id,
            row.product_id,
            row.initiative_id,
            row.candidate_id,
            row.revision_number,
            row.supersedes_revision_id ?? null,
            row.status,
            row.authority_classification,
            row.promotion_status,
            row.story_set_input_digest,
            row.decomposition_plan_digest,
            row.staged_stories_digest,
            row.story_set_content_digest,
            row.created_at,
            row.updated_at,
            jsonCol(row.payload_json)
          ]
        );
      }
      // 55. epic_independent_reviews
      const independentReviews = [...(await loadRows('epic_independent_reviews'))].sort(
        (a, b) => Number(a.review_number) - Number(b.review_number)
      );
      for (const row of independentReviews) {
        await tx.query(
          `INSERT INTO epic_independent_reviews (
             id, product_id, initiative_id, candidate_id, review_number, supersedes_review_id,
             idempotency_key, story_set_id,
             initial_story_set_revision_id, initial_review_input_digest,
             final_story_set_revision_id, final_story_set_content_digest, final_review_input_digest,
             status, convergence_status, review_content_digest,
             created_at, updated_at, payload_json
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8,
             $9, $10,
             $11, $12, $13,
             $14, $15, $16,
             $17, $18, $19::jsonb
           );`,
          [
            row.id,
            row.product_id,
            row.initiative_id,
            row.candidate_id,
            row.review_number,
            row.supersedes_review_id ?? null,
            row.idempotency_key ?? null,
            row.story_set_id,
            row.initial_story_set_revision_id,
            row.initial_review_input_digest,
            row.final_story_set_revision_id,
            row.final_story_set_content_digest,
            row.final_review_input_digest,
            row.status,
            row.convergence_status,
            row.review_content_digest,
            row.created_at,
            row.updated_at,
            jsonCol(row.payload_json)
          ]
        );
      }
      // 56. epic_acceptance_contracts
      const acceptanceContracts = [...(await loadRows('epic_acceptance_contracts'))].sort(
        (a, b) => Number(a.revision_number) - Number(b.revision_number)
      );
      for (const row of acceptanceContracts) {
        await tx.query(
          `INSERT INTO epic_acceptance_contracts (
             id, contract_id, product_id, initiative_id, candidate_id,
             revision_number, supersedes_revision_id, idempotency_key,
             status, acceptance_contract_digest,
             final_integration_story_id, final_integration_story_hash,
             created_at, created_by, payload_json
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6, $7, $8,
             $9, $10,
             $11, $12,
             $13, $14, $15::jsonb
           );`,
          [
            row.id,
            row.contract_id,
            row.product_id,
            row.initiative_id,
            row.candidate_id,
            row.revision_number,
            row.supersedes_revision_id ?? null,
            row.idempotency_key ?? null,
            row.status,
            row.acceptance_contract_digest,
            row.final_integration_story_id,
            row.final_integration_story_hash,
            row.created_at,
            row.created_by,
            jsonCol(row.payload_json)
          ]
        );
      }
      // 57. epic_candidate_approvals
      const candidateApprovals = [...(await loadRows('epic_candidate_approvals'))].sort(
        (a, b) =>
          (a.supersedes_approval_id ? 1 : 0) - (b.supersedes_approval_id ? 1 : 0) ||
          String(a.decided_at).localeCompare(String(b.decided_at))
      );
      for (const row of candidateApprovals) {
        await tx.query(
          `INSERT INTO epic_candidate_approvals (
             id, product_id, initiative_id, candidate_id,
             candidate_version, candidate_digest,
             acceptance_contract_revision_id, acceptance_contract_digest,
             actor_id, actor_type, decided_at, status, supersedes_approval_id, payload_json
           ) VALUES (
             $1, $2, $3, $4,
             $5, $6,
             $7, $8,
             $9, $10, $11, $12, $13, $14::jsonb
           );`,
          [
            row.id,
            row.product_id,
            row.initiative_id,
            row.candidate_id,
            row.candidate_version,
            row.candidate_digest,
            row.acceptance_contract_revision_id,
            row.acceptance_contract_digest,
            row.actor_id,
            row.actor_type,
            row.decided_at,
            row.status,
            row.supersedes_approval_id ?? null,
            jsonCol(row.payload_json)
          ]
        );
      }

      // 58. epic_external_design_asset_locators
      for (const row of await loadRows('epic_external_design_asset_locators')) {
        await tx.query(
          `INSERT INTO epic_external_design_asset_locators (
             id, product_id, initiative_id, candidate_id,
             design_artifact_id, design_revision_id, asset_relative_path,
             expected_content_hash, pinned_at, payload_json
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb);`,
          [
            row.id,
            row.product_id,
            row.initiative_id,
            row.candidate_id,
            row.design_artifact_id,
            row.design_revision_id,
            row.asset_relative_path,
            row.expected_content_hash,
            row.pinned_at,
            jsonCol(row.payload_json)
          ]
        );
      }

      // 59. epic_approved_source_excerpts
      for (const row of await loadRows('epic_approved_source_excerpts')) {
        await tx.query(
          `INSERT INTO epic_approved_source_excerpts (
             id, product_id, initiative_id, candidate_id,
             source_id, source_revision_id, excerpt_hash, approved_at, payload_json
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb);`,
          [
            row.id,
            row.product_id,
            row.initiative_id,
            row.candidate_id,
            row.source_id,
            row.source_revision_id,
            row.excerpt_hash,
            row.approved_at,
            jsonCol(row.payload_json)
          ]
        );
      }

      // 60. epic_handoff_packages
      for (const row of await loadRows('epic_handoff_packages')) {
        await tx.query(
          `INSERT INTO epic_handoff_packages (
             id, product_id, initiative_id, candidate_id,
             candidate_version, package_version, package_kind, is_export_ready,
             package_digest, archive_object_key, archive_sha256, archive_byte_count,
             disclosure_preview_digest, rendered_at, rendered_by, payload_json
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::jsonb);`,
          [
            row.id,
            row.product_id,
            row.initiative_id,
            row.candidate_id,
            row.candidate_version,
            row.package_version,
            row.package_kind,
            row.is_export_ready,
            row.package_digest,
            row.archive_object_key,
            row.archive_sha256,
            row.archive_byte_count,
            row.disclosure_preview_digest,
            row.rendered_at,
            row.rendered_by,
            jsonCol(row.payload_json)
          ]
        );
      }

      // 61. epic_export_runs
      for (const row of await loadRows('epic_export_runs')) {
        await tx.query(
          `INSERT INTO epic_export_runs (
             id, product_id, initiative_id, candidate_id, candidate_version,
             candidate_digest, handoff_package_digest, disclosure_preview_digest,
             conflict_preview_digest, operation_mode, status,
             target_repository_id, target_container, target_commit_sha,
             seed_evidence_id, seed_evidence_digest,
             authorized_by, authorized_at, all_required_mappings_verified, payload_json
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20::jsonb);`,
          [
            row.id,
            row.product_id,
            row.initiative_id,
            row.candidate_id,
            row.candidate_version,
            row.candidate_digest,
            row.handoff_package_digest,
            row.disclosure_preview_digest,
            row.conflict_preview_digest ?? null,
            row.operation_mode,
            row.status,
            row.target_repository_id ?? null,
            row.target_container,
            row.target_commit_sha ?? null,
            row.seed_evidence_id ?? null,
            row.seed_evidence_digest ?? null,
            row.authorized_by,
            row.authorized_at,
            row.all_required_mappings_verified,
            jsonCol(row.payload_json)
          ]
        );
      }

      // 62. epic_sdlc_batch_manifests
      for (const row of await loadRows('epic_sdlc_batch_manifests')) {
        await tx.query(
          `INSERT INTO epic_sdlc_batch_manifests (
             id, product_id, initiative_id, candidate_id, candidate_version,
             manifest_version, manifest_digest, handoff_package_id, handoff_package_version,
             latest_export_run_id, excluded_tracking_issue_number,
             excluded_human_gate_or_tracker_issue_numbers,
             candidate_digest, handoff_package_digest, schema_version,
             created_at, created_by, payload_json
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13, $14, $15, $16, $17, $18::jsonb);`,
          [
            row.id,
            row.product_id,
            row.initiative_id,
            row.candidate_id,
            row.candidate_version,
            row.manifest_version,
            row.manifest_digest,
            row.handoff_package_id ?? null,
            row.handoff_package_version ?? null,
            row.latest_export_run_id ?? null,
            row.excluded_tracking_issue_number ?? null,
            row.excluded_human_gate_or_tracker_issue_numbers !== undefined &&
            row.excluded_human_gate_or_tracker_issue_numbers !== null
              ? jsonCol(row.excluded_human_gate_or_tracker_issue_numbers)
              : null,
            row.candidate_digest,
            row.handoff_package_digest,
            row.schema_version,
            row.created_at,
            row.created_by,
            jsonCol(row.payload_json)
          ]
        );
      }
    });

    // Step 4: Post-Restore Verification
    const errors: string[] = [];
    const verifiedProducts: string[] = [];
    const verifiedInitiatives: string[] = [];
    const verifiedScopedBinaryObjects: string[] = [];
    const verifiedBaselines: string[] = [];
    const verifiedSourceRevisions: string[] = [];
    const verifiedProjections: string[] = [];
    const verifiedStories: string[] = [];
    const verifiedBacklogExportMappings: string[] = [];
    const verifiedValidationRuns: string[] = [];
    const verifiedGovernanceApprovals: string[] = [];

    try {
      // Verify table row counts match manifest counts
      for (const [tableName, meta] of Object.entries(manifest.tables)) {
        const countRes = await this.db.query<{ count: string | number }>(
          `SELECT COUNT(*) as count FROM ${tableName};`
        );
        const actualCount = Number(countRes.rows[0]?.count ?? 0);
        if (actualCount !== meta.count) {
          errors.push(
            `Table '${tableName}' row count mismatch after restore: expected ${meta.count}, actual ${actualCount}`
          );
        }
      }

      // Verify products & initiatives
      const prodRes = await this.db.query<{ id: string; lifecycle_state: string }>(
        `SELECT id, lifecycle_state FROM products ORDER BY id ASC;`
      );
      for (const pr of prodRes.rows) {
        const product = await this.repo.getProduct(pr.id);
        if (!product) {
          errors.push(`Product '${pr.id}' not found after restore`);
        } else if (product.lifecycleState !== pr.lifecycle_state) {
          errors.push(
            `Product '${pr.id}' lifecycleState mismatch: expected '${pr.lifecycle_state}', got '${product.lifecycleState}'`
          );
        } else {
          verifiedProducts.push(pr.id);
        }
      }

      const initRes = await this.db.query<{
        id: string;
        product_id: string;
        lifecycle_state: string;
      }>(`SELECT id, product_id, lifecycle_state FROM initiatives ORDER BY id ASC;`);
      for (const ir of initRes.rows) {
        const initiative = await this.repo.getInitiative(ir.id, ir.product_id);
        if (!initiative) {
          errors.push(
            `Initiative '${ir.id}' not found under product '${ir.product_id}' after restore`
          );
        } else if (initiative.lifecycleState !== ir.lifecycle_state) {
          errors.push(
            `Initiative '${ir.id}' lifecycleState mismatch: expected '${ir.lifecycle_state}', got '${initiative.lifecycleState}'`
          );
        } else {
          verifiedInitiatives.push(ir.id);
        }
      }

      // Verify scoped_binary_objects, blobs, and cross-product non-exposure
      const binRes = await this.db.query<{
        id: string;
        product_id: string;
        initiative_id: string | null;
        scope_kind: string;
        object_key: string;
        byte_count: number | string;
        content_hash: string;
        artifact_kind: string | null;
      }>(
        `SELECT id, product_id, initiative_id, scope_kind, object_key, byte_count, content_hash, artifact_kind FROM scoped_binary_objects ORDER BY id ASC;`
      );

      const distinctProductIds = Array.from(new Set(binRes.rows.map((r) => r.product_id)));
      for (const br of binRes.rows) {
        const objScope = columnsToPlanningScope(br.product_id, br.initiative_id, br.scope_kind);
        try {
          const loaded = await this.repo.getScopedBinaryObjectContent(br.id, objScope);
          if (!loaded) {
            errors.push(`Scoped binary object '${br.id}' not found after restore`);
            continue;
          }
          if (
            loaded.record.byteCount !== Number(br.byte_count) ||
            loaded.record.contentHash !== br.content_hash
          ) {
            errors.push(`Scoped binary object '${br.id}' metadata mismatch after restore`);
            continue;
          }
          for (const otherPid of distinctProductIds) {
            if (otherPid === br.product_id) continue;
            const otherScope = createProductScope(otherPid);
            const crossObj = await this.repo.getScopedBinaryObject(br.id, otherScope);
            const crossContent = await this.repo.getScopedBinaryObjectContent(br.id, otherScope);
            if (crossObj || crossContent) {
              errors.push(
                `Cross-product exposure detected: binary object '${br.id}' owned by '${br.product_id}' was readable from '${otherPid}'`
              );
            }
          }
          verifiedScopedBinaryObjects.push(br.id);
        } catch (err) {
          errors.push(
            `Scoped binary object '${br.id}' verification failed: ${(err as Error).message}`
          );
        }
      }

      // Verify baselines and exact manifest lineage under explicit scope
      const baselinesTableFile = path.join(this.backupDir, 'tables', 'baselines.json');
      const manifestBaselines: {
        id: string;
        requirement_revisions: string | string[];
        policy_constraint_revisions?: string | string[];
        product_id?: string;
        initiative_id?: string;
      }[] = JSON.parse(await fs.readFile(baselinesTableFile, 'utf8'));

      for (const mb of manifestBaselines) {
        verifiedBaselines.push(mb.id);
        const baselineScope = columnsToInitiativeScope(mb.product_id, mb.initiative_id);
        const baseline = await this.repo.getRequirementsBaseline(
          createRequirementsBaselineId(mb.id),
          baselineScope
        );
        if (!baseline) {
          errors.push(`Baseline '${mb.id}' from manifest not found after restore`);
          continue;
        }
        const expectedReqs: string[] =
          typeof mb.requirement_revisions === 'string'
            ? JSON.parse(mb.requirement_revisions)
            : mb.requirement_revisions;
        if (JSON.stringify(baseline.requirementRevisions) !== JSON.stringify(expectedReqs)) {
          errors.push(`Baseline '${mb.id}' requirementRevisions mismatch from backup manifest`);
        }
        for (const reqRevId of baseline.requirementRevisions) {
          const rev = await this.repo.getRequirementRevision(
            createRequirementRevisionId(reqRevId),
            baselineScope
          );
          if (!rev) {
            errors.push(
              `Baseline '${baseline.id}' requirement revision '${reqRevId}' not found after restore`
            );
          }
        }
      }

      // Verify sources, content hashes, and locator indexes under explicit scope
      const sourceRevisionsTableFile = path.join(this.backupDir, 'tables', 'source_revisions.json');
      let manifestSourceRevisions: { id: string; locator_index?: unknown }[] = [];
      try {
        manifestSourceRevisions = JSON.parse(await fs.readFile(sourceRevisionsTableFile, 'utf8'));
      } catch {
        // ignore if not present
      }
      const backupLocatorMap = new Map<string, unknown>();
      for (const msr of manifestSourceRevisions) {
        const loc =
          typeof msr.locator_index === 'string' ? JSON.parse(msr.locator_index) : msr.locator_index;
        backupLocatorMap.set(msr.id, loc ?? []);
      }

      const sourcesRes = await this.db.query<{
        id: string;
        content_hash: string;
        product_id: string;
        initiative_id: string | null;
        scope_kind: string;
      }>(
        `SELECT id, content_hash, product_id, initiative_id, scope_kind FROM source_revisions ORDER BY id ASC;`
      );
      for (const s of sourcesRes.rows) {
        const srcScope = columnsToPlanningScope(s.product_id, s.initiative_id, s.scope_kind);
        const sr = await this.repo.getSourceRevision(createSourceRevisionId(s.id), srcScope);
        if (!sr) {
          errors.push(`Source revision '${s.id}' not found after restore`);
        } else {
          const recomputed = crypto.createHash('sha256').update(sr.rawText).digest('hex');
          if (recomputed !== s.content_hash || recomputed !== sr.revision.contentHash) {
            errors.push(
              `Source revision '${s.id}' content hash mismatch: expected '${s.content_hash}', computed '${recomputed}'`
            );
          } else {
            verifiedSourceRevisions.push(s.id);
          }
          if (!Array.isArray(sr.locatorIndex)) {
            errors.push(`Source revision '${s.id}' locator index is not an array`);
          } else if (backupLocatorMap.has(s.id)) {
            const expectedLocatorIndex = backupLocatorMap.get(s.id);
            if (!isDeepStrictEqual(sr.locatorIndex, expectedLocatorIndex)) {
              errors.push(`Source revision '${s.id}' locator index mismatch against backup table`);
            }
          }
        }
      }

      // Verify projections and content integrity under explicit scope
      const blobManifestMap = new Map<string, { sha256: string; size: number }>();
      for (const b of manifest.blobs) {
        blobManifestMap.set(b.key, b);
      }

      const projRes = await this.db.query<{
        id: string;
        content: string;
        payload_ref?: string | null;
        product_id: string;
        initiative_id: string;
      }>(
        `SELECT id, content, payload_ref, product_id, initiative_id FROM projections ORDER BY id ASC;`
      );
      for (const p of projRes.rows) {
        const projScope = columnsToInitiativeScope(p.product_id, p.initiative_id);
        const pr = await this.repo.getProjectionRecord(p.id, projScope);
        if (!pr) {
          errors.push(`Projection '${p.id}' not found after restore`);
        } else {
          if (pr.content !== p.content) {
            errors.push(`Projection '${p.id}' content mismatch after restore`);
          } else {
            verifiedProjections.push(p.id);
          }

          // Verify projection content hash against blob manifest
          const blobKey = p.payload_ref || `projections/${p.id}.artifact`;
          const blobMeta = blobManifestMap.get(blobKey);
          if (blobMeta) {
            const actualSha256 = crypto.createHash('sha256').update(pr.content).digest('hex');
            if (actualSha256 !== blobMeta.sha256) {
              errors.push(
                `Projection '${p.id}' content hash mismatch against blob manifest '${blobKey}': expected '${blobMeta.sha256}', actual '${actualSha256}'`
              );
            }
          }
        }
      }

      // Verify stories under explicit scope
      const storyRes = await this.db.query<{
        id: string;
        product_id: string;
        initiative_id: string;
      }>(`SELECT id, product_id, initiative_id FROM stories ORDER BY id ASC;`);
      for (const st of storyRes.rows) {
        const storyScope = columnsToInitiativeScope(st.product_id, st.initiative_id);
        const story = await this.repo.getStory(createStoryId(st.id), storyScope);
        if (!story) {
          errors.push(`Story '${st.id}' not found after restore`);
        } else {
          verifiedStories.push(st.id);
        }
      }

      // Verify backlog export mappings under explicit scope
      const bmapRes = await this.db.query<{
        id: string;
        product_id: string;
        initiative_id: string;
      }>(`SELECT id, product_id, initiative_id FROM backlog_export_mappings ORDER BY id ASC;`);
      for (const bm of bmapRes.rows) {
        const bmScope = columnsToInitiativeScope(bm.product_id, bm.initiative_id);
        const mapping = await this.repo.getBacklogExportMapping(bm.id, bmScope);
        if (!mapping) {
          errors.push(`Backlog export mapping '${bm.id}' not found after restore`);
        } else {
          verifiedBacklogExportMappings.push(bm.id);
        }
      }

      // Verify validation runs
      const valRunRes = await this.db.query<{ id: string; evidence_digest: string }>(
        `SELECT id, evidence_digest FROM validation_runs ORDER BY id ASC;`
      );
      for (const vr of valRunRes.rows) {
        const run = await this.repo.getValidationRun(vr.id);
        if (!run) {
          errors.push(`Validation run '${vr.id}' not found after restore`);
        } else {
          if (run.evidenceDigest !== vr.evidence_digest) {
            errors.push(
              `Validation run '${vr.id}' evidence digest mismatch: expected '${vr.evidence_digest}', got '${run.evidenceDigest}'`
            );
          } else {
            verifiedValidationRuns.push(vr.id);
          }
        }
      }

      // Verify governance approvals (and status/linkage)
      const appRes = await this.db.query<{
        id: string;
        status: string;
        supersedes?: string | null;
      }>(`SELECT id, status, supersedes FROM governance_approvals ORDER BY id ASC;`);
      for (const ar of appRes.rows) {
        const approval = await this.repo.getGovernanceApproval(ar.id);
        if (!approval) {
          errors.push(`Governance approval '${ar.id}' not found after restore`);
        } else {
          if (approval.status !== ar.status) {
            errors.push(
              `Governance approval '${ar.id}' status mismatch: expected '${ar.status}', got '${approval.status}'`
            );
          } else if ((ar.supersedes ?? undefined) !== approval.supersedes) {
            errors.push(
              `Governance approval '${ar.id}' supersedes mismatch: expected '${ar.supersedes}', got '${approval.supersedes}'`
            );
          } else {
            verifiedGovernanceApprovals.push(ar.id);
          }
        }
      }
    } catch (err) {
      errors.push(`Post-restore verification error: ${(err as Error).message}`);
    }

    const verified = integrityVerified && errors.length === 0;

    return {
      verified,
      checksumsVerified: integrityVerified && errors.length === 0,
      baselineCount: verifiedBaselines.length,
      verifiedProducts,
      verifiedInitiatives,
      verifiedScopedBinaryObjects,
      verifiedBaselines,
      verifiedSourceRevisions,
      verifiedProjections,
      verifiedStories,
      verifiedBacklogExportMappings,
      verifiedValidationRuns,
      verifiedGovernanceApprovals,
      errors
    };
  }
}
