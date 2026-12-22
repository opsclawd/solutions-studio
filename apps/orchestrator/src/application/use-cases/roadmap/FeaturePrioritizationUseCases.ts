import crypto from 'node:crypto';
import {
  applyFounderEdgeReview,
  applyFounderPriorityRevision,
  archiveProductBusinessGoal,
  assertNonLegacyProductScope,
  buildFeatureDependencyEdgeRevisionDigestInput,
  buildFeaturePriorityRevisionDigestInput,
  createActorId,
  createBackgroundJob,
  createBackgroundJobId,
  createBusinessGoalId,
  createClarificationProposalId,
  createFeatureDependencyEdge,
  createFeatureDependencyEdgeId,
  createFeatureDependencyEdgeRevision,
  createFeatureDependencyEdgeRevisionId,
  createFeatureId,
  createFeaturePriorityRevision,
  createFeaturePriorityRevisionId,
  createFounderDecisionId,
  createFounderDecisionRecord,
  createIdempotencyKey,
  createJobInputManifest,
  createPriorityConflictId,
  createPriorityProposalRunId,
  createProductBusinessGoal,
  createProductId,
  createProductScope,
  dismissPendingAiPriorityRevision,
  HumanActorRequiredForApprovalError,
  IncompatiblePriorityOverrideError,
  InvalidFeaturePriorityError,
  isReservedLegacyProductId,
  LegacyScopeAssignmentError,
  now,
  applyFounderDecisionToProposal,
  updateProductBusinessGoal,
  validateAndBuildFeatureDependencyGraph,
  validatePriorityOverrideAgainstGraph,
  type AuthenticatedActor,
  type BackgroundJob,
  type BusinessGoalLifecycleState,
  type ClarificationProposal,
  type FeatureDependencyEdge,
  type FeatureDependencyEdgeRevision,
  type FeatureId,
  type FeaturePriorityRevision,
  type FounderDecisionRecord,
  type PriorityConflictRecord,
  type PriorityConflictStatus,
  type PriorityProposalRun,
  type ProductBusinessGoal,
  type ProductId
} from '@solutions-studio/domain';
import type {
  ArchiveBusinessGoalRequest,
  CreateBusinessGoalRequest,
  CreateFeatureDependencyEdgeRequest,
  DeferFeaturePriorityRequest,
  OverrideFeaturePriorityOrderRequest,
  RecordProductFounderDecisionRequest,
  ResolvePriorityConflictRequest,
  ReviewFeatureDependencyEdgeRequest,
  ReviewFeaturePriorityRequest,
  StartFeaturePrioritizationRequest,
  UpdateBusinessGoalRequest
} from '@solutions-studio/contracts';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IBackgroundJobRepository } from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IFeatureInventoryRepository } from '../../ports/persistence/IFeatureInventoryRepository.js';
import type {
  FeaturePriorityWithRevisions,
  IFeaturePrioritizationRepository
} from '../../ports/persistence/IFeaturePrioritizationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import { UnknownProductError } from '../product/ProductErrors.js';
import {
  BusinessGoalNotFoundError,
  DependencyEdgeNotFoundError,
  FeaturePriorityNotFoundError,
  InvalidPrioritizationRequestError,
  PriorityConflictNotFoundError,
  PriorityProposalRunNotFoundError
} from './FeaturePrioritizationErrors.js';

function sha256(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

function assertNonLegacyProduct(productId: string): ProductId {
  if (isReservedLegacyProductId(productId)) {
    throw new LegacyScopeAssignmentError(
      'Feature prioritization is not allowed on legacy unscoped product scope'
    );
  }
  return createProductId(productId);
}

async function assertProductExists(
  requirementsRepo: IRequirementsRepository,
  productId: ProductId
): Promise<void> {
  const product = await requirementsRepo.getProduct(productId);
  if (!product) {
    throw new UnknownProductError(productId);
  }
}

// --- Business Goals ---

export class CreateBusinessGoalUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly prioritizationRepo: IFeaturePrioritizationRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    input: CreateBusinessGoalRequest
  ): Promise<ProductBusinessGoal> {
    this.authz.authorize(actor, 'product:manage');
    const productId = assertNonLegacyProduct(productIdRaw);
    await assertProductExists(this.requirementsRepo, productId);

    const goal = createProductBusinessGoal({
      id: `bgoal-${crypto.randomUUID()}`,
      scope: createProductScope(productId),
      title: input.title,
      description: input.description,
      targetOutcome: input.targetOutcome,
      importance: input.importance,
      rank: input.rank,
      explicitConstraints: input.explicitConstraints,
      sourceEvidenceRef: input.sourceEvidenceRef as never,
      actorId: createActorId(actor.id),
      actorType: actor.actorType,
      now: now()
    });
    await this.prioritizationRepo.saveBusinessGoal(goal);
    return goal;
  }
}

export class ListBusinessGoalsUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly prioritizationRepo: IFeaturePrioritizationRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    lifecycleState?: BusinessGoalLifecycleState
  ): Promise<readonly ProductBusinessGoal[]> {
    this.authz.authorize(actor, 'product:manage');
    const productId = assertNonLegacyProduct(productIdRaw);
    await assertProductExists(this.requirementsRepo, productId);
    return this.prioritizationRepo.listBusinessGoals(productId, { lifecycleState });
  }
}

export class UpdateBusinessGoalUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly prioritizationRepo: IFeaturePrioritizationRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    goalIdRaw: string,
    input: UpdateBusinessGoalRequest
  ): Promise<ProductBusinessGoal> {
    this.authz.authorize(actor, 'product:manage');
    const productId = assertNonLegacyProduct(productIdRaw);
    await assertProductExists(this.requirementsRepo, productId);
    const goalId = createBusinessGoalId(goalIdRaw);
    const existing = await this.prioritizationRepo.getBusinessGoal(productId, goalId);
    if (!existing) {
      throw new BusinessGoalNotFoundError(productId, goalId);
    }

    const updated = updateProductBusinessGoal(existing, {
      title: input.title,
      description: input.description,
      targetOutcome: input.targetOutcome,
      importance: input.importance,
      rank: input.rank,
      explicitConstraints: input.explicitConstraints,
      sourceEvidenceRef: input.sourceEvidenceRef as never,
      actorId: createActorId(actor.id),
      actorType: actor.actorType,
      now: now()
    });
    await this.prioritizationRepo.updateBusinessGoal(updated, input.expectedVersion);
    return updated;
  }
}

export class ArchiveBusinessGoalUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly prioritizationRepo: IFeaturePrioritizationRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    goalIdRaw: string,
    input: ArchiveBusinessGoalRequest
  ): Promise<ProductBusinessGoal> {
    this.authz.authorize(actor, 'product:manage');
    const productId = assertNonLegacyProduct(productIdRaw);
    await assertProductExists(this.requirementsRepo, productId);
    const goalId = createBusinessGoalId(goalIdRaw);
    const existing = await this.prioritizationRepo.getBusinessGoal(productId, goalId);
    if (!existing) {
      throw new BusinessGoalNotFoundError(productId, goalId);
    }

    const archived = archiveProductBusinessGoal(existing, {
      actorId: createActorId(actor.id),
      actorType: actor.actorType,
      rationale: input.rationale,
      now: now()
    });
    await this.prioritizationRepo.updateBusinessGoal(archived, input.expectedVersion);
    return archived;
  }
}

// --- Proposal Runs ---

export class StartFeaturePrioritizationUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly jobRepo: IBackgroundJobRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    input: StartFeaturePrioritizationRequest
  ): Promise<BackgroundJob> {
    this.authz.authorize(actor, 'product:manage');
    const productId = assertNonLegacyProduct(productIdRaw);
    await assertProductExists(this.requirementsRepo, productId);
    const scope = assertNonLegacyProductScope(createProductScope(productId));

    const inputDigest = sha256(
      JSON.stringify({
        operation: 'feature-priority-and-dependency-proposal',
        productId,
        goalIds: input.goalIds ?? [],
        featureIds: input.featureIds ?? [],
        forceRepropose: input.forceRepropose ?? false
      })
    );

    const idempotencyKey = createIdempotencyKey(
      input.idempotencyKey ?? `prioritize-${productId}-${inputDigest.slice(0, 16)}`
    );

    const existingJob = await this.jobRepo.findJobByIdempotencyKey(
      scope,
      'roadmap-planning',
      idempotencyKey
    );
    if (existingJob) {
      return existingJob;
    }

    const job = createBackgroundJob({
      id: createBackgroundJobId(`job-${crypto.randomUUID()}`),
      kind: 'roadmap-planning',
      scope,
      totalStages: 4,
      idempotencyKey,
      inputManifest: createJobInputManifest({
        operationType: 'roadmap-planning',
        scope,
        inputDigest,
        parametersSummary: `Feature prioritization for product '${productId}'`,
        ...(input.modelRuntime ? { modelRuntime: input.modelRuntime } : {}),
        roadmapConfig: {
          operation: 'feature-priority-and-dependency-proposal',
          ...(input.goalIds ? { goalIds: input.goalIds } : {}),
          ...(input.featureIds ? { featureIds: input.featureIds } : {}),
          ...(input.forceRepropose !== undefined ? { forceRepropose: input.forceRepropose } : {})
        }
      }),
      createdBy: createActorId(actor.id),
      createdAt: now()
    });

    const created = await this.jobRepo.createJobWithIdempotency(job);
    return created.job;
  }
}

export class ListPriorityProposalRunsUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly prioritizationRepo: IFeaturePrioritizationRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string
  ): Promise<readonly PriorityProposalRun[]> {
    this.authz.authorize(actor, 'product:manage');
    const productId = assertNonLegacyProduct(productIdRaw);
    await assertProductExists(this.requirementsRepo, productId);
    return this.prioritizationRepo.listProposalRuns(productId);
  }
}

export class GetPriorityProposalRunUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly prioritizationRepo: IFeaturePrioritizationRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    runIdRaw: string
  ): Promise<PriorityProposalRun> {
    this.authz.authorize(actor, 'product:manage');
    const productId = assertNonLegacyProduct(productIdRaw);
    await assertProductExists(this.requirementsRepo, productId);
    const runId = createPriorityProposalRunId(runIdRaw);
    const run = await this.prioritizationRepo.getProposalRun(productId, runId);
    if (!run) {
      throw new PriorityProposalRunNotFoundError(productId, runId);
    }
    return run;
  }
}

// --- Feature Priorities ---

export class ListFeaturePrioritiesUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly prioritizationRepo: IFeaturePrioritizationRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string
  ): Promise<readonly FeaturePriorityWithRevisions[]> {
    this.authz.authorize(actor, 'product:manage');
    const productId = assertNonLegacyProduct(productIdRaw);
    await assertProductExists(this.requirementsRepo, productId);
    return this.prioritizationRepo.listFeaturePriorities(productId);
  }
}

export class GetFeaturePriorityUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly prioritizationRepo: IFeaturePrioritizationRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    featureIdRaw: string
  ): Promise<FeaturePriorityWithRevisions> {
    this.authz.authorize(actor, 'product:manage');
    const productId = assertNonLegacyProduct(productIdRaw);
    await assertProductExists(this.requirementsRepo, productId);
    const featureId = createFeatureId(featureIdRaw);
    const found = await this.prioritizationRepo.getFeaturePriorityByFeatureId(productId, featureId);
    if (!found) {
      throw new FeaturePriorityNotFoundError(productId, featureId);
    }
    return found;
  }
}

export class ListFeaturePriorityRevisionsUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly prioritizationRepo: IFeaturePrioritizationRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    featureIdRaw: string
  ): Promise<{
    readonly record: FeaturePriorityWithRevisions['record'];
    readonly revisions: readonly FeaturePriorityRevision[];
  }> {
    this.authz.authorize(actor, 'product:manage');
    const productId = assertNonLegacyProduct(productIdRaw);
    await assertProductExists(this.requirementsRepo, productId);
    const featureId = createFeatureId(featureIdRaw);
    const found = await this.prioritizationRepo.getFeaturePriorityByFeatureId(productId, featureId);
    if (!found) {
      throw new FeaturePriorityNotFoundError(productId, featureId);
    }
    const revisions = await this.prioritizationRepo.listFeaturePriorityRevisions(
      productId,
      found.record.id
    );
    return { record: found.record, revisions };
  }
}

export class ReviewFeaturePriorityUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly prioritizationRepo: IFeaturePrioritizationRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    featureIdRaw: string,
    input: ReviewFeaturePriorityRequest
  ): Promise<FeaturePriorityWithRevisions> {
    this.authz.authorize(actor, 'candidate:approve');
    if (actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        `Reviewing feature priority requires a human actor, received '${actor.actorType}'`
      );
    }
    const productId = assertNonLegacyProduct(productIdRaw);
    await assertProductExists(this.requirementsRepo, productId);
    const featureId = createFeatureId(featureIdRaw);
    const existing = await this.prioritizationRepo.getFeaturePriorityByFeatureId(
      productId,
      featureId
    );
    if (!existing) {
      throw new FeaturePriorityNotFoundError(productId, featureId);
    }

    const timestamp = now();
    if (input.action === 'dismiss-pending') {
      const updatedRecord = dismissPendingAiPriorityRevision(existing.record, {
        actorId: createActorId(actor.id),
        actorType: actor.actorType,
        now: timestamp
      });
      await this.prioritizationRepo.updateFeaturePriorityWithRevision({
        record: updatedRecord,
        expectedVersion: input.expectedVersion
      });
      const reloaded = await this.prioritizationRepo.getFeaturePriorityById(
        productId,
        updatedRecord.id
      );
      if (!reloaded) throw new FeaturePriorityNotFoundError(productId, featureId);
      return reloaded;
    }

    const sourceRev =
      input.action === 'approve-pending' ? existing.pendingRevision : existing.activeRevision;
    if (!sourceRev) {
      throw new InvalidPrioritizationRequestError(
        `Feature '${featureId}' has no ${input.action === 'approve-pending' ? 'pending' : 'active'} revision to approve`
      );
    }

    const nextRevNum = existing.record.latestRevisionNumber + 1;
    const revId = createFeaturePriorityRevisionId(`fpriorev-${crypto.randomUUID()}`);
    const contentDigest = sha256(
      buildFeaturePriorityRevisionDigestInput({
        priorityId: existing.record.id,
        featureId,
        productId,
        revisionNumber: nextRevNum,
        priorityTier: sourceRev.priorityTier,
        proposedRank: sourceRev.proposedRank,
        qualitativeEffort: sourceRev.qualitativeEffort,
        uncertaintyLevel: sourceRev.uncertaintyLevel,
        confidence: sourceRev.confidence,
        rationale: sourceRev.rationale,
        scoringDimensions: sourceRev.scoringDimensions,
        missingEvidence: sourceRev.missingEvidence,
        explicitAssumptions: sourceRev.explicitAssumptions,
        pinnedFeatureRevisionId: sourceRev.pinnedFeatureRevisionId,
        pinnedFeatureContentDigest: sourceRev.pinnedFeatureContentDigest
      })
    );

    const newRevision = createFeaturePriorityRevision({
      id: revId,
      priorityId: existing.record.id,
      featureId,
      productId,
      revisionNumber: nextRevNum,
      supersedesRevisionId: existing.activeRevision.id,
      revisionOrigin: 'founder-approved-ai',
      authority: 'founder-approved',
      priorityTier: sourceRev.priorityTier,
      proposedRank: sourceRev.proposedRank,
      qualitativeEffort: sourceRev.qualitativeEffort,
      uncertaintyLevel: sourceRev.uncertaintyLevel,
      confidence: sourceRev.confidence,
      rationale: sourceRev.rationale,
      scoringDimensions: sourceRev.scoringDimensions,
      missingEvidence: sourceRev.missingEvidence,
      explicitAssumptions: sourceRev.explicitAssumptions,
      sourcePrioritySnapshot: sourceRev.sourcePrioritySnapshot,
      pinnedFeatureRevisionId: sourceRev.pinnedFeatureRevisionId,
      pinnedFeatureContentDigest: sourceRev.pinnedFeatureContentDigest,
      pinnedAlignmentRevisionId: sourceRev.pinnedAlignmentRevisionId,
      contextManifestId: sourceRev.contextManifestId,
      proposalRunId: sourceRev.proposalRunId,
      contentDigest,
      createdBy: createActorId(actor.id),
      createdByActorType: actor.actorType,
      createdAt: timestamp,
      changeSummary: input.rationale ?? 'Founder approved AI priority recommendation'
    });

    const updatedRecord = applyFounderPriorityRevision(existing.record, newRevision, actor.name);
    await this.prioritizationRepo.updateFeaturePriorityWithRevision({
      record: updatedRecord,
      newRevision,
      expectedVersion: input.expectedVersion
    });
    const reloaded = await this.prioritizationRepo.getFeaturePriorityById(
      productId,
      updatedRecord.id
    );
    if (!reloaded) throw new FeaturePriorityNotFoundError(productId, featureId);
    return reloaded;
  }
}

export class OverrideFeaturePriorityOrderUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly prioritizationRepo: IFeaturePrioritizationRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    input: OverrideFeaturePriorityOrderRequest
  ): Promise<{
    readonly updated: readonly FeaturePriorityWithRevisions[];
    readonly softWarnings: ReturnType<typeof validatePriorityOverrideAgainstGraph>['softWarnings'];
  }> {
    this.authz.authorize(actor, 'candidate:approve');
    if (actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        `Overriding feature priority order requires a human actor, received '${actor.actorType}'`
      );
    }
    const productId = assertNonLegacyProduct(productIdRaw);
    await assertProductExists(this.requirementsRepo, productId);

    const existingList = await this.prioritizationRepo.listFeaturePriorities(productId);
    const existingByFeatureId = new Map(existingList.map((p) => [p.record.featureId, p]));

    const proposedByFeatureId = new Map<
      FeatureId,
      { priorityTier: FeaturePriorityRevision['priorityTier']; proposedRank?: number }
    >();
    for (const p of existingList) {
      proposedByFeatureId.set(p.record.featureId, {
        priorityTier: p.activeRevision.priorityTier,
        proposedRank: p.activeRevision.proposedRank
      });
    }

    const seenOverrideFeatureIds = new Set<FeatureId>();
    for (const item of input.overrides) {
      const fId = createFeatureId(item.featureId);
      if (seenOverrideFeatureIds.has(fId)) {
        throw new InvalidFeaturePriorityError(
          `Duplicate featureId '${fId}' in priority override batch`
        );
      }
      seenOverrideFeatureIds.add(fId);
      if (!existingByFeatureId.has(fId)) {
        throw new FeaturePriorityNotFoundError(productId, fId);
      }
      proposedByFeatureId.set(fId, {
        priorityTier: item.priorityTier,
        proposedRank: item.proposedRank
      });
    }

    const edges = await this.prioritizationRepo.listDependencyEdges(productId, {
      statuses: ['accepted', 'proposed']
    });
    const validation = validatePriorityOverrideAgainstGraph({
      proposedByFeatureId,
      edges
    });
    if (!validation.isCompatible) {
      throw new IncompatiblePriorityOverrideError(
        `Priority override violates ${validation.hardViolations.length} dependency constraint(s)`,
        validation.hardViolations
      );
    }

    const timestamp = now();
    const batchUpdates: {
      record: ReturnType<typeof applyFounderPriorityRevision>;
      newRevision: ReturnType<typeof createFeaturePriorityRevision>;
      expectedVersion?: number;
    }[] = [];
    for (const item of input.overrides) {
      const fId = createFeatureId(item.featureId);
      const existing = existingByFeatureId.get(fId)!;
      const nextRevNum = existing.record.latestRevisionNumber + 1;
      const revId = createFeaturePriorityRevisionId(`fpriorev-${crypto.randomUUID()}`);
      const qualEffort = item.qualitativeEffort ?? existing.activeRevision.qualitativeEffort;
      const uncertainty = item.uncertaintyLevel ?? existing.activeRevision.uncertaintyLevel;
      const contentDigest = sha256(
        buildFeaturePriorityRevisionDigestInput({
          priorityId: existing.record.id,
          featureId: fId,
          productId,
          revisionNumber: nextRevNum,
          priorityTier: item.priorityTier,
          proposedRank: item.proposedRank,
          qualitativeEffort: qualEffort,
          uncertaintyLevel: uncertainty,
          confidence: existing.activeRevision.confidence,
          rationale: item.rationale,
          scoringDimensions: existing.activeRevision.scoringDimensions,
          missingEvidence: existing.activeRevision.missingEvidence,
          explicitAssumptions: existing.activeRevision.explicitAssumptions,
          pinnedFeatureRevisionId: existing.activeRevision.pinnedFeatureRevisionId,
          pinnedFeatureContentDigest: existing.activeRevision.pinnedFeatureContentDigest
        })
      );

      const newRevision = createFeaturePriorityRevision({
        id: revId,
        priorityId: existing.record.id,
        featureId: fId,
        productId,
        revisionNumber: nextRevNum,
        supersedesRevisionId: existing.activeRevision.id,
        revisionOrigin: 'founder-set',
        authority: 'founder-approved',
        priorityTier: item.priorityTier,
        proposedRank: item.proposedRank,
        qualitativeEffort: qualEffort,
        uncertaintyLevel: uncertainty,
        confidence: existing.activeRevision.confidence,
        rationale: item.rationale,
        scoringDimensions: existing.activeRevision.scoringDimensions,
        missingEvidence: existing.activeRevision.missingEvidence,
        explicitAssumptions: existing.activeRevision.explicitAssumptions,
        sourcePrioritySnapshot: existing.activeRevision.sourcePrioritySnapshot,
        pinnedFeatureRevisionId: existing.activeRevision.pinnedFeatureRevisionId,
        pinnedFeatureContentDigest: existing.activeRevision.pinnedFeatureContentDigest,
        pinnedAlignmentRevisionId: existing.activeRevision.pinnedAlignmentRevisionId,
        contextManifestId: existing.activeRevision.contextManifestId,
        proposalRunId: existing.activeRevision.proposalRunId,
        contentDigest,
        createdBy: createActorId(actor.id),
        createdByActorType: actor.actorType,
        createdAt: timestamp,
        changeSummary: input.changeSummary ?? 'Founder priority order override'
      });
      const updatedRecord = applyFounderPriorityRevision(existing.record, newRevision, actor.name);
      batchUpdates.push({
        record: updatedRecord,
        newRevision,
        expectedVersion: item.expectedVersion
      });
    }

    await this.prioritizationRepo.updateFeaturePrioritiesWithRevisions(batchUpdates);

    const updated: FeaturePriorityWithRevisions[] = [];
    for (const item of batchUpdates) {
      const reloaded = await this.prioritizationRepo.getFeaturePriorityById(
        productId,
        item.record.id
      );
      if (reloaded) updated.push(reloaded);
    }

    return { updated, softWarnings: validation.softWarnings };
  }
}

export class DeferFeaturePriorityUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly prioritizationRepo: IFeaturePrioritizationRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    featureIdRaw: string,
    input: DeferFeaturePriorityRequest
  ): Promise<{
    readonly updated: readonly FeaturePriorityWithRevisions[];
    readonly softWarnings: ReturnType<typeof validatePriorityOverrideAgainstGraph>['softWarnings'];
  }> {
    this.authz.authorize(actor, 'candidate:approve');
    if (actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        `Deferring feature priority requires a human actor, received '${actor.actorType}'`
      );
    }
    const productId = assertNonLegacyProduct(productIdRaw);
    await assertProductExists(this.requirementsRepo, productId);
    const primaryFeatureId = createFeatureId(featureIdRaw);

    const targetIds = Array.from(
      new Set([
        primaryFeatureId,
        ...(input.alsoDeferFeatureIds ?? []).map((id) => createFeatureId(id))
      ])
    );

    const existingList = await this.prioritizationRepo.listFeaturePriorities(productId);
    const existingByFeatureId = new Map(existingList.map((p) => [p.record.featureId, p]));

    for (const id of targetIds) {
      if (!existingByFeatureId.has(id)) {
        throw new FeaturePriorityNotFoundError(productId, id);
      }
    }

    const proposedByFeatureId = new Map<
      FeatureId,
      { priorityTier: FeaturePriorityRevision['priorityTier']; proposedRank?: number }
    >();
    for (const p of existingList) {
      proposedByFeatureId.set(p.record.featureId, {
        priorityTier: targetIds.includes(p.record.featureId)
          ? 'deferred'
          : p.activeRevision.priorityTier,
        proposedRank: targetIds.includes(p.record.featureId)
          ? undefined
          : p.activeRevision.proposedRank
      });
    }

    const edges = await this.prioritizationRepo.listDependencyEdges(productId, {
      statuses: ['accepted', 'proposed']
    });
    const validation = validatePriorityOverrideAgainstGraph({
      proposedByFeatureId,
      edges
    });
    if (!validation.isCompatible) {
      throw new IncompatiblePriorityOverrideError(
        `Deferring feature(s) violates ${validation.hardViolations.length} dependency constraint(s)`,
        validation.hardViolations
      );
    }

    const timestamp = now();
    const batchUpdates: {
      record: ReturnType<typeof applyFounderPriorityRevision>;
      newRevision: ReturnType<typeof createFeaturePriorityRevision>;
      expectedVersion?: number;
    }[] = [];
    for (const fId of targetIds) {
      const existing = existingByFeatureId.get(fId)!;
      const nextRevNum = existing.record.latestRevisionNumber + 1;
      const revId = createFeaturePriorityRevisionId(`fpriorev-${crypto.randomUUID()}`);
      const contentDigest = sha256(
        buildFeaturePriorityRevisionDigestInput({
          priorityId: existing.record.id,
          featureId: fId,
          productId,
          revisionNumber: nextRevNum,
          priorityTier: 'deferred',
          proposedRank: undefined,
          qualitativeEffort: existing.activeRevision.qualitativeEffort,
          uncertaintyLevel: existing.activeRevision.uncertaintyLevel,
          confidence: existing.activeRevision.confidence,
          rationale: input.rationale,
          scoringDimensions: existing.activeRevision.scoringDimensions,
          missingEvidence: existing.activeRevision.missingEvidence,
          explicitAssumptions: existing.activeRevision.explicitAssumptions,
          pinnedFeatureRevisionId: existing.activeRevision.pinnedFeatureRevisionId,
          pinnedFeatureContentDigest: existing.activeRevision.pinnedFeatureContentDigest
        })
      );

      const newRevision = createFeaturePriorityRevision({
        id: revId,
        priorityId: existing.record.id,
        featureId: fId,
        productId,
        revisionNumber: nextRevNum,
        supersedesRevisionId: existing.activeRevision.id,
        revisionOrigin: 'founder-deferred',
        authority: 'founder-approved',
        priorityTier: 'deferred',
        proposedRank: undefined,
        qualitativeEffort: existing.activeRevision.qualitativeEffort,
        uncertaintyLevel: existing.activeRevision.uncertaintyLevel,
        confidence: existing.activeRevision.confidence,
        rationale: input.rationale,
        scoringDimensions: existing.activeRevision.scoringDimensions,
        missingEvidence: existing.activeRevision.missingEvidence,
        explicitAssumptions: existing.activeRevision.explicitAssumptions,
        sourcePrioritySnapshot: existing.activeRevision.sourcePrioritySnapshot,
        pinnedFeatureRevisionId: existing.activeRevision.pinnedFeatureRevisionId,
        pinnedFeatureContentDigest: existing.activeRevision.pinnedFeatureContentDigest,
        pinnedAlignmentRevisionId: existing.activeRevision.pinnedAlignmentRevisionId,
        contextManifestId: existing.activeRevision.contextManifestId,
        proposalRunId: existing.activeRevision.proposalRunId,
        contentDigest,
        createdBy: createActorId(actor.id),
        createdByActorType: actor.actorType,
        createdAt: timestamp,
        changeSummary: 'Founder deferred feature priority'
      });
      const updatedRecord = applyFounderPriorityRevision(existing.record, newRevision, actor.name);
      batchUpdates.push({
        record: updatedRecord,
        newRevision,
        expectedVersion: fId === primaryFeatureId ? input.expectedVersion : undefined
      });
    }

    await this.prioritizationRepo.updateFeaturePrioritiesWithRevisions(batchUpdates);

    const updated: FeaturePriorityWithRevisions[] = [];
    for (const item of batchUpdates) {
      const reloaded = await this.prioritizationRepo.getFeaturePriorityById(
        productId,
        item.record.id
      );
      if (reloaded) updated.push(reloaded);
    }

    return { updated, softWarnings: validation.softWarnings };
  }
}

// --- Dependency Graph & Edges ---

export class GetFeatureDependencyGraphUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly featureRepo: IFeatureInventoryRepository,
    private readonly prioritizationRepo: IFeaturePrioritizationRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(actor: AuthenticatedActor, productIdRaw: string) {
    this.authz.authorize(actor, 'product:manage');
    const productId = assertNonLegacyProduct(productIdRaw);
    await assertProductExists(this.requirementsRepo, productId);
    const scope = createProductScope(productId);

    const features = await this.featureRepo.listFeatures(productId, { includeArchived: false });
    const priorities = await this.prioritizationRepo.listFeaturePriorities(productId);
    const priorityByFeatureId = new Map(priorities.map((p) => [p.record.featureId, p]));

    const nodes = await Promise.all(
      features
        .filter((f) => f.lifecycleState !== 'rejected')
        .map(async (f) => {
          const rev = await this.featureRepo.getFeatureRevision(productId, f.activeRevisionId);
          const prio = priorityByFeatureId.get(f.id);
          return {
            featureId: f.id,
            productId,
            title: rev?.title,
            effectiveRank: prio?.activeRevision.proposedRank,
            isDeferred: prio?.activeRevision.priorityTier === 'deferred'
          };
        })
    );

    const edges = await this.prioritizationRepo.listDependencyEdges(productId, {
      statuses: ['accepted', 'proposed']
    });

    return validateAndBuildFeatureDependencyGraph({
      scope,
      nodes,
      edges,
      strict: false
    });
  }
}

export class ManageFeatureDependencyEdgeUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly featureRepo: IFeatureInventoryRepository,
    private readonly prioritizationRepo: IFeaturePrioritizationRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async createEdge(
    actor: AuthenticatedActor,
    productIdRaw: string,
    input: CreateFeatureDependencyEdgeRequest
  ): Promise<FeatureDependencyEdge> {
    this.authz.authorize(actor, 'candidate:approve');
    if (actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        `Creating a dependency edge requires a human actor, received '${actor.actorType}'`
      );
    }
    const productId = assertNonLegacyProduct(productIdRaw);
    await assertProductExists(this.requirementsRepo, productId);
    const scope = createProductScope(productId);

    const prereqId = createFeatureId(input.prerequisiteFeatureId);
    const depId = createFeatureId(input.dependentFeatureId);

    const features = await this.featureRepo.listFeatures(productId, { includeArchived: false });
    const existingEdges = await this.prioritizationRepo.listDependencyEdges(productId, {
      statuses: ['accepted', 'proposed']
    });

    const edgeId = createFeatureDependencyEdgeId(`fedge-${crypto.randomUUID()}`);
    const revId = createFeatureDependencyEdgeRevisionId(`fedgerev-${crypto.randomUUID()}`);
    const timestamp = now();
    const evidence = (input.evidence ?? []) as unknown as readonly {
      readonly kind: 'source-evidence' | 'capability-alignment' | 'business-goal';
      readonly refId?: string;
      readonly summary: string;
    }[];
    const missingEvidence =
      input.missingEvidence ?? (evidence.length === 0 ? ['Founder-authored dependency'] : []);

    const contentDigest = sha256(
      buildFeatureDependencyEdgeRevisionDigestInput({
        edgeId,
        productId,
        revisionNumber: 1,
        edgeType: input.edgeType,
        status: 'accepted',
        rationale: input.rationale,
        evidence,
        missingEvidence
      })
    );

    const revision = createFeatureDependencyEdgeRevision({
      id: revId,
      edgeId,
      productId,
      revisionNumber: 1,
      revisionOrigin: 'founder-authored',
      authority: 'founder-approved',
      status: 'accepted',
      edgeType: input.edgeType,
      rationale: input.rationale,
      evidence,
      missingEvidence,
      confidence: input.confidence ?? 'high',
      contentDigest,
      createdBy: createActorId(actor.id),
      createdByActorType: actor.actorType,
      createdAt: timestamp
    });

    const edge = createFeatureDependencyEdge({
      id: edgeId,
      scope,
      prerequisiteFeatureId: prereqId,
      dependentFeatureId: depId,
      edgeType: input.edgeType,
      activeRevision: revision
    });

    // Strict graph validation rejects unknown nodes, self-edges, duplicates, and cycles!
    validateAndBuildFeatureDependencyGraph({
      scope,
      nodes: features.map((f) => ({ featureId: f.id, productId })),
      edges: [...existingEdges, edge],
      strict: true
    });

    await this.prioritizationRepo.saveDependencyEdge(edge, revision);
    return edge;
  }

  async reviewEdge(
    actor: AuthenticatedActor,
    productIdRaw: string,
    edgeIdRaw: string,
    input: ReviewFeatureDependencyEdgeRequest
  ): Promise<FeatureDependencyEdge> {
    this.authz.authorize(actor, 'candidate:approve');
    if (actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        `Reviewing a dependency edge requires a human actor, received '${actor.actorType}'`
      );
    }
    const productId = assertNonLegacyProduct(productIdRaw);
    await assertProductExists(this.requirementsRepo, productId);
    const scope = createProductScope(productId);
    const edgeId = createFeatureDependencyEdgeId(edgeIdRaw);

    const edge = await this.prioritizationRepo.getDependencyEdge(productId, edgeId);
    if (!edge) {
      throw new DependencyEdgeNotFoundError(productId, edgeId);
    }
    const revisions = await this.prioritizationRepo.listDependencyEdgeRevisions(productId, edgeId);
    const activeRev = revisions.find((r) => r.id === edge.activeRevisionId) ?? revisions[0];

    const nextRevNum = edge.latestRevisionNumber + 1;
    const nextType = input.edgeType ?? edge.edgeType;
    const nextRationale = input.rationale ?? activeRev.rationale;
    const revId = createFeatureDependencyEdgeRevisionId(`fedgerev-${crypto.randomUUID()}`);
    const contentDigest = sha256(
      buildFeatureDependencyEdgeRevisionDigestInput({
        edgeId,
        productId,
        revisionNumber: nextRevNum,
        edgeType: nextType,
        status: input.status,
        rationale: nextRationale,
        evidence: activeRev.evidence,
        missingEvidence: activeRev.missingEvidence
      })
    );

    const newRevision = createFeatureDependencyEdgeRevision({
      id: revId,
      edgeId,
      productId,
      revisionNumber: nextRevNum,
      supersedesRevisionId: activeRev.id,
      revisionOrigin: 'founder-reviewed',
      authority: 'founder-approved',
      status: input.status,
      edgeType: nextType,
      rationale: nextRationale,
      evidence: activeRev.evidence,
      missingEvidence: activeRev.missingEvidence,
      confidence: activeRev.confidence,
      proposalRunId: activeRev.proposalRunId,
      contentDigest,
      createdBy: createActorId(actor.id),
      createdByActorType: actor.actorType,
      createdAt: now(),
      changeSummary: `Founder set dependency edge status to '${input.status}'`
    });

    const updatedEdge = applyFounderEdgeReview(edge, newRevision);

    if (input.status === 'accepted') {
      const features = await this.featureRepo.listFeatures(productId, { includeArchived: false });
      const existingEdges = await this.prioritizationRepo.listDependencyEdges(productId, {
        statuses: ['accepted', 'proposed']
      });
      validateAndBuildFeatureDependencyGraph({
        scope,
        nodes: features.map((f) => ({ featureId: f.id, productId })),
        edges: [...existingEdges.filter((e) => e.id !== updatedEdge.id), updatedEdge],
        strict: true
      });
    }

    await this.prioritizationRepo.updateDependencyEdgeWithRevision({
      edge: updatedEdge,
      newRevision,
      expectedVersion: input.expectedVersion
    });
    return updatedEdge;
  }

  async listEdgeRevisions(
    actor: AuthenticatedActor,
    productIdRaw: string,
    edgeIdRaw: string
  ): Promise<readonly FeatureDependencyEdgeRevision[]> {
    this.authz.authorize(actor, 'product:manage');
    const productId = assertNonLegacyProduct(productIdRaw);
    await assertProductExists(this.requirementsRepo, productId);
    const edgeId = createFeatureDependencyEdgeId(edgeIdRaw);
    const edge = await this.prioritizationRepo.getDependencyEdge(productId, edgeId);
    if (!edge) {
      throw new DependencyEdgeNotFoundError(productId, edgeId);
    }
    return this.prioritizationRepo.listDependencyEdgeRevisions(productId, edgeId);
  }
}

// --- Conflicts ---

export class ListPriorityConflictsUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly prioritizationRepo: IFeaturePrioritizationRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    status?: PriorityConflictStatus
  ): Promise<readonly PriorityConflictRecord[]> {
    this.authz.authorize(actor, 'product:manage');
    const productId = assertNonLegacyProduct(productIdRaw);
    await assertProductExists(this.requirementsRepo, productId);
    return this.prioritizationRepo.listPriorityConflicts(productId, { status });
  }
}

export class ResolvePriorityConflictUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly prioritizationRepo: IFeaturePrioritizationRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    conflictIdRaw: string,
    input: ResolvePriorityConflictRequest
  ): Promise<PriorityConflictRecord> {
    this.authz.authorize(actor, 'candidate:approve');
    if (actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        `Resolving a priority conflict requires a human actor, received '${actor.actorType}'`
      );
    }
    const productId = assertNonLegacyProduct(productIdRaw);
    await assertProductExists(this.requirementsRepo, productId);
    const conflictId = createPriorityConflictId(conflictIdRaw);
    const existing = await this.prioritizationRepo.getPriorityConflict(productId, conflictId);
    if (!existing) {
      throw new PriorityConflictNotFoundError(productId, conflictId);
    }
    const timestamp = now();
    const updated: PriorityConflictRecord = Object.freeze({
      ...existing,
      status: input.status,
      resolutionNotes: input.resolutionNotes.trim(),
      resolvedBy: createActorId(actor.id),
      resolvedAt: timestamp,
      version: existing.version + 1,
      updatedAt: timestamp
    });
    await this.prioritizationRepo.updatePriorityConflict(updated, input.expectedVersion);
    return updated;
  }
}

// --- Product-Scoped Decision Queue ---

export class ListProductDecisionProposalsUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    includeHistory = false
  ): Promise<{
    readonly proposals: readonly ClarificationProposal[];
    readonly historicalProposals: readonly ClarificationProposal[];
  }> {
    this.authz.authorize(actor, 'product:manage');
    const productId = assertNonLegacyProduct(productIdRaw);
    await assertProductExists(this.requirementsRepo, productId);
    const scope = createProductScope(productId);
    const all = await this.requirementsRepo.listClarificationProposals(scope, {
      includeHistory: true
    });
    const active = all.filter((p) => p.status !== 'SUPERSEDED' && p.status !== 'STALE');
    const historical = includeHistory
      ? all.filter((p) => p.status === 'SUPERSEDED' || p.status === 'STALE')
      : [];
    return { proposals: active, historicalProposals: historical };
  }
}

export class RecordProductFounderDecisionUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    proposalIdRaw: string,
    input: RecordProductFounderDecisionRequest
  ): Promise<{
    readonly proposal: ClarificationProposal;
    readonly decision: FounderDecisionRecord;
  }> {
    this.authz.authorize(actor, 'candidate:approve');
    if (actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        `Recording a founder decision requires a human actor, received '${actor.actorType}'`
      );
    }
    const productId = assertNonLegacyProduct(productIdRaw);
    await assertProductExists(this.requirementsRepo, productId);
    const scope = createProductScope(productId);
    const proposalId = createClarificationProposalId(proposalIdRaw);

    const existing = await this.requirementsRepo.getClarificationProposal(proposalId, scope);
    if (!existing || existing.scope.kind !== 'product') {
      throw new InvalidPrioritizationRequestError(
        `Product-scoped clarification proposal '${proposalId}' was not found in product '${productId}'`
      );
    }

    const decisionId = createFounderDecisionId(`fdec-${crypto.randomUUID()}`);
    const decidedAt = now();
    const updatedProposal = applyFounderDecisionToProposal(existing, {
      decisionId,
      action: input.action,
      selectedAlternativeId: input.selectedAlternativeId,
      modifiedDecisionContent: input.modifiedDecisionContent,
      rationale: input.rationale,
      actorId: createActorId(actor.id),
      decidedAt
    });

    const existingDecisions = await this.requirementsRepo.listFounderDecisionRecords(scope, {
      proposalId: existing.id
    });
    const latestDecision = existingDecisions[0];
    const nextRevision = latestDecision ? latestDecision.decisionRevision + 1 : 1;

    let decisionContent = input.rationale;
    if (input.action === 'approve-recommended') {
      const alt = existing.alternatives.find((a) => a.id === existing.recommendedAlternativeId);
      decisionContent = alt ? `${alt.label}: ${alt.description}` : input.rationale;
    } else if (input.action === 'select-alternative' && input.selectedAlternativeId) {
      const alt = existing.alternatives.find((a) => a.id === input.selectedAlternativeId);
      decisionContent = alt ? `${alt.label}: ${alt.description}` : input.rationale;
    } else if (input.action === 'modify' && input.modifiedDecisionContent) {
      decisionContent = input.modifiedDecisionContent;
    }

    const decision = createFounderDecisionRecord({
      id: decisionId,
      decisionRevision: nextRevision,
      ...(latestDecision ? { supersedesDecisionId: latestDecision.id } : {}),
      proposalId: existing.id,
      proposalVersionBefore: existing.version,
      proposalVersionAfter: updatedProposal.version,
      proposalInputDigest: existing.inputDigest,
      scope,
      ...(existing.contextManifestId && existing.contextManifestHash
        ? {
            contextManifestId: existing.contextManifestId,
            contextManifestHash: existing.contextManifestHash
          }
        : {}),
      action: input.action,
      authorityClass: existing.authorityClass,
      selectedAlternativeId: updatedProposal.selectedAlternativeId,
      decisionContent,
      rationale: input.rationale,
      actorId: createActorId(actor.id),
      actorName: actor.name,
      actorType: actor.actorType,
      decidedAt,
      findingIds: existing.findingIds,
      affectedFeatureIds: existing.affectedFeatureIds,
      affectedRequirementRevisionIds: existing.affectedRequirementRevisionIds,
      evidence: existing.evidence,
      designReferences: existing.designReferences,
      recordedAssumptions: existing.explicitAssumptions,
      isAcceptedAssumption:
        (input.action === 'approve-recommended' ||
          input.action === 'select-alternative' ||
          input.action === 'modify') &&
        existing.explicitAssumptions.length > 0
          ? (input.acceptedAssumptions ?? true)
          : false
    });

    await this.requirementsRepo.recordFounderDecision({
      proposal: updatedProposal,
      expectedProposalVersion: input.expectedProposalVersion ?? existing.version,
      decision,
      findingTransitions: []
    });

    return { proposal: updatedProposal, decision };
  }
}

export class ListProductFounderDecisionsUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string
  ): Promise<readonly FounderDecisionRecord[]> {
    this.authz.authorize(actor, 'product:manage');
    const productId = assertNonLegacyProduct(productIdRaw);
    await assertProductExists(this.requirementsRepo, productId);
    return this.requirementsRepo.listFounderDecisionRecords(createProductScope(productId));
  }
}
