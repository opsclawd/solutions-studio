import type {
  BusinessGoalId,
  BusinessGoalLifecycleState,
  FeatureDependencyEdge,
  FeatureDependencyEdgeId,
  FeatureDependencyEdgeRevision,
  FeatureDependencyEdgeStatus,
  FeatureId,
  FeaturePriorityId,
  FeaturePriorityRecord,
  FeaturePriorityRevision,
  FeaturePriorityRevisionId,
  PriorityConflictId,
  PriorityConflictRecord,
  PriorityConflictStatus,
  PriorityProposalRun,
  PriorityProposalRunId,
  ProductBusinessGoal,
  ProductId
} from '@solutions-studio/domain';

export interface FeaturePriorityWithRevisions {
  readonly record: FeaturePriorityRecord;
  readonly activeRevision: FeaturePriorityRevision;
  readonly pendingRevision?: FeaturePriorityRevision;
  readonly latestAiRevision?: FeaturePriorityRevision;
}

export interface IFeaturePrioritizationRepository {
  // Business Goals
  saveBusinessGoal(goal: ProductBusinessGoal): Promise<void>;
  updateBusinessGoal(goal: ProductBusinessGoal, expectedVersion?: number): Promise<void>;
  getBusinessGoal(
    productId: ProductId,
    goalId: BusinessGoalId
  ): Promise<ProductBusinessGoal | undefined>;
  listBusinessGoals(
    productId: ProductId,
    options?: { readonly lifecycleState?: BusinessGoalLifecycleState }
  ): Promise<readonly ProductBusinessGoal[]>;

  // Priority Proposal Runs
  saveProposalRun(run: PriorityProposalRun): Promise<void>;
  updateProposalRun(run: PriorityProposalRun): Promise<void>;
  getProposalRun(
    productId: ProductId,
    runId: PriorityProposalRunId
  ): Promise<PriorityProposalRun | undefined>;
  listProposalRuns(productId: ProductId): Promise<readonly PriorityProposalRun[]>;
  findLatestSucceededProposalRunByInputDigest(
    productId: ProductId,
    inputDigest: string
  ): Promise<PriorityProposalRun | undefined>;

  // Feature Priorities & Revisions
  saveFeaturePriority(
    record: FeaturePriorityRecord,
    initialRevision: FeaturePriorityRevision
  ): Promise<void>;
  updateFeaturePriorityWithRevision(params: {
    readonly record: FeaturePriorityRecord;
    readonly newRevision?: FeaturePriorityRevision;
    readonly expectedVersion?: number;
  }): Promise<void>;
  updateFeaturePrioritiesWithRevisions(
    items: readonly {
      readonly record: FeaturePriorityRecord;
      readonly newRevision?: FeaturePriorityRevision;
      readonly expectedVersion?: number;
    }[]
  ): Promise<void>;
  getFeaturePriorityByFeatureId(
    productId: ProductId,
    featureId: FeatureId
  ): Promise<FeaturePriorityWithRevisions | undefined>;
  getFeaturePriorityById(
    productId: ProductId,
    priorityId: FeaturePriorityId
  ): Promise<FeaturePriorityWithRevisions | undefined>;
  listFeaturePriorities(productId: ProductId): Promise<readonly FeaturePriorityWithRevisions[]>;
  listFeaturePriorityRevisions(
    productId: ProductId,
    priorityId: FeaturePriorityId
  ): Promise<readonly FeaturePriorityRevision[]>;
  getFeaturePriorityRevision(
    productId: ProductId,
    revisionId: FeaturePriorityRevisionId
  ): Promise<FeaturePriorityRevision | undefined>;

  // Dependency Edges & Revisions
  saveDependencyEdge(
    edge: FeatureDependencyEdge,
    initialRevision: FeatureDependencyEdgeRevision
  ): Promise<void>;
  updateDependencyEdgeWithRevision(params: {
    readonly edge: FeatureDependencyEdge;
    readonly newRevision: FeatureDependencyEdgeRevision;
    readonly expectedVersion?: number;
  }): Promise<void>;
  getDependencyEdge(
    productId: ProductId,
    edgeId: FeatureDependencyEdgeId
  ): Promise<FeatureDependencyEdge | undefined>;
  listDependencyEdges(
    productId: ProductId,
    options?: { readonly statuses?: readonly FeatureDependencyEdgeStatus[] }
  ): Promise<readonly FeatureDependencyEdge[]>;
  listDependencyEdgeRevisions(
    productId: ProductId,
    edgeId: FeatureDependencyEdgeId
  ): Promise<readonly FeatureDependencyEdgeRevision[]>;

  // Conflicts
  savePriorityConflict(conflict: PriorityConflictRecord): Promise<void>;
  updatePriorityConflict(conflict: PriorityConflictRecord, expectedVersion?: number): Promise<void>;
  getPriorityConflict(
    productId: ProductId,
    conflictId: PriorityConflictId
  ): Promise<PriorityConflictRecord | undefined>;
  listPriorityConflicts(
    productId: ProductId,
    options?: { readonly status?: PriorityConflictStatus }
  ): Promise<readonly PriorityConflictRecord[]>;
}
