import type {
  FeatureExtractionRun,
  FeatureExtractionRunId,
  FeatureId,
  FeatureInventoryItem,
  FeatureLifecycleState,
  FeatureOverlapCandidate,
  FeatureOverlapId,
  FeatureOverlapKind,
  FeatureOverlapStatus,
  FeatureRevision,
  FeatureRevisionId,
  ProductId
} from '@solutions-studio/domain';

export class FeatureInventoryConcurrencyError extends Error {
  constructor(
    public readonly featureId: string,
    public readonly expectedVersion: number
  ) {
    super(
      `Optimistic concurrency conflict on feature '${featureId}': expected version ${expectedVersion}`
    );
    this.name = 'FeatureInventoryConcurrencyError';
  }
}

export interface FeatureInventoryListFilter {
  readonly lifecycleState?: FeatureLifecycleState;
  readonly includeArchived?: boolean;
  readonly limit?: number;
  readonly offset?: number;
}

export interface FeatureOverlapListFilter {
  readonly status?: FeatureOverlapStatus;
  readonly relationshipKind?: FeatureOverlapKind;
  readonly featureId?: FeatureId;
}

export interface IFeatureInventoryRepository {
  createExtractionRun(run: FeatureExtractionRun): Promise<FeatureExtractionRun>;
  updateExtractionRun(run: FeatureExtractionRun): Promise<FeatureExtractionRun>;
  getExtractionRun(
    productId: ProductId,
    runId: FeatureExtractionRunId
  ): Promise<FeatureExtractionRun | undefined>;
  findSucceededExtractionRunByInputDigest(
    productId: ProductId,
    inputDigest: string
  ): Promise<FeatureExtractionRun | undefined>;
  listExtractionRuns(
    productId: ProductId,
    filter?: { readonly limit?: number }
  ): Promise<readonly FeatureExtractionRun[]>;

  createFeatureWithRevision(
    item: FeatureInventoryItem,
    initialRevision: FeatureRevision
  ): Promise<{ readonly item: FeatureInventoryItem; readonly revision: FeatureRevision }>;

  appendFeatureRevisionAndUpdateItem(
    item: FeatureInventoryItem,
    newRevision: FeatureRevision,
    expectedVersion: number
  ): Promise<{ readonly item: FeatureInventoryItem; readonly revision: FeatureRevision }>;

  updateFeatureItem(
    item: FeatureInventoryItem,
    expectedVersion: number
  ): Promise<FeatureInventoryItem>;

  getFeature(productId: ProductId, featureId: FeatureId): Promise<FeatureInventoryItem | undefined>;

  getFeatureByStableKey(
    productId: ProductId,
    stableKey: string
  ): Promise<FeatureInventoryItem | undefined>;

  listFeatures(
    productId: ProductId,
    filter?: FeatureInventoryListFilter
  ): Promise<readonly FeatureInventoryItem[]>;

  getFeatureRevision(
    productId: ProductId,
    revisionId: FeatureRevisionId
  ): Promise<FeatureRevision | undefined>;

  listFeatureRevisions(
    productId: ProductId,
    featureId: FeatureId
  ): Promise<readonly FeatureRevision[]>;

  upsertOverlapCandidate(overlap: FeatureOverlapCandidate): Promise<FeatureOverlapCandidate>;
  updateOverlapCandidate(overlap: FeatureOverlapCandidate): Promise<FeatureOverlapCandidate>;
  getOverlapCandidate(
    productId: ProductId,
    overlapId: FeatureOverlapId
  ): Promise<FeatureOverlapCandidate | undefined>;
  listOverlapCandidates(
    productId: ProductId,
    filter?: FeatureOverlapListFilter
  ): Promise<readonly FeatureOverlapCandidate[]>;
}
