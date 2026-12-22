import {
  assertNonLegacyProductScope,
  createActorId,
  createBackgroundJobId,
  createCapabilityAlignmentRunId,
  createFeatureAlignmentId,
  createFeatureAlignmentRevisionId,
  createFeatureId,
  createFeatureRevisionId,
  createInstant,
  createProductId,
  createProductScope,
  createRegisteredRepositoryId,
  createRepositorySnapshotId,
  createTrackerOverlapLinkId,
  type AlignmentAuthority,
  type AlignmentConfidenceLevel,
  type AlignmentDisagreement,
  type AlignmentEvidenceCitation,
  type AlignmentModelMetadata,
  type AlignmentRevisionOrigin,
  type AlignmentRunStatus,
  type AlignmentRunSummary,
  type AlignmentSnapshotAvailability,
  type CapabilityAlignmentRun,
  type CapabilityAlignmentRunId,
  type FeatureAlignmentClassification,
  type FeatureAlignmentId,
  type FeatureAlignmentRecord,
  type FeatureAlignmentRevision,
  type FeatureAlignmentRevisionId,
  type FeatureId,
  type FeatureTrackerOverlapLink,
  type Instant,
  type ProductId,
  type TrackerOverlapDetectionSource,
  type TrackerOverlapKind,
  type TrackerOverlapLinkId,
  type TrackerOverlapStatus
} from '@solutions-studio/domain';
import type { ISqlDatabaseClient } from '../../../application/ports/persistence/ISqlDatabaseClient.js';
import {
  CapabilityAlignmentConcurrencyError,
  type FeatureAlignmentListFilter,
  type ICapabilityAlignmentRepository,
  type TrackerOverlapListFilter
} from '../../../application/ports/persistence/ICapabilityAlignmentRepository.js';

interface AlignmentRunRow {
  readonly id: string;
  readonly product_id: string;
  readonly background_job_id: string;
  readonly requested_repository_id: string | null;
  readonly requested_repository_snapshot_id: string | null;
  readonly requested_feature_ids_json: string | null;
  readonly force_realign: boolean;
  readonly resolved_repository_id: string | null;
  readonly resolved_repository_snapshot_id: string | null;
  readonly snapshot_availability: AlignmentSnapshotAvailability;
  readonly input_digest: string;
  readonly status: AlignmentRunStatus;
  readonly summary_json: string;
  readonly model_metadata_json: string;
  readonly uncertainty_disclosures_json: string;
  readonly created_by: string;
  readonly created_at: Date | string;
  readonly updated_at: Date | string;
  readonly completed_at: Date | string | null;
  readonly error_message: string | null;
}

interface AlignmentRecordRow {
  readonly id: string;
  readonly product_id: string;
  readonly feature_id: string;
  readonly repository_key: string;
  readonly repository_id: string | null;
  readonly active_revision_id: string;
  readonly pending_revision_id: string | null;
  readonly latest_revision_number: number;
  readonly authority: AlignmentAuthority;
  readonly approved_by: string | null;
  readonly approved_by_name: string | null;
  readonly approved_at: Date | string | null;
  readonly approved_revision_id: string | null;
  readonly version: number;
  readonly created_by: string;
  readonly created_at: Date | string;
  readonly updated_by: string;
  readonly updated_at: Date | string;
}

interface AlignmentRevisionRow {
  readonly id: string;
  readonly alignment_id: string;
  readonly feature_id: string;
  readonly product_id: string;
  readonly revision_number: number;
  readonly supersedes_revision_id: string | null;
  readonly revision_origin: AlignmentRevisionOrigin;
  readonly authority: AlignmentAuthority;
  readonly classification: FeatureAlignmentClassification;
  readonly confidence: AlignmentConfidenceLevel;
  readonly rationale: string;
  readonly gaps_json: string;
  readonly suggested_delta: string | null;
  readonly uncertainty_reasons_json: string;
  readonly citations_json: string;
  readonly disagreements_json: string;
  readonly aligned_feature_revision_id: string;
  readonly aligned_feature_content_digest: string;
  readonly repository_id: string | null;
  readonly repository_snapshot_id: string | null;
  readonly pinned_commit_sha: string | null;
  readonly pinned_issues_snapshot_hash: string | null;
  readonly pinned_pull_requests_snapshot_hash: string | null;
  readonly snapshot_availability: AlignmentSnapshotAvailability;
  readonly alignment_run_id: string | null;
  readonly content_digest: string;
  readonly created_by: string;
  readonly created_by_actor_type: 'human' | 'system' | 'agent';
  readonly created_at: Date | string;
  readonly change_summary: string | null;
}

interface TrackerOverlapRow {
  readonly id: string;
  readonly product_id: string;
  readonly feature_id: string;
  readonly repository_id: string;
  readonly alignment_id: string;
  readonly alignment_run_id: string | null;
  readonly tracker_kind: 'issue' | 'pull_request';
  readonly tracker_number: number;
  readonly tracker_title: string;
  readonly tracker_state: string;
  readonly tracker_url: string;
  readonly tracker_snapshot_hash: string | null;
  readonly relationship_kind: TrackerOverlapKind;
  readonly detection_source: TrackerOverlapDetectionSource;
  readonly similarity_score: number;
  readonly ambiguous: boolean;
  readonly rationale: string;
  readonly status: TrackerOverlapStatus;
  readonly resolved_by: string | null;
  readonly resolved_at: Date | string | null;
  readonly resolution_rationale: string | null;
  readonly version: number;
  readonly created_at: Date | string;
  readonly updated_at: Date | string;
}

function toInstant(value: Date | string): Instant {
  if (value instanceof Date) {
    return createInstant(value.toISOString());
  }
  return createInstant(value);
}

function mapRunRow(row: AlignmentRunRow): CapabilityAlignmentRun {
  const requestedFeatureIds = row.requested_feature_ids_json
    ? (JSON.parse(row.requested_feature_ids_json) as string[]).map(createFeatureId)
    : undefined;
  return Object.freeze({
    id: createCapabilityAlignmentRunId(row.id),
    productId: createProductId(row.product_id),
    backgroundJobId: createBackgroundJobId(row.background_job_id),
    ...(row.requested_repository_id
      ? { requestedRepositoryId: createRegisteredRepositoryId(row.requested_repository_id) }
      : {}),
    ...(row.requested_repository_snapshot_id
      ? {
          requestedRepositorySnapshotId: createRepositorySnapshotId(
            row.requested_repository_snapshot_id
          )
        }
      : {}),
    ...(requestedFeatureIds ? { requestedFeatureIds: Object.freeze(requestedFeatureIds) } : {}),
    forceRealign: Boolean(row.force_realign),
    ...(row.resolved_repository_id
      ? { resolvedRepositoryId: createRegisteredRepositoryId(row.resolved_repository_id) }
      : {}),
    ...(row.resolved_repository_snapshot_id
      ? {
          resolvedRepositorySnapshotId: createRepositorySnapshotId(
            row.resolved_repository_snapshot_id
          )
        }
      : {}),
    snapshotAvailability: row.snapshot_availability,
    inputDigest: row.input_digest,
    status: row.status,
    summary: JSON.parse(row.summary_json) as AlignmentRunSummary,
    modelMetadata: JSON.parse(row.model_metadata_json) as AlignmentModelMetadata,
    uncertaintyDisclosures: Object.freeze(JSON.parse(row.uncertainty_disclosures_json) as string[]),
    createdBy: createActorId(row.created_by),
    createdAt: toInstant(row.created_at),
    updatedAt: toInstant(row.updated_at),
    ...(row.completed_at ? { completedAt: toInstant(row.completed_at) } : {}),
    ...(row.error_message ? { errorMessage: row.error_message } : {})
  });
}

function mapRecordRow(row: AlignmentRecordRow): FeatureAlignmentRecord {
  const scope = createProductScope(row.product_id);
  return Object.freeze({
    id: createFeatureAlignmentId(row.id),
    scope,
    featureId: createFeatureId(row.feature_id),
    repositoryKey: row.repository_key,
    ...(row.repository_id ? { repositoryId: createRegisteredRepositoryId(row.repository_id) } : {}),
    activeRevisionId: createFeatureAlignmentRevisionId(row.active_revision_id),
    ...(row.pending_revision_id
      ? { pendingRevisionId: createFeatureAlignmentRevisionId(row.pending_revision_id) }
      : {}),
    latestRevisionNumber: Number(row.latest_revision_number),
    authority: row.authority,
    ...(row.approved_by ? { approvedBy: createActorId(row.approved_by) } : {}),
    ...(row.approved_by_name ? { approvedByName: row.approved_by_name } : {}),
    ...(row.approved_at ? { approvedAt: toInstant(row.approved_at) } : {}),
    ...(row.approved_revision_id
      ? { approvedRevisionId: createFeatureAlignmentRevisionId(row.approved_revision_id) }
      : {}),
    version: Number(row.version),
    createdBy: createActorId(row.created_by),
    createdAt: toInstant(row.created_at),
    updatedBy: createActorId(row.updated_by),
    updatedAt: toInstant(row.updated_at)
  });
}

function mapRevisionRow(row: AlignmentRevisionRow): FeatureAlignmentRevision {
  return Object.freeze({
    id: createFeatureAlignmentRevisionId(row.id),
    alignmentId: createFeatureAlignmentId(row.alignment_id),
    featureId: createFeatureId(row.feature_id),
    productId: createProductId(row.product_id),
    revisionNumber: Number(row.revision_number),
    ...(row.supersedes_revision_id
      ? { supersedesRevisionId: createFeatureAlignmentRevisionId(row.supersedes_revision_id) }
      : {}),
    revisionOrigin: row.revision_origin,
    authority: row.authority,
    classification: row.classification,
    confidence: row.confidence,
    rationale: row.rationale,
    gaps: Object.freeze(JSON.parse(row.gaps_json) as string[]),
    ...(row.suggested_delta ? { suggestedDelta: row.suggested_delta } : {}),
    uncertaintyReasons: Object.freeze(JSON.parse(row.uncertainty_reasons_json) as string[]),
    citations: Object.freeze(JSON.parse(row.citations_json) as AlignmentEvidenceCitation[]),
    disagreements: Object.freeze(JSON.parse(row.disagreements_json) as AlignmentDisagreement[]),
    alignedFeatureRevisionId: createFeatureRevisionId(row.aligned_feature_revision_id),
    alignedFeatureContentDigest: row.aligned_feature_content_digest,
    ...(row.repository_id ? { repositoryId: createRegisteredRepositoryId(row.repository_id) } : {}),
    ...(row.repository_snapshot_id
      ? { repositorySnapshotId: createRepositorySnapshotId(row.repository_snapshot_id) }
      : {}),
    ...(row.pinned_commit_sha ? { pinnedCommitSha: row.pinned_commit_sha } : {}),
    ...(row.pinned_issues_snapshot_hash
      ? { pinnedIssuesSnapshotHash: row.pinned_issues_snapshot_hash }
      : {}),
    ...(row.pinned_pull_requests_snapshot_hash
      ? { pinnedPullRequestsSnapshotHash: row.pinned_pull_requests_snapshot_hash }
      : {}),
    snapshotAvailability: row.snapshot_availability,
    ...(row.alignment_run_id
      ? { alignmentRunId: createCapabilityAlignmentRunId(row.alignment_run_id) }
      : {}),
    contentDigest: row.content_digest,
    createdBy: createActorId(row.created_by),
    createdByActorType: row.created_by_actor_type,
    createdAt: toInstant(row.created_at),
    ...(row.change_summary ? { changeSummary: row.change_summary } : {})
  });
}

function mapTrackerOverlapRow(row: TrackerOverlapRow): FeatureTrackerOverlapLink {
  const scope = createProductScope(row.product_id);
  return Object.freeze({
    id: createTrackerOverlapLinkId(row.id),
    scope,
    featureId: createFeatureId(row.feature_id),
    repositoryId: createRegisteredRepositoryId(row.repository_id),
    alignmentId: createFeatureAlignmentId(row.alignment_id),
    ...(row.alignment_run_id
      ? { alignmentRunId: createCapabilityAlignmentRunId(row.alignment_run_id) }
      : {}),
    trackerKind: row.tracker_kind,
    trackerNumber: Number(row.tracker_number),
    trackerTitle: row.tracker_title,
    trackerState: row.tracker_state,
    trackerUrl: row.tracker_url,
    ...(row.tracker_snapshot_hash ? { trackerSnapshotHash: row.tracker_snapshot_hash } : {}),
    relationshipKind: row.relationship_kind,
    detectionSource: row.detection_source,
    similarityScore: Number(row.similarity_score),
    ambiguous: Boolean(row.ambiguous),
    rationale: row.rationale,
    status: row.status,
    ...(row.resolved_by ? { resolvedBy: createActorId(row.resolved_by) } : {}),
    ...(row.resolved_at ? { resolvedAt: toInstant(row.resolved_at) } : {}),
    ...(row.resolution_rationale ? { resolutionRationale: row.resolution_rationale } : {}),
    version: Number(row.version),
    createdAt: toInstant(row.created_at),
    updatedAt: toInstant(row.updated_at)
  });
}

export class PostgresCapabilityAlignmentRepository implements ICapabilityAlignmentRepository {
  constructor(private readonly db: ISqlDatabaseClient) {}

  async createAlignmentRun(run: CapabilityAlignmentRun): Promise<CapabilityAlignmentRun> {
    assertNonLegacyProductScope(createProductScope(run.productId), 'CapabilityAlignmentRun');
    await this.db.query(
      `INSERT INTO capability_alignment_runs (
        id, product_id, background_job_id,
        requested_repository_id, requested_repository_snapshot_id, requested_feature_ids_json, force_realign,
        resolved_repository_id, resolved_repository_snapshot_id, snapshot_availability,
        input_digest, status, summary_json, model_metadata_json, uncertainty_disclosures_json,
        created_by, created_at, updated_at, completed_at, error_message
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
      [
        run.id,
        run.productId,
        run.backgroundJobId,
        run.requestedRepositoryId ?? null,
        run.requestedRepositorySnapshotId ?? null,
        run.requestedFeatureIds ? JSON.stringify(run.requestedFeatureIds) : null,
        run.forceRealign,
        run.resolvedRepositoryId ?? null,
        run.resolvedRepositorySnapshotId ?? null,
        run.snapshotAvailability,
        run.inputDigest,
        run.status,
        JSON.stringify(run.summary),
        JSON.stringify(run.modelMetadata),
        JSON.stringify(run.uncertaintyDisclosures),
        run.createdBy,
        run.createdAt,
        run.updatedAt,
        run.completedAt ?? null,
        run.errorMessage ?? null
      ]
    );
    return run;
  }

  async updateAlignmentRun(run: CapabilityAlignmentRun): Promise<CapabilityAlignmentRun> {
    await this.db.query(
      `UPDATE capability_alignment_runs SET
        resolved_repository_id = $3,
        resolved_repository_snapshot_id = $4,
        snapshot_availability = $5,
        status = $6,
        summary_json = $7,
        model_metadata_json = $8,
        uncertainty_disclosures_json = $9,
        updated_at = $10,
        completed_at = $11,
        error_message = $12
       WHERE product_id = $1 AND id = $2`,
      [
        run.productId,
        run.id,
        run.resolvedRepositoryId ?? null,
        run.resolvedRepositorySnapshotId ?? null,
        run.snapshotAvailability,
        run.status,
        JSON.stringify(run.summary),
        JSON.stringify(run.modelMetadata),
        JSON.stringify(run.uncertaintyDisclosures),
        run.updatedAt,
        run.completedAt ?? null,
        run.errorMessage ?? null
      ]
    );
    return run;
  }

  async getAlignmentRun(
    productId: ProductId,
    runId: CapabilityAlignmentRunId
  ): Promise<CapabilityAlignmentRun | undefined> {
    const result = await this.db.query<AlignmentRunRow>(
      `SELECT * FROM capability_alignment_runs WHERE product_id = $1 AND id = $2`,
      [productId, runId]
    );
    return result.rows[0] ? mapRunRow(result.rows[0]) : undefined;
  }

  async findSucceededAlignmentRunByInputDigest(
    productId: ProductId,
    inputDigest: string
  ): Promise<CapabilityAlignmentRun | undefined> {
    const result = await this.db.query<AlignmentRunRow>(
      `SELECT * FROM capability_alignment_runs
       WHERE product_id = $1 AND input_digest = $2 AND status = 'succeeded'
       ORDER BY created_at DESC LIMIT 1`,
      [productId, inputDigest]
    );
    return result.rows[0] ? mapRunRow(result.rows[0]) : undefined;
  }

  async listAlignmentRuns(
    productId: ProductId,
    filter?: { readonly limit?: number }
  ): Promise<readonly CapabilityAlignmentRun[]> {
    const limit = Math.min(Math.max(filter?.limit ?? 50, 1), 200);
    const result = await this.db.query<AlignmentRunRow>(
      `SELECT * FROM capability_alignment_runs
       WHERE product_id = $1
       ORDER BY created_at DESC LIMIT $2`,
      [productId, limit]
    );
    return result.rows.map(mapRunRow);
  }

  private async insertRevisionWithClient(
    client: Pick<ISqlDatabaseClient, 'query'>,
    rev: FeatureAlignmentRevision
  ): Promise<void> {
    await client.query(
      `INSERT INTO feature_alignment_revisions (
        id, alignment_id, feature_id, product_id, revision_number, supersedes_revision_id,
        revision_origin, authority, classification, confidence, rationale, gaps_json,
        suggested_delta, uncertainty_reasons_json, citations_json, disagreements_json,
        aligned_feature_revision_id, aligned_feature_content_digest,
        repository_id, repository_snapshot_id, pinned_commit_sha,
        pinned_issues_snapshot_hash, pinned_pull_requests_snapshot_hash,
        snapshot_availability, alignment_run_id, content_digest,
        created_by, created_by_actor_type, created_at, change_summary
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30)`,
      [
        rev.id,
        rev.alignmentId,
        rev.featureId,
        rev.productId,
        rev.revisionNumber,
        rev.supersedesRevisionId ?? null,
        rev.revisionOrigin,
        rev.authority,
        rev.classification,
        rev.confidence,
        rev.rationale,
        JSON.stringify(rev.gaps),
        rev.suggestedDelta ?? null,
        JSON.stringify(rev.uncertaintyReasons),
        JSON.stringify(rev.citations),
        JSON.stringify(rev.disagreements),
        rev.alignedFeatureRevisionId,
        rev.alignedFeatureContentDigest,
        rev.repositoryId ?? null,
        rev.repositorySnapshotId ?? null,
        rev.pinnedCommitSha ?? null,
        rev.pinnedIssuesSnapshotHash ?? null,
        rev.pinnedPullRequestsSnapshotHash ?? null,
        rev.snapshotAvailability,
        rev.alignmentRunId ?? null,
        rev.contentDigest,
        rev.createdBy,
        rev.createdByActorType,
        rev.createdAt,
        rev.changeSummary ?? null
      ]
    );
  }

  async createAlignmentWithRevision(
    record: FeatureAlignmentRecord,
    initialRevision: FeatureAlignmentRevision
  ): Promise<{
    readonly record: FeatureAlignmentRecord;
    readonly revision: FeatureAlignmentRevision;
  }> {
    assertNonLegacyProductScope(record.scope, 'FeatureAlignmentRecord');
    await this.db.transaction(async (tx) => {
      await tx.query(
        `INSERT INTO feature_alignment_records (
          id, product_id, feature_id, repository_key, repository_id,
          active_revision_id, pending_revision_id, latest_revision_number, authority,
          approved_by, approved_by_name, approved_at, approved_revision_id,
          version, created_by, created_at, updated_by, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
        [
          record.id,
          record.scope.productId,
          record.featureId,
          record.repositoryKey,
          record.repositoryId ?? null,
          record.activeRevisionId,
          record.pendingRevisionId ?? null,
          record.latestRevisionNumber,
          record.authority,
          record.approvedBy ?? null,
          record.approvedByName ?? null,
          record.approvedAt ?? null,
          record.approvedRevisionId ?? null,
          record.version,
          record.createdBy,
          record.createdAt,
          record.updatedBy,
          record.updatedAt
        ]
      );
      await this.insertRevisionWithClient(tx, initialRevision);
    });
    return { record, revision: initialRevision };
  }

  async appendAlignmentRevisionAndUpdateRecord(
    record: FeatureAlignmentRecord,
    newRevision: FeatureAlignmentRevision,
    expectedVersion: number
  ): Promise<{
    readonly record: FeatureAlignmentRecord;
    readonly revision: FeatureAlignmentRevision;
  }> {
    assertNonLegacyProductScope(record.scope, 'FeatureAlignmentRecord');
    await this.db.transaction(async (tx) => {
      const updated = await tx.query(
        `UPDATE feature_alignment_records SET
          active_revision_id = $4,
          pending_revision_id = $5,
          latest_revision_number = $6,
          authority = $7,
          approved_by = $8,
          approved_by_name = $9,
          approved_at = $10,
          approved_revision_id = $11,
          version = $12,
          updated_by = $13,
          updated_at = $14
         WHERE product_id = $1 AND id = $2 AND version = $3`,
        [
          record.scope.productId,
          record.id,
          expectedVersion,
          record.activeRevisionId,
          record.pendingRevisionId ?? null,
          record.latestRevisionNumber,
          record.authority,
          record.approvedBy ?? null,
          record.approvedByName ?? null,
          record.approvedAt ?? null,
          record.approvedRevisionId ?? null,
          record.version,
          record.updatedBy,
          record.updatedAt
        ]
      );
      if ((updated.rowCount ?? 0) === 0) {
        throw new CapabilityAlignmentConcurrencyError(record.id, expectedVersion);
      }
      await this.insertRevisionWithClient(tx, newRevision);
    });
    return { record, revision: newRevision };
  }

  async updateAlignmentRecord(
    record: FeatureAlignmentRecord,
    expectedVersion: number
  ): Promise<FeatureAlignmentRecord> {
    assertNonLegacyProductScope(record.scope, 'FeatureAlignmentRecord');
    const updated = await this.db.query(
      `UPDATE feature_alignment_records SET
        active_revision_id = $4,
        pending_revision_id = $5,
        latest_revision_number = $6,
        authority = $7,
        approved_by = $8,
        approved_by_name = $9,
        approved_at = $10,
        approved_revision_id = $11,
        version = $12,
        updated_by = $13,
        updated_at = $14
       WHERE product_id = $1 AND id = $2 AND version = $3`,
      [
        record.scope.productId,
        record.id,
        expectedVersion,
        record.activeRevisionId,
        record.pendingRevisionId ?? null,
        record.latestRevisionNumber,
        record.authority,
        record.approvedBy ?? null,
        record.approvedByName ?? null,
        record.approvedAt ?? null,
        record.approvedRevisionId ?? null,
        record.version,
        record.updatedBy,
        record.updatedAt
      ]
    );
    if ((updated.rowCount ?? 0) === 0) {
      throw new CapabilityAlignmentConcurrencyError(record.id, expectedVersion);
    }
    return record;
  }

  async getAlignment(
    productId: ProductId,
    alignmentId: FeatureAlignmentId
  ): Promise<FeatureAlignmentRecord | undefined> {
    const result = await this.db.query<AlignmentRecordRow>(
      `SELECT * FROM feature_alignment_records WHERE product_id = $1 AND id = $2`,
      [productId, alignmentId]
    );
    return result.rows[0] ? mapRecordRow(result.rows[0]) : undefined;
  }

  async getAlignmentByFeatureAndRepo(
    productId: ProductId,
    featureId: FeatureId,
    repositoryKey: string
  ): Promise<FeatureAlignmentRecord | undefined> {
    const result = await this.db.query<AlignmentRecordRow>(
      `SELECT * FROM feature_alignment_records
       WHERE product_id = $1 AND feature_id = $2 AND repository_key = $3`,
      [productId, featureId, repositoryKey]
    );
    return result.rows[0] ? mapRecordRow(result.rows[0]) : undefined;
  }

  async listAlignmentsForFeature(
    productId: ProductId,
    featureId: FeatureId
  ): Promise<readonly FeatureAlignmentRecord[]> {
    const result = await this.db.query<AlignmentRecordRow>(
      `SELECT * FROM feature_alignment_records
       WHERE product_id = $1 AND feature_id = $2
       ORDER BY updated_at DESC`,
      [productId, featureId]
    );
    return result.rows.map(mapRecordRow);
  }

  async listAlignments(
    productId: ProductId,
    filter?: FeatureAlignmentListFilter
  ): Promise<readonly FeatureAlignmentRecord[]> {
    const conditions: string[] = ['product_id = $1'];
    const params: unknown[] = [productId];
    if (filter?.repositoryId) {
      params.push(filter.repositoryId);
      conditions.push(`repository_id = $${params.length}`);
    }
    if (filter?.featureId) {
      params.push(filter.featureId);
      conditions.push(`feature_id = $${params.length}`);
    }
    const limit = Math.min(Math.max(filter?.limit ?? 100, 1), 500);
    const offset = Math.max(filter?.offset ?? 0, 0);
    params.push(limit, offset);
    const result = await this.db.query<AlignmentRecordRow>(
      `SELECT * FROM feature_alignment_records
       WHERE ${conditions.join(' AND ')}
       ORDER BY updated_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    return result.rows.map(mapRecordRow);
  }

  async getAlignmentRevision(
    productId: ProductId,
    revisionId: FeatureAlignmentRevisionId
  ): Promise<FeatureAlignmentRevision | undefined> {
    const result = await this.db.query<AlignmentRevisionRow>(
      `SELECT * FROM feature_alignment_revisions WHERE product_id = $1 AND id = $2`,
      [productId, revisionId]
    );
    return result.rows[0] ? mapRevisionRow(result.rows[0]) : undefined;
  }

  async listAlignmentRevisions(
    productId: ProductId,
    alignmentId: FeatureAlignmentId
  ): Promise<readonly FeatureAlignmentRevision[]> {
    const result = await this.db.query<AlignmentRevisionRow>(
      `SELECT * FROM feature_alignment_revisions
       WHERE product_id = $1 AND alignment_id = $2
       ORDER BY revision_number DESC`,
      [productId, alignmentId]
    );
    return result.rows.map(mapRevisionRow);
  }

  async upsertTrackerOverlapLink(
    link: FeatureTrackerOverlapLink
  ): Promise<FeatureTrackerOverlapLink> {
    assertNonLegacyProductScope(link.scope, 'FeatureTrackerOverlapLink');
    const result = await this.db.query<TrackerOverlapRow>(
      `INSERT INTO feature_tracker_overlap_links (
        id, product_id, feature_id, repository_id, alignment_id, alignment_run_id,
        tracker_kind, tracker_number, tracker_title, tracker_state, tracker_url,
        tracker_snapshot_hash, relationship_kind, detection_source, similarity_score,
        ambiguous, rationale, status, resolved_by, resolved_at, resolution_rationale,
        version, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
      ON CONFLICT (product_id, feature_id, repository_id, tracker_kind, tracker_number) DO UPDATE SET
        alignment_id = EXCLUDED.alignment_id,
        alignment_run_id = EXCLUDED.alignment_run_id,
        tracker_title = EXCLUDED.tracker_title,
        tracker_state = EXCLUDED.tracker_state,
        tracker_url = EXCLUDED.tracker_url,
        tracker_snapshot_hash = EXCLUDED.tracker_snapshot_hash,
        relationship_kind = CASE
          WHEN feature_tracker_overlap_links.status = 'open' THEN EXCLUDED.relationship_kind
          ELSE feature_tracker_overlap_links.relationship_kind
        END,
        detection_source = CASE
          WHEN feature_tracker_overlap_links.status = 'open' THEN EXCLUDED.detection_source
          ELSE feature_tracker_overlap_links.detection_source
        END,
        similarity_score = EXCLUDED.similarity_score,
        ambiguous = CASE
          WHEN feature_tracker_overlap_links.status = 'open' THEN EXCLUDED.ambiguous
          ELSE feature_tracker_overlap_links.ambiguous
        END,
        rationale = CASE
          WHEN feature_tracker_overlap_links.status = 'open' THEN EXCLUDED.rationale
          ELSE feature_tracker_overlap_links.rationale
        END,
        updated_at = EXCLUDED.updated_at
      RETURNING *`,
      [
        link.id,
        link.scope.productId,
        link.featureId,
        link.repositoryId,
        link.alignmentId,
        link.alignmentRunId ?? null,
        link.trackerKind,
        link.trackerNumber,
        link.trackerTitle,
        link.trackerState,
        link.trackerUrl,
        link.trackerSnapshotHash ?? null,
        link.relationshipKind,
        link.detectionSource,
        link.similarityScore,
        link.ambiguous,
        link.rationale,
        link.status,
        link.resolvedBy ?? null,
        link.resolvedAt ?? null,
        link.resolutionRationale ?? null,
        link.version,
        link.createdAt,
        link.updatedAt
      ]
    );
    return result.rows[0] ? mapTrackerOverlapRow(result.rows[0]) : link;
  }

  async updateTrackerOverlapLink(
    link: FeatureTrackerOverlapLink,
    expectedVersion: number
  ): Promise<FeatureTrackerOverlapLink> {
    assertNonLegacyProductScope(link.scope, 'FeatureTrackerOverlapLink');
    const updated = await this.db.query(
      `UPDATE feature_tracker_overlap_links SET
        status = $4,
        resolved_by = $5,
        resolved_at = $6,
        resolution_rationale = $7,
        version = $8,
        updated_at = $9
       WHERE product_id = $1 AND id = $2 AND version = $3`,
      [
        link.scope.productId,
        link.id,
        expectedVersion,
        link.status,
        link.resolvedBy ?? null,
        link.resolvedAt ?? null,
        link.resolutionRationale ?? null,
        link.version,
        link.updatedAt
      ]
    );
    if ((updated.rowCount ?? 0) === 0) {
      throw new CapabilityAlignmentConcurrencyError(link.id, expectedVersion);
    }
    return link;
  }

  async getTrackerOverlapLink(
    productId: ProductId,
    overlapId: TrackerOverlapLinkId
  ): Promise<FeatureTrackerOverlapLink | undefined> {
    const result = await this.db.query<TrackerOverlapRow>(
      `SELECT * FROM feature_tracker_overlap_links WHERE product_id = $1 AND id = $2`,
      [productId, overlapId]
    );
    return result.rows[0] ? mapTrackerOverlapRow(result.rows[0]) : undefined;
  }

  async listTrackerOverlapLinks(
    productId: ProductId,
    filter?: TrackerOverlapListFilter
  ): Promise<readonly FeatureTrackerOverlapLink[]> {
    const conditions: string[] = ['product_id = $1'];
    const params: unknown[] = [productId];
    if (filter?.featureId) {
      params.push(filter.featureId);
      conditions.push(`feature_id = $${params.length}`);
    }
    if (filter?.repositoryId) {
      params.push(filter.repositoryId);
      conditions.push(`repository_id = $${params.length}`);
    }
    if (filter?.alignmentId) {
      params.push(filter.alignmentId);
      conditions.push(`alignment_id = $${params.length}`);
    }
    if (filter?.status) {
      params.push(filter.status);
      conditions.push(`status = $${params.length}`);
    }
    if (filter?.ambiguous !== undefined) {
      params.push(filter.ambiguous);
      conditions.push(`ambiguous = $${params.length}`);
    }
    const result = await this.db.query<TrackerOverlapRow>(
      `SELECT * FROM feature_tracker_overlap_links
       WHERE ${conditions.join(' AND ')}
       ORDER BY similarity_score DESC, updated_at DESC`,
      params
    );
    return result.rows.map(mapTrackerOverlapRow);
  }
}
