import crypto from 'node:crypto';
import {
  ArchivedScopeMutationError,
  applyFounderAlignmentReview,
  applyPendingAlignmentRevision,
  buildFeatureAlignmentRevisionDigestInput,
  createActorId,
  createBackgroundJob,
  createBackgroundJobId,
  createFeatureAlignmentId,
  createFeatureAlignmentRevision,
  createFeatureAlignmentRevisionId,
  createFeatureId,
  createIdempotencyKey,
  createJobInputManifest,
  createProductId,
  createProductScope,
  createRegisteredRepositoryId,
  createRepositorySnapshotId,
  dismissPendingAlignmentRevision,
  evaluateFeatureAlignmentStaleness,
  isReservedLegacyProductId,
  LegacyScopeAssignmentError,
  NO_REPOSITORY_KEY,
  now,
  resolveAlignmentRepositoryKey,
  resolveFeatureTrackerOverlapLink,
  type AlignmentSnapshotAvailability,
  type AuthenticatedActor,
  type BackgroundJob,
  type CapabilityAlignmentRun,
  type FeatureAlignmentRecord,
  type FeatureAlignmentRevision,
  type FeatureAlignmentStaleness,
  type FeatureId,
  type FeatureTrackerOverlapLink,
  type ProductId,
  type RegisteredRepositoryId,
  type RepositoryContextSnapshot,
  type RepositorySnapshotId,
  createCapabilityAlignmentRunId,
  createTrackerOverlapLinkId
} from '@solutions-studio/domain';
import type {
  GetFeatureAlignmentQueryDto,
  ListFeatureAlignmentRevisionsQueryDto,
  ListFeatureAlignmentsQueryDto,
  ListTrackerOverlapsQueryDto,
  ResolveTrackerOverlapRequestDto,
  ReviewFeatureAlignmentRequestDto,
  StartCapabilityAlignmentRequestDto
} from '@solutions-studio/contracts';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IBackgroundJobRepository } from '../../ports/persistence/IBackgroundJobRepository.js';
import type { ICapabilityAlignmentRepository } from '../../ports/persistence/ICapabilityAlignmentRepository.js';
import type { IFeatureInventoryRepository } from '../../ports/persistence/IFeatureInventoryRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import { UnknownProductError } from '../product/ProductErrors.js';
import {
  UnknownRepositoryError,
  UnknownRepositorySnapshotError
} from '../product/RepositoryErrors.js';
import {
  AmbiguousAlignmentRepositorySelectionError,
  AmbiguousFeatureAlignmentSelectorError,
  CapabilityAlignmentRunNotFoundError,
  FeatureAlignmentNotFoundError,
  InvalidCapabilityAlignmentRequestError,
  TrackerOverlapNotFoundError
} from './CapabilityAlignmentErrors.js';
import { FeatureNotFoundError } from './FeatureInventoryErrors.js';

function assertNonLegacyProduct(productId: string): ProductId {
  if (isReservedLegacyProductId(productId)) {
    throw new LegacyScopeAssignmentError(
      'Capability alignment is not allowed on legacy unscoped product scope'
    );
  }
  return createProductId(productId);
}

async function resolveSingleFeatureAlignment(
  alignmentRepo: ICapabilityAlignmentRepository,
  productId: ProductId,
  featureId: FeatureId,
  selector: { readonly repositoryId?: string; readonly alignmentId?: string }
): Promise<FeatureAlignmentRecord> {
  if (selector.alignmentId) {
    const record = await alignmentRepo.getAlignment(
      productId,
      createFeatureAlignmentId(selector.alignmentId)
    );
    if (!record || record.featureId !== featureId) {
      throw new FeatureAlignmentNotFoundError(productId, selector.alignmentId);
    }
    return record;
  }

  if (selector.repositoryId !== undefined) {
    const repositoryKey =
      selector.repositoryId === NO_REPOSITORY_KEY
        ? NO_REPOSITORY_KEY
        : resolveAlignmentRepositoryKey(selector.repositoryId);
    const record = await alignmentRepo.getAlignmentByFeatureAndRepo(
      productId,
      featureId,
      repositoryKey
    );
    if (!record) {
      throw new FeatureAlignmentNotFoundError(productId, `${featureId}@${repositoryKey}`);
    }
    return record;
  }

  const records = await alignmentRepo.listAlignmentsForFeature(productId, featureId);
  if (records.length === 0) {
    throw new FeatureAlignmentNotFoundError(productId, featureId);
  }
  if (records.length > 1) {
    throw new AmbiguousFeatureAlignmentSelectorError(productId, featureId, records.length);
  }
  return records[0];
}

export async function computeLiveAlignmentStaleness(
  requirementsRepo: IRequirementsRepository,
  featureRepo: IFeatureInventoryRepository,
  productId: ProductId,
  record: FeatureAlignmentRecord,
  revision: FeatureAlignmentRevision
): Promise<FeatureAlignmentStaleness> {
  const feature = await featureRepo.getFeature(productId, record.featureId);
  const currentFeatureRevision = feature
    ? await featureRepo.getFeatureRevision(productId, feature.activeRevisionId)
    : undefined;

  let repositoryExists = false;
  let repositoryArchived = false;
  let repositoryRefreshStatus = undefined;
  let latestSnapshot: RepositoryContextSnapshot | undefined;

  if (revision.repositoryId) {
    const repo = await requirementsRepo.getRegisteredRepository(revision.repositoryId, productId);
    if (repo) {
      repositoryExists = true;
      repositoryArchived = repo.status === 'ARCHIVED';
      repositoryRefreshStatus = repo.refreshStatus;
      latestSnapshot = await requirementsRepo.getLatestRepositoryContextSnapshot(
        productId,
        repo.id
      );
    }
  }

  let pinnedSnapshot: RepositoryContextSnapshot | undefined;
  let snapshotMissing = false;
  if (revision.repositorySnapshotId) {
    pinnedSnapshot = await requirementsRepo.getRepositoryContextSnapshot(
      revision.repositorySnapshotId,
      productId
    );
    if (!pinnedSnapshot) {
      snapshotMissing = true;
    }
  }

  return evaluateFeatureAlignmentStaleness(revision, {
    currentFeatureRevisionId: currentFeatureRevision?.id ?? revision.alignedFeatureRevisionId,
    currentFeatureContentDigest:
      currentFeatureRevision?.contentDigest ?? revision.alignedFeatureContentDigest,
    ...(pinnedSnapshot ? { pinnedSnapshot } : {}),
    snapshotMissing,
    repositoryExists,
    repositoryArchived,
    ...(repositoryRefreshStatus ? { repositoryRefreshStatus } : {}),
    ...(latestSnapshot
      ? {
          latestSnapshotId: latestSnapshot.id,
          snapshotObservation: {
            observedCommitSha: latestSnapshot.commitSha,
            ...(latestSnapshot.manifest.mutableMetadata.issues.snapshotHash
              ? {
                  observedIssuesSnapshotHash:
                    latestSnapshot.manifest.mutableMetadata.issues.snapshotHash
                }
              : {}),
            ...(latestSnapshot.manifest.mutableMetadata.pullRequests.snapshotHash
              ? {
                  observedPullRequestsSnapshotHash:
                    latestSnapshot.manifest.mutableMetadata.pullRequests.snapshotHash
                }
              : {})
          }
        }
      : {})
  });
}

export class StartCapabilityAlignmentUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly featureRepo: IFeatureInventoryRepository,
    private readonly jobRepo: IBackgroundJobRepository,
    private readonly authorizationPolicy: IAuthorizationPolicy,
    private readonly nudgeWorker?: () => void
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly request: StartCapabilityAlignmentRequestDto;
    readonly actor: AuthenticatedActor;
  }): Promise<{ readonly job: BackgroundJob; readonly idempotentReplay: boolean }> {
    const productId = assertNonLegacyProduct(input.productId);
    this.authorizationPolicy.authorize(input.actor, 'product:manage');

    const product = await this.requirementsRepo.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    if (product.lifecycleState === 'ARCHIVED') {
      throw new ArchivedScopeMutationError('product', productId, 'run capability alignment');
    }

    let resolvedRepositoryId: RegisteredRepositoryId | undefined;
    let resolvedSnapshotId: RepositorySnapshotId | undefined;
    let snapshotAvailability: AlignmentSnapshotAvailability;

    if (input.request.repositorySnapshotId) {
      const requestedSnapshotId = createRepositorySnapshotId(input.request.repositorySnapshotId);
      const snapshot = await this.requirementsRepo.getRepositoryContextSnapshot(
        requestedSnapshotId,
        productId
      );
      if (!snapshot) {
        throw new UnknownRepositorySnapshotError(requestedSnapshotId, input.request.repositoryId);
      }
      if (input.request.repositoryId && snapshot.repositoryId !== input.request.repositoryId) {
        throw new InvalidCapabilityAlignmentRequestError(
          `Snapshot '${requestedSnapshotId}' does not belong to repository '${input.request.repositoryId}'`
        );
      }
      resolvedRepositoryId = snapshot.repositoryId;
      resolvedSnapshotId = snapshot.id;
      snapshotAvailability = snapshot.manifest.completeness;
    } else if (input.request.repositoryId) {
      const requestedRepoId = createRegisteredRepositoryId(input.request.repositoryId);
      const repo = await this.requirementsRepo.getRegisteredRepository(requestedRepoId, productId);
      if (!repo) {
        throw new UnknownRepositoryError(requestedRepoId, productId);
      }
      resolvedRepositoryId = repo.id;
      if (repo.refreshStatus === 'FAILED') {
        snapshotAvailability = 'inaccessible';
      } else {
        const latestSnapshot = await this.requirementsRepo.getLatestRepositoryContextSnapshot(
          productId,
          repo.id
        );
        if (!latestSnapshot) {
          snapshotAvailability = 'no-snapshot';
        } else {
          resolvedSnapshotId = latestSnapshot.id;
          snapshotAvailability = latestSnapshot.manifest.completeness;
        }
      }
    } else {
      const activeRepos = await this.requirementsRepo.listRegisteredRepositories(productId, {
        includeArchived: false
      });
      if (activeRepos.length === 0) {
        snapshotAvailability = 'no-repository';
      } else if (activeRepos.length === 1) {
        const repo = activeRepos[0];
        resolvedRepositoryId = repo.id;
        if (repo.refreshStatus === 'FAILED') {
          snapshotAvailability = 'inaccessible';
        } else {
          const latestSnapshot = await this.requirementsRepo.getLatestRepositoryContextSnapshot(
            productId,
            repo.id
          );
          if (!latestSnapshot) {
            snapshotAvailability = 'no-snapshot';
          } else {
            resolvedSnapshotId = latestSnapshot.id;
            snapshotAvailability = latestSnapshot.manifest.completeness;
          }
        }
      } else {
        throw new AmbiguousAlignmentRepositorySelectionError(productId, activeRepos.length);
      }
    }

    const requestedFeatureIds = input.request.featureIds?.map((id) => createFeatureId(id));
    const allFeatures = await this.featureRepo.listFeatures(productId, { includeArchived: false });
    const eligibleFeatures = allFeatures.filter((item) => {
      if (requestedFeatureIds && requestedFeatureIds.length > 0) {
        return requestedFeatureIds.includes(item.id);
      }
      return item.lifecycleState !== 'rejected';
    });

    const featureDigestEntries = await Promise.all(
      eligibleFeatures.map(async (item) => {
        const rev = await this.featureRepo.getFeatureRevision(productId, item.activeRevisionId);
        return `${item.id}:${item.activeRevisionId}:${rev?.contentDigest ?? ''}`;
      })
    );
    featureDigestEntries.sort();

    const digestPayload = JSON.stringify({
      operation: 'capability-backlog-alignment',
      productId,
      resolvedRepositoryId: resolvedRepositoryId ?? null,
      resolvedSnapshotId: resolvedSnapshotId ?? null,
      snapshotAvailability,
      features: featureDigestEntries,
      forceRealign: input.request.forceRealign ?? false
    });
    const inputDigest = crypto.createHash('sha256').update(digestPayload, 'utf8').digest('hex');

    const scope = createProductScope(productId);
    const job = createBackgroundJob({
      id: createBackgroundJobId(`JOB-${crypto.randomUUID()}`),
      kind: 'roadmap-planning',
      scope,
      ...(input.request.idempotencyKey
        ? { idempotencyKey: createIdempotencyKey(input.request.idempotencyKey) }
        : {}),
      inputManifest: createJobInputManifest({
        operationType: 'roadmap-planning',
        scope,
        inputDigest,
        parametersSummary: `Capability and backlog alignment for product ${productId}`,
        ...(input.request.modelRuntime ? { modelRuntime: input.request.modelRuntime } : {}),
        roadmapConfig: {
          operation: 'capability-backlog-alignment',
          ...(resolvedRepositoryId ? { repositoryId: resolvedRepositoryId } : {}),
          ...(resolvedSnapshotId ? { repositorySnapshotId: resolvedSnapshotId } : {}),
          ...(requestedFeatureIds ? { featureIds: requestedFeatureIds } : {}),
          ...(input.request.forceRealign !== undefined
            ? { forceRealign: input.request.forceRealign }
            : {})
        }
      }),
      createdBy: createActorId(input.actor.id),
      createdAt: now(),
      totalStages: 4
    });

    const enqueued = await this.jobRepo.createJobWithIdempotency(job);
    if (!enqueued.idempotentReplay && this.nudgeWorker) {
      this.nudgeWorker();
    }
    return enqueued;
  }
}

export class ListCapabilityAlignmentRunsUseCase {
  constructor(
    private readonly alignmentRepo: ICapabilityAlignmentRepository,
    private readonly authorizationPolicy: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly actor: AuthenticatedActor;
    readonly limit?: number;
  }): Promise<readonly CapabilityAlignmentRun[]> {
    const productId = assertNonLegacyProduct(input.productId);
    this.authorizationPolicy.authorize(input.actor, 'product:manage');
    return this.alignmentRepo.listAlignmentRuns(productId, { limit: input.limit });
  }
}

export class GetCapabilityAlignmentRunUseCase {
  constructor(
    private readonly alignmentRepo: ICapabilityAlignmentRepository,
    private readonly authorizationPolicy: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly runId: string;
    readonly actor: AuthenticatedActor;
  }): Promise<CapabilityAlignmentRun> {
    const productId = assertNonLegacyProduct(input.productId);
    this.authorizationPolicy.authorize(input.actor, 'product:manage');
    const run = await this.alignmentRepo.getAlignmentRun(
      productId,
      createCapabilityAlignmentRunId(input.runId)
    );
    if (!run) {
      throw new CapabilityAlignmentRunNotFoundError(productId, input.runId);
    }
    return run;
  }
}

export interface FeatureAlignmentHydratedResult {
  readonly alignment: FeatureAlignmentRecord;
  readonly activeRevision: FeatureAlignmentRevision;
  readonly pendingRevision?: FeatureAlignmentRevision;
  readonly staleness: FeatureAlignmentStaleness;
}

export class ListFeatureAlignmentsUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly featureRepo: IFeatureInventoryRepository,
    private readonly alignmentRepo: ICapabilityAlignmentRepository,
    private readonly authorizationPolicy: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly query: ListFeatureAlignmentsQueryDto;
    readonly actor: AuthenticatedActor;
  }): Promise<readonly FeatureAlignmentHydratedResult[]> {
    const productId = assertNonLegacyProduct(input.productId);
    this.authorizationPolicy.authorize(input.actor, 'product:manage');

    const records = await this.alignmentRepo.listAlignments(productId, {
      ...(input.query.repositoryId
        ? { repositoryId: createRegisteredRepositoryId(input.query.repositoryId) }
        : {}),
      ...(input.query.featureId ? { featureId: createFeatureId(input.query.featureId) } : {})
    });

    const results: FeatureAlignmentHydratedResult[] = [];
    for (const record of records) {
      const activeRevision = await this.alignmentRepo.getAlignmentRevision(
        productId,
        record.activeRevisionId
      );
      if (!activeRevision) {
        continue;
      }
      if (
        input.query.classification &&
        activeRevision.classification !== input.query.classification
      ) {
        continue;
      }
      const pendingRevision = record.pendingRevisionId
        ? await this.alignmentRepo.getAlignmentRevision(productId, record.pendingRevisionId)
        : undefined;
      const staleness = await computeLiveAlignmentStaleness(
        this.requirementsRepo,
        this.featureRepo,
        productId,
        record,
        activeRevision
      );
      results.push({
        alignment: record,
        activeRevision,
        ...(pendingRevision ? { pendingRevision } : {}),
        staleness
      });
    }
    return results;
  }
}

export class GetFeatureAlignmentUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly featureRepo: IFeatureInventoryRepository,
    private readonly alignmentRepo: ICapabilityAlignmentRepository,
    private readonly authorizationPolicy: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly featureId: string;
    readonly query: GetFeatureAlignmentQueryDto;
    readonly actor: AuthenticatedActor;
  }): Promise<FeatureAlignmentHydratedResult> {
    const productId = assertNonLegacyProduct(input.productId);
    this.authorizationPolicy.authorize(input.actor, 'product:manage');
    const featureId = createFeatureId(input.featureId);

    const feature = await this.featureRepo.getFeature(productId, featureId);
    if (!feature) {
      throw new FeatureNotFoundError(productId, featureId);
    }

    const record = await resolveSingleFeatureAlignment(
      this.alignmentRepo,
      productId,
      featureId,
      input.query
    );
    const activeRevision = await this.alignmentRepo.getAlignmentRevision(
      productId,
      record.activeRevisionId
    );
    if (!activeRevision) {
      throw new FeatureAlignmentNotFoundError(productId, record.activeRevisionId);
    }
    const pendingRevision = record.pendingRevisionId
      ? await this.alignmentRepo.getAlignmentRevision(productId, record.pendingRevisionId)
      : undefined;
    const staleness = await computeLiveAlignmentStaleness(
      this.requirementsRepo,
      this.featureRepo,
      productId,
      record,
      activeRevision
    );
    return {
      alignment: record,
      activeRevision,
      ...(pendingRevision ? { pendingRevision } : {}),
      staleness
    };
  }
}

export class ListFeatureAlignmentRevisionsUseCase {
  constructor(
    private readonly featureRepo: IFeatureInventoryRepository,
    private readonly alignmentRepo: ICapabilityAlignmentRepository,
    private readonly authorizationPolicy: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly featureId: string;
    readonly query: ListFeatureAlignmentRevisionsQueryDto;
    readonly actor: AuthenticatedActor;
  }): Promise<readonly FeatureAlignmentRevision[]> {
    const productId = assertNonLegacyProduct(input.productId);
    this.authorizationPolicy.authorize(input.actor, 'product:manage');
    const featureId = createFeatureId(input.featureId);

    const feature = await this.featureRepo.getFeature(productId, featureId);
    if (!feature) {
      throw new FeatureNotFoundError(productId, featureId);
    }

    const record = await resolveSingleFeatureAlignment(
      this.alignmentRepo,
      productId,
      featureId,
      input.query
    );
    return this.alignmentRepo.listAlignmentRevisions(productId, record.id);
  }
}

export class ReviewFeatureAlignmentUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly featureRepo: IFeatureInventoryRepository,
    private readonly alignmentRepo: ICapabilityAlignmentRepository,
    private readonly authorizationPolicy: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly featureId: string;
    readonly request: ReviewFeatureAlignmentRequestDto;
    readonly actor: AuthenticatedActor;
  }): Promise<FeatureAlignmentHydratedResult> {
    const productId = assertNonLegacyProduct(input.productId);
    this.authorizationPolicy.authorize(input.actor, 'product:manage');
    const featureId = createFeatureId(input.featureId);

    const product = await this.requirementsRepo.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    if (product.lifecycleState === 'ARCHIVED') {
      throw new ArchivedScopeMutationError('product', productId, 'review feature alignment');
    }

    const feature = await this.featureRepo.getFeature(productId, featureId);
    if (!feature) {
      throw new FeatureNotFoundError(productId, featureId);
    }

    const record = await resolveSingleFeatureAlignment(this.alignmentRepo, productId, featureId, {
      repositoryId: input.request.repositoryId,
      alignmentId: input.request.alignmentId
    });
    const expectedVersion = input.request.expectedVersion ?? record.version;
    const timestamp = now();
    const actorId = createActorId(input.actor.id);

    let updatedRecord: FeatureAlignmentRecord;
    let activeRevision: FeatureAlignmentRevision | undefined;

    if (input.request.action === 'override') {
      const currentActive = await this.alignmentRepo.getAlignmentRevision(
        productId,
        record.activeRevisionId
      );
      if (!currentActive) {
        throw new FeatureAlignmentNotFoundError(productId, record.activeRevisionId);
      }
      const nextRevNumber = record.latestRevisionNumber + 1;
      const gaps = input.request.gaps ?? [];
      const uncertaintyReasons = input.request.uncertaintyReasons ?? [];
      const confidence = input.request.confidence ?? currentActive.confidence;
      const digestInput = buildFeatureAlignmentRevisionDigestInput({
        classification: input.request.classification,
        confidence,
        rationale: input.request.rationale,
        gaps,
        ...(input.request.suggestedDelta ? { suggestedDelta: input.request.suggestedDelta } : {}),
        uncertaintyReasons,
        citations: currentActive.citations,
        disagreements: currentActive.disagreements,
        alignedFeatureRevisionId: currentActive.alignedFeatureRevisionId,
        alignedFeatureContentDigest: currentActive.alignedFeatureContentDigest,
        ...(currentActive.repositoryId ? { repositoryId: currentActive.repositoryId } : {}),
        ...(currentActive.repositorySnapshotId
          ? { repositorySnapshotId: currentActive.repositorySnapshotId }
          : {}),
        ...(currentActive.pinnedCommitSha
          ? { pinnedCommitSha: currentActive.pinnedCommitSha }
          : {}),
        ...(currentActive.pinnedIssuesSnapshotHash
          ? { pinnedIssuesSnapshotHash: currentActive.pinnedIssuesSnapshotHash }
          : {}),
        ...(currentActive.pinnedPullRequestsSnapshotHash
          ? { pinnedPullRequestsSnapshotHash: currentActive.pinnedPullRequestsSnapshotHash }
          : {}),
        snapshotAvailability: currentActive.snapshotAvailability
      });
      const contentDigest = crypto.createHash('sha256').update(digestInput, 'utf8').digest('hex');

      const overrideRevision = createFeatureAlignmentRevision({
        id: createFeatureAlignmentRevisionId(`ALNREV-${crypto.randomUUID()}`),
        alignmentId: record.id,
        featureId: record.featureId,
        productId,
        revisionNumber: nextRevNumber,
        supersedesRevisionId: currentActive.id,
        revisionOrigin: 'founder-overridden',
        authority: 'founder-approved',
        classification: input.request.classification,
        confidence,
        rationale: input.request.rationale,
        gaps,
        ...(input.request.suggestedDelta ? { suggestedDelta: input.request.suggestedDelta } : {}),
        uncertaintyReasons,
        citations: currentActive.citations,
        disagreements: currentActive.disagreements,
        alignedFeatureRevisionId: currentActive.alignedFeatureRevisionId,
        alignedFeatureContentDigest: currentActive.alignedFeatureContentDigest,
        ...(currentActive.repositoryId ? { repositoryId: currentActive.repositoryId } : {}),
        ...(currentActive.repositorySnapshotId
          ? { repositorySnapshotId: currentActive.repositorySnapshotId }
          : {}),
        ...(currentActive.pinnedCommitSha
          ? { pinnedCommitSha: currentActive.pinnedCommitSha }
          : {}),
        ...(currentActive.pinnedIssuesSnapshotHash
          ? { pinnedIssuesSnapshotHash: currentActive.pinnedIssuesSnapshotHash }
          : {}),
        ...(currentActive.pinnedPullRequestsSnapshotHash
          ? { pinnedPullRequestsSnapshotHash: currentActive.pinnedPullRequestsSnapshotHash }
          : {}),
        snapshotAvailability: currentActive.snapshotAvailability,
        contentDigest,
        createdBy: actorId,
        createdByActorType: input.actor.actorType,
        createdAt: timestamp,
        ...(input.request.changeSummary ? { changeSummary: input.request.changeSummary } : {})
      });

      const nextRecord = applyFounderAlignmentReview(record, {
        action: 'override',
        overrideRevision,
        actorId,
        ...(input.actor.name ? { actorName: input.actor.name } : {}),
        actorType: input.actor.actorType,
        now: timestamp
      });
      const persisted = await this.alignmentRepo.appendAlignmentRevisionAndUpdateRecord(
        nextRecord,
        overrideRevision,
        expectedVersion
      );
      updatedRecord = persisted.record;
      activeRevision = persisted.revision;
    } else if (input.request.action === 'approve') {
      const nextRecord = applyFounderAlignmentReview(record, {
        action: 'approve',
        actorId,
        ...(input.actor.name ? { actorName: input.actor.name } : {}),
        actorType: input.actor.actorType,
        now: timestamp
      });
      updatedRecord = await this.alignmentRepo.updateAlignmentRecord(nextRecord, expectedVersion);
      activeRevision = await this.alignmentRepo.getAlignmentRevision(
        productId,
        updatedRecord.activeRevisionId
      );
    } else if (input.request.action === 'apply-pending-revision') {
      if (!record.pendingRevisionId) {
        throw new InvalidCapabilityAlignmentRequestError(
          `Alignment '${record.id}' has no pending revision to apply`
        );
      }
      const pendingRev = await this.alignmentRepo.getAlignmentRevision(
        productId,
        record.pendingRevisionId
      );
      if (!pendingRev) {
        throw new FeatureAlignmentNotFoundError(productId, record.pendingRevisionId);
      }
      const nextRecord = applyPendingAlignmentRevision(record, pendingRev, {
        actorId,
        ...(input.actor.name ? { actorName: input.actor.name } : {}),
        actorType: input.actor.actorType,
        now: timestamp
      });
      updatedRecord = await this.alignmentRepo.updateAlignmentRecord(nextRecord, expectedVersion);
      activeRevision = pendingRev;
    } else {
      const nextRecord = dismissPendingAlignmentRevision(record, {
        actorId,
        actorType: input.actor.actorType,
        now: timestamp
      });
      updatedRecord = await this.alignmentRepo.updateAlignmentRecord(nextRecord, expectedVersion);
      activeRevision = await this.alignmentRepo.getAlignmentRevision(
        productId,
        updatedRecord.activeRevisionId
      );
    }

    if (!activeRevision) {
      throw new FeatureAlignmentNotFoundError(productId, updatedRecord.activeRevisionId);
    }
    const pendingRevision = updatedRecord.pendingRevisionId
      ? await this.alignmentRepo.getAlignmentRevision(productId, updatedRecord.pendingRevisionId)
      : undefined;
    const staleness = await computeLiveAlignmentStaleness(
      this.requirementsRepo,
      this.featureRepo,
      productId,
      updatedRecord,
      activeRevision
    );
    return {
      alignment: updatedRecord,
      activeRevision,
      ...(pendingRevision ? { pendingRevision } : {}),
      staleness
    };
  }
}

export class ListTrackerOverlapsUseCase {
  constructor(
    private readonly alignmentRepo: ICapabilityAlignmentRepository,
    private readonly authorizationPolicy: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly query: ListTrackerOverlapsQueryDto;
    readonly actor: AuthenticatedActor;
  }): Promise<readonly FeatureTrackerOverlapLink[]> {
    const productId = assertNonLegacyProduct(input.productId);
    this.authorizationPolicy.authorize(input.actor, 'product:manage');
    return this.alignmentRepo.listTrackerOverlapLinks(productId, {
      ...(input.query.featureId ? { featureId: createFeatureId(input.query.featureId) } : {}),
      ...(input.query.repositoryId
        ? { repositoryId: createRegisteredRepositoryId(input.query.repositoryId) }
        : {}),
      ...(input.query.alignmentId
        ? { alignmentId: createFeatureAlignmentId(input.query.alignmentId) }
        : {}),
      ...(input.query.status ? { status: input.query.status } : {}),
      ...(input.query.ambiguous !== undefined ? { ambiguous: input.query.ambiguous } : {})
    });
  }
}

export class ResolveTrackerOverlapUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly alignmentRepo: ICapabilityAlignmentRepository,
    private readonly authorizationPolicy: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly overlapId: string;
    readonly request: ResolveTrackerOverlapRequestDto;
    readonly actor: AuthenticatedActor;
  }): Promise<FeatureTrackerOverlapLink> {
    const productId = assertNonLegacyProduct(input.productId);
    this.authorizationPolicy.authorize(input.actor, 'product:manage');

    const product = await this.requirementsRepo.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    if (product.lifecycleState === 'ARCHIVED') {
      throw new ArchivedScopeMutationError('product', productId, 'resolve tracker overlap');
    }

    const existing = await this.alignmentRepo.getTrackerOverlapLink(
      productId,
      createTrackerOverlapLinkId(input.overlapId)
    );
    if (!existing) {
      throw new TrackerOverlapNotFoundError(productId, input.overlapId);
    }

    const resolved = resolveFeatureTrackerOverlapLink(existing, {
      resolution: input.request.resolution,
      actorId: createActorId(input.actor.id),
      actorType: input.actor.actorType,
      rationale: input.request.rationale,
      now: now()
    });
    const expectedVersion = input.request.expectedVersion ?? existing.version;
    return this.alignmentRepo.updateTrackerOverlapLink(resolved, expectedVersion);
  }
}
