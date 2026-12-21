import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  IRequirementsRepository,
  SourceRevisionRecord,
  ReconciliationRecord,
  ProjectionRecord,
  StoryRecord,
  EvaluationRunRecord,
  ScopedBinaryObjectRecord
} from '../../../application/ports/persistence/IRequirementsRepository.js';
import type { IObjectStore } from '../../../application/ports/persistence/IObjectStore.js';
import type { ISqlDatabaseClient } from '../../../application/ports/persistence/ISqlDatabaseClient.js';
import {
  createRequirementRevisionId,
  createRequirementsBaselineId,
  type RequirementRevision,
  type CandidateFinding,
  type RequirementsBaseline,
  type PolicyConstraintRevision,
  type EngineeringDecision,
  type Product,
  type Initiative,
  type RegisteredRepository,
  type RepositoryContextSnapshot,
  type DesignArtifact,
  type DesignArtifactRevision
} from '@solutions-studio/domain';
import { computeContentHash } from '../markdown/deriveLocatorIndex.js';
import {
  columnsToInitiativeScope,
  planningScopeToColumns,
  resolveEffectiveInitiativeScope
} from '../scopePersistenceHelpers.js';

export interface LocalStoreMigrationOptions {
  readonly sourceDir: string;
  readonly targetRepo: IRequirementsRepository;
  readonly targetDb: ISqlDatabaseClient;
  readonly targetObjectStore: IObjectStore;
  readonly dryRun?: boolean;
}

export interface MigrationAttestationReport {
  readonly timestamp: string;
  readonly sourceDir: string;
  readonly dryRun: boolean;
  readonly recordCounts: {
    products?: number;
    registeredRepositories?: number;
    repositoryContextSnapshots?: number;
    initiatives?: number;
    scopedBinaryObjects?: number;
    designArtifacts?: number;
    designArtifactRevisions?: number;
    sources: number;
    sourceRevisions: number;
    requirements: number;
    requirementRevisions: number;
    findings: number;
    reconciliationRecords: number;
    baselines: number;
    policyConstraints: number;
    policyConstraintRevisions: number;
    engineeringDecisions: number;
    projections: number;
    stories: number;
    evaluationRuns: number;
  };
  readonly verified: boolean;
  readonly baselineVerification: readonly {
    baselineId: string;
    requirementRevisionCount: number;
    verified: boolean;
  }[];
  readonly sha256Attestation: string;
}

export class LocalStoreMigrationService {
  private readonly sourceDir: string;
  private readonly targetRepo: IRequirementsRepository;
  private readonly targetDb: ISqlDatabaseClient;
  private readonly targetObjectStore: IObjectStore;
  private readonly dryRun: boolean;

  constructor(options: LocalStoreMigrationOptions) {
    this.sourceDir = options.sourceDir;
    this.targetRepo = options.targetRepo;
    this.targetDb = options.targetDb;
    this.targetObjectStore = options.targetObjectStore;
    this.dryRun = options.dryRun ?? false;
  }

  private async readJsonFile<T>(filePath: string): Promise<T | undefined> {
    try {
      const text = await fs.readFile(filePath, 'utf8');
      return JSON.parse(text) as T;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return undefined;
      }
      throw err;
    }
  }

  private async listJsonFiles(subDir: string): Promise<string[]> {
    const dir = path.join(this.sourceDir, subDir);
    try {
      const entries = await fs.readdir(dir);
      return entries
        .filter((f) => f.endsWith('.json'))
        .map((f) => path.join(dir, f))
        .sort();
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return [];
      }
      throw err;
    }
  }

  private async listJsonlFiles(subDir: string): Promise<string[]> {
    const dir = path.join(this.sourceDir, subDir);
    try {
      const entries = await fs.readdir(dir);
      return entries
        .filter((f) => f.endsWith('.jsonl'))
        .map((f) => path.join(dir, f))
        .sort();
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return [];
      }
      throw err;
    }
  }

  async migrate(): Promise<MigrationAttestationReport> {
    const counts = {
      products: 0,
      registeredRepositories: 0,
      repositoryContextSnapshots: 0,
      initiatives: 0,
      scopedBinaryObjects: 0,
      designArtifacts: 0,
      designArtifactRevisions: 0,
      sources: 0,
      sourceRevisions: 0,
      requirements: 0,
      requirementRevisions: 0,
      findings: 0,
      reconciliationRecords: 0,
      baselines: 0,
      policyConstraints: 0,
      policyConstraintRevisions: 0,
      engineeringDecisions: 0,
      projections: 0,
      stories: 0,
      evaluationRuns: 0
    };

    // 0. Products & Initiatives
    const productFiles = await this.listJsonFiles('products');
    for (const file of productFiles) {
      const prod = await this.readJsonFile<Product>(file);
      if (prod?.id) {
        counts.products++;
        if (!this.dryRun) {
          await this.targetDb.query(
            `INSERT INTO products (
               id, name, slug, description, lifecycle_state, is_legacy,
               created_at, created_by, updated_at, archived_at, archived_by, archive_rationale
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
             ON CONFLICT (id) DO NOTHING;`,
            [
              prod.id,
              prod.name,
              prod.slug,
              prod.description ?? null,
              prod.lifecycleState,
              prod.isLegacy === true,
              prod.createdAt,
              prod.createdBy,
              prod.updatedAt,
              prod.archivedAt ?? null,
              prod.archivedBy ?? null,
              prod.archiveRationale ?? null
            ]
          );
        }
      }
    }

    const registeredRepoFiles = await this.listJsonFiles('registered-repositories');
    for (const file of registeredRepoFiles) {
      const repo = await this.readJsonFile<RegisteredRepository>(file);
      if (repo?.id) {
        counts.registeredRepositories++;
        if (!this.dryRun) {
          await this.targetDb.query(
            `INSERT INTO registered_repositories (
               id, product_id, provider, repository_slug, external_repository_id,
               default_branch, visibility, access_mode, status, refresh_status,
               last_verified_at, last_refreshed_at, last_verified_commit_sha,
               last_observed_commit_sha, last_observed_issues_snapshot_hash,
               last_observed_pull_requests_snapshot_hash, last_staleness_checked_at,
               last_refresh_error_code, last_refresh_error_message,
               registered_at, registered_by, archived_at, archived_by, archive_rationale
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24)
             ON CONFLICT (id) DO NOTHING;`,
            [
              repo.id,
              repo.productId,
              repo.provider,
              repo.repositorySlug,
              repo.externalRepositoryId ?? null,
              repo.defaultBranch ?? null,
              repo.visibility ?? null,
              repo.accessMode ?? 'read-only',
              repo.status,
              repo.refreshStatus ?? 'PENDING',
              repo.lastVerifiedAt ?? null,
              repo.lastRefreshedAt ?? null,
              repo.lastVerifiedCommitSha ?? null,
              repo.lastObservedCommitSha ?? null,
              repo.lastObservedIssuesSnapshotHash ?? null,
              repo.lastObservedPullRequestsSnapshotHash ?? null,
              repo.lastStalenessCheckedAt ?? null,
              repo.lastRefreshErrorCode ?? null,
              repo.lastRefreshErrorMessage ?? null,
              repo.registeredAt,
              repo.registeredBy,
              repo.archivedAt ?? null,
              repo.archivedBy ?? null,
              repo.archiveRationale ?? null
            ]
          );
        }
      }
    }

    const repoSnapshotFiles = await this.listJsonFiles('repository-snapshots');
    const repoSnapshots: RepositoryContextSnapshot[] = [];
    for (const file of repoSnapshotFiles) {
      const snap = await this.readJsonFile<RepositoryContextSnapshot>(file);
      if (snap?.id) {
        repoSnapshots.push(snap);
      }
    }
    repoSnapshots.sort((a, b) => a.sequenceNumber - b.sequenceNumber);
    for (const snap of repoSnapshots) {
      counts.repositoryContextSnapshots!++;
      if (!this.dryRun) {
        await this.targetDb.query(
          `INSERT INTO repository_context_snapshots (
             id, product_id, repository_id, provider, repository_slug, branch,
             commit_sha, sequence_number, previous_snapshot_id, captured_at, captured_by,
             manifest_digest, completeness, design_evidence_status, analysis_mode, payload_json
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::jsonb)
           ON CONFLICT (id) DO NOTHING;`,
          [
            snap.id,
            snap.productId,
            snap.repositoryId,
            snap.provider,
            snap.repositorySlug,
            snap.branch,
            snap.commitSha,
            snap.sequenceNumber,
            snap.previousSnapshotId ?? null,
            snap.capturedAt,
            snap.capturedBy,
            snap.manifestDigest,
            snap.manifest.completeness,
            snap.designEvidence.status,
            snap.manifest.modelMetadata.analysisMode,
            JSON.stringify({
              manifest: snap.manifest,
              capabilityMap: snap.capabilityMap,
              designEvidence: snap.designEvidence
            })
          ]
        );
      }
    }

    const initiativeFiles = await this.listJsonFiles('initiatives');
    for (const file of initiativeFiles) {
      const init = await this.readJsonFile<Initiative>(file);
      if (init?.id) {
        counts.initiatives++;
        if (!this.dryRun) {
          await this.targetDb.query(
            `INSERT INTO initiatives (
               id, product_id, name, slug, description, lifecycle_state, selected_repository_id,
               is_legacy, created_at, created_by, updated_at, archived_at, archived_by, archive_rationale
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
             ON CONFLICT (id) DO NOTHING;`,
            [
              init.id,
              init.productId,
              init.name,
              init.slug,
              init.description ?? null,
              init.lifecycleState,
              init.selectedRepositoryId ?? null,
              init.isLegacy === true,
              init.createdAt,
              init.createdBy,
              init.updatedAt,
              init.archivedAt ?? null,
              init.archivedBy ?? null,
              init.archiveRationale ?? null
            ]
          );
        }
      }
    }

    // 1. Sources & Source Revisions
    const sourceRevFiles = await this.listJsonFiles('source-revisions');
    for (const file of sourceRevFiles) {
      const rec = await this.readJsonFile<SourceRevisionRecord>(file);
      if (rec?.revision) {
        counts.sourceRevisions++;
        const contentHash = computeContentHash(rec.rawText ?? '');
        if (rec.revision.contentHash !== contentHash) {
          throw new Error(
            `Source revision '${rec.revision.id}' content hash mismatch during migration: recorded '${rec.revision.contentHash}', calculated '${contentHash}'`
          );
        }
        const scopeCols = planningScopeToColumns(rec.revision.scope, 'product');
        if (!this.dryRun) {
          const blobKey = `sources/${rec.revision.sourceId}/${rec.revision.id}.md`;
          await this.targetObjectStore.putObject(blobKey, rec.rawText ?? '', {
            contentType: 'text/markdown',
            contentHash
          });
          const sourceIndex = await this.readJsonFile<{
            title?: string;
            category?: string;
            description?: string;
            lifecycleState?: string;
            activeRevisionId?: string;
            latestRevisionId?: string;
            archivedAt?: string;
            archivedBy?: string;
            archiveRationale?: string;
            createdAt?: string;
            createdBy?: string;
            updatedAt?: string;
            updatedBy?: string;
          }>(path.join(this.sourceDir, 'source-index', `${rec.revision.sourceId}.json`));
          await this.targetDb.query(
            `INSERT INTO sources (
               id, source_type, product_id, initiative_id, scope_kind,
               title, category, description, lifecycle_state, active_revision_id,
               archived_at, archived_by, archive_rationale,
               created_at, created_by, updated_at, updated_by
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NULL, $10, $11, $12, COALESCE($13, NOW()), $14, $15, $16)
             ON CONFLICT (id) DO NOTHING;`,
            [
              rec.revision.sourceId,
              rec.sourceType ?? 'sop',
              scopeCols.productId,
              scopeCols.initiativeId,
              scopeCols.scopeKind,
              sourceIndex?.title ?? null,
              sourceIndex?.category ?? null,
              sourceIndex?.description ?? null,
              sourceIndex?.lifecycleState ?? 'ACTIVE',
              sourceIndex?.archivedAt ?? null,
              sourceIndex?.archivedBy ?? null,
              sourceIndex?.archiveRationale ?? null,
              sourceIndex?.createdAt ?? rec.revision.capturedAt ?? null,
              sourceIndex?.createdBy ?? null,
              sourceIndex?.updatedAt ?? null,
              sourceIndex?.updatedBy ?? null
            ]
          );
          await this.targetDb.query(
            `INSERT INTO source_revisions (
               id, source_id, revision, content_hash, captured_at, verified_at,
               supersedes, source_type, raw_text, payload_ref, locator_index,
               product_id, initiative_id, scope_kind,
               original_filename, mime_type, byte_count, intake_method, captured_by
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
             ON CONFLICT (id) DO NOTHING;`,
            [
              rec.revision.id,
              rec.revision.sourceId,
              rec.revision.revision,
              contentHash,
              rec.revision.capturedAt,
              rec.revision.verifiedAt ?? null,
              rec.revision.supersedes ?? null,
              rec.sourceType ?? null,
              rec.rawText,
              blobKey,
              JSON.stringify(rec.locatorIndex ?? []),
              scopeCols.productId,
              scopeCols.initiativeId,
              scopeCols.scopeKind,
              rec.revision.originalFilename ?? null,
              rec.revision.mimeType ?? null,
              rec.revision.byteCount ?? null,
              rec.revision.intakeMethod ?? null,
              rec.revision.capturedBy ?? null
            ]
          );
        }
      }
    }
    const sourceIndexFiles = await this.listJsonFiles('source-index');
    counts.sources = sourceIndexFiles.length;
    if (!this.dryRun) {
      for (const idxFile of sourceIndexFiles) {
        const sourceId = path.basename(idxFile, '.json');
        const sourceIndex = await this.readJsonFile<{
          activeRevisionId?: string;
          latestRevisionId?: string;
        }>(idxFile);
        const activeRevId = sourceIndex?.activeRevisionId ?? sourceIndex?.latestRevisionId;
        if (activeRevId) {
          await this.targetDb.query(
            `UPDATE sources SET active_revision_id = $2 WHERE id = $1 AND active_revision_id IS NULL;`,
            [sourceId, activeRevId]
          );
        }
      }
    }

    // 1b. Scoped Binary Objects
    const binaryObjFiles = await this.listJsonFiles('binary-objects');
    for (const file of binaryObjFiles) {
      const bo = await this.readJsonFile<ScopedBinaryObjectRecord>(file);
      if (bo?.id) {
        counts.scopedBinaryObjects++;
        if (!this.dryRun) {
          const blobPath = path.join(this.sourceDir, 'blobs', bo.objectKey);
          const blobBuf = await fs.readFile(blobPath).catch(() => undefined);
          if (blobBuf) {
            await this.targetObjectStore.putObject(bo.objectKey, blobBuf, {
              contentType: bo.mimeType,
              contentHash: bo.contentHash
            });
          }
          await this.targetDb.query(
            `INSERT INTO scoped_binary_objects (
               id, product_id, initiative_id, scope_kind, object_key, original_path,
               mime_type, byte_count, content_hash, artifact_kind, source_revision_id,
               metadata, created_at, created_by
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
             ON CONFLICT (id) DO NOTHING;`,
            [
              bo.id,
              bo.productId,
              bo.initiativeId ?? null,
              bo.scopeKind,
              bo.objectKey,
              bo.originalPath,
              bo.mimeType,
              bo.byteCount,
              bo.contentHash,
              bo.artifactKind ?? null,
              bo.sourceRevisionId ?? null,
              JSON.stringify(bo.metadata ?? {}),
              bo.createdAt,
              bo.createdBy
            ]
          );
        }
      }
    }

    // 1c. Design Artifacts & Revisions
    const designArtifactFiles = await this.listJsonFiles('design-artifacts');
    for (const file of designArtifactFiles) {
      const artifact = await this.readJsonFile<DesignArtifact>(file);
      if (artifact?.id) {
        counts.designArtifacts!++;
        if (!this.dryRun) {
          await this.targetDb.query(
            `INSERT INTO design_artifacts (
               id, product_id, initiative_id, scope_kind, artifact_kind, applicability,
               title, description, companion_source_id, lifecycle_state,
               active_revision_id, approved_revision_id, latest_revision_number,
               archived_at, archived_by, archive_rationale,
               created_at, created_by, updated_at, updated_by
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
             ON CONFLICT (id) DO NOTHING;`,
            [
              artifact.id,
              artifact.productId,
              artifact.scope.kind === 'initiative' ? artifact.scope.initiativeId : null,
              artifact.scope.kind,
              artifact.artifactKind,
              artifact.applicability,
              artifact.title,
              artifact.description ?? null,
              artifact.companionSourceId,
              artifact.lifecycleState,
              artifact.activeRevisionId ?? null,
              artifact.approvedRevisionId ?? null,
              artifact.latestRevisionNumber,
              artifact.archivedAt ?? null,
              artifact.archivedBy ?? null,
              artifact.archiveRationale ?? null,
              artifact.createdAt,
              artifact.createdBy,
              artifact.updatedAt,
              artifact.updatedBy
            ]
          );
        }
      }
    }

    const designRevisionFiles = await this.listJsonFiles('design-artifact-revisions');
    const designRevisions: DesignArtifactRevision[] = [];
    for (const file of designRevisionFiles) {
      const rev = await this.readJsonFile<DesignArtifactRevision>(file);
      if (rev?.id) designRevisions.push(rev);
    }
    designRevisions.sort((a, b) => a.revision - b.revision);
    for (const rev of designRevisions) {
      counts.designArtifactRevisions!++;
      if (!this.dryRun) {
        const payload = {
          sourceAttribution: rev.sourceAttribution,
          ...(rev.pinnedProductDesignSystem
            ? { pinnedProductDesignSystem: rev.pinnedProductDesignSystem }
            : {}),
          ...(rev.overrideDeclaration ? { overrideDeclaration: rev.overrideDeclaration } : {}),
          assets: rev.assets,
          screens: rev.screens,
          evidenceLocators: rev.evidenceLocators,
          ...(rev.approvalRecord ? { approvalRecord: rev.approvalRecord } : {})
        };
        await this.targetDb.query(
          `INSERT INTO design_artifact_revisions (
             id, design_artifact_id, product_id, initiative_id, scope_kind, artifact_kind,
             revision, supersedes, companion_source_revision_id, manifest_digest,
             source_tool, visual_intent_status, authority_classification,
             total_byte_count, payload_json, created_at, created_by
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16,$17)
           ON CONFLICT (id) DO NOTHING;`,
          [
            rev.id,
            rev.designArtifactId,
            rev.productId,
            rev.scope.kind === 'initiative' ? rev.scope.initiativeId : null,
            rev.scope.kind,
            rev.artifactKind,
            rev.revision,
            rev.supersedes ?? null,
            rev.companionSourceRevisionId,
            rev.manifestDigest,
            rev.sourceAttribution.sourceTool,
            rev.visualIntentStatus,
            rev.authorityClassification,
            rev.totalByteCount,
            JSON.stringify(payload),
            rev.createdAt,
            rev.createdBy
          ]
        );
      }
    }

    // 2. Requirements & Requirement Revisions
    const reqRevFiles = await this.listJsonFiles('requirement-revisions');
    for (const file of reqRevFiles) {
      const rev = await this.readJsonFile<RequirementRevision>(file);
      if (rev?.id) {
        counts.requirementRevisions++;
        const revScope = resolveEffectiveInitiativeScope(rev.scope);
        if (!this.dryRun) {
          await this.targetDb.query(
            `INSERT INTO requirements (id, product_id, initiative_id) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING;`,
            [rev.requirementId, revScope.productId, revScope.initiativeId]
          );
          await this.targetDb.query(
            `INSERT INTO requirement_revisions (
               id, requirement_id, revision, statement, category, origin, evidence_basis,
               review_state, resolution_state, evidence, rationale, actor_id,
               baseline_id, originating_projection_id, affected_actors,
               dependencies, supersedes, product_id, initiative_id
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
             ON CONFLICT (id) DO NOTHING;`,
            [
              rev.id,
              rev.requirementId,
              rev.revision,
              rev.statement,
              rev.category,
              rev.origin,
              rev.evidenceBasis ?? null,
              rev.reviewState,
              rev.resolutionState,
              JSON.stringify(rev.evidence ?? []),
              rev.rationale,
              rev.actorId ?? null,
              rev.baselineId ?? null,
              rev.originatingProjectionId ?? null,
              rev.affectedActors ? JSON.stringify(rev.affectedActors) : null,
              rev.dependencies ? JSON.stringify(rev.dependencies) : null,
              rev.supersedes ?? null,
              revScope.productId,
              revScope.initiativeId
            ]
          );
        }
      }
    }
    const reqIndexFiles = await this.listJsonFiles('requirement-index');
    counts.requirements = reqIndexFiles.length;

    // 3. Candidate Findings
    const findingFiles = await this.listJsonFiles('findings');
    for (const file of findingFiles) {
      const finding = await this.readJsonFile<CandidateFinding>(file);
      if (finding?.id) {
        counts.findings++;
        const fScope = resolveEffectiveInitiativeScope(finding.scope);
        if (!this.dryRun) {
          await this.targetDb.query(
            `INSERT INTO candidate_findings (
               id, type, affected_requirement_revisions, evidence, discovered_by,
               disposition, rationale, actor_id, baseline_id, originating_projection_id,
               severity, impact, missing_evidence, stable_key, input_digest,
               priority_rank, analysis_source, supersedes_finding_id, superseded_by_finding_id,
               version, product_id, initiative_id
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, 1, $20, $21)
             ON CONFLICT (id) DO NOTHING;`,
            [
              finding.id,
              finding.type,
              JSON.stringify(finding.affectedRequirementRevisions ?? []),
              JSON.stringify(finding.evidence ?? []),
              finding.discoveredBy,
              finding.disposition,
              finding.rationale,
              finding.actorId ?? null,
              finding.baselineId ?? null,
              finding.originatingProjectionId ?? null,
              finding.severity ?? null,
              finding.impact ?? null,
              finding.missingEvidence !== undefined
                ? JSON.stringify(finding.missingEvidence)
                : null,
              finding.stableKey ?? null,
              finding.inputDigest ?? null,
              finding.priorityRank ?? null,
              finding.analysisSource ?? null,
              finding.supersedesFindingId ?? null,
              finding.supersededByFindingId ?? null,
              fScope.productId,
              fScope.initiativeId
            ]
          );
        }
      }
    }

    // 4. Reconciliation Records
    const reconFiles = [
      ...(await this.listJsonlFiles('reconciliation')),
      ...(await this.listJsonlFiles(path.join('reconciliation', 'finding'))),
      ...(await this.listJsonlFiles(path.join('reconciliation', 'requirement')))
    ];
    for (const file of reconFiles) {
      if (file.endsWith('.jsonl')) {
        const text = await fs.readFile(file, 'utf8');
        const lines = text.split('\n').filter((l) => l.trim().length > 0);
        for (const line of lines) {
          const rec = JSON.parse(line) as ReconciliationRecord;
          counts.reconciliationRecords++;
          const recScope = resolveEffectiveInitiativeScope(rec.scope);
          if (!this.dryRun) {
            if (rec.entityType === 'finding') {
              await this.targetDb.query(
                `INSERT INTO reconciliation_records (
                   id, entity_type, entity_id, requirement_revision_id, action,
                   previous_review_state, new_review_state, previous_resolution_state,
                   new_resolution_state, previous_disposition, new_disposition,
                   rationale, actor_id, recorded_at, product_id, initiative_id
                 ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
                 ON CONFLICT (id) DO NOTHING;`,
                [
                  rec.id,
                  rec.entityType,
                  rec.entityId,
                  null,
                  null,
                  null,
                  null,
                  null,
                  null,
                  rec.previousDisposition ?? null,
                  rec.newDisposition,
                  rec.rationale,
                  rec.actorId ?? null,
                  rec.recordedAt,
                  recScope.productId,
                  recScope.initiativeId
                ]
              );
            } else {
              await this.targetDb.query(
                `INSERT INTO reconciliation_records (
                   id, entity_type, entity_id, requirement_revision_id, action,
                   previous_review_state, new_review_state, previous_resolution_state,
                   new_resolution_state, previous_disposition, new_disposition,
                   rationale, actor_id, recorded_at, product_id, initiative_id
                 ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
                 ON CONFLICT (id) DO NOTHING;`,
                [
                  rec.id,
                  rec.entityType,
                  rec.entityId,
                  rec.requirementRevisionId,
                  rec.action,
                  rec.previousReviewState ?? null,
                  rec.newReviewState,
                  rec.previousResolutionState ?? null,
                  rec.newResolutionState ?? null,
                  null,
                  null,
                  rec.rationale,
                  rec.actorId ?? null,
                  rec.recordedAt,
                  recScope.productId,
                  recScope.initiativeId
                ]
              );
            }
          }
        }
      }
    }

    // 5. Baselines
    const baselineFiles = await this.listJsonFiles('baselines');
    for (const file of baselineFiles) {
      const b = await this.readJsonFile<RequirementsBaseline>(file);
      if (b?.id) {
        counts.baselines++;
        const bScope = resolveEffectiveInitiativeScope(b.scope);
        if (!this.dryRun) {
          await this.targetDb.query(
            `INSERT INTO baselines (
               id, requirement_revisions, policy_constraint_revisions, created_at, created_by,
               product_id, initiative_id
             ) VALUES ($1, $2, $3, $4, $5, $6, $7)
             ON CONFLICT (id) DO NOTHING;`,
            [
              b.id,
              JSON.stringify(b.requirementRevisions ?? []),
              JSON.stringify(b.policyConstraintRevisions ?? []),
              b.createdAt,
              b.createdBy,
              bScope.productId,
              bScope.initiativeId
            ]
          );
        }
      }
    }

    // 6. Policy Constraints & Revisions
    const polRevFiles = await this.listJsonFiles('policy-constraint-revisions');
    for (const file of polRevFiles) {
      const p = await this.readJsonFile<PolicyConstraintRevision>(file);
      if (p?.id) {
        counts.policyConstraintRevisions++;
        const polScopeCols = planningScopeToColumns(p.scope, 'product');
        if (!this.dryRun) {
          await this.targetDb.query(
            `INSERT INTO policy_constraints (id, product_id, initiative_id, scope_kind)
             VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING;`,
            [
              p.policyConstraintId,
              polScopeCols.productId,
              polScopeCols.initiativeId,
              polScopeCols.scopeKind
            ]
          );
          await this.targetDb.query(
            `INSERT INTO policy_constraint_revisions (
               id, policy_constraint_id, revision, statement, authority_reference,
               state, created_at, created_by, supersedes, product_id, initiative_id, scope_kind
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
             ON CONFLICT (id) DO NOTHING;`,
            [
              p.id,
              p.policyConstraintId,
              p.revision,
              p.statement,
              p.authorityReference,
              p.state,
              p.createdAt,
              p.createdBy,
              p.supersedes ?? null,
              polScopeCols.productId,
              polScopeCols.initiativeId,
              polScopeCols.scopeKind
            ]
          );
        }
      }
    }
    const polIndexFiles = await this.listJsonFiles('policy-constraint-index');
    counts.policyConstraints = polIndexFiles.length;

    // 7. Engineering Decisions
    const decisionFiles = await this.listJsonFiles('engineering-decisions');
    for (const file of decisionFiles) {
      const d = await this.readJsonFile<EngineeringDecision>(file);
      if (d?.id) {
        counts.engineeringDecisions++;
        const dScope = resolveEffectiveInitiativeScope(d.scope);
        if (!this.dryRun) {
          await this.targetDb.query(
            `INSERT INTO engineering_decisions (
               id, baseline_id, statement, rationale, requirement_revision_ids,
               policy_constraint_revision_ids, state, created_at, created_by,
               accepted_by, accepted_at, supersedes, transition_rationale, version,
               product_id, initiative_id
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 1, $14, $15)
             ON CONFLICT (id) DO NOTHING;`,
            [
              d.id,
              d.baselineId,
              d.statement,
              d.rationale,
              JSON.stringify(d.requirementRevisionIds ?? []),
              JSON.stringify(d.policyConstraintRevisionIds ?? []),
              d.state,
              d.createdAt,
              d.createdBy,
              d.acceptedBy ?? null,
              d.acceptedAt ?? null,
              d.supersedes ?? null,
              d.transitionRationale ?? null,
              dScope.productId,
              dScope.initiativeId
            ]
          );
        }
      }
    }

    // 8. Projections
    const projectionFiles = await this.listJsonFiles('projections');
    for (const file of projectionFiles) {
      const proj = await this.readJsonFile<ProjectionRecord>(file);
      if (proj?.id) {
        counts.projections++;
        const projScope = resolveEffectiveInitiativeScope(proj.scope);
        if (!this.dryRun) {
          const blobKey = `projections/${proj.id}.artifact`;
          await this.targetObjectStore.putObject(blobKey, proj.content ?? '', {
            contentType: 'text/plain'
          });
          await this.targetDb.query(
            `INSERT INTO projections (
               id, baseline_id, requirement_revision_ids, policy_constraint_revision_ids,
               engineering_decision_ids, artifact_type, content, payload_ref, metadata,
               created_at, version, product_id, initiative_id
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 1, $11, $12)
             ON CONFLICT (id) DO NOTHING;`,
            [
              proj.id,
              proj.baselineId,
              JSON.stringify(proj.requirementRevisionIds ?? []),
              proj.policyConstraintRevisionIds
                ? JSON.stringify(proj.policyConstraintRevisionIds)
                : null,
              proj.engineeringDecisionIds ? JSON.stringify(proj.engineeringDecisionIds) : null,
              proj.artifactType,
              proj.content,
              blobKey,
              JSON.stringify(proj.metadata ?? {}),
              proj.createdAt,
              projScope.productId,
              projScope.initiativeId
            ]
          );
        }
      }
    }

    // 9. Stories
    const storyFiles = await this.listJsonFiles('stories');
    for (const file of storyFiles) {
      const s = await this.readJsonFile<StoryRecord>(file);
      if (s?.id) {
        counts.stories++;
        const sScope = resolveEffectiveInitiativeScope(s.scope);
        if (!this.dryRun) {
          await this.targetDb.query(
            `INSERT INTO stories (
               id, baseline_id, projection_id, title, narrative, requirement_revision_ids,
               policy_constraint_revision_ids, scenarios, acceptance_criteria, gherkin_text,
               metadata, created_at, dependencies, version, product_id, initiative_id
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 1, $14, $15)
             ON CONFLICT (id) DO NOTHING;`,
            [
              s.id,
              s.baselineId,
              s.projectionId,
              s.title,
              JSON.stringify(s.narrative ?? {}),
              JSON.stringify(s.requirementRevisionIds ?? []),
              s.policyConstraintRevisionIds ? JSON.stringify(s.policyConstraintRevisionIds) : null,
              JSON.stringify(s.scenarios ?? []),
              JSON.stringify(s.acceptanceCriteria ?? []),
              s.gherkinText ?? '',
              JSON.stringify(s.metadata ?? {}),
              s.createdAt,
              s.dependencies ? JSON.stringify(s.dependencies) : null,
              sScope.productId,
              sScope.initiativeId
            ]
          );
        }
      }
    }

    // 10. Evaluation Runs
    const evalFiles = await this.listJsonFiles('evaluation-runs');
    for (const file of evalFiles) {
      const er = await this.readJsonFile<EvaluationRunRecord>(file);
      if (er?.id) {
        counts.evaluationRuns++;
        if (!this.dryRun) {
          const blobKey = `evaluation-runs/${er.id}/report.json`;
          await this.targetObjectStore.putObject(blobKey, JSON.stringify(er), {
            contentType: 'application/json'
          });
          await this.targetDb.query(
            `INSERT INTO evaluation_runs (
               id, corpus_version, executed_at, fixture_results, report, payload_ref
             ) VALUES ($1, $2, $3, $4, $5, $6)
             ON CONFLICT (id) DO NOTHING;`,
            [
              er.id,
              er.corpusVersion,
              er.executedAt,
              JSON.stringify(er.fixtureResults ?? []),
              JSON.stringify(er.report ?? {}),
              blobKey
            ]
          );
        }
      }
    }

    // Baseline Verification
    const baselineVerification: {
      baselineId: string;
      requirementRevisionCount: number;
      verified: boolean;
    }[] = [];

    if (!this.dryRun) {
      const baselineRows = await this.targetDb.query<{
        id: string;
        product_id: string;
        initiative_id: string;
      }>(`SELECT id, product_id, initiative_id FROM baselines ORDER BY created_at ASC, id ASC;`);

      for (const row of baselineRows.rows) {
        const bScope = columnsToInitiativeScope(row.product_id, row.initiative_id);
        const b = await this.targetRepo.getRequirementsBaseline(
          createRequirementsBaselineId(row.id),
          bScope
        );
        if (!b) {
          baselineVerification.push({
            baselineId: row.id,
            requirementRevisionCount: 0,
            verified: false
          });
          continue;
        }
        let verified = true;
        for (const revId of b.requirementRevisions) {
          const rev = await this.targetRepo.getRequirementRevision(
            createRequirementRevisionId(revId),
            bScope
          );
          if (!rev) {
            verified = false;
            break;
          }
        }
        baselineVerification.push({
          baselineId: b.id,
          requirementRevisionCount: b.requirementRevisions.length,
          verified
        });
      }
    }

    const sha256Attestation = crypto
      .createHash('sha256')
      .update(JSON.stringify({ counts, baselineVerification, sourceDir: this.sourceDir }))
      .digest('hex');

    return {
      timestamp: new Date().toISOString(),
      sourceDir: this.sourceDir,
      dryRun: this.dryRun,
      recordCounts: counts,
      verified: baselineVerification.every((bv) => bv.verified),
      baselineVerification,
      sha256Attestation
    };
  }
}
