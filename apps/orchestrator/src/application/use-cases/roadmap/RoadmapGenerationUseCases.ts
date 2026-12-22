import { createHash, randomUUID } from 'node:crypto';
import {
  approveRoadmapRevision,
  assertNonLegacyProductScope,
  createActorId,
  createBackgroundJob,
  createBackgroundJobId,
  createIdempotencyKey,
  createInstant,
  createJobInputManifest,
  createProductId,
  createProductScope,
  createRoadmapApprovalAuditId,
  createRoadmapApprovalAuditRecord,
  createRoadmapGenerationRunId,
  createRoadmapRevisionId,
  evaluateRoadmapStaleness,
  HumanActorRequiredForApprovalError,
  StaleRoadmapRevisionError,
  validateAndBuildRoadmapEpicGraph,
  type AuthenticatedActor,
  type BackgroundJob,
  type Instant,
  type ProductId,
  type ProductRoadmap,
  type RoadmapApprovalAuditRecord,
  type RoadmapEpicGraph,
  type RoadmapGenerationRun,
  type RoadmapRevision
} from '@solutions-studio/domain';
import type {
  ApproveRoadmapRevisionRequest,
  StartRoadmapGenerationRequest
} from '@solutions-studio/contracts';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IBackgroundJobRepository } from '../../ports/persistence/IBackgroundJobRepository.js';
import type { ICapabilityAlignmentRepository } from '../../ports/persistence/ICapabilityAlignmentRepository.js';
import type { IFeatureInventoryRepository } from '../../ports/persistence/IFeatureInventoryRepository.js';
import type { IFeaturePrioritizationRepository } from '../../ports/persistence/IFeaturePrioritizationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { IRoadmapRepository } from '../../ports/persistence/IRoadmapRepository.js';
import { UnknownProductError } from '../product/ProductErrors.js';
import {
  EmptyAcceptedFeatureInventoryError,
  RoadmapGenerationRunNotFoundError,
  RoadmapNotFoundError,
  RoadmapRevisionNotFoundError
} from './RoadmapGenerationErrors.js';
import { loadProductRoadmapInputs } from './RoadmapReviewUseCases.js';

function sha256(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

function now(): Instant {
  return createInstant(new Date().toISOString());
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

export class StartRoadmapGenerationUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly featureInventoryRepo: IFeatureInventoryRepository,
    private readonly jobRepo: IBackgroundJobRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    input: StartRoadmapGenerationRequest
  ): Promise<BackgroundJob> {
    this.authz.authorize(actor, 'product:manage');
    const productId = createProductId(productIdRaw);
    const scope = assertNonLegacyProductScope(createProductScope(productId));
    await assertProductExists(this.requirementsRepo, productId);

    const features = await this.featureInventoryRepo.listFeatures(productId, {
      includeArchived: false
    });
    const hasAccepted = features.some(
      (f) => f.archivedAt === undefined && f.lifecycleState === 'accepted'
    );
    if (!hasAccepted) {
      throw new EmptyAcceptedFeatureInventoryError(productId);
    }

    const inputDigest = sha256(
      JSON.stringify({
        operation: 'roadmap-generation',
        productId,
        featureIds: input.featureIds ?? [],
        repositoryIds: input.repositoryIds ?? [],
        forceRegenerate: input.forceRegenerate ?? false,
        targetWaveCount: input.targetWaveCount ?? null
      })
    );

    const idempotencyKey = createIdempotencyKey(
      input.idempotencyKey ?? `roadmap-gen-${productId}-${inputDigest.slice(0, 16)}`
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
      id: createBackgroundJobId(`job-${randomUUID()}`),
      kind: 'roadmap-planning',
      scope,
      totalStages: 4,
      idempotencyKey,
      inputManifest: createJobInputManifest({
        operationType: 'roadmap-planning',
        scope,
        inputDigest,
        parametersSummary: `Roadmap generation for product '${productId}'`,
        ...(input.modelRuntime ? { modelRuntime: input.modelRuntime } : {}),
        roadmapConfig: {
          operation: 'roadmap-generation',
          ...(input.featureIds ? { featureIds: input.featureIds } : {}),
          ...(input.repositoryIds ? { repositoryIds: input.repositoryIds } : {}),
          ...(input.forceRegenerate !== undefined
            ? { forceRegenerate: input.forceRegenerate }
            : {}),
          ...(input.targetWaveCount !== undefined ? { targetWaveCount: input.targetWaveCount } : {})
        }
      }),
      createdBy: createActorId(actor.id),
      createdAt: now()
    });

    const created = await this.jobRepo.createJobWithIdempotency(job);
    return created.job;
  }
}

export class ListRoadmapGenerationRunsUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly roadmapRepo: IRoadmapRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string
  ): Promise<readonly RoadmapGenerationRun[]> {
    this.authz.authorize(actor, 'product:manage');
    const productId = createProductId(productIdRaw);
    assertNonLegacyProductScope(createProductScope(productId));
    await assertProductExists(this.requirementsRepo, productId);
    return this.roadmapRepo.listGenerationRuns(productId);
  }
}

export class GetRoadmapGenerationRunUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly roadmapRepo: IRoadmapRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    runIdRaw: string
  ): Promise<RoadmapGenerationRun> {
    this.authz.authorize(actor, 'product:manage');
    const productId = createProductId(productIdRaw);
    assertNonLegacyProductScope(createProductScope(productId));
    await assertProductExists(this.requirementsRepo, productId);
    const runId = createRoadmapGenerationRunId(runIdRaw);
    const run = await this.roadmapRepo.getGenerationRun(productId, runId);
    if (!run) {
      throw new RoadmapGenerationRunNotFoundError(productId, runId);
    }
    return run;
  }
}

export class GetProductRoadmapUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly roadmapRepo: IRoadmapRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string
  ): Promise<{
    readonly roadmap: ProductRoadmap;
    readonly activeRevision: RoadmapRevision;
    readonly approvedRevision?: RoadmapRevision;
    readonly pendingRevision?: RoadmapRevision;
  }> {
    this.authz.authorize(actor, 'product:manage');
    const productId = createProductId(productIdRaw);
    assertNonLegacyProductScope(createProductScope(productId));
    await assertProductExists(this.requirementsRepo, productId);

    const roadmap = await this.roadmapRepo.getProductRoadmap(productId);
    if (!roadmap) {
      throw new RoadmapNotFoundError(productId);
    }
    const activeRevision = await this.roadmapRepo.getRoadmapRevision(
      productId,
      roadmap.activeRevisionId
    );
    if (!activeRevision) {
      throw new RoadmapRevisionNotFoundError(productId, roadmap.activeRevisionId);
    }
    const approvedRevision = roadmap.approvedRevisionId
      ? await this.roadmapRepo.getRoadmapRevision(productId, roadmap.approvedRevisionId)
      : undefined;
    const pendingRevision = roadmap.pendingRevisionId
      ? await this.roadmapRepo.getRoadmapRevision(productId, roadmap.pendingRevisionId)
      : undefined;

    return {
      roadmap,
      activeRevision,
      ...(approvedRevision ? { approvedRevision } : {}),
      ...(pendingRevision ? { pendingRevision } : {})
    };
  }
}

export class ListRoadmapRevisionsUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly roadmapRepo: IRoadmapRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string
  ): Promise<readonly RoadmapRevision[]> {
    this.authz.authorize(actor, 'product:manage');
    const productId = createProductId(productIdRaw);
    assertNonLegacyProductScope(createProductScope(productId));
    await assertProductExists(this.requirementsRepo, productId);
    return this.roadmapRepo.listRoadmapRevisions(productId);
  }
}

export class GetRoadmapRevisionUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly roadmapRepo: IRoadmapRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    revisionIdRaw: string
  ): Promise<RoadmapRevision> {
    this.authz.authorize(actor, 'product:manage');
    const productId = createProductId(productIdRaw);
    assertNonLegacyProductScope(createProductScope(productId));
    await assertProductExists(this.requirementsRepo, productId);
    const revisionId = createRoadmapRevisionId(revisionIdRaw);
    const revision = await this.roadmapRepo.getRoadmapRevision(productId, revisionId);
    if (!revision) {
      throw new RoadmapRevisionNotFoundError(productId, revisionId);
    }
    return revision;
  }
}

export class GetRoadmapEpicGraphUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly roadmapRepo: IRoadmapRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    revisionIdRaw: string
  ): Promise<RoadmapEpicGraph> {
    this.authz.authorize(actor, 'product:manage');
    const productId = createProductId(productIdRaw);
    const scope = assertNonLegacyProductScope(createProductScope(productId));
    await assertProductExists(this.requirementsRepo, productId);
    const revisionId = createRoadmapRevisionId(revisionIdRaw);
    const revision = await this.roadmapRepo.getRoadmapRevision(productId, revisionId);
    if (!revision) {
      throw new RoadmapRevisionNotFoundError(productId, revisionId);
    }

    return validateAndBuildRoadmapEpicGraph({
      scope,
      epics: revision.epics,
      unassignedFeatures: revision.unassignedFeatures,
      explicitEpicDependencies: revision.epicDependencies,
      strict: false
    });
  }
}

export class ApproveRoadmapRevisionUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly roadmapRepo: IRoadmapRepository,
    private readonly authz: IAuthorizationPolicy,
    private readonly featureInventoryRepo?: IFeatureInventoryRepository,
    private readonly prioritizationRepo?: IFeaturePrioritizationRepository,
    private readonly alignmentRepo?: ICapabilityAlignmentRepository
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    revisionIdRaw: string,
    input: ApproveRoadmapRevisionRequest
  ): Promise<{
    readonly roadmap: ProductRoadmap;
    readonly approvedRevision: RoadmapRevision;
    readonly approvalAudit: RoadmapApprovalAuditRecord;
  }> {
    this.authz.authorize(actor, 'candidate:approve');
    if (actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        `Approving a roadmap revision requires a human actor, received '${actor.actorType}'`
      );
    }
    const productId = createProductId(productIdRaw);
    assertNonLegacyProductScope(createProductScope(productId));
    await assertProductExists(this.requirementsRepo, productId);

    const roadmap = await this.roadmapRepo.getProductRoadmap(productId);
    if (!roadmap) {
      throw new RoadmapNotFoundError(productId);
    }
    const revisionId = createRoadmapRevisionId(revisionIdRaw);
    const sourceRevision = await this.roadmapRepo.getRoadmapRevision(productId, revisionId);
    if (!sourceRevision) {
      throw new RoadmapRevisionNotFoundError(productId, revisionId);
    }

    const stalenessCheckedAt = now();
    if (this.featureInventoryRepo && this.prioritizationRepo) {
      const inputs = await loadProductRoadmapInputs({
        productId,
        requirementsRepo: this.requirementsRepo,
        featureInventoryRepo: this.featureInventoryRepo,
        prioritizationRepo: this.prioritizationRepo,
        alignmentRepo: this.alignmentRepo
      });
      const staleness = evaluateRoadmapStaleness({
        roadmap,
        revision: sourceRevision,
        mode: 'draft-approval',
        ...(input.expectedContentDigest !== undefined
          ? { expectedContentDigest: input.expectedContentDigest }
          : {}),
        ...(input.expectedGraphDigest !== undefined
          ? { expectedGraphDigest: input.expectedGraphDigest }
          : {}),
        currentFeatures: inputs.currentFeatures,
        currentPriorities: inputs.currentPriorities,
        currentDependencyEdges: inputs.currentDependencyEdges,
        ...(sourceRevision.pinnedAlignmentRevisionMap !== undefined
          ? { currentAlignments: inputs.currentAlignments }
          : {}),
        currentRepositories: inputs.currentRepositories,
        evaluatedAt: stalenessCheckedAt
      });
      if (staleness.isStale) {
        throw new StaleRoadmapRevisionError(
          `Cannot approve stale roadmap revision '${sourceRevision.id}': ${staleness.reasons.map((r) => r.message).join('; ')}`,
          staleness.reasons
        );
      }
    }

    const approvedAt = now();
    const result = approveRoadmapRevision(roadmap, sourceRevision, {
      approvedRevisionId: createRoadmapRevisionId(`rrev-${randomUUID()}`),
      approvedBy: actor.id,
      ...(actor.name ? { approvedByName: actor.name } : {}),
      actorType: actor.actorType,
      approvedAt,
      ...(input.changeSummary ? { changeSummary: input.changeSummary } : {})
    });

    const approvalAudit = createRoadmapApprovalAuditRecord({
      id: createRoadmapApprovalAuditId(`raudit-${randomUUID()}`),
      productId,
      roadmapId: roadmap.id,
      sourceRevisionId: sourceRevision.id,
      approvedRevisionId: result.approvedRevision.id,
      revisionNumber: result.approvedRevision.revisionNumber,
      inputDigest: result.approvedRevision.inputDigest,
      contentDigest: result.approvedRevision.contentDigest,
      graphDigest: result.approvedRevision.graphDigest,
      approvedBy: actor.id,
      ...(actor.name ? { approvedByName: actor.name } : {}),
      actorType: actor.actorType,
      approvedAt,
      ...(input.rationale ? { rationale: input.rationale } : {}),
      stalenessCheckedAt,
      blockingConflictCount: 0,
      executableEpicCount: result.approvedRevision.coverageSummary.executableEpicCount,
      deferredFeatureCount: result.approvedRevision.coverageSummary.deferredFeatureCount
    });

    await this.roadmapRepo.appendRoadmapRevision({
      roadmap: result.roadmap,
      newRevision: result.approvedRevision,
      expectedVersion: roadmap.version,
      approvalAudit
    });

    return {
      ...result,
      approvalAudit
    };
  }
}
