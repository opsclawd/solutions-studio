import {
  assertNonLegacyProductScope,
  createActorId,
  createBackgroundJobId,
  createBusinessGoalId,
  createClarificationProposalId,
  createContextManifestId,
  createFeatureAlignmentRevisionId,
  createFeatureDependencyEdgeId,
  createFeatureDependencyEdgeRevisionId,
  createFeatureId,
  createFeaturePriorityId,
  createFeaturePriorityRevisionId,
  createFeatureRevisionId,
  createInstant,
  createPriorityConflictId,
  createPriorityProposalRunId,
  createProductId,
  createProductScope,
  type ActorType,
  type BusinessGoalId,
  type BusinessGoalImportance,
  type BusinessGoalLifecycleState,
  type DependencyEvidenceRef,
  type EvidenceReference,
  type FeatureDependencyAuthority,
  type FeatureDependencyConfidence,
  type FeatureDependencyEdge,
  type FeatureDependencyEdgeId,
  type FeatureDependencyEdgeRevision,
  type FeatureDependencyEdgeStatus,
  type FeatureDependencyEdgeType,
  type FeatureDependencyRevisionOrigin,
  type FeatureId,
  type FeaturePriorityId,
  type FeaturePriorityRecord,
  type FeaturePriorityRevision,
  type FeaturePriorityRevisionId,
  type FeatureRevisionId,
  type FeatureSourcePriority,
  type Instant,
  type PriorityAuthority,
  type PriorityConfidenceLevel,
  type PriorityConflictId,
  type PriorityConflictKind,
  type PriorityConflictRecord,
  type PriorityConflictStatus,
  type PriorityProposalRun,
  type PriorityProposalRunId,
  type PriorityProposalRunStatus,
  type PriorityRevisionOrigin,
  type PriorityScoringDimensions,
  type PriorityTier,
  type ProductBusinessGoal,
  type ProductId,
  type QualitativeEffort,
  type UncertaintyLevel
} from '@solutions-studio/domain';
import type { ISqlDatabaseClient } from '../../../application/ports/persistence/ISqlDatabaseClient.js';
import { OptimisticConcurrencyConflictError } from '../../../application/use-cases/ReconciliationErrors.js';
import type {
  FeaturePriorityWithRevisions,
  IFeaturePrioritizationRepository
} from '../../../application/ports/persistence/IFeaturePrioritizationRepository.js';

function assertProductId(productId: ProductId): ProductId {
  return assertNonLegacyProductScope(createProductScope(productId)).productId;
}

function toIso(value: string | Date): Instant {
  return createInstant(value instanceof Date ? value.toISOString() : String(value));
}

function parseJson<T>(value: unknown): T {
  if (typeof value === 'string') {
    return JSON.parse(value) as T;
  }
  return value as T;
}

interface BusinessGoalRow {
  id: string;
  product_id: string;
  title: string;
  description: string;
  target_outcome: string;
  importance: BusinessGoalImportance;
  rank: number;
  explicit_constraints_json: unknown;
  source_evidence_ref_json: unknown;
  lifecycle_state: BusinessGoalLifecycleState;
  version: number;
  created_by: string;
  created_at: string | Date;
  updated_by: string;
  updated_at: string | Date;
  archived_at: string | Date | null;
  archived_by: string | null;
  archive_rationale: string | null;
}

interface ProposalRunRow {
  id: string;
  product_id: string;
  background_job_id: string | null;
  context_manifest_id: string;
  context_manifest_hash: string;
  pinned_goal_ids_json: unknown;
  pinned_feature_revision_map_json: unknown;
  pinned_alignment_run_id: string | null;
  input_digest: string;
  status: PriorityProposalRunStatus;
  summary: string;
  model_provider: string | null;
  model_id: string | null;
  omission_disclosures_json: unknown;
  missing_evidence_disclosures_json: unknown;
  emitted_proposal_ids_json: unknown;
  graph_digest: string | null;
  created_by: string;
  created_at: string | Date;
  updated_at: string | Date;
  completed_at: string | Date | null;
}

interface PriorityRecordRow {
  id: string;
  product_id: string;
  feature_id: string;
  active_revision_id: string;
  pending_revision_id: string | null;
  latest_ai_revision_id: string | null;
  latest_revision_number: number;
  authority: PriorityAuthority;
  approved_by: string | null;
  approved_by_name: string | null;
  approved_at: string | Date | null;
  approved_revision_id: string | null;
  version: number;
  created_by: string;
  created_at: string | Date;
  updated_by: string;
  updated_at: string | Date;
}

interface PriorityRevisionRow {
  id: string;
  priority_id: string;
  feature_id: string;
  product_id: string;
  revision_number: number;
  supersedes_revision_id: string | null;
  revision_origin: PriorityRevisionOrigin;
  authority: PriorityAuthority;
  priority_tier: PriorityTier;
  proposed_rank: number | null;
  qualitative_effort: QualitativeEffort;
  uncertainty_level: UncertaintyLevel;
  confidence: PriorityConfidenceLevel;
  rationale: string;
  scoring_dimensions_json: unknown;
  missing_evidence_json: unknown;
  explicit_assumptions_json: unknown;
  source_priority_snapshot_json: unknown;
  pinned_feature_revision_id: string;
  pinned_feature_content_digest: string;
  pinned_alignment_revision_id: string | null;
  context_manifest_id: string | null;
  proposal_run_id: string | null;
  content_digest: string;
  created_by: string;
  created_by_actor_type: ActorType;
  created_at: string | Date;
  change_summary: string | null;
}

interface EdgeRow {
  id: string;
  product_id: string;
  prerequisite_feature_id: string;
  dependent_feature_id: string;
  edge_type: FeatureDependencyEdgeType;
  status: FeatureDependencyEdgeStatus;
  authority: FeatureDependencyAuthority;
  active_revision_id: string;
  latest_revision_number: number;
  approved_by: string | null;
  approved_at: string | Date | null;
  version: number;
  created_by: string;
  created_at: string | Date;
  updated_by: string;
  updated_at: string | Date;
}

interface EdgeRevisionRow {
  id: string;
  edge_id: string;
  product_id: string;
  revision_number: number;
  supersedes_revision_id: string | null;
  revision_origin: FeatureDependencyRevisionOrigin;
  authority: FeatureDependencyAuthority;
  status: FeatureDependencyEdgeStatus;
  edge_type: FeatureDependencyEdgeType;
  rationale: string;
  evidence_json: unknown;
  missing_evidence_json: unknown;
  confidence: FeatureDependencyConfidence;
  proposal_run_id: string | null;
  content_digest: string;
  created_by: string;
  created_by_actor_type: ActorType;
  created_at: string | Date;
  change_summary: string | null;
}

interface ConflictRow {
  id: string;
  product_id: string;
  proposal_run_id: string | null;
  conflict_kind: PriorityConflictKind;
  status: PriorityConflictStatus;
  affected_feature_ids_json: unknown;
  affected_edge_ids_json: unknown;
  cycle_path_json: unknown;
  title: string;
  rationale: string;
  remediation_options_json: unknown;
  linked_decision_proposal_id: string | null;
  resolution_notes: string | null;
  resolved_by: string | null;
  resolved_at: string | Date | null;
  version: number;
  created_by: string;
  created_at: string | Date;
  updated_at: string | Date;
}

export class PostgresFeaturePrioritizationRepository implements IFeaturePrioritizationRepository {
  constructor(private readonly db: ISqlDatabaseClient) {}

  private mapBusinessGoal(row: BusinessGoalRow): ProductBusinessGoal {
    const productId = createProductId(row.product_id);
    return Object.freeze({
      id: createBusinessGoalId(row.id),
      scope: createProductScope(productId),
      productId,
      title: row.title,
      description: row.description,
      targetOutcome: row.target_outcome,
      importance: row.importance,
      rank: Number(row.rank),
      explicitConstraints: Object.freeze(parseJson<string[]>(row.explicit_constraints_json)),
      ...(row.source_evidence_ref_json !== null
        ? { sourceEvidenceRef: parseJson<EvidenceReference>(row.source_evidence_ref_json) }
        : {}),
      lifecycleState: row.lifecycle_state,
      version: Number(row.version),
      createdBy: createActorId(row.created_by),
      createdAt: toIso(row.created_at),
      updatedBy: createActorId(row.updated_by),
      updatedAt: toIso(row.updated_at),
      ...(row.archived_at !== null ? { archivedAt: toIso(row.archived_at) } : {}),
      ...(row.archived_by !== null ? { archivedBy: createActorId(row.archived_by) } : {}),
      ...(row.archive_rationale !== null ? { archiveRationale: row.archive_rationale } : {})
    });
  }

  private mapProposalRun(row: ProposalRunRow): PriorityProposalRun {
    const productId = createProductId(row.product_id);
    return Object.freeze({
      id: createPriorityProposalRunId(row.id),
      scope: createProductScope(productId),
      productId,
      ...(row.background_job_id !== null
        ? { backgroundJobId: createBackgroundJobId(row.background_job_id) }
        : {}),
      contextManifestId: createContextManifestId(row.context_manifest_id),
      contextManifestHash: row.context_manifest_hash,
      pinnedGoalIds: Object.freeze(
        parseJson<string[]>(row.pinned_goal_ids_json).map((g) => createBusinessGoalId(g))
      ),
      pinnedFeatureRevisionMap: Object.freeze(
        parseJson<Record<string, FeatureRevisionId>>(row.pinned_feature_revision_map_json)
      ),
      ...(row.pinned_alignment_run_id !== null
        ? { pinnedAlignmentRunId: row.pinned_alignment_run_id }
        : {}),
      inputDigest: row.input_digest,
      status: row.status,
      summary: row.summary,
      ...(row.model_provider !== null ? { modelProvider: row.model_provider } : {}),
      ...(row.model_id !== null ? { modelId: row.model_id } : {}),
      omissionDisclosures: Object.freeze(parseJson<string[]>(row.omission_disclosures_json)),
      missingEvidenceDisclosures: Object.freeze(
        parseJson<string[]>(row.missing_evidence_disclosures_json)
      ),
      emittedProposalIds: Object.freeze(
        parseJson<string[]>(row.emitted_proposal_ids_json).map((p) =>
          createClarificationProposalId(p)
        )
      ),
      ...(row.graph_digest !== null ? { graphDigest: row.graph_digest } : {}),
      createdBy: createActorId(row.created_by),
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at),
      ...(row.completed_at !== null ? { completedAt: toIso(row.completed_at) } : {})
    });
  }

  private mapPriorityRecord(row: PriorityRecordRow): FeaturePriorityRecord {
    const productId = createProductId(row.product_id);
    return Object.freeze({
      id: createFeaturePriorityId(row.id),
      scope: createProductScope(productId),
      productId,
      featureId: createFeatureId(row.feature_id),
      activeRevisionId: createFeaturePriorityRevisionId(row.active_revision_id),
      ...(row.pending_revision_id !== null
        ? { pendingRevisionId: createFeaturePriorityRevisionId(row.pending_revision_id) }
        : {}),
      ...(row.latest_ai_revision_id !== null
        ? { latestAiRevisionId: createFeaturePriorityRevisionId(row.latest_ai_revision_id) }
        : {}),
      latestRevisionNumber: Number(row.latest_revision_number),
      authority: row.authority,
      ...(row.approved_by !== null ? { approvedBy: createActorId(row.approved_by) } : {}),
      ...(row.approved_by_name !== null ? { approvedByName: row.approved_by_name } : {}),
      ...(row.approved_at !== null ? { approvedAt: toIso(row.approved_at) } : {}),
      ...(row.approved_revision_id !== null
        ? { approvedRevisionId: createFeaturePriorityRevisionId(row.approved_revision_id) }
        : {}),
      version: Number(row.version),
      createdBy: createActorId(row.created_by),
      createdAt: toIso(row.created_at),
      updatedBy: createActorId(row.updated_by),
      updatedAt: toIso(row.updated_at)
    });
  }

  private mapPriorityRevision(row: PriorityRevisionRow): FeaturePriorityRevision {
    return Object.freeze({
      id: createFeaturePriorityRevisionId(row.id),
      priorityId: createFeaturePriorityId(row.priority_id),
      featureId: createFeatureId(row.feature_id),
      productId: createProductId(row.product_id),
      revisionNumber: Number(row.revision_number),
      ...(row.supersedes_revision_id !== null
        ? { supersedesRevisionId: createFeaturePriorityRevisionId(row.supersedes_revision_id) }
        : {}),
      revisionOrigin: row.revision_origin,
      authority: row.authority,
      priorityTier: row.priority_tier,
      ...(row.proposed_rank !== null ? { proposedRank: Number(row.proposed_rank) } : {}),
      qualitativeEffort: row.qualitative_effort,
      uncertaintyLevel: row.uncertainty_level,
      confidence: row.confidence,
      rationale: row.rationale,
      scoringDimensions: parseJson<PriorityScoringDimensions>(row.scoring_dimensions_json),
      missingEvidence: Object.freeze(parseJson<string[]>(row.missing_evidence_json)),
      explicitAssumptions: Object.freeze(parseJson<string[]>(row.explicit_assumptions_json)),
      ...(row.source_priority_snapshot_json !== null
        ? {
            sourcePrioritySnapshot: parseJson<FeatureSourcePriority>(
              row.source_priority_snapshot_json
            )
          }
        : {}),
      pinnedFeatureRevisionId: createFeatureRevisionId(row.pinned_feature_revision_id),
      pinnedFeatureContentDigest: row.pinned_feature_content_digest,
      ...(row.pinned_alignment_revision_id !== null
        ? {
            pinnedAlignmentRevisionId: createFeatureAlignmentRevisionId(
              row.pinned_alignment_revision_id
            )
          }
        : {}),
      ...(row.context_manifest_id !== null
        ? { contextManifestId: createContextManifestId(row.context_manifest_id) }
        : {}),
      ...(row.proposal_run_id !== null
        ? { proposalRunId: createPriorityProposalRunId(row.proposal_run_id) }
        : {}),
      contentDigest: row.content_digest,
      createdBy: createActorId(row.created_by),
      createdByActorType: row.created_by_actor_type,
      createdAt: toIso(row.created_at),
      ...(row.change_summary !== null ? { changeSummary: row.change_summary } : {})
    });
  }

  private mapEdge(row: EdgeRow): FeatureDependencyEdge {
    const productId = createProductId(row.product_id);
    return Object.freeze({
      id: createFeatureDependencyEdgeId(row.id),
      scope: createProductScope(productId),
      productId,
      prerequisiteFeatureId: createFeatureId(row.prerequisite_feature_id),
      dependentFeatureId: createFeatureId(row.dependent_feature_id),
      edgeType: row.edge_type,
      status: row.status,
      authority: row.authority,
      activeRevisionId: createFeatureDependencyEdgeRevisionId(row.active_revision_id),
      latestRevisionNumber: Number(row.latest_revision_number),
      ...(row.approved_by !== null ? { approvedBy: createActorId(row.approved_by) } : {}),
      ...(row.approved_at !== null ? { approvedAt: toIso(row.approved_at) } : {}),
      version: Number(row.version),
      createdBy: createActorId(row.created_by),
      createdAt: toIso(row.created_at),
      updatedBy: createActorId(row.updated_by),
      updatedAt: toIso(row.updated_at)
    });
  }

  private mapEdgeRevision(row: EdgeRevisionRow): FeatureDependencyEdgeRevision {
    return Object.freeze({
      id: createFeatureDependencyEdgeRevisionId(row.id),
      edgeId: createFeatureDependencyEdgeId(row.edge_id),
      productId: createProductId(row.product_id),
      revisionNumber: Number(row.revision_number),
      ...(row.supersedes_revision_id !== null
        ? {
            supersedesRevisionId: createFeatureDependencyEdgeRevisionId(row.supersedes_revision_id)
          }
        : {}),
      revisionOrigin: row.revision_origin,
      authority: row.authority,
      status: row.status,
      edgeType: row.edge_type,
      rationale: row.rationale,
      evidence: Object.freeze(parseJson<DependencyEvidenceRef[]>(row.evidence_json)),
      missingEvidence: Object.freeze(parseJson<string[]>(row.missing_evidence_json)),
      confidence: row.confidence,
      ...(row.proposal_run_id !== null
        ? { proposalRunId: createPriorityProposalRunId(row.proposal_run_id) }
        : {}),
      contentDigest: row.content_digest,
      createdBy: createActorId(row.created_by),
      createdByActorType: row.created_by_actor_type,
      createdAt: toIso(row.created_at),
      ...(row.change_summary !== null ? { changeSummary: row.change_summary } : {})
    });
  }

  private mapConflict(row: ConflictRow): PriorityConflictRecord {
    const productId = createProductId(row.product_id);
    return Object.freeze({
      id: createPriorityConflictId(row.id),
      scope: createProductScope(productId),
      productId,
      ...(row.proposal_run_id !== null
        ? { proposalRunId: createPriorityProposalRunId(row.proposal_run_id) }
        : {}),
      conflictKind: row.conflict_kind,
      status: row.status,
      affectedFeatureIds: Object.freeze(
        parseJson<string[]>(row.affected_feature_ids_json).map((f) => createFeatureId(f))
      ),
      affectedEdgeIds: Object.freeze(
        parseJson<string[]>(row.affected_edge_ids_json).map((e) => createFeatureDependencyEdgeId(e))
      ),
      ...(row.cycle_path_json !== null
        ? {
            cyclePath: Object.freeze(
              parseJson<string[]>(row.cycle_path_json).map((f) => createFeatureId(f))
            )
          }
        : {}),
      title: row.title,
      rationale: row.rationale,
      remediationOptions: Object.freeze(parseJson<string[]>(row.remediation_options_json)),
      ...(row.linked_decision_proposal_id !== null
        ? {
            linkedDecisionProposalId: createClarificationProposalId(row.linked_decision_proposal_id)
          }
        : {}),
      ...(row.resolution_notes !== null ? { resolutionNotes: row.resolution_notes } : {}),
      ...(row.resolved_by !== null ? { resolvedBy: createActorId(row.resolved_by) } : {}),
      ...(row.resolved_at !== null ? { resolvedAt: toIso(row.resolved_at) } : {}),
      version: Number(row.version),
      createdBy: createActorId(row.created_by),
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at)
    });
  }

  async saveBusinessGoal(goal: ProductBusinessGoal): Promise<void> {
    assertProductId(goal.productId);
    await this.db.query(
      `INSERT INTO product_business_goals (
        id, product_id, title, description, target_outcome, importance, rank,
        explicit_constraints_json, source_evidence_ref_json, lifecycle_state,
        version, created_by, created_at, updated_by, updated_at,
        archived_at, archived_by, archive_rationale
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7,
        $8::jsonb, $9::jsonb, $10,
        $11, $12, $13, $14, $15,
        $16, $17, $18
      );`,
      [
        goal.id,
        goal.productId,
        goal.title,
        goal.description,
        goal.targetOutcome,
        goal.importance,
        goal.rank,
        JSON.stringify(goal.explicitConstraints),
        goal.sourceEvidenceRef ? JSON.stringify(goal.sourceEvidenceRef) : null,
        goal.lifecycleState,
        goal.version,
        goal.createdBy,
        goal.createdAt,
        goal.updatedBy,
        goal.updatedAt,
        goal.archivedAt ?? null,
        goal.archivedBy ?? null,
        goal.archiveRationale ?? null
      ]
    );
  }

  async updateBusinessGoal(goal: ProductBusinessGoal, expectedVersion?: number): Promise<void> {
    assertProductId(goal.productId);
    const params: unknown[] = [
      goal.title,
      goal.description,
      goal.targetOutcome,
      goal.importance,
      goal.rank,
      JSON.stringify(goal.explicitConstraints),
      goal.sourceEvidenceRef ? JSON.stringify(goal.sourceEvidenceRef) : null,
      goal.lifecycleState,
      goal.version,
      goal.updatedBy,
      goal.updatedAt,
      goal.archivedAt ?? null,
      goal.archivedBy ?? null,
      goal.archiveRationale ?? null,
      goal.id,
      goal.productId
    ];
    let versionWhere = '';
    if (expectedVersion !== undefined) {
      params.push(expectedVersion);
      versionWhere = ` AND version = $${params.length}`;
    }

    const res = await this.db.query(
      `UPDATE product_business_goals
       SET title = $1,
           description = $2,
           target_outcome = $3,
           importance = $4,
           rank = $5,
           explicit_constraints_json = $6::jsonb,
           source_evidence_ref_json = $7::jsonb,
           lifecycle_state = $8,
           version = $9,
           updated_by = $10,
           updated_at = $11,
           archived_at = $12,
           archived_by = $13,
           archive_rationale = $14
       WHERE id = $15 AND product_id = $16${versionWhere};`,
      params
    );
    if ((res.rowCount ?? 0) === 0) {
      const existing = await this.getBusinessGoal(goal.productId, goal.id);
      if (existing && expectedVersion !== undefined && existing.version !== expectedVersion) {
        throw new OptimisticConcurrencyConflictError(
          `ProductBusinessGoal '${goal.id}' version conflict: expected ${expectedVersion}, actual ${existing.version}`
        );
      }
      throw new Error(`ProductBusinessGoal '${goal.id}' not found in product '${goal.productId}'`);
    }
  }

  async getBusinessGoal(
    productId: ProductId,
    goalId: BusinessGoalId
  ): Promise<ProductBusinessGoal | undefined> {
    const pid = assertProductId(productId);
    const res = await this.db.query<BusinessGoalRow>(
      `SELECT * FROM product_business_goals WHERE id = $1 AND product_id = $2;`,
      [goalId, pid]
    );
    return res.rows.length > 0 ? this.mapBusinessGoal(res.rows[0]) : undefined;
  }

  async listBusinessGoals(
    productId: ProductId,
    options?: { readonly lifecycleState?: BusinessGoalLifecycleState }
  ): Promise<readonly ProductBusinessGoal[]> {
    const pid = assertProductId(productId);
    const params: unknown[] = [pid];
    let stateClause = '';
    if (options?.lifecycleState !== undefined) {
      params.push(options.lifecycleState);
      stateClause = ` AND lifecycle_state = $${params.length}`;
    }
    const res = await this.db.query<BusinessGoalRow>(
      `SELECT * FROM product_business_goals
       WHERE product_id = $1${stateClause}
       ORDER BY rank ASC, created_at ASC, id ASC;`,
      params
    );
    return Object.freeze(res.rows.map((r) => this.mapBusinessGoal(r)));
  }

  async saveProposalRun(run: PriorityProposalRun): Promise<void> {
    assertProductId(run.productId);
    await this.db.query(
      `INSERT INTO priority_proposal_runs (
        id, product_id, background_job_id, context_manifest_id, context_manifest_hash,
        pinned_goal_ids_json, pinned_feature_revision_map_json, pinned_alignment_run_id,
        input_digest, status, summary, model_provider, model_id,
        omission_disclosures_json, missing_evidence_disclosures_json,
        emitted_proposal_ids_json, graph_digest,
        created_by, created_at, updated_at, completed_at
      ) VALUES (
        $1, $2, $3, $4, $5,
        $6::jsonb, $7::jsonb, $8,
        $9, $10, $11, $12, $13,
        $14::jsonb, $15::jsonb,
        $16::jsonb, $17,
        $18, $19, $20, $21
      );`,
      [
        run.id,
        run.productId,
        run.backgroundJobId ?? null,
        run.contextManifestId,
        run.contextManifestHash,
        JSON.stringify(run.pinnedGoalIds),
        JSON.stringify(run.pinnedFeatureRevisionMap),
        run.pinnedAlignmentRunId ?? null,
        run.inputDigest,
        run.status,
        run.summary,
        run.modelProvider ?? null,
        run.modelId ?? null,
        JSON.stringify(run.omissionDisclosures),
        JSON.stringify(run.missingEvidenceDisclosures),
        JSON.stringify(run.emittedProposalIds),
        run.graphDigest ?? null,
        run.createdBy,
        run.createdAt,
        run.updatedAt,
        run.completedAt ?? null
      ]
    );
  }

  async updateProposalRun(run: PriorityProposalRun): Promise<void> {
    assertProductId(run.productId);
    await this.db.query(
      `UPDATE priority_proposal_runs
       SET status = $1,
           summary = $2,
           model_provider = $3,
           model_id = $4,
           omission_disclosures_json = $5::jsonb,
           missing_evidence_disclosures_json = $6::jsonb,
           emitted_proposal_ids_json = $7::jsonb,
           graph_digest = $8,
           updated_at = $9,
           completed_at = $10
       WHERE id = $11 AND product_id = $12;`,
      [
        run.status,
        run.summary,
        run.modelProvider ?? null,
        run.modelId ?? null,
        JSON.stringify(run.omissionDisclosures),
        JSON.stringify(run.missingEvidenceDisclosures),
        JSON.stringify(run.emittedProposalIds),
        run.graphDigest ?? null,
        run.updatedAt,
        run.completedAt ?? null,
        run.id,
        run.productId
      ]
    );
  }

  async getProposalRun(
    productId: ProductId,
    runId: PriorityProposalRunId
  ): Promise<PriorityProposalRun | undefined> {
    const pid = assertProductId(productId);
    const res = await this.db.query<ProposalRunRow>(
      `SELECT * FROM priority_proposal_runs WHERE id = $1 AND product_id = $2;`,
      [runId, pid]
    );
    return res.rows.length > 0 ? this.mapProposalRun(res.rows[0]) : undefined;
  }

  async listProposalRuns(productId: ProductId): Promise<readonly PriorityProposalRun[]> {
    const pid = assertProductId(productId);
    const res = await this.db.query<ProposalRunRow>(
      `SELECT * FROM priority_proposal_runs WHERE product_id = $1 ORDER BY created_at DESC, id ASC;`,
      [pid]
    );
    return Object.freeze(res.rows.map((r) => this.mapProposalRun(r)));
  }

  async findLatestSucceededProposalRunByInputDigest(
    productId: ProductId,
    inputDigest: string
  ): Promise<PriorityProposalRun | undefined> {
    const pid = assertProductId(productId);
    const res = await this.db.query<ProposalRunRow>(
      `SELECT * FROM priority_proposal_runs
       WHERE product_id = $1 AND input_digest = $2 AND status = 'succeeded'
       ORDER BY completed_at DESC NULLS LAST, created_at DESC
       LIMIT 1;`,
      [pid, inputDigest]
    );
    return res.rows.length > 0 ? this.mapProposalRun(res.rows[0]) : undefined;
  }

  private async insertPriorityRevisionInTx(
    tx: ISqlDatabaseClient,
    rev: FeaturePriorityRevision
  ): Promise<void> {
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
        $15::jsonb, $16::jsonb, $17::jsonb,
        $18::jsonb, $19, $20,
        $21, $22, $23,
        $24, $25, $26, $27, $28
      );`,
      [
        rev.id,
        rev.priorityId,
        rev.featureId,
        rev.productId,
        rev.revisionNumber,
        rev.supersedesRevisionId ?? null,
        rev.revisionOrigin,
        rev.authority,
        rev.priorityTier,
        rev.proposedRank ?? null,
        rev.qualitativeEffort,
        rev.uncertaintyLevel,
        rev.confidence,
        rev.rationale,
        JSON.stringify(rev.scoringDimensions),
        JSON.stringify(rev.missingEvidence),
        JSON.stringify(rev.explicitAssumptions),
        rev.sourcePrioritySnapshot ? JSON.stringify(rev.sourcePrioritySnapshot) : null,
        rev.pinnedFeatureRevisionId,
        rev.pinnedFeatureContentDigest,
        rev.pinnedAlignmentRevisionId ?? null,
        rev.contextManifestId ?? null,
        rev.proposalRunId ?? null,
        rev.contentDigest,
        rev.createdBy,
        rev.createdByActorType,
        rev.createdAt,
        rev.changeSummary ?? null
      ]
    );
  }

  async saveFeaturePriority(
    record: FeaturePriorityRecord,
    initialRevision: FeaturePriorityRevision
  ): Promise<void> {
    assertProductId(record.productId);
    await this.db.transaction(async (tx) => {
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
          record.id,
          record.productId,
          record.featureId,
          record.activeRevisionId,
          record.pendingRevisionId ?? null,
          record.latestAiRevisionId ?? null,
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
      await this.insertPriorityRevisionInTx(tx, initialRevision);
    });
  }

  private async updateFeaturePriorityWithRevisionInTx(
    tx: ISqlDatabaseClient,
    params: {
      readonly record: FeaturePriorityRecord;
      readonly newRevision?: FeaturePriorityRevision;
      readonly expectedVersion?: number;
    }
  ): Promise<void> {
    const { record, newRevision, expectedVersion } = params;
    assertProductId(record.productId);
    const sqlParams: unknown[] = [
      record.activeRevisionId,
      record.pendingRevisionId ?? null,
      record.latestAiRevisionId ?? null,
      record.latestRevisionNumber,
      record.authority,
      record.approvedBy ?? null,
      record.approvedByName ?? null,
      record.approvedAt ?? null,
      record.approvedRevisionId ?? null,
      record.version,
      record.updatedBy,
      record.updatedAt,
      record.id,
      record.productId
    ];
    let versionWhere = '';
    if (expectedVersion !== undefined) {
      sqlParams.push(expectedVersion);
      versionWhere = ` AND version = $${sqlParams.length}`;
    }
    const res = await tx.query(
      `UPDATE feature_priority_records
       SET active_revision_id = $1,
           pending_revision_id = $2,
           latest_ai_revision_id = $3,
           latest_revision_number = $4,
           authority = $5,
           approved_by = $6,
           approved_by_name = $7,
           approved_at = $8,
           approved_revision_id = $9,
           version = $10,
           updated_by = $11,
           updated_at = $12
       WHERE id = $13 AND product_id = $14${versionWhere};`,
      sqlParams
    );
    if ((res.rowCount ?? 0) === 0) {
      const existingRes = await tx.query<{ version: number }>(
        `SELECT version FROM feature_priority_records WHERE id = $1 AND product_id = $2;`,
        [record.id, record.productId]
      );
      if (existingRes.rows.length > 0 && expectedVersion !== undefined) {
        throw new OptimisticConcurrencyConflictError(
          `FeaturePriorityRecord '${record.id}' version conflict: expected ${expectedVersion}, actual ${existingRes.rows[0].version}`
        );
      }
      throw new Error(
        `FeaturePriorityRecord '${record.id}' not found in product '${record.productId}'`
      );
    }
    if (newRevision) {
      await this.insertPriorityRevisionInTx(tx, newRevision);
    }
  }

  async updateFeaturePriorityWithRevision(params: {
    readonly record: FeaturePriorityRecord;
    readonly newRevision?: FeaturePriorityRevision;
    readonly expectedVersion?: number;
  }): Promise<void> {
    assertProductId(params.record.productId);
    await this.db.transaction(async (tx) => {
      await this.updateFeaturePriorityWithRevisionInTx(tx, params);
    });
  }

  async updateFeaturePrioritiesWithRevisions(
    items: readonly {
      readonly record: FeaturePriorityRecord;
      readonly newRevision?: FeaturePriorityRevision;
      readonly expectedVersion?: number;
    }[]
  ): Promise<void> {
    if (items.length === 0) return;
    for (const item of items) {
      assertProductId(item.record.productId);
    }
    await this.db.transaction(async (tx) => {
      for (const item of items) {
        await this.updateFeaturePriorityWithRevisionInTx(tx, item);
      }
    });
  }

  private async hydratePriorityRecord(
    record: FeaturePriorityRecord
  ): Promise<FeaturePriorityWithRevisions> {
    const revIds = [
      record.activeRevisionId,
      record.pendingRevisionId,
      record.latestAiRevisionId
    ].filter((id): id is FeaturePriorityRevisionId => id !== undefined);
    const uniqueRevIds = Array.from(new Set(revIds));
    const revRes = await this.db.query<PriorityRevisionRow>(
      `SELECT * FROM feature_priority_revisions
       WHERE product_id = $1 AND id = ANY($2::text[]);`,
      [record.productId, uniqueRevIds]
    );
    const byId = new Map<string, FeaturePriorityRevision>();
    for (const row of revRes.rows) {
      byId.set(row.id, this.mapPriorityRevision(row));
    }
    const activeRevision = byId.get(record.activeRevisionId);
    if (!activeRevision) {
      throw new Error(`Missing activeRevision '${record.activeRevisionId}' for '${record.id}'`);
    }
    return Object.freeze({
      record,
      activeRevision,
      ...(record.pendingRevisionId && byId.has(record.pendingRevisionId)
        ? { pendingRevision: byId.get(record.pendingRevisionId)! }
        : {}),
      ...(record.latestAiRevisionId && byId.has(record.latestAiRevisionId)
        ? { latestAiRevision: byId.get(record.latestAiRevisionId)! }
        : {})
    });
  }

  async getFeaturePriorityByFeatureId(
    productId: ProductId,
    featureId: FeatureId
  ): Promise<FeaturePriorityWithRevisions | undefined> {
    const pid = assertProductId(productId);
    const res = await this.db.query<PriorityRecordRow>(
      `SELECT * FROM feature_priority_records WHERE product_id = $1 AND feature_id = $2;`,
      [pid, featureId]
    );
    if (res.rows.length === 0) return undefined;
    return this.hydratePriorityRecord(this.mapPriorityRecord(res.rows[0]));
  }

  async getFeaturePriorityById(
    productId: ProductId,
    priorityId: FeaturePriorityId
  ): Promise<FeaturePriorityWithRevisions | undefined> {
    const pid = assertProductId(productId);
    const res = await this.db.query<PriorityRecordRow>(
      `SELECT * FROM feature_priority_records WHERE product_id = $1 AND id = $2;`,
      [pid, priorityId]
    );
    if (res.rows.length === 0) return undefined;
    return this.hydratePriorityRecord(this.mapPriorityRecord(res.rows[0]));
  }

  async listFeaturePriorities(
    productId: ProductId
  ): Promise<readonly FeaturePriorityWithRevisions[]> {
    const pid = assertProductId(productId);
    const res = await this.db.query<PriorityRecordRow>(
      `SELECT * FROM feature_priority_records WHERE product_id = $1 ORDER BY feature_id ASC;`,
      [pid]
    );
    const out: FeaturePriorityWithRevisions[] = [];
    for (const row of res.rows) {
      out.push(await this.hydratePriorityRecord(this.mapPriorityRecord(row)));
    }
    return Object.freeze(out);
  }

  async listFeaturePriorityRevisions(
    productId: ProductId,
    priorityId: FeaturePriorityId
  ): Promise<readonly FeaturePriorityRevision[]> {
    const pid = assertProductId(productId);
    const res = await this.db.query<PriorityRevisionRow>(
      `SELECT * FROM feature_priority_revisions
       WHERE product_id = $1 AND priority_id = $2
       ORDER BY revision_number DESC;`,
      [pid, priorityId]
    );
    return Object.freeze(res.rows.map((r) => this.mapPriorityRevision(r)));
  }

  async getFeaturePriorityRevision(
    productId: ProductId,
    revisionId: FeaturePriorityRevisionId
  ): Promise<FeaturePriorityRevision | undefined> {
    const pid = assertProductId(productId);
    const res = await this.db.query<PriorityRevisionRow>(
      `SELECT * FROM feature_priority_revisions WHERE product_id = $1 AND id = $2;`,
      [pid, revisionId]
    );
    return res.rows.length > 0 ? this.mapPriorityRevision(res.rows[0]) : undefined;
  }

  private async insertEdgeRevisionInTx(
    tx: ISqlDatabaseClient,
    rev: FeatureDependencyEdgeRevision
  ): Promise<void> {
    await tx.query(
      `INSERT INTO feature_dependency_edge_revisions (
        id, edge_id, product_id, revision_number, supersedes_revision_id,
        revision_origin, authority, status, edge_type, rationale,
        evidence_json, missing_evidence_json, confidence, proposal_run_id,
        content_digest, created_by, created_by_actor_type, created_at, change_summary
      ) VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, $8, $9, $10,
        $11::jsonb, $12::jsonb, $13, $14,
        $15, $16, $17, $18, $19
      );`,
      [
        rev.id,
        rev.edgeId,
        rev.productId,
        rev.revisionNumber,
        rev.supersedesRevisionId ?? null,
        rev.revisionOrigin,
        rev.authority,
        rev.status,
        rev.edgeType,
        rev.rationale,
        JSON.stringify(rev.evidence),
        JSON.stringify(rev.missingEvidence),
        rev.confidence,
        rev.proposalRunId ?? null,
        rev.contentDigest,
        rev.createdBy,
        rev.createdByActorType,
        rev.createdAt,
        rev.changeSummary ?? null
      ]
    );
  }

  async saveDependencyEdge(
    edge: FeatureDependencyEdge,
    initialRevision: FeatureDependencyEdgeRevision
  ): Promise<void> {
    assertProductId(edge.productId);
    await this.db.transaction(async (tx) => {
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
          edge.id,
          edge.productId,
          edge.prerequisiteFeatureId,
          edge.dependentFeatureId,
          edge.edgeType,
          edge.status,
          edge.authority,
          edge.activeRevisionId,
          edge.latestRevisionNumber,
          edge.approvedBy ?? null,
          edge.approvedAt ?? null,
          edge.version,
          edge.createdBy,
          edge.createdAt,
          edge.updatedBy,
          edge.updatedAt
        ]
      );
      await this.insertEdgeRevisionInTx(tx, initialRevision);
    });
  }

  async updateDependencyEdgeWithRevision(params: {
    readonly edge: FeatureDependencyEdge;
    readonly newRevision: FeatureDependencyEdgeRevision;
    readonly expectedVersion?: number;
  }): Promise<void> {
    const { edge, newRevision, expectedVersion } = params;
    assertProductId(edge.productId);
    await this.db.transaction(async (tx) => {
      const sqlParams: unknown[] = [
        edge.edgeType,
        edge.status,
        edge.authority,
        edge.activeRevisionId,
        edge.latestRevisionNumber,
        edge.approvedBy ?? null,
        edge.approvedAt ?? null,
        edge.version,
        edge.updatedBy,
        edge.updatedAt,
        edge.id,
        edge.productId
      ];
      let versionWhere = '';
      if (expectedVersion !== undefined) {
        sqlParams.push(expectedVersion);
        versionWhere = ` AND version = $${sqlParams.length}`;
      }
      const res = await tx.query(
        `UPDATE feature_dependency_edges
         SET edge_type = $1,
             status = $2,
             authority = $3,
             active_revision_id = $4,
             latest_revision_number = $5,
             approved_by = $6,
             approved_at = $7,
             version = $8,
             updated_by = $9,
             updated_at = $10
         WHERE id = $11 AND product_id = $12${versionWhere};`,
        sqlParams
      );
      if ((res.rowCount ?? 0) === 0) {
        const existingRes = await tx.query<{ version: number }>(
          `SELECT version FROM feature_dependency_edges WHERE id = $1 AND product_id = $2;`,
          [edge.id, edge.productId]
        );
        if (existingRes.rows.length > 0 && expectedVersion !== undefined) {
          throw new OptimisticConcurrencyConflictError(
            `FeatureDependencyEdge '${edge.id}' version conflict: expected ${expectedVersion}, actual ${existingRes.rows[0].version}`
          );
        }
        throw new Error(
          `FeatureDependencyEdge '${edge.id}' not found in product '${edge.productId}'`
        );
      }
      await this.insertEdgeRevisionInTx(tx, newRevision);
    });
  }

  async getDependencyEdge(
    productId: ProductId,
    edgeId: FeatureDependencyEdgeId
  ): Promise<FeatureDependencyEdge | undefined> {
    const pid = assertProductId(productId);
    const res = await this.db.query<EdgeRow>(
      `SELECT * FROM feature_dependency_edges WHERE product_id = $1 AND id = $2;`,
      [pid, edgeId]
    );
    return res.rows.length > 0 ? this.mapEdge(res.rows[0]) : undefined;
  }

  async listDependencyEdges(
    productId: ProductId,
    options?: { readonly statuses?: readonly FeatureDependencyEdgeStatus[] }
  ): Promise<readonly FeatureDependencyEdge[]> {
    const pid = assertProductId(productId);
    const params: unknown[] = [pid];
    let statusWhere = '';
    if (options?.statuses && options.statuses.length > 0) {
      params.push(options.statuses);
      statusWhere = ` AND status = ANY($${params.length}::text[])`;
    }
    const res = await this.db.query<EdgeRow>(
      `SELECT * FROM feature_dependency_edges
       WHERE product_id = $1${statusWhere}
       ORDER BY prerequisite_feature_id ASC, dependent_feature_id ASC, edge_type ASC, id ASC;`,
      params
    );
    return Object.freeze(res.rows.map((r) => this.mapEdge(r)));
  }

  async listDependencyEdgeRevisions(
    productId: ProductId,
    edgeId: FeatureDependencyEdgeId
  ): Promise<readonly FeatureDependencyEdgeRevision[]> {
    const pid = assertProductId(productId);
    const res = await this.db.query<EdgeRevisionRow>(
      `SELECT * FROM feature_dependency_edge_revisions
       WHERE product_id = $1 AND edge_id = $2
       ORDER BY revision_number DESC;`,
      [pid, edgeId]
    );
    return Object.freeze(res.rows.map((r) => this.mapEdgeRevision(r)));
  }

  async savePriorityConflict(conflict: PriorityConflictRecord): Promise<void> {
    assertProductId(conflict.productId);
    await this.db.query(
      `INSERT INTO priority_conflict_records (
        id, product_id, proposal_run_id, conflict_kind, status,
        affected_feature_ids_json, affected_edge_ids_json, cycle_path_json,
        title, rationale, remediation_options_json, linked_decision_proposal_id,
        resolution_notes, resolved_by, resolved_at,
        version, created_by, created_at, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5,
        $6::jsonb, $7::jsonb, $8::jsonb,
        $9, $10, $11::jsonb, $12,
        $13, $14, $15,
        $16, $17, $18, $19
      );`,
      [
        conflict.id,
        conflict.productId,
        conflict.proposalRunId ?? null,
        conflict.conflictKind,
        conflict.status,
        JSON.stringify(conflict.affectedFeatureIds),
        JSON.stringify(conflict.affectedEdgeIds),
        conflict.cyclePath ? JSON.stringify(conflict.cyclePath) : null,
        conflict.title,
        conflict.rationale,
        JSON.stringify(conflict.remediationOptions),
        conflict.linkedDecisionProposalId ?? null,
        conflict.resolutionNotes ?? null,
        conflict.resolvedBy ?? null,
        conflict.resolvedAt ?? null,
        conflict.version,
        conflict.createdBy,
        conflict.createdAt,
        conflict.updatedAt
      ]
    );
  }

  async updatePriorityConflict(
    conflict: PriorityConflictRecord,
    expectedVersion?: number
  ): Promise<void> {
    assertProductId(conflict.productId);
    const params: unknown[] = [
      conflict.status,
      conflict.linkedDecisionProposalId ?? null,
      conflict.resolutionNotes ?? null,
      conflict.resolvedBy ?? null,
      conflict.resolvedAt ?? null,
      conflict.version,
      conflict.updatedAt,
      conflict.id,
      conflict.productId
    ];
    let versionWhere = '';
    if (expectedVersion !== undefined) {
      params.push(expectedVersion);
      versionWhere = ` AND version = $${params.length}`;
    }
    const res = await this.db.query(
      `UPDATE priority_conflict_records
       SET status = $1,
           linked_decision_proposal_id = $2,
           resolution_notes = $3,
           resolved_by = $4,
           resolved_at = $5,
           version = $6,
           updated_at = $7
       WHERE id = $8 AND product_id = $9${versionWhere};`,
      params
    );
    if ((res.rowCount ?? 0) === 0) {
      const existing = await this.getPriorityConflict(conflict.productId, conflict.id);
      if (existing && expectedVersion !== undefined && existing.version !== expectedVersion) {
        throw new OptimisticConcurrencyConflictError(
          `PriorityConflictRecord '${conflict.id}' version conflict: expected ${expectedVersion}, actual ${existing.version}`
        );
      }
      throw new Error(
        `PriorityConflictRecord '${conflict.id}' not found in product '${conflict.productId}'`
      );
    }
  }

  async getPriorityConflict(
    productId: ProductId,
    conflictId: PriorityConflictId
  ): Promise<PriorityConflictRecord | undefined> {
    const pid = assertProductId(productId);
    const res = await this.db.query<ConflictRow>(
      `SELECT * FROM priority_conflict_records WHERE product_id = $1 AND id = $2;`,
      [pid, conflictId]
    );
    return res.rows.length > 0 ? this.mapConflict(res.rows[0]) : undefined;
  }

  async listPriorityConflicts(
    productId: ProductId,
    options?: { readonly status?: PriorityConflictStatus }
  ): Promise<readonly PriorityConflictRecord[]> {
    const pid = assertProductId(productId);
    const params: unknown[] = [pid];
    let statusWhere = '';
    if (options?.status !== undefined) {
      params.push(options.status);
      statusWhere = ` AND status = $${params.length}`;
    }
    const res = await this.db.query<ConflictRow>(
      `SELECT * FROM priority_conflict_records
       WHERE product_id = $1${statusWhere}
       ORDER BY created_at DESC, id ASC;`,
      params
    );
    return Object.freeze(res.rows.map((r) => this.mapConflict(r)));
  }
}
