import type {
  CapabilityAlignmentRun,
  CapabilityAlignmentRunId,
  FeatureAlignmentId,
  FeatureAlignmentRecord,
  FeatureAlignmentRevision,
  FeatureAlignmentRevisionId,
  FeatureId,
  FeatureTrackerOverlapLink,
  ProductId,
  RegisteredRepositoryId,
  TrackerOverlapLinkId,
  TrackerOverlapStatus
} from '@solutions-studio/domain';

export class CapabilityAlignmentConcurrencyError extends Error {
  constructor(
    public readonly entityId: string,
    public readonly expectedVersion: number
  ) {
    super(
      `Optimistic concurrency conflict on capability alignment entity '${entityId}': expected version ${expectedVersion}`
    );
    this.name = 'CapabilityAlignmentConcurrencyError';
  }
}

export interface FeatureAlignmentListFilter {
  readonly repositoryId?: RegisteredRepositoryId;
  readonly featureId?: FeatureId;
  readonly limit?: number;
  readonly offset?: number;
}

export interface TrackerOverlapListFilter {
  readonly featureId?: FeatureId;
  readonly repositoryId?: RegisteredRepositoryId;
  readonly alignmentId?: FeatureAlignmentId;
  readonly status?: TrackerOverlapStatus;
  readonly ambiguous?: boolean;
}

export interface ICapabilityAlignmentRepository {
  createAlignmentRun(run: CapabilityAlignmentRun): Promise<CapabilityAlignmentRun>;
  updateAlignmentRun(run: CapabilityAlignmentRun): Promise<CapabilityAlignmentRun>;
  getAlignmentRun(
    productId: ProductId,
    runId: CapabilityAlignmentRunId
  ): Promise<CapabilityAlignmentRun | undefined>;
  findSucceededAlignmentRunByInputDigest(
    productId: ProductId,
    inputDigest: string
  ): Promise<CapabilityAlignmentRun | undefined>;
  listAlignmentRuns(
    productId: ProductId,
    filter?: { readonly limit?: number }
  ): Promise<readonly CapabilityAlignmentRun[]>;

  createAlignmentWithRevision(
    record: FeatureAlignmentRecord,
    initialRevision: FeatureAlignmentRevision
  ): Promise<{
    readonly record: FeatureAlignmentRecord;
    readonly revision: FeatureAlignmentRevision;
  }>;

  appendAlignmentRevisionAndUpdateRecord(
    record: FeatureAlignmentRecord,
    newRevision: FeatureAlignmentRevision,
    expectedVersion: number
  ): Promise<{
    readonly record: FeatureAlignmentRecord;
    readonly revision: FeatureAlignmentRevision;
  }>;

  updateAlignmentRecord(
    record: FeatureAlignmentRecord,
    expectedVersion: number
  ): Promise<FeatureAlignmentRecord>;

  getAlignment(
    productId: ProductId,
    alignmentId: FeatureAlignmentId
  ): Promise<FeatureAlignmentRecord | undefined>;

  getAlignmentByFeatureAndRepo(
    productId: ProductId,
    featureId: FeatureId,
    repositoryKey: string
  ): Promise<FeatureAlignmentRecord | undefined>;

  listAlignmentsForFeature(
    productId: ProductId,
    featureId: FeatureId
  ): Promise<readonly FeatureAlignmentRecord[]>;

  listAlignments(
    productId: ProductId,
    filter?: FeatureAlignmentListFilter
  ): Promise<readonly FeatureAlignmentRecord[]>;

  getAlignmentRevision(
    productId: ProductId,
    revisionId: FeatureAlignmentRevisionId
  ): Promise<FeatureAlignmentRevision | undefined>;

  listAlignmentRevisions(
    productId: ProductId,
    alignmentId: FeatureAlignmentId
  ): Promise<readonly FeatureAlignmentRevision[]>;

  upsertTrackerOverlapLink(link: FeatureTrackerOverlapLink): Promise<FeatureTrackerOverlapLink>;
  updateTrackerOverlapLink(
    link: FeatureTrackerOverlapLink,
    expectedVersion: number
  ): Promise<FeatureTrackerOverlapLink>;
  getTrackerOverlapLink(
    productId: ProductId,
    overlapId: TrackerOverlapLinkId
  ): Promise<FeatureTrackerOverlapLink | undefined>;
  listTrackerOverlapLinks(
    productId: ProductId,
    filter?: TrackerOverlapListFilter
  ): Promise<readonly FeatureTrackerOverlapLink[]>;
}
