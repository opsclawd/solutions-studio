import {
  assertNonLegacyProductScope,
  createActorId,
  createCrossRepoWorkFlag,
  createInstant,
  createProductId,
  createProductScope,
  createRoadmapApprovalAuditRecord,
  createRoadmapConflict,
  createRoadmapEpic,
  createRoadmapEpicDependency,
  createRoadmapGenerationRun,
  createRoadmapId,
  createRoadmapRevision,
  createRoadmapRevisionId,
  createRoadmapUnassignedFeature,
  reconstructInitiativeSelectionRecord,
  type InitiativeId,
  type InitiativeSelectionRecord,
  type Instant,
  type PinnedInitiativeFeatureReference,
  type ProductId,
  type ProductRoadmap,
  type RoadmapApprovalAuditRecord,
  type RoadmapConflict,
  type RoadmapCoverageSummary,
  type RoadmapEpic,
  type RoadmapEpicDependency,
  type RoadmapEpicId,
  type RoadmapGenerationRun,
  type RoadmapGenerationRunId,
  type RoadmapRevision,
  type RoadmapRevisionId,
  type CrossRepoWorkFlag,
  type RoadmapUnassignedFeature
} from '@solutions-studio/domain';
import type { IRoadmapRepository } from '../../../application/ports/persistence/IRoadmapRepository.js';
import type { ISqlDatabaseClient } from '../../../application/ports/persistence/ISqlDatabaseClient.js';
import { RoadmapConcurrencyError } from '../../../application/use-cases/roadmap/RoadmapGenerationErrors.js';

function toInstant(value: unknown): Instant {
  if (value instanceof Date) {
    return createInstant(value.toISOString());
  }
  return createInstant(String(value));
}

function parseJson<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'string') return JSON.parse(value) as T;
  return value as T;
}

interface RunRow {
  id: string;
  product_id: string;
  background_job_id: string | null;
  context_manifest_id: string;
  context_manifest_hash: string;
  pinned_feature_revision_map_json: unknown;
  pinned_priority_revision_map_json: unknown;
  pinned_dependency_edge_revision_map_json: unknown;
  pinned_alignment_run_ids_json: unknown;
  pinned_alignment_revision_map_json: unknown;
  pinned_goal_ids_json: unknown;
  pinned_repository_ids_json: unknown;
  pinned_existing_initiative_ids_json: unknown;
  input_digest: string;
  status: RoadmapGenerationRun['status'];
  summary: string;
  model_provider: string | null;
  model_id: string | null;
  omission_disclosures_json: unknown;
  missing_evidence_disclosures_json: unknown;
  emitted_proposal_ids_json: unknown;
  produced_revision_id: string | null;
  created_by: string;
  created_at: unknown;
  updated_at: unknown;
  completed_at: unknown;
}

interface RoadmapRow {
  id: string;
  product_id: string;
  active_revision_id: string;
  approved_revision_id: string | null;
  pending_revision_id: string | null;
  latest_ai_revision_id: string | null;
  latest_revision_number: number;
  authority: ProductRoadmap['authority'];
  approved_by: string | null;
  approved_by_name: string | null;
  approved_at: unknown;
  version: number;
  created_by: string;
  created_at: unknown;
  updated_by: string;
  updated_at: unknown;
}

interface RevisionRow {
  id: string;
  roadmap_id: string;
  product_id: string;
  revision_number: number;
  supersedes_revision_id: string | null;
  revision_origin: RoadmapRevision['revisionOrigin'];
  authority: RoadmapRevision['authority'];
  generation_run_id: string | null;
  context_manifest_id: string | null;
  context_manifest_hash: string | null;
  input_digest: string;
  content_digest: string;
  graph_digest: string;
  pinned_priority_revision_map_json: unknown;
  pinned_dependency_edge_revision_map_json: unknown;
  pinned_alignment_revision_map_json: unknown;
  coverage_summary_json: unknown;
  created_by: string;
  created_by_actor_type: RoadmapRevision['createdByActorType'];
  created_at: unknown;
  change_summary: string | null;
}

function rowToRun(row: RunRow): RoadmapGenerationRun {
  return createRoadmapGenerationRun({
    id: row.id,
    productId: row.product_id,
    ...(row.background_job_id ? { backgroundJobId: row.background_job_id } : {}),
    contextManifestId: row.context_manifest_id,
    contextManifestHash: row.context_manifest_hash,
    pinnedFeatureRevisionMap: parseJson(row.pinned_feature_revision_map_json, {}),
    pinnedPriorityRevisionMap: parseJson(row.pinned_priority_revision_map_json, {}),
    pinnedDependencyEdgeRevisionMap: parseJson(row.pinned_dependency_edge_revision_map_json, {}),
    pinnedAlignmentRunIds: parseJson(row.pinned_alignment_run_ids_json, []),
    pinnedAlignmentRevisionMap: parseJson(row.pinned_alignment_revision_map_json, {}),
    pinnedGoalIds: parseJson(row.pinned_goal_ids_json, []),
    pinnedRepositoryIds: parseJson(row.pinned_repository_ids_json, []),
    pinnedExistingInitiativeIds: parseJson(row.pinned_existing_initiative_ids_json, []),
    inputDigest: row.input_digest,
    status: row.status,
    summary: row.summary,
    ...(row.model_provider ? { modelProvider: row.model_provider } : {}),
    ...(row.model_id ? { modelId: row.model_id } : {}),
    omissionDisclosures: parseJson(row.omission_disclosures_json, []),
    missingEvidenceDisclosures: parseJson(row.missing_evidence_disclosures_json, []),
    emittedProposalIds: parseJson(row.emitted_proposal_ids_json, []),
    ...(row.produced_revision_id ? { producedRevisionId: row.produced_revision_id } : {}),
    createdBy: row.created_by,
    createdAt: toInstant(row.created_at),
    updatedAt: toInstant(row.updated_at),
    ...(row.completed_at ? { completedAt: toInstant(row.completed_at) } : {})
  });
}

export class PostgresRoadmapRepository implements IRoadmapRepository {
  constructor(private readonly db: ISqlDatabaseClient) {}

  async saveGenerationRun(run: RoadmapGenerationRun): Promise<void> {
    await this.db.query(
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
        run.id,
        run.productId,
        run.backgroundJobId ?? null,
        run.contextManifestId,
        run.contextManifestHash,
        JSON.stringify(run.pinnedFeatureRevisionMap),
        JSON.stringify(run.pinnedPriorityRevisionMap),
        JSON.stringify(run.pinnedDependencyEdgeRevisionMap),
        JSON.stringify(run.pinnedAlignmentRunIds),
        JSON.stringify(run.pinnedAlignmentRevisionMap),
        JSON.stringify(run.pinnedGoalIds),
        JSON.stringify(run.pinnedRepositoryIds),
        JSON.stringify(run.pinnedExistingInitiativeIds),
        run.inputDigest,
        run.status,
        run.summary,
        run.modelProvider ?? null,
        run.modelId ?? null,
        JSON.stringify(run.omissionDisclosures),
        JSON.stringify(run.missingEvidenceDisclosures),
        JSON.stringify(run.emittedProposalIds),
        run.producedRevisionId ?? null,
        run.createdBy,
        run.createdAt,
        run.updatedAt,
        run.completedAt ?? null
      ]
    );
  }

  async updateGenerationRun(run: RoadmapGenerationRun): Promise<void> {
    await this.db.query(
      `UPDATE roadmap_generation_runs
       SET status = $3,
           summary = $4,
           model_provider = $5,
           model_id = $6,
           omission_disclosures_json = $7,
           missing_evidence_disclosures_json = $8,
           emitted_proposal_ids_json = $9,
           produced_revision_id = $10,
           updated_at = $11,
           completed_at = $12
       WHERE id = $1 AND product_id = $2;`,
      [
        run.id,
        run.productId,
        run.status,
        run.summary,
        run.modelProvider ?? null,
        run.modelId ?? null,
        JSON.stringify(run.omissionDisclosures),
        JSON.stringify(run.missingEvidenceDisclosures),
        JSON.stringify(run.emittedProposalIds),
        run.producedRevisionId ?? null,
        run.updatedAt,
        run.completedAt ?? null
      ]
    );
  }

  async getGenerationRun(
    productId: ProductId,
    runId: RoadmapGenerationRunId
  ): Promise<RoadmapGenerationRun | undefined> {
    const res = await this.db.query<RunRow>(
      `SELECT * FROM roadmap_generation_runs WHERE id = $1 AND product_id = $2;`,
      [runId, productId]
    );
    return res.rows[0] ? rowToRun(res.rows[0]) : undefined;
  }

  async listGenerationRuns(productId: ProductId): Promise<readonly RoadmapGenerationRun[]> {
    const res = await this.db.query<RunRow>(
      `SELECT * FROM roadmap_generation_runs WHERE product_id = $1 ORDER BY created_at DESC, id ASC;`,
      [productId]
    );
    return res.rows.map(rowToRun);
  }

  async findLatestSucceededGenerationRunByInputDigest(
    productId: ProductId,
    inputDigest: string
  ): Promise<RoadmapGenerationRun | undefined> {
    const res = await this.db.query<RunRow>(
      `SELECT * FROM roadmap_generation_runs
       WHERE product_id = $1 AND input_digest = $2 AND status = 'succeeded'
       ORDER BY created_at DESC, id ASC
       LIMIT 1;`,
      [productId, inputDigest]
    );
    return res.rows[0] ? rowToRun(res.rows[0]) : undefined;
  }

  async saveProductRoadmapWithInitialRevision(
    roadmap: ProductRoadmap,
    initialRevision: RoadmapRevision
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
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
          roadmap.id,
          roadmap.productId,
          roadmap.activeRevisionId,
          roadmap.approvedRevisionId ?? null,
          roadmap.pendingRevisionId ?? null,
          roadmap.latestAiRevisionId ?? null,
          roadmap.latestRevisionNumber,
          roadmap.authority,
          roadmap.approvedBy ?? null,
          roadmap.approvedByName ?? null,
          roadmap.approvedAt ?? null,
          roadmap.version,
          roadmap.createdBy,
          roadmap.createdAt,
          roadmap.updatedBy,
          roadmap.updatedAt
        ]
      );
      await this.insertRevisionTree(tx, initialRevision);
    });
  }

  async appendRoadmapRevision(params: {
    readonly roadmap: ProductRoadmap;
    readonly newRevision: RoadmapRevision;
    readonly expectedVersion?: number;
    readonly approvalAudit?: RoadmapApprovalAuditRecord;
  }): Promise<void> {
    const { roadmap, newRevision, expectedVersion, approvalAudit } = params;
    await this.db.transaction(async (tx) => {
      await this.insertRevisionTree(tx, newRevision);
      const res = await tx.query(
        expectedVersion !== undefined
          ? `UPDATE product_roadmaps
             SET active_revision_id = $3,
                 approved_revision_id = $4,
                 pending_revision_id = $5,
                 latest_ai_revision_id = $6,
                 latest_revision_number = $7,
                 authority = $8,
                 approved_by = $9,
                 approved_by_name = $10,
                 approved_at = $11,
                 version = $12,
                 updated_by = $13,
                 updated_at = $14
             WHERE id = $1 AND product_id = $2 AND version = $15;`
          : `UPDATE product_roadmaps
             SET active_revision_id = $3,
                 approved_revision_id = $4,
                 pending_revision_id = $5,
                 latest_ai_revision_id = $6,
                 latest_revision_number = $7,
                 authority = $8,
                 approved_by = $9,
                 approved_by_name = $10,
                 approved_at = $11,
                 version = $12,
                 updated_by = $13,
                 updated_at = $14
             WHERE id = $1 AND product_id = $2;`,
        expectedVersion !== undefined
          ? [
              roadmap.id,
              roadmap.productId,
              roadmap.activeRevisionId,
              roadmap.approvedRevisionId ?? null,
              roadmap.pendingRevisionId ?? null,
              roadmap.latestAiRevisionId ?? null,
              roadmap.latestRevisionNumber,
              roadmap.authority,
              roadmap.approvedBy ?? null,
              roadmap.approvedByName ?? null,
              roadmap.approvedAt ?? null,
              roadmap.version,
              roadmap.updatedBy,
              roadmap.updatedAt,
              expectedVersion
            ]
          : [
              roadmap.id,
              roadmap.productId,
              roadmap.activeRevisionId,
              roadmap.approvedRevisionId ?? null,
              roadmap.pendingRevisionId ?? null,
              roadmap.latestAiRevisionId ?? null,
              roadmap.latestRevisionNumber,
              roadmap.authority,
              roadmap.approvedBy ?? null,
              roadmap.approvedByName ?? null,
              roadmap.approvedAt ?? null,
              roadmap.version,
              roadmap.updatedBy,
              roadmap.updatedAt
            ]
      );
      if (expectedVersion !== undefined && res.rowCount === 0) {
        throw new RoadmapConcurrencyError(roadmap.productId);
      }
      if (approvalAudit) {
        await this.insertApprovalAuditRecord(tx, approvalAudit);
      }
    });
  }

  private async insertRevisionTree(
    tx: ISqlDatabaseClient,
    revision: RoadmapRevision
  ): Promise<void> {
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
        revision.id,
        revision.roadmapId,
        revision.productId,
        revision.revisionNumber,
        revision.supersedesRevisionId ?? null,
        revision.revisionOrigin,
        revision.authority,
        revision.generationRunId ?? null,
        revision.contextManifestId ?? null,
        revision.contextManifestHash ?? null,
        revision.inputDigest,
        revision.contentDigest,
        revision.graphDigest,
        JSON.stringify(revision.pinnedPriorityRevisionMap),
        JSON.stringify(revision.pinnedDependencyEdgeRevisionMap),
        revision.pinnedAlignmentRevisionMap
          ? JSON.stringify(revision.pinnedAlignmentRevisionMap)
          : null,
        JSON.stringify(revision.coverageSummary),
        revision.createdBy,
        revision.createdByActorType,
        revision.createdAt,
        revision.changeSummary ?? null
      ]
    );

    for (const epic of revision.epics) {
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
          epic.id,
          revision.id,
          revision.productId,
          epic.initiativeId,
          epic.initiativeBinding,
          epic.epicKey,
          epic.title,
          epic.outcome,
          epic.rationale,
          epic.epicKind,
          epic.executability,
          epic.targetRepositoryId ?? null,
          epic.targetRepositorySlug ?? null,
          epic.sequenceOrder,
          epic.releaseWave,
          epic.riskLevel,
          epic.riskSummary,
          JSON.stringify(epic.sourceEvidenceRefs)
        ]
      );

      for (const mapping of epic.featureMappings) {
        await tx.query(
          `INSERT INTO roadmap_epic_feature_mappings (
             id, revision_id, epic_id, product_id,
             feature_id, feature_revision_id, feature_content_digest,
             role_in_epic, rationale
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9);`,
          [
            `${revision.id}:${epic.id}:${mapping.featureId}`,
            revision.id,
            epic.id,
            revision.productId,
            mapping.featureId,
            mapping.featureRevisionId,
            mapping.featureContentDigest,
            mapping.roleInEpic,
            mapping.rationale
          ]
        );
      }
    }

    for (const dep of revision.epicDependencies) {
      await tx.query(
        `INSERT INTO roadmap_epic_dependencies (
           id, revision_id, product_id, prerequisite_epic_id, dependent_epic_id,
           kind, is_cross_repository, can_share_execution_batch, rationale,
           derived_from_feature_edge_ids_json, derived_from_feature_edge_revision_ids_json
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11);`,
        [
          `${revision.id}:${dep.id}`,
          revision.id,
          revision.productId,
          dep.prerequisiteEpicId,
          dep.dependentEpicId,
          dep.kind,
          dep.isCrossRepository,
          dep.canShareExecutionBatch,
          dep.rationale,
          JSON.stringify(dep.derivedFromFeatureEdgeIds),
          JSON.stringify(dep.derivedFromFeatureEdgeRevisionIds)
        ]
      );
    }

    for (const unassigned of revision.unassignedFeatures) {
      await tx.query(
        `INSERT INTO roadmap_unassigned_features (
           id, revision_id, product_id, feature_id, feature_revision_id,
           feature_content_digest, reason_kind, rationale, blocking_conflict_id
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9);`,
        [
          `${revision.id}:${unassigned.featureId}`,
          revision.id,
          revision.productId,
          unassigned.featureId,
          unassigned.featureRevisionId,
          unassigned.featureContentDigest,
          unassigned.reasonKind,
          unassigned.rationale,
          unassigned.blockingConflictId ?? null
        ]
      );
    }

    for (const flag of revision.crossRepoFlags) {
      await tx.query(
        `INSERT INTO roadmap_cross_repo_flags (
           id, revision_id, product_id, kind, feature_id,
           epic_ids_json, repository_ids_json, summary, remediation_guidance
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9);`,
        [
          `${revision.id}:${flag.id}`,
          revision.id,
          revision.productId,
          flag.kind,
          flag.featureId ?? null,
          JSON.stringify(flag.epicIds),
          JSON.stringify(flag.repositoryIds),
          flag.summary,
          flag.remediationGuidance
        ]
      );
    }

    for (const conflict of revision.conflicts) {
      await tx.query(
        `INSERT INTO roadmap_conflicts (
           id, revision_id, product_id, kind, severity, message,
           affected_epic_ids_json, affected_feature_ids_json, affected_edge_ids_json,
           cycle_path_json, remediation_options_json, clarification_proposal_id
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12);`,
        [
          `${revision.id}:${conflict.id}`,
          revision.id,
          revision.productId,
          conflict.kind,
          conflict.severity,
          conflict.message,
          JSON.stringify(conflict.affectedEpicIds),
          JSON.stringify(conflict.affectedFeatureIds),
          JSON.stringify(conflict.affectedEdgeIds),
          conflict.cyclePath ? JSON.stringify(conflict.cyclePath) : null,
          JSON.stringify(conflict.remediationOptions),
          conflict.clarificationProposalId ?? null
        ]
      );
    }
  }

  async getProductRoadmap(productId: ProductId): Promise<ProductRoadmap | undefined> {
    const res = await this.db.query<RoadmapRow>(
      `SELECT * FROM product_roadmaps WHERE product_id = $1;`,
      [productId]
    );
    const row = res.rows[0];
    if (!row) return undefined;

    const validatedProductId = createProductId(row.product_id);
    const scope = assertNonLegacyProductScope(createProductScope(validatedProductId));

    return Object.freeze({
      id: createRoadmapId(row.id),
      scope,
      productId: validatedProductId,
      activeRevisionId: createRoadmapRevisionId(row.active_revision_id),
      ...(row.approved_revision_id
        ? { approvedRevisionId: createRoadmapRevisionId(row.approved_revision_id) }
        : {}),
      ...(row.pending_revision_id
        ? { pendingRevisionId: createRoadmapRevisionId(row.pending_revision_id) }
        : {}),
      ...(row.latest_ai_revision_id
        ? { latestAiRevisionId: createRoadmapRevisionId(row.latest_ai_revision_id) }
        : {}),
      latestRevisionNumber: Number(row.latest_revision_number),
      authority: row.authority,
      ...(row.approved_by ? { approvedBy: createActorId(row.approved_by) } : {}),
      ...(row.approved_by_name ? { approvedByName: row.approved_by_name } : {}),
      ...(row.approved_at ? { approvedAt: toInstant(row.approved_at) } : {}),
      version: Number(row.version),
      createdBy: createActorId(row.created_by),
      createdAt: toInstant(row.created_at),
      updatedBy: createActorId(row.updated_by),
      updatedAt: toInstant(row.updated_at)
    });
  }

  async getRoadmapRevision(
    productId: ProductId,
    revisionId: RoadmapRevisionId
  ): Promise<RoadmapRevision | undefined> {
    const res = await this.db.query<RevisionRow>(
      `SELECT * FROM roadmap_revisions WHERE id = $1 AND product_id = $2;`,
      [revisionId, productId]
    );
    const row = res.rows[0];
    return row ? this.hydrateRevision(row) : undefined;
  }

  async getLatestRoadmapRevision(productId: ProductId): Promise<RoadmapRevision | undefined> {
    const res = await this.db.query<RevisionRow>(
      `SELECT * FROM roadmap_revisions WHERE product_id = $1 ORDER BY revision_number DESC, id ASC LIMIT 1;`,
      [productId]
    );
    const row = res.rows[0];
    return row ? this.hydrateRevision(row) : undefined;
  }

  async listRoadmapRevisions(productId: ProductId): Promise<readonly RoadmapRevision[]> {
    const res = await this.db.query<RevisionRow>(
      `SELECT * FROM roadmap_revisions WHERE product_id = $1 ORDER BY revision_number DESC, id ASC;`,
      [productId]
    );
    const out: RoadmapRevision[] = [];
    for (const row of res.rows) {
      out.push(await this.hydrateRevision(row));
    }
    return out;
  }

  private async hydrateRevision(row: RevisionRow): Promise<RoadmapRevision> {
    const epicRows = await this.db.query<{
      id: string;
      initiative_id: string;
      initiative_binding: RoadmapEpic['initiativeBinding'];
      epic_key: string;
      title: string;
      outcome: string;
      rationale: string;
      epic_kind: RoadmapEpic['epicKind'];
      executability: RoadmapEpic['executability'];
      target_repository_id: string | null;
      target_repository_slug: string | null;
      sequence_order: number;
      release_wave: number;
      risk_level: RoadmapEpic['riskLevel'];
      risk_summary: string;
      source_evidence_refs_json: unknown;
    }>(
      `SELECT * FROM roadmap_epics WHERE revision_id = $1 AND product_id = $2 ORDER BY sequence_order ASC;`,
      [row.id, row.product_id]
    );

    const mappingRows = await this.db.query<{
      epic_id: string;
      feature_id: string;
      feature_revision_id: string;
      feature_content_digest: string;
      role_in_epic: RoadmapEpic['featureMappings'][number]['roleInEpic'];
      rationale: string;
    }>(
      `SELECT * FROM roadmap_epic_feature_mappings WHERE revision_id = $1 AND product_id = $2 ORDER BY feature_id ASC;`,
      [row.id, row.product_id]
    );

    const mappingsByEpic = new Map<string, (typeof mappingRows.rows)[number][]>();
    for (const m of mappingRows.rows) {
      const arr = mappingsByEpic.get(m.epic_id) ?? [];
      arr.push(m);
      mappingsByEpic.set(m.epic_id, arr);
    }

    const epics: RoadmapEpic[] = epicRows.rows.map((e) =>
      createRoadmapEpic({
        id: e.id,
        initiativeId: e.initiative_id,
        initiativeBinding: e.initiative_binding,
        epicKey: e.epic_key,
        title: e.title,
        outcome: e.outcome,
        rationale: e.rationale,
        epicKind: e.epic_kind,
        executability: e.executability,
        ...(e.target_repository_id ? { targetRepositoryId: e.target_repository_id } : {}),
        ...(e.target_repository_slug ? { targetRepositorySlug: e.target_repository_slug } : {}),
        sequenceOrder: e.sequence_order,
        releaseWave: e.release_wave,
        riskLevel: e.risk_level,
        riskSummary: e.risk_summary,
        featureMappings: (mappingsByEpic.get(e.id) ?? []).map((m) => ({
          featureId: m.feature_id,
          featureRevisionId: m.feature_revision_id,
          featureContentDigest: m.feature_content_digest,
          roleInEpic: m.role_in_epic,
          rationale: m.rationale
        })),
        sourceEvidenceRefs: parseJson(e.source_evidence_refs_json, [])
      })
    );

    const depRows = await this.db.query<{
      id: string;
      prerequisite_epic_id: string;
      dependent_epic_id: string;
      kind: RoadmapEpicDependency['kind'];
      is_cross_repository: boolean;
      can_share_execution_batch: boolean;
      rationale: string;
      derived_from_feature_edge_ids_json: unknown;
      derived_from_feature_edge_revision_ids_json: unknown;
    }>(
      `SELECT * FROM roadmap_epic_dependencies WHERE revision_id = $1 AND product_id = $2 ORDER BY id ASC;`,
      [row.id, row.product_id]
    );
    const epicDependencies: RoadmapEpicDependency[] = depRows.rows.map((d) =>
      createRoadmapEpicDependency({
        id: d.id.startsWith(`${row.id}:`) ? d.id.slice(row.id.length + 1) : d.id,
        prerequisiteEpicId: d.prerequisite_epic_id,
        dependentEpicId: d.dependent_epic_id,
        kind: d.kind,
        isCrossRepository: d.is_cross_repository,
        canShareExecutionBatch: d.can_share_execution_batch,
        rationale: d.rationale,
        derivedFromFeatureEdgeIds: parseJson(d.derived_from_feature_edge_ids_json, []),
        derivedFromFeatureEdgeRevisionIds: parseJson(
          d.derived_from_feature_edge_revision_ids_json,
          []
        )
      })
    );

    const unassignedRows = await this.db.query<{
      feature_id: string;
      feature_revision_id: string;
      feature_content_digest: string;
      reason_kind: RoadmapUnassignedFeature['reasonKind'];
      rationale: string;
      blocking_conflict_id: string | null;
    }>(
      `SELECT * FROM roadmap_unassigned_features WHERE revision_id = $1 AND product_id = $2 ORDER BY feature_id ASC;`,
      [row.id, row.product_id]
    );
    const unassignedFeatures: RoadmapUnassignedFeature[] = unassignedRows.rows.map((u) =>
      createRoadmapUnassignedFeature({
        featureId: u.feature_id,
        featureRevisionId: u.feature_revision_id,
        featureContentDigest: u.feature_content_digest,
        reasonKind: u.reason_kind,
        rationale: u.rationale,
        ...(u.blocking_conflict_id ? { blockingConflictId: u.blocking_conflict_id } : {})
      })
    );

    const flagRows = await this.db.query<{
      id: string;
      kind: CrossRepoWorkFlag['kind'];
      feature_id: string | null;
      epic_ids_json: unknown;
      repository_ids_json: unknown;
      summary: string;
      remediation_guidance: string;
    }>(
      `SELECT * FROM roadmap_cross_repo_flags WHERE revision_id = $1 AND product_id = $2 ORDER BY id ASC;`,
      [row.id, row.product_id]
    );
    const crossRepoFlags: CrossRepoWorkFlag[] = flagRows.rows.map((f) =>
      createCrossRepoWorkFlag({
        id: f.id.startsWith(`${row.id}:`) ? f.id.slice(row.id.length + 1) : f.id,
        kind: f.kind,
        ...(f.feature_id ? { featureId: f.feature_id } : {}),
        epicIds: parseJson(f.epic_ids_json, []),
        repositoryIds: parseJson(f.repository_ids_json, []),
        summary: f.summary,
        remediationGuidance: f.remediation_guidance
      })
    );

    const conflictRows = await this.db.query<{
      id: string;
      kind: RoadmapConflict['kind'];
      severity: RoadmapConflict['severity'];
      message: string;
      affected_epic_ids_json: unknown;
      affected_feature_ids_json: unknown;
      affected_edge_ids_json: unknown;
      cycle_path_json: unknown;
      remediation_options_json: unknown;
      clarification_proposal_id: string | null;
    }>(
      `SELECT * FROM roadmap_conflicts WHERE revision_id = $1 AND product_id = $2 ORDER BY id ASC;`,
      [row.id, row.product_id]
    );
    const conflicts: RoadmapConflict[] = conflictRows.rows.map((c) =>
      createRoadmapConflict({
        id: c.id.startsWith(`${row.id}:`) ? c.id.slice(row.id.length + 1) : c.id,
        kind: c.kind,
        severity: c.severity,
        message: c.message,
        affectedEpicIds: parseJson(c.affected_epic_ids_json, []),
        affectedFeatureIds: parseJson(c.affected_feature_ids_json, []),
        affectedEdgeIds: parseJson(c.affected_edge_ids_json, []),
        ...(c.cycle_path_json !== null && c.cycle_path_json !== undefined
          ? { cyclePath: parseJson(c.cycle_path_json, []) }
          : {}),
        remediationOptions: parseJson(c.remediation_options_json, []),
        ...(c.clarification_proposal_id
          ? { clarificationProposalId: c.clarification_proposal_id }
          : {})
      })
    );

    return createRoadmapRevision({
      id: row.id,
      roadmapId: row.roadmap_id,
      productId: row.product_id,
      revisionNumber: row.revision_number,
      ...(row.supersedes_revision_id ? { supersedesRevisionId: row.supersedes_revision_id } : {}),
      revisionOrigin: row.revision_origin,
      authority: row.authority,
      ...(row.generation_run_id ? { generationRunId: row.generation_run_id } : {}),
      ...(row.context_manifest_id ? { contextManifestId: row.context_manifest_id } : {}),
      ...(row.context_manifest_hash ? { contextManifestHash: row.context_manifest_hash } : {}),
      inputDigest: row.input_digest,
      contentDigest: row.content_digest,
      graphDigest: row.graph_digest,
      pinnedPriorityRevisionMap: parseJson(row.pinned_priority_revision_map_json, {}),
      pinnedDependencyEdgeRevisionMap: parseJson(row.pinned_dependency_edge_revision_map_json, {}),
      ...(row.pinned_alignment_revision_map_json !== null &&
      row.pinned_alignment_revision_map_json !== undefined
        ? {
            pinnedAlignmentRevisionMap: parseJson(row.pinned_alignment_revision_map_json, {})
          }
        : {}),
      epics,
      unassignedFeatures,
      epicDependencies,
      crossRepoFlags,
      conflicts,
      coverageSummary: parseJson<RoadmapCoverageSummary>(
        row.coverage_summary_json,
        {} as RoadmapCoverageSummary
      ),
      createdBy: row.created_by,
      createdByActorType: row.created_by_actor_type,
      createdAt: toInstant(row.created_at),
      ...(row.change_summary ? { changeSummary: row.change_summary } : {})
    });
  }

  private async insertApprovalAuditRecord(
    client: ISqlDatabaseClient,
    record: RoadmapApprovalAuditRecord
  ): Promise<void> {
    assertNonLegacyProductScope({ kind: 'product', productId: record.productId });
    await client.query(
      `INSERT INTO roadmap_approval_audit_records (
        id, product_id, roadmap_id, source_revision_id, approved_revision_id,
        revision_number, input_digest, content_digest, graph_digest,
        approved_by, approved_by_name, actor_type, approved_at, rationale,
        staleness_checked_at, blocking_conflict_count, executable_epic_count, deferred_feature_count
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18);`,
      [
        record.id,
        record.productId,
        record.roadmapId,
        record.sourceRevisionId,
        record.approvedRevisionId,
        record.revisionNumber,
        record.inputDigest,
        record.contentDigest,
        record.graphDigest,
        record.approvedBy,
        record.approvedByName ?? null,
        record.actorType,
        record.approvedAt,
        record.rationale ?? null,
        record.stalenessCheckedAt,
        record.blockingConflictCount,
        record.executableEpicCount,
        record.deferredFeatureCount
      ]
    );
  }

  async saveApprovalAuditRecord(record: RoadmapApprovalAuditRecord): Promise<void> {
    await this.insertApprovalAuditRecord(this.db, record);
  }

  async listApprovalAuditRecords(
    productId: ProductId
  ): Promise<readonly RoadmapApprovalAuditRecord[]> {
    assertNonLegacyProductScope({ kind: 'product', productId });
    const res = await this.db.query<{
      id: string;
      product_id: string;
      roadmap_id: string;
      source_revision_id: string;
      approved_revision_id: string;
      revision_number: number;
      input_digest: string;
      content_digest: string;
      graph_digest: string;
      approved_by: string;
      approved_by_name: string | null;
      actor_type: RoadmapApprovalAuditRecord['actorType'];
      approved_at: unknown;
      rationale: string | null;
      staleness_checked_at: unknown;
      blocking_conflict_count: number;
      executable_epic_count: number;
      deferred_feature_count: number;
    }>(
      `SELECT * FROM roadmap_approval_audit_records
       WHERE product_id = $1
       ORDER BY approved_at DESC, id ASC;`,
      [productId]
    );

    return res.rows.map((row) =>
      createRoadmapApprovalAuditRecord({
        id: row.id,
        productId: row.product_id,
        roadmapId: row.roadmap_id,
        sourceRevisionId: row.source_revision_id,
        approvedRevisionId: row.approved_revision_id,
        revisionNumber: row.revision_number,
        inputDigest: row.input_digest,
        contentDigest: row.content_digest,
        graphDigest: row.graph_digest,
        approvedBy: row.approved_by,
        ...(row.approved_by_name ? { approvedByName: row.approved_by_name } : {}),
        actorType: row.actor_type,
        approvedAt: toInstant(row.approved_at),
        ...(row.rationale ? { rationale: row.rationale } : {}),
        stalenessCheckedAt: toInstant(row.staleness_checked_at),
        blockingConflictCount: row.blocking_conflict_count,
        executableEpicCount: row.executable_epic_count,
        deferredFeatureCount: row.deferred_feature_count
      })
    );
  }

  private rowToSelection(row: {
    id: string;
    product_id: string;
    initiative_id: string;
    origin_kind: InitiativeSelectionRecord['originKind'];
    target_repository_id: string;
    target_repository_slug: string;
    roadmap_id: string | null;
    roadmap_revision_id: string | null;
    roadmap_revision_number: number | null;
    roadmap_content_digest: string | null;
    roadmap_graph_digest: string | null;
    roadmap_approval_audit_id: string | null;
    roadmap_epic_id: string | null;
    roadmap_epic_key: string | null;
    roadmap_epic_title: string | null;
    roadmap_epic_outcome: string | null;
    founder_intent_summary: string | null;
    pinned_feature_refs_json: unknown;
    selected_by: string;
    selected_by_name: string | null;
    selected_by_actor_type: InitiativeSelectionRecord['selectedByActorType'];
    selected_at: unknown;
    rationale: string | null;
  }): InitiativeSelectionRecord {
    return reconstructInitiativeSelectionRecord({
      id: row.id,
      productId: row.product_id,
      initiativeId: row.initiative_id,
      originKind: row.origin_kind,
      targetRepositoryId: row.target_repository_id,
      targetRepositorySlug: row.target_repository_slug,
      ...(row.roadmap_id ? { roadmapId: row.roadmap_id } : {}),
      ...(row.roadmap_revision_id ? { roadmapRevisionId: row.roadmap_revision_id } : {}),
      ...(row.roadmap_revision_number !== null
        ? { roadmapRevisionNumber: row.roadmap_revision_number }
        : {}),
      ...(row.roadmap_content_digest ? { roadmapContentDigest: row.roadmap_content_digest } : {}),
      ...(row.roadmap_graph_digest ? { roadmapGraphDigest: row.roadmap_graph_digest } : {}),
      ...(row.roadmap_approval_audit_id
        ? { roadmapApprovalAuditId: row.roadmap_approval_audit_id }
        : {}),
      ...(row.roadmap_epic_id ? { roadmapEpicId: row.roadmap_epic_id } : {}),
      ...(row.roadmap_epic_key ? { roadmapEpicKey: row.roadmap_epic_key } : {}),
      ...(row.roadmap_epic_title ? { roadmapEpicTitle: row.roadmap_epic_title } : {}),
      ...(row.roadmap_epic_outcome ? { roadmapEpicOutcome: row.roadmap_epic_outcome } : {}),
      ...(row.founder_intent_summary ? { founderIntentSummary: row.founder_intent_summary } : {}),
      pinnedFeatureRefs: parseJson<PinnedInitiativeFeatureReference[]>(
        row.pinned_feature_refs_json,
        []
      ),
      selectedBy: row.selected_by,
      ...(row.selected_by_name ? { selectedByName: row.selected_by_name } : {}),
      selectedByActorType: row.selected_by_actor_type,
      selectedAt: toInstant(row.selected_at),
      ...(row.rationale ? { rationale: row.rationale } : {})
    });
  }

  async saveInitiativeSelection(record: InitiativeSelectionRecord): Promise<void> {
    assertNonLegacyProductScope({ kind: 'product', productId: record.productId });
    await this.db.query(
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
        $18::jsonb, $19, $20, $21,
        $22, $23
      );`,
      [
        record.id,
        record.productId,
        record.initiativeId,
        record.originKind,
        record.targetRepositoryId,
        record.targetRepositorySlug,
        record.roadmapId ?? null,
        record.roadmapRevisionId ?? null,
        record.roadmapRevisionNumber ?? null,
        record.roadmapContentDigest ?? null,
        record.roadmapGraphDigest ?? null,
        record.roadmapApprovalAuditId ?? null,
        record.roadmapEpicId ?? null,
        record.roadmapEpicKey ?? null,
        record.roadmapEpicTitle ?? null,
        record.roadmapEpicOutcome ?? null,
        record.founderIntentSummary ?? null,
        JSON.stringify(record.pinnedFeatureRefs),
        record.selectedBy,
        record.selectedByName ?? null,
        record.selectedByActorType,
        record.selectedAt,
        record.rationale ?? null
      ]
    );
  }

  async getLatestInitiativeSelection(
    productId: ProductId,
    initiativeId: InitiativeId
  ): Promise<InitiativeSelectionRecord | undefined> {
    assertNonLegacyProductScope({ kind: 'product', productId });
    const res = await this.db.query<Parameters<PostgresRoadmapRepository['rowToSelection']>[0]>(
      `SELECT * FROM initiative_roadmap_selections
       WHERE product_id = $1 AND initiative_id = $2
       ORDER BY selected_at DESC, id ASC
       LIMIT 1;`,
      [productId, initiativeId]
    );
    const row = res.rows[0];
    return row ? this.rowToSelection(row) : undefined;
  }

  async listInitiativeSelectionsByProduct(
    productId: ProductId
  ): Promise<readonly InitiativeSelectionRecord[]> {
    assertNonLegacyProductScope({ kind: 'product', productId });
    const res = await this.db.query<Parameters<PostgresRoadmapRepository['rowToSelection']>[0]>(
      `SELECT * FROM initiative_roadmap_selections
       WHERE product_id = $1
       ORDER BY selected_at DESC, id ASC;`,
      [productId]
    );
    return res.rows.map((r) => this.rowToSelection(r));
  }

  async listInitiativeSelectionsByInitiative(
    productId: ProductId,
    initiativeId: InitiativeId
  ): Promise<readonly InitiativeSelectionRecord[]> {
    assertNonLegacyProductScope({ kind: 'product', productId });
    const res = await this.db.query<Parameters<PostgresRoadmapRepository['rowToSelection']>[0]>(
      `SELECT * FROM initiative_roadmap_selections
       WHERE product_id = $1 AND initiative_id = $2
       ORDER BY selected_at DESC, id ASC;`,
      [productId, initiativeId]
    );
    return res.rows.map((r) => this.rowToSelection(r));
  }

  async findInitiativeSelectionByRoadmapEpic(
    productId: ProductId,
    roadmapRevisionId: RoadmapRevisionId,
    roadmapEpicId: RoadmapEpicId
  ): Promise<InitiativeSelectionRecord | undefined> {
    assertNonLegacyProductScope({ kind: 'product', productId });
    const res = await this.db.query<Parameters<PostgresRoadmapRepository['rowToSelection']>[0]>(
      `SELECT * FROM initiative_roadmap_selections
       WHERE product_id = $1 AND roadmap_revision_id = $2 AND roadmap_epic_id = $3
       ORDER BY selected_at DESC, id ASC
       LIMIT 1;`,
      [productId, roadmapRevisionId, roadmapEpicId]
    );
    const row = res.rows[0];
    return row ? this.rowToSelection(row) : undefined;
  }
}
