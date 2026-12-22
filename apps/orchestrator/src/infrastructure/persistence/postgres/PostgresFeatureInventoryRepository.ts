import {
  assertNonLegacyProductScope,
  canonicalizeFeaturePair,
  createActorId,
  createContextManifestId,
  createFeatureExtractionRunId,
  createFeatureId,
  createFeatureOverlapId,
  createFeatureRevisionId,
  createInstant,
  createProductId,
  createProductScope,
  createBackgroundJobId,
  type FeatureAuthority,
  type FeatureConfidenceLevel,
  type FeatureEvidenceItem,
  type FeatureExtractionModelRuntime,
  type FeatureExtractionRun,
  type FeatureExtractionRunId,
  type FeatureExtractionRunStatus,
  type FeatureExtractionSummary,
  type FeatureId,
  type FeatureInventoryItem,
  type FeatureLifecycleState,
  type FeatureOverlapCandidate,
  type FeatureOverlapDetectionSource,
  type FeatureOverlapId,
  type FeatureOverlapKind,
  type FeatureOverlapStatus,
  type FeatureRevision,
  type FeatureRevisionId,
  type FeatureRevisionOrigin,
  type FeatureSourcePriority,
  type Instant,
  type ProductId
} from '@solutions-studio/domain';
import type { ISqlDatabaseClient } from '../../../application/ports/persistence/ISqlDatabaseClient.js';
import {
  FeatureInventoryConcurrencyError,
  type FeatureInventoryListFilter,
  type FeatureOverlapListFilter,
  type IFeatureInventoryRepository
} from '../../../application/ports/persistence/IFeatureInventoryRepository.js';

interface ExtractionRunRow {
  readonly id: string;
  readonly product_id: string;
  readonly background_job_id: string;
  readonly context_manifest_id: string;
  readonly context_manifest_hash: string;
  readonly input_digest: string;
  readonly status: FeatureExtractionRunStatus;
  readonly chunk_count: number;
  readonly processed_chunks: number;
  readonly omission_disclosures_json: string;
  readonly incomplete_evidence_warnings_json: string;
  readonly summary_json: string;
  readonly model_runtime_json: string | null;
  readonly extractor_version: string;
  readonly prompt_version: string;
  readonly created_by: string;
  readonly created_at: Date | string;
  readonly updated_at: Date | string;
  readonly completed_at: Date | string | null;
  readonly error_message: string | null;
}

interface FeatureItemRow {
  readonly id: string;
  readonly product_id: string;
  readonly stable_key: string;
  readonly active_revision_id: string;
  readonly pending_revision_id: string | null;
  readonly latest_revision_number: number;
  readonly lifecycle_state: FeatureLifecycleState;
  readonly authority: FeatureAuthority;
  readonly approved_by: string | null;
  readonly approved_by_name: string | null;
  readonly approved_at: Date | string | null;
  readonly approved_revision_id: string | null;
  readonly archived: boolean;
  readonly archived_at: Date | string | null;
  readonly archived_by: string | null;
  readonly archive_rationale: string | null;
  readonly version: number;
  readonly created_by: string;
  readonly created_at: Date | string;
  readonly updated_by: string;
  readonly updated_at: Date | string;
}

interface FeatureRevisionRow {
  readonly id: string;
  readonly feature_id: string;
  readonly product_id: string;
  readonly revision_number: number;
  readonly supersedes_revision_id: string | null;
  readonly revision_origin: FeatureRevisionOrigin;
  readonly authority: FeatureAuthority;
  readonly title: string;
  readonly concise_outcome: string;
  readonly target_users_json: string;
  readonly proposed_group: string | null;
  readonly source_priority_json: string | null;
  readonly confidence: FeatureConfidenceLevel;
  readonly unknowns_json: string;
  readonly evidence_json: string;
  readonly extraction_run_id: string | null;
  readonly context_manifest_id: string | null;
  readonly content_digest: string;
  readonly created_by: string;
  readonly created_by_actor_type: 'human' | 'system' | 'agent';
  readonly created_at: Date | string;
  readonly change_summary: string | null;
}

interface FeatureOverlapRow {
  readonly id: string;
  readonly product_id: string;
  readonly source_feature_id: string;
  readonly target_feature_id: string;
  readonly relationship_kind: FeatureOverlapKind;
  readonly status: FeatureOverlapStatus;
  readonly detection_source: FeatureOverlapDetectionSource;
  readonly similarity_score: number | null;
  readonly rationale: string;
  readonly evidence_json: string;
  readonly extraction_run_id: string | null;
  readonly detected_at: Date | string;
  readonly resolved_by: string | null;
  readonly resolved_at: Date | string | null;
  readonly resolution_rationale: string | null;
}

function toInstant(value: Date | string): Instant {
  return createInstant(value instanceof Date ? value.toISOString() : value);
}

function assertValidProductId(productId: ProductId): ProductId {
  const scope = assertNonLegacyProductScope(createProductScope(productId));
  return scope.productId;
}

function rowToExtractionRun(row: ExtractionRunRow): FeatureExtractionRun {
  const modelRuntime = row.model_runtime_json
    ? (JSON.parse(row.model_runtime_json) as FeatureExtractionModelRuntime)
    : undefined;
  return Object.freeze({
    id: createFeatureExtractionRunId(row.id),
    productId: createProductId(row.product_id),
    backgroundJobId: createBackgroundJobId(row.background_job_id),
    contextManifestId: createContextManifestId(row.context_manifest_id),
    contextManifestHash: row.context_manifest_hash,
    inputDigest: row.input_digest,
    status: row.status,
    chunkCount: row.chunk_count,
    processedChunks: row.processed_chunks,
    omissionDisclosures: Object.freeze(JSON.parse(row.omission_disclosures_json) as string[]),
    incompleteEvidenceWarnings: Object.freeze(
      JSON.parse(row.incomplete_evidence_warnings_json) as string[]
    ),
    summary: Object.freeze(JSON.parse(row.summary_json) as FeatureExtractionSummary),
    ...(modelRuntime ? { modelRuntime: Object.freeze(modelRuntime) } : {}),
    extractorVersion: row.extractor_version,
    promptVersion: row.prompt_version,
    createdBy: createActorId(row.created_by),
    createdAt: toInstant(row.created_at),
    updatedAt: toInstant(row.updated_at),
    ...(row.completed_at ? { completedAt: toInstant(row.completed_at) } : {}),
    ...(row.error_message ? { errorMessage: row.error_message } : {})
  });
}

function rowToFeatureItem(row: FeatureItemRow): FeatureInventoryItem {
  return Object.freeze({
    id: createFeatureId(row.id),
    scope: createProductScope(row.product_id),
    stableKey: row.stable_key,
    activeRevisionId: createFeatureRevisionId(row.active_revision_id),
    ...(row.pending_revision_id
      ? { pendingRevisionId: createFeatureRevisionId(row.pending_revision_id) }
      : {}),
    latestRevisionNumber: row.latest_revision_number,
    lifecycleState: row.lifecycle_state,
    authority: row.authority,
    ...(row.approved_by ? { approvedBy: createActorId(row.approved_by) } : {}),
    ...(row.approved_by_name ? { approvedByName: row.approved_by_name } : {}),
    ...(row.approved_at ? { approvedAt: toInstant(row.approved_at) } : {}),
    ...(row.approved_revision_id
      ? { approvedRevisionId: createFeatureRevisionId(row.approved_revision_id) }
      : {}),
    archived: Boolean(row.archived),
    ...(row.archived_at ? { archivedAt: toInstant(row.archived_at) } : {}),
    ...(row.archived_by ? { archivedBy: createActorId(row.archived_by) } : {}),
    ...(row.archive_rationale ? { archiveRationale: row.archive_rationale } : {}),
    version: row.version,
    createdBy: createActorId(row.created_by),
    createdAt: toInstant(row.created_at),
    updatedBy: createActorId(row.updated_by),
    updatedAt: toInstant(row.updated_at)
  });
}

function rowToFeatureRevision(row: FeatureRevisionRow): FeatureRevision {
  const sourcePriority = row.source_priority_json
    ? (JSON.parse(row.source_priority_json) as FeatureSourcePriority)
    : undefined;
  return Object.freeze({
    id: createFeatureRevisionId(row.id),
    featureId: createFeatureId(row.feature_id),
    productId: createProductId(row.product_id),
    revisionNumber: row.revision_number,
    ...(row.supersedes_revision_id
      ? { supersedesRevisionId: createFeatureRevisionId(row.supersedes_revision_id) }
      : {}),
    revisionOrigin: row.revision_origin,
    authority: row.authority,
    title: row.title,
    conciseOutcome: row.concise_outcome,
    targetUsers: Object.freeze(JSON.parse(row.target_users_json) as string[]),
    ...(row.proposed_group ? { proposedGroup: row.proposed_group } : {}),
    ...(sourcePriority ? { sourcePriority } : {}),
    confidence: row.confidence,
    unknowns: Object.freeze(JSON.parse(row.unknowns_json) as string[]),
    evidence: Object.freeze(JSON.parse(row.evidence_json) as FeatureEvidenceItem[]),
    ...(row.extraction_run_id
      ? { extractionRunId: createFeatureExtractionRunId(row.extraction_run_id) }
      : {}),
    ...(row.context_manifest_id
      ? { contextManifestId: createContextManifestId(row.context_manifest_id) }
      : {}),
    contentDigest: row.content_digest,
    createdBy: createActorId(row.created_by),
    createdByActorType: row.created_by_actor_type,
    createdAt: toInstant(row.created_at),
    ...(row.change_summary ? { changeSummary: row.change_summary } : {})
  });
}

function rowToOverlap(row: FeatureOverlapRow): FeatureOverlapCandidate {
  return Object.freeze({
    id: createFeatureOverlapId(row.id),
    productId: createProductId(row.product_id),
    sourceFeatureId: createFeatureId(row.source_feature_id),
    targetFeatureId: createFeatureId(row.target_feature_id),
    relationshipKind: row.relationship_kind,
    status: row.status,
    detectionSource: row.detection_source,
    ...(row.similarity_score !== null && row.similarity_score !== undefined
      ? { similarityScore: Number(row.similarity_score) }
      : {}),
    rationale: row.rationale,
    evidence: Object.freeze(JSON.parse(row.evidence_json) as FeatureEvidenceItem[]),
    ...(row.extraction_run_id
      ? { extractionRunId: createFeatureExtractionRunId(row.extraction_run_id) }
      : {}),
    detectedAt: toInstant(row.detected_at),
    ...(row.resolved_by ? { resolvedBy: createActorId(row.resolved_by) } : {}),
    ...(row.resolved_at ? { resolvedAt: toInstant(row.resolved_at) } : {}),
    ...(row.resolution_rationale ? { resolutionRationale: row.resolution_rationale } : {})
  });
}

export class PostgresFeatureInventoryRepository implements IFeatureInventoryRepository {
  constructor(private readonly db: ISqlDatabaseClient) {}

  async createExtractionRun(run: FeatureExtractionRun): Promise<FeatureExtractionRun> {
    assertValidProductId(run.productId);
    await this.db.query(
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
      )`,
      [
        run.id,
        run.productId,
        run.backgroundJobId,
        run.contextManifestId,
        run.contextManifestHash,
        run.inputDigest,
        run.status,
        run.chunkCount,
        run.processedChunks,
        JSON.stringify(run.omissionDisclosures),
        JSON.stringify(run.incompleteEvidenceWarnings),
        JSON.stringify(run.summary),
        run.modelRuntime ? JSON.stringify(run.modelRuntime) : null,
        run.extractorVersion,
        run.promptVersion,
        run.createdBy,
        run.createdAt,
        run.updatedAt,
        run.completedAt ?? null,
        run.errorMessage ?? null
      ]
    );
    return run;
  }

  async updateExtractionRun(run: FeatureExtractionRun): Promise<FeatureExtractionRun> {
    assertValidProductId(run.productId);
    await this.db.query(
      `UPDATE feature_extraction_runs SET
        status = $3,
        chunk_count = $4,
        processed_chunks = $5,
        omission_disclosures_json = $6,
        incomplete_evidence_warnings_json = $7,
        summary_json = $8,
        model_runtime_json = $9,
        updated_at = $10,
        completed_at = $11,
        error_message = $12
      WHERE id = $1 AND product_id = $2`,
      [
        run.id,
        run.productId,
        run.status,
        run.chunkCount,
        run.processedChunks,
        JSON.stringify(run.omissionDisclosures),
        JSON.stringify(run.incompleteEvidenceWarnings),
        JSON.stringify(run.summary),
        run.modelRuntime ? JSON.stringify(run.modelRuntime) : null,
        run.updatedAt,
        run.completedAt ?? null,
        run.errorMessage ?? null
      ]
    );
    return run;
  }

  async getExtractionRun(
    productId: ProductId,
    runId: FeatureExtractionRunId
  ): Promise<FeatureExtractionRun | undefined> {
    assertValidProductId(productId);
    const res = await this.db.query<ExtractionRunRow>(
      `SELECT * FROM feature_extraction_runs WHERE product_id = $1 AND id = $2`,
      [productId, runId]
    );
    return res.rows[0] ? rowToExtractionRun(res.rows[0]) : undefined;
  }

  async findSucceededExtractionRunByInputDigest(
    productId: ProductId,
    inputDigest: string
  ): Promise<FeatureExtractionRun | undefined> {
    assertValidProductId(productId);
    const res = await this.db.query<ExtractionRunRow>(
      `SELECT * FROM feature_extraction_runs
       WHERE product_id = $1 AND input_digest = $2 AND status = 'succeeded'
       ORDER BY created_at DESC LIMIT 1`,
      [productId, inputDigest]
    );
    return res.rows[0] ? rowToExtractionRun(res.rows[0]) : undefined;
  }

  async listExtractionRuns(
    productId: ProductId,
    filter?: { readonly limit?: number }
  ): Promise<readonly FeatureExtractionRun[]> {
    assertValidProductId(productId);
    const limit = filter?.limit ?? 50;
    const res = await this.db.query<ExtractionRunRow>(
      `SELECT * FROM feature_extraction_runs
       WHERE product_id = $1
       ORDER BY created_at DESC LIMIT $2`,
      [productId, limit]
    );
    return res.rows.map(rowToExtractionRun);
  }

  private async insertRevision(tx: ISqlDatabaseClient, rev: FeatureRevision): Promise<void> {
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
      )`,
      [
        rev.id,
        rev.featureId,
        rev.productId,
        rev.revisionNumber,
        rev.supersedesRevisionId ?? null,
        rev.revisionOrigin,
        rev.authority,
        rev.title,
        rev.conciseOutcome,
        JSON.stringify(rev.targetUsers),
        rev.proposedGroup ?? null,
        rev.sourcePriority ? JSON.stringify(rev.sourcePriority) : null,
        rev.confidence,
        JSON.stringify(rev.unknowns),
        JSON.stringify(rev.evidence),
        rev.extractionRunId ?? null,
        rev.contextManifestId ?? null,
        rev.contentDigest,
        rev.createdBy,
        rev.createdByActorType,
        rev.createdAt,
        rev.changeSummary ?? null
      ]
    );
  }

  async createFeatureWithRevision(
    item: FeatureInventoryItem,
    initialRevision: FeatureRevision
  ): Promise<{ readonly item: FeatureInventoryItem; readonly revision: FeatureRevision }> {
    assertValidProductId(item.scope.productId);
    return this.db.transaction(async (tx) => {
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
        )`,
        [
          item.id,
          item.scope.productId,
          item.stableKey,
          item.activeRevisionId,
          item.pendingRevisionId ?? null,
          item.latestRevisionNumber,
          item.lifecycleState,
          item.authority,
          item.approvedBy ?? null,
          item.approvedByName ?? null,
          item.approvedAt ?? null,
          item.approvedRevisionId ?? null,
          item.archived,
          item.archivedAt ?? null,
          item.archivedBy ?? null,
          item.archiveRationale ?? null,
          item.version,
          item.createdBy,
          item.createdAt,
          item.updatedBy,
          item.updatedAt
        ]
      );
      await this.insertRevision(tx, initialRevision);
      return { item, revision: initialRevision };
    });
  }

  private async updateFeatureRow(
    tx: ISqlDatabaseClient,
    item: FeatureInventoryItem,
    expectedVersion: number
  ): Promise<void> {
    const res = await tx.query(
      `UPDATE feature_inventory_items SET
        active_revision_id = $3,
        pending_revision_id = $4,
        latest_revision_number = $5,
        lifecycle_state = $6,
        authority = $7,
        approved_by = $8,
        approved_by_name = $9,
        approved_at = $10,
        approved_revision_id = $11,
        archived = $12,
        archived_at = $13,
        archived_by = $14,
        archive_rationale = $15,
        version = $16,
        updated_by = $17,
        updated_at = $18
      WHERE id = $1 AND product_id = $2 AND version = $19`,
      [
        item.id,
        item.scope.productId,
        item.activeRevisionId,
        item.pendingRevisionId ?? null,
        item.latestRevisionNumber,
        item.lifecycleState,
        item.authority,
        item.approvedBy ?? null,
        item.approvedByName ?? null,
        item.approvedAt ?? null,
        item.approvedRevisionId ?? null,
        item.archived,
        item.archivedAt ?? null,
        item.archivedBy ?? null,
        item.archiveRationale ?? null,
        item.version,
        item.updatedBy,
        item.updatedAt,
        expectedVersion
      ]
    );
    if (res.rowCount === 0) {
      throw new FeatureInventoryConcurrencyError(item.id, expectedVersion);
    }
  }

  async appendFeatureRevisionAndUpdateItem(
    item: FeatureInventoryItem,
    newRevision: FeatureRevision,
    expectedVersion: number
  ): Promise<{ readonly item: FeatureInventoryItem; readonly revision: FeatureRevision }> {
    assertValidProductId(item.scope.productId);
    return this.db.transaction(async (tx) => {
      await this.updateFeatureRow(tx, item, expectedVersion);
      await this.insertRevision(tx, newRevision);
      return { item, revision: newRevision };
    });
  }

  async updateFeatureItem(
    item: FeatureInventoryItem,
    expectedVersion: number
  ): Promise<FeatureInventoryItem> {
    assertValidProductId(item.scope.productId);
    await this.updateFeatureRow(this.db, item, expectedVersion);
    return item;
  }

  async getFeature(
    productId: ProductId,
    featureId: FeatureId
  ): Promise<FeatureInventoryItem | undefined> {
    assertValidProductId(productId);
    const res = await this.db.query<FeatureItemRow>(
      `SELECT * FROM feature_inventory_items WHERE product_id = $1 AND id = $2`,
      [productId, featureId]
    );
    return res.rows[0] ? rowToFeatureItem(res.rows[0]) : undefined;
  }

  async getFeatureByStableKey(
    productId: ProductId,
    stableKey: string
  ): Promise<FeatureInventoryItem | undefined> {
    assertValidProductId(productId);
    const res = await this.db.query<FeatureItemRow>(
      `SELECT * FROM feature_inventory_items WHERE product_id = $1 AND stable_key = $2`,
      [productId, stableKey]
    );
    return res.rows[0] ? rowToFeatureItem(res.rows[0]) : undefined;
  }

  async listFeatures(
    productId: ProductId,
    filter?: FeatureInventoryListFilter
  ): Promise<readonly FeatureInventoryItem[]> {
    assertValidProductId(productId);
    const conditions: string[] = ['product_id = $1'];
    const params: unknown[] = [productId];
    let idx = 2;

    if (!filter?.includeArchived) {
      conditions.push('archived = FALSE');
    }
    if (filter?.lifecycleState) {
      conditions.push(`lifecycle_state = $${idx}`);
      params.push(filter.lifecycleState);
      idx += 1;
    }

    const limit = filter?.limit ?? 200;
    const offset = filter?.offset ?? 0;
    params.push(limit, offset);

    const res = await this.db.query<FeatureItemRow>(
      `SELECT * FROM feature_inventory_items
       WHERE ${conditions.join(' AND ')}
       ORDER BY created_at ASC, id ASC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      params
    );
    return res.rows.map(rowToFeatureItem);
  }

  async getFeatureRevision(
    productId: ProductId,
    revisionId: FeatureRevisionId
  ): Promise<FeatureRevision | undefined> {
    assertValidProductId(productId);
    const res = await this.db.query<FeatureRevisionRow>(
      `SELECT * FROM feature_revisions WHERE product_id = $1 AND id = $2`,
      [productId, revisionId]
    );
    return res.rows[0] ? rowToFeatureRevision(res.rows[0]) : undefined;
  }

  async listFeatureRevisions(
    productId: ProductId,
    featureId: FeatureId
  ): Promise<readonly FeatureRevision[]> {
    assertValidProductId(productId);
    const res = await this.db.query<FeatureRevisionRow>(
      `SELECT * FROM feature_revisions
       WHERE product_id = $1 AND feature_id = $2
       ORDER BY revision_number ASC`,
      [productId, featureId]
    );
    return res.rows.map(rowToFeatureRevision);
  }

  async upsertOverlapCandidate(overlap: FeatureOverlapCandidate): Promise<FeatureOverlapCandidate> {
    assertValidProductId(overlap.productId);
    const [sourceId, targetId] = canonicalizeFeaturePair(
      overlap.sourceFeatureId,
      overlap.targetFeatureId
    );
    const res = await this.db.query<FeatureOverlapRow>(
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
      )
      ON CONFLICT (product_id, source_feature_id, target_feature_id, relationship_kind)
      DO UPDATE SET
        detection_source = EXCLUDED.detection_source,
        similarity_score = COALESCE(EXCLUDED.similarity_score, feature_overlap_candidates.similarity_score),
        rationale = EXCLUDED.rationale,
        evidence_json = EXCLUDED.evidence_json,
        extraction_run_id = COALESCE(EXCLUDED.extraction_run_id, feature_overlap_candidates.extraction_run_id)
      RETURNING *`,
      [
        overlap.id,
        overlap.productId,
        sourceId,
        targetId,
        overlap.relationshipKind,
        overlap.status,
        overlap.detectionSource,
        overlap.similarityScore ?? null,
        overlap.rationale,
        JSON.stringify(overlap.evidence),
        overlap.extractionRunId ?? null,
        overlap.detectedAt,
        overlap.resolvedBy ?? null,
        overlap.resolvedAt ?? null,
        overlap.resolutionRationale ?? null
      ]
    );
    return rowToOverlap(res.rows[0]!);
  }

  async updateOverlapCandidate(overlap: FeatureOverlapCandidate): Promise<FeatureOverlapCandidate> {
    assertValidProductId(overlap.productId);
    await this.db.query(
      `UPDATE feature_overlap_candidates SET
        status = $3,
        resolved_by = $4,
        resolved_at = $5,
        resolution_rationale = $6
      WHERE id = $1 AND product_id = $2`,
      [
        overlap.id,
        overlap.productId,
        overlap.status,
        overlap.resolvedBy ?? null,
        overlap.resolvedAt ?? null,
        overlap.resolutionRationale ?? null
      ]
    );
    return overlap;
  }

  async getOverlapCandidate(
    productId: ProductId,
    overlapId: FeatureOverlapId
  ): Promise<FeatureOverlapCandidate | undefined> {
    assertValidProductId(productId);
    const res = await this.db.query<FeatureOverlapRow>(
      `SELECT * FROM feature_overlap_candidates WHERE product_id = $1 AND id = $2`,
      [productId, overlapId]
    );
    return res.rows[0] ? rowToOverlap(res.rows[0]) : undefined;
  }

  async listOverlapCandidates(
    productId: ProductId,
    filter?: FeatureOverlapListFilter
  ): Promise<readonly FeatureOverlapCandidate[]> {
    assertValidProductId(productId);
    const conditions: string[] = ['product_id = $1'];
    const params: unknown[] = [productId];
    let idx = 2;

    if (filter?.status) {
      conditions.push(`status = $${idx}`);
      params.push(filter.status);
      idx += 1;
    }
    if (filter?.relationshipKind) {
      conditions.push(`relationship_kind = $${idx}`);
      params.push(filter.relationshipKind);
      idx += 1;
    }
    if (filter?.featureId) {
      conditions.push(`(source_feature_id = $${idx} OR target_feature_id = $${idx})`);
      params.push(filter.featureId);
      idx += 1;
    }

    const res = await this.db.query<FeatureOverlapRow>(
      `SELECT * FROM feature_overlap_candidates
       WHERE ${conditions.join(' AND ')}
       ORDER BY detected_at DESC, id ASC`,
      params
    );
    return res.rows.map(rowToOverlap);
  }
}
