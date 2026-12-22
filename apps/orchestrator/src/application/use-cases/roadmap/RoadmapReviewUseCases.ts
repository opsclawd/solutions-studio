import { createHash, randomUUID } from 'node:crypto';
import {
  assertNonLegacyProductScope,
  assertProductCanInitiateWork,
  createDirectEpicSelectionRecord,
  createEvidenceLocator,
  createEvidenceReference,
  createInitiative,
  createInitiativeId,
  createInitiativeSelectionId,
  createInstant,
  createProductId,
  createProductScope,
  createRegisteredRepositoryId,
  createRoadmapEpic,
  createRoadmapEpicDependency,
  createRoadmapEpicId,
  createRoadmapRevisionId,
  createRoadmapUnassignedFeature,
  createSourceRevisionId,
  editRoadmapRevision,
  evaluateRoadmapStaleness,
  HumanActorRequiredForApprovalError,
  isHardDependencyEdgeType,
  selectInitiativeRepository,
  transitionInitiativeLifecycle,
  type AuthenticatedActor,
  type CurrentAlignmentStalenessSnapshot,
  type CurrentFeatureStalenessSnapshot,
  type CurrentPriorityStalenessSnapshot,
  type FeatureAlignmentRevisionId,
  type FeatureDependencyEdge,
  type FeatureDependencyEdgeRevisionId,
  type FeatureId,
  type FeaturePriorityRevisionId,
  type Initiative,
  type InitiativeId,
  type InitiativeSelectionRecord,
  type Instant,
  type ProductId,
  type ProductRoadmap,
  type RegisteredRepository,
  type RoadmapApprovalAuditRecord,
  type RoadmapCoverageInputFeature,
  type RoadmapEpic,
  type RoadmapEpicDependency,
  type RoadmapRevision,
  type RoadmapStalenessReport,
  type RoadmapUnassignedFeature,
  createRoadmapEpicSelectionRecord,
  InvalidRoadmapTargetRepositoryError,
  InitiativeSelectionConflictError,
  StaleRoadmapRevisionError
} from '@solutions-studio/domain';
import type {
  CreateDirectEpicInitiativeRequest,
  EditRoadmapRevisionRequest,
  SelectRoadmapEpicInitiativeRequest
} from '@solutions-studio/contracts';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { ICapabilityAlignmentRepository } from '../../ports/persistence/ICapabilityAlignmentRepository.js';
import type { IFeatureInventoryRepository } from '../../ports/persistence/IFeatureInventoryRepository.js';
import type { IFeaturePrioritizationRepository } from '../../ports/persistence/IFeaturePrioritizationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { IRoadmapRepository } from '../../ports/persistence/IRoadmapRepository.js';
import type { CreateSourceUseCase } from '../product/SourceUseCases.js';
import { UnknownInitiativeError, UnknownProductError } from '../product/ProductErrors.js';
import { RoadmapNotFoundError, RoadmapRevisionNotFoundError } from './RoadmapGenerationErrors.js';

function now(): Instant {
  return createInstant(new Date().toISOString());
}

function sha256(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

export interface LoadedProductRoadmapInputs {
  readonly currentFeatures: readonly CurrentFeatureStalenessSnapshot[];
  readonly coverageInputFeatures: readonly RoadmapCoverageInputFeature[];
  readonly currentPriorities: readonly CurrentPriorityStalenessSnapshot[];
  readonly priorityDeferredByFeatureId: ReadonlyMap<FeatureId, boolean>;
  readonly currentDependencyEdges: readonly FeatureDependencyEdge[];
  readonly currentAlignments: readonly CurrentAlignmentStalenessSnapshot[];
  readonly currentRepositories: readonly RegisteredRepository[];
  readonly pinnedPriorityRevisionMap: Readonly<Record<string, FeaturePriorityRevisionId>>;
  readonly pinnedDependencyEdgeRevisionMap: Readonly<
    Record<string, FeatureDependencyEdgeRevisionId>
  >;
  readonly pinnedAlignmentRevisionMap: Readonly<Record<string, FeatureAlignmentRevisionId>>;
  readonly inputDigest: string;
}

export async function loadProductRoadmapInputs(params: {
  readonly productId: ProductId;
  readonly requirementsRepo: IRequirementsRepository;
  readonly featureInventoryRepo: IFeatureInventoryRepository;
  readonly prioritizationRepo: IFeaturePrioritizationRepository;
  readonly alignmentRepo?: ICapabilityAlignmentRepository;
}): Promise<LoadedProductRoadmapInputs> {
  const { productId, requirementsRepo, featureInventoryRepo, prioritizationRepo, alignmentRepo } =
    params;

  const [features, priorities, dependencyEdges, repositories, alignments] = await Promise.all([
    featureInventoryRepo.listFeatures(productId, { includeArchived: true }),
    prioritizationRepo.listFeaturePriorities(productId),
    prioritizationRepo.listDependencyEdges(productId),
    requirementsRepo.listRegisteredRepositories(productId, { includeArchived: true }),
    alignmentRepo ? alignmentRepo.listAlignments(productId) : Promise.resolve([])
  ]);

  const currentFeatures: CurrentFeatureStalenessSnapshot[] = [];
  const coverageInputFeatures: RoadmapCoverageInputFeature[] = [];
  const activeFeatureIds = new Set<FeatureId>();

  const priorityDeferredByFeatureId = new Map<FeatureId, boolean>();
  const pinnedPriorityRevisionMap: Record<string, FeaturePriorityRevisionId> = {};
  const currentPriorities: CurrentPriorityStalenessSnapshot[] = [];

  for (const p of priorities) {
    priorityDeferredByFeatureId.set(
      p.record.featureId,
      p.activeRevision.priorityTier === 'deferred'
    );
  }

  for (const item of features) {
    const rev = await featureInventoryRepo.getFeatureRevision(productId, item.activeRevisionId);
    const contentDigest = rev?.contentDigest ?? sha256(item.activeRevisionId);
    const isArchived = item.archivedAt !== undefined;
    if (!isArchived) {
      activeFeatureIds.add(item.id);
    }
    currentFeatures.push({
      id: item.id,
      productId: item.scope.productId,
      lifecycleState: item.lifecycleState,
      isArchived,
      activeRevisionId: item.activeRevisionId,
      contentDigest
    });
    coverageInputFeatures.push({
      id: item.id,
      productId: item.scope.productId,
      lifecycleState: item.lifecycleState,
      isArchived,
      revisionId: item.activeRevisionId,
      contentDigest,
      isDeferredByPriority: priorityDeferredByFeatureId.get(item.id) ?? false
    });
  }

  for (const p of priorities) {
    if (activeFeatureIds.has(p.record.featureId)) {
      currentPriorities.push({
        featureId: p.record.featureId,
        activeRevisionId: p.record.activeRevisionId
      });
      pinnedPriorityRevisionMap[p.record.featureId] = p.record.activeRevisionId;
    }
  }

  const pinnedDependencyEdgeRevisionMap: Record<string, FeatureDependencyEdgeRevisionId> = {};
  for (const edge of dependencyEdges) {
    if (edge.status !== 'rejected' && isHardDependencyEdgeType(edge.edgeType)) {
      pinnedDependencyEdgeRevisionMap[edge.id] = edge.activeRevisionId;
    }
  }

  const currentAlignments: CurrentAlignmentStalenessSnapshot[] = [];
  const pinnedAlignmentRevisionMap: Record<string, FeatureAlignmentRevisionId> = {};
  for (const alignment of alignments) {
    if (activeFeatureIds.has(alignment.featureId)) {
      currentAlignments.push({
        featureId: alignment.featureId,
        activeRevisionId: alignment.activeRevisionId
      });
      pinnedAlignmentRevisionMap[alignment.featureId] = alignment.activeRevisionId;
    }
  }

  const inputDigest = sha256(
    JSON.stringify({
      productId,
      features: currentFeatures
        .filter((f) => !f.isArchived)
        .map((f) => ({ id: f.id, rev: f.activeRevisionId, digest: f.contentDigest }))
        .sort((a, b) => a.id.localeCompare(b.id)),
      pinnedPriorityRevisionMap,
      pinnedDependencyEdgeRevisionMap,
      pinnedAlignmentRevisionMap
    })
  );

  return {
    currentFeatures,
    coverageInputFeatures,
    currentPriorities,
    priorityDeferredByFeatureId,
    currentDependencyEdges: dependencyEdges,
    currentAlignments,
    currentRepositories: repositories,
    pinnedPriorityRevisionMap,
    pinnedDependencyEdgeRevisionMap,
    pinnedAlignmentRevisionMap,
    inputDigest
  };
}

export class EvaluateRoadmapStalenessUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly featureInventoryRepo: IFeatureInventoryRepository,
    private readonly prioritizationRepo: IFeaturePrioritizationRepository,
    private readonly alignmentRepo: ICapabilityAlignmentRepository,
    private readonly roadmapRepo: IRoadmapRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    revisionIdRaw: string
  ): Promise<RoadmapStalenessReport> {
    this.authz.authorize(actor, 'product:manage');
    const productId = createProductId(productIdRaw);
    assertNonLegacyProductScope(createProductScope(productId));
    const product = await this.requirementsRepo.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }

    const roadmap = await this.roadmapRepo.getProductRoadmap(productId);
    if (!roadmap) {
      throw new RoadmapNotFoundError(productId);
    }
    const revisionId = createRoadmapRevisionId(revisionIdRaw);
    const revision = await this.roadmapRepo.getRoadmapRevision(productId, revisionId);
    if (!revision) {
      throw new RoadmapRevisionNotFoundError(productId, revisionId);
    }

    const inputs = await loadProductRoadmapInputs({
      productId,
      requirementsRepo: this.requirementsRepo,
      featureInventoryRepo: this.featureInventoryRepo,
      prioritizationRepo: this.prioritizationRepo,
      alignmentRepo: this.alignmentRepo
    });

    return evaluateRoadmapStaleness({
      roadmap,
      revision,
      mode: revision.authority === 'founder-approved' ? 'approved-selection' : 'draft-approval',
      currentFeatures: inputs.currentFeatures,
      currentPriorities: inputs.currentPriorities,
      currentDependencyEdges: inputs.currentDependencyEdges,
      ...(revision.pinnedAlignmentRevisionMap !== undefined
        ? { currentAlignments: inputs.currentAlignments }
        : {}),
      currentRepositories: inputs.currentRepositories,
      evaluatedAt: now()
    });
  }
}

export class EditRoadmapRevisionUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly featureInventoryRepo: IFeatureInventoryRepository,
    private readonly prioritizationRepo: IFeaturePrioritizationRepository,
    private readonly alignmentRepo: ICapabilityAlignmentRepository,
    private readonly roadmapRepo: IRoadmapRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    revisionIdRaw: string,
    input: EditRoadmapRevisionRequest
  ): Promise<{
    readonly roadmap: ProductRoadmap;
    readonly revision: RoadmapRevision;
    readonly staleness: RoadmapStalenessReport;
  }> {
    this.authz.authorize(actor, 'product:manage');
    if (actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        'Editing a roadmap revision requires an authenticated human actor.'
      );
    }
    const productId = createProductId(productIdRaw);
    assertNonLegacyProductScope(createProductScope(productId));
    const product = await this.requirementsRepo.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }

    const roadmap = await this.roadmapRepo.getProductRoadmap(productId);
    if (!roadmap) {
      throw new RoadmapNotFoundError(productId);
    }
    const revisionId = createRoadmapRevisionId(revisionIdRaw);
    const baseRevision = await this.roadmapRepo.getRoadmapRevision(productId, revisionId);
    if (!baseRevision) {
      throw new RoadmapRevisionNotFoundError(productId, revisionId);
    }

    const inputs = await loadProductRoadmapInputs({
      productId,
      requirementsRepo: this.requirementsRepo,
      featureInventoryRepo: this.featureInventoryRepo,
      prioritizationRepo: this.prioritizationRepo,
      alignmentRepo: this.alignmentRepo
    });

    const currentFeatureById = new Map<string, CurrentFeatureStalenessSnapshot>(
      inputs.currentFeatures.map((f) => [f.id, f])
    );

    const epics: RoadmapEpic[] = input.epics.map((e) =>
      createRoadmapEpic({
        ...e,
        featureMappings: e.featureMappings.map((m) => {
          const current = currentFeatureById.get(m.featureId);
          return current
            ? {
                ...m,
                featureRevisionId: current.activeRevisionId,
                featureContentDigest: current.contentDigest
              }
            : m;
        }),
        sourceEvidenceRefs: e.sourceEvidenceRefs.map((ref) =>
          createEvidenceReference(
            createSourceRevisionId(ref.sourceRevisionId),
            createEvidenceLocator(ref.locator)
          )
        )
      })
    );
    const unassignedFeatures: RoadmapUnassignedFeature[] = input.unassignedFeatures.map((u) => {
      const current = currentFeatureById.get(u.featureId);
      return createRoadmapUnassignedFeature(
        current
          ? {
              ...u,
              featureRevisionId: current.activeRevisionId,
              featureContentDigest: current.contentDigest
            }
          : u
      );
    });
    const explicitEpicDependencies: RoadmapEpicDependency[] = input.epicDependencies.map((d) =>
      createRoadmapEpicDependency(d)
    );

    const editedAt = now();
    const result = editRoadmapRevision(roadmap, baseRevision, {
      newRevisionId: createRoadmapRevisionId(`rrev-${randomUUID()}`),
      editedBy: actor.id,
      actorType: actor.actorType,
      editedAt,
      ...(input.changeSummary ? { changeSummary: input.changeSummary } : {}),
      epics,
      unassignedFeatures,
      explicitEpicDependencies,
      activeRepositories: inputs.currentRepositories,
      inputFeatures: inputs.coverageInputFeatures,
      featureDependencyEdges: inputs.currentDependencyEdges,
      inputDigest: inputs.inputDigest,
      pinnedPriorityRevisionMap: inputs.pinnedPriorityRevisionMap,
      pinnedDependencyEdgeRevisionMap: inputs.pinnedDependencyEdgeRevisionMap,
      ...(baseRevision.pinnedAlignmentRevisionMap !== undefined
        ? { pinnedAlignmentRevisionMap: inputs.pinnedAlignmentRevisionMap }
        : {})
    });

    await this.roadmapRepo.appendRoadmapRevision({
      roadmap: result.roadmap,
      newRevision: result.revision,
      expectedVersion: input.expectedVersion ?? roadmap.version
    });

    const staleness = evaluateRoadmapStaleness({
      roadmap: result.roadmap,
      revision: result.revision,
      mode: 'draft-approval',
      currentFeatures: inputs.currentFeatures,
      currentPriorities: inputs.currentPriorities,
      currentDependencyEdges: inputs.currentDependencyEdges,
      ...(result.revision.pinnedAlignmentRevisionMap !== undefined
        ? { currentAlignments: inputs.currentAlignments }
        : {}),
      currentRepositories: inputs.currentRepositories,
      evaluatedAt: editedAt
    });

    return {
      roadmap: result.roadmap,
      revision: result.revision,
      staleness
    };
  }
}

export class ListRoadmapApprovalAuditsUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly roadmapRepo: IRoadmapRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string
  ): Promise<readonly RoadmapApprovalAuditRecord[]> {
    this.authz.authorize(actor, 'product:manage');
    const productId = createProductId(productIdRaw);
    assertNonLegacyProductScope(createProductScope(productId));
    const product = await this.requirementsRepo.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    return this.roadmapRepo.listApprovalAuditRecords(productId);
  }
}

export class SelectRoadmapEpicInitiativeUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly featureInventoryRepo: IFeatureInventoryRepository,
    private readonly prioritizationRepo: IFeaturePrioritizationRepository,
    private readonly alignmentRepo: ICapabilityAlignmentRepository,
    private readonly roadmapRepo: IRoadmapRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    revisionIdRaw: string,
    epicIdRaw: string,
    input: SelectRoadmapEpicInitiativeRequest
  ): Promise<{
    readonly initiative: Initiative;
    readonly selection: InitiativeSelectionRecord;
    readonly reusedExistingInitiative: boolean;
  }> {
    this.authz.authorize(actor, 'product:manage');
    if (actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        'Selecting a roadmap epic initiative requires an authenticated human actor.'
      );
    }
    const productId = createProductId(productIdRaw);
    assertNonLegacyProductScope(createProductScope(productId));
    const product = await this.requirementsRepo.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    assertProductCanInitiateWork(product, 'select roadmap epic initiative');

    const roadmap = await this.roadmapRepo.getProductRoadmap(productId);
    if (!roadmap) {
      throw new RoadmapNotFoundError(productId);
    }
    const revisionId = createRoadmapRevisionId(revisionIdRaw);
    const revision = await this.roadmapRepo.getRoadmapRevision(productId, revisionId);
    if (!revision) {
      throw new RoadmapRevisionNotFoundError(productId, revisionId);
    }

    const epicId = createRoadmapEpicId(epicIdRaw);

    const inputs = await loadProductRoadmapInputs({
      productId,
      requirementsRepo: this.requirementsRepo,
      featureInventoryRepo: this.featureInventoryRepo,
      prioritizationRepo: this.prioritizationRepo,
      alignmentRepo: this.alignmentRepo
    });

    const staleness = evaluateRoadmapStaleness({
      roadmap,
      revision,
      mode: 'approved-selection',
      ...(input.expectedContentDigest !== undefined
        ? { expectedContentDigest: input.expectedContentDigest }
        : {}),
      currentFeatures: inputs.currentFeatures,
      currentPriorities: inputs.currentPriorities,
      currentDependencyEdges: inputs.currentDependencyEdges,
      ...(revision.pinnedAlignmentRevisionMap !== undefined
        ? { currentAlignments: inputs.currentAlignments }
        : {}),
      currentRepositories: inputs.currentRepositories,
      evaluatedAt: now()
    });

    if (revision.authority === 'founder-approved' && staleness.isStale) {
      throw new StaleRoadmapRevisionError(
        `Cannot select epic from stale roadmap revision '${revision.id}': ${staleness.reasons.map((r) => r.message).join('; ')}`,
        staleness.reasons
      );
    }

    const targetEpic = revision.epics.find((e) => e.id === epicId);
    const targetRepo = targetEpic?.targetRepositoryId
      ? inputs.currentRepositories.find((r) => r.id === targetEpic.targetRepositoryId)
      : undefined;

    if (
      targetEpic?.executability === 'executable' &&
      (!targetRepo || targetRepo.productId !== productId || targetRepo.status !== 'ACTIVE')
    ) {
      throw new InvalidRoadmapTargetRepositoryError(
        `Target repository '${targetEpic.targetRepositoryId ?? 'none'}' for epic '${targetEpic.id}' is missing or archived`,
        targetEpic.id,
        targetEpic.targetRepositoryId
      );
    }

    // Check idempotent re-selection for the exact same (revisionId, epicId)
    const existingSelection = await this.roadmapRepo.findInitiativeSelectionByRoadmapEpic(
      productId,
      revision.id,
      epicId
    );
    if (existingSelection) {
      const existingInit = await this.requirementsRepo.getInitiative(
        existingSelection.initiativeId,
        productId
      );
      if (existingInit) {
        return {
          initiative: existingInit,
          selection: existingSelection,
          reusedExistingInitiative: true
        };
      }
    }

    const audits = await this.roadmapRepo.listApprovalAuditRecords(productId);
    const matchingAudit = audits.find((a) => a.approvedRevisionId === revision.id);

    const isReuse =
      input.mode === 'reuse' ||
      input.existingInitiativeId !== undefined ||
      targetEpic?.initiativeBinding === 'existing-initiative';

    let candidateInitId: InitiativeId;
    if (isReuse) {
      const rawReuseInitId = input.existingInitiativeId ?? targetEpic?.initiativeId;
      if (!rawReuseInitId) {
        throw new InitiativeSelectionConflictError(
          'Reusing an existing initiative requires existingInitiativeId or an epic bound to an initiativeId'
        );
      }
      candidateInitId = createInitiativeId(rawReuseInitId);
    } else {
      candidateInitId = createInitiativeId(`init-${randomUUID()}`);
    }

    const validatedSelection = createRoadmapEpicSelectionRecord({
      id: createInitiativeSelectionId(`sel-${randomUUID()}`),
      productId,
      initiativeId: candidateInitId,
      revision,
      epicId,
      targetRepository: targetRepo!,
      ...(matchingAudit ? { roadmapApprovalAuditId: matchingAudit.id } : {}),
      selectedBy: actor.id,
      ...(actor.name ? { selectedByName: actor.name } : {}),
      selectedByActorType: actor.actorType,
      selectedAt: now(),
      ...(input.rationale ? { rationale: input.rationale } : {})
    });

    let initiative: Initiative;
    let reusedExistingInitiative = false;

    if (isReuse) {
      const existing = await this.requirementsRepo.getInitiative(candidateInitId, productId);
      if (!existing) {
        throw new UnknownInitiativeError(candidateInitId, productId);
      }
      if (existing.isLegacy === true) {
        throw new InitiativeSelectionConflictError(
          `Cannot reuse legacy initiative '${existing.id}' for roadmap epic selection`
        );
      }
      if (
        existing.selectedRepositoryId !== undefined &&
        existing.selectedRepositoryId !== targetRepo!.id
      ) {
        throw new InitiativeSelectionConflictError(
          `Existing initiative '${existing.id}' is bound to repository '${existing.selectedRepositoryId}', which conflicts with epic target repository '${targetRepo!.id}'`
        );
      }
      let updated = existing;
      if (updated.lifecycleState === 'DRAFT') {
        updated = transitionInitiativeLifecycle(updated, {
          toState: 'ACTIVE',
          actorId: actor.id,
          owningProduct: product
        });
      } else if (updated.lifecycleState !== 'ACTIVE') {
        throw new InitiativeSelectionConflictError(
          `Cannot reuse initiative '${existing.id}' in lifecycleState '${existing.lifecycleState}'`
        );
      }
      if (updated.selectedRepositoryId === undefined) {
        updated = selectInitiativeRepository(updated, targetRepo!, {
          updatedAt: validatedSelection.selectedAt
        });
      }
      await this.requirementsRepo.updateInitiative(updated);
      initiative = updated;
      reusedExistingInitiative = true;
    } else {
      const baseSlug = (input.slug ?? targetEpic!.epicKey)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '');
      const slugCandidate = baseSlug.length >= 2 ? baseSlug : `epic-${randomUUID().slice(0, 8)}`;
      const existingBySlug = await this.requirementsRepo.getInitiativeBySlug(
        productId,
        slugCandidate
      );
      const finalSlug = existingBySlug
        ? `${slugCandidate}-${randomUUID().slice(0, 6)}`
        : slugCandidate;

      initiative = createInitiative(
        {
          id: candidateInitId,
          productId,
          name: input.name ?? targetEpic!.title,
          slug: finalSlug,
          description: input.description ?? targetEpic!.outcome,
          lifecycleState: 'ACTIVE',
          selectedRepositoryId: targetRepo!.id,
          createdBy: actor.id,
          createdAt: validatedSelection.selectedAt
        },
        {
          product,
          selectedRepository: targetRepo!
        }
      );
      await this.requirementsRepo.saveInitiative(initiative);
    }

    await this.roadmapRepo.saveInitiativeSelection(validatedSelection);

    return {
      initiative,
      selection: validatedSelection,
      reusedExistingInitiative
    };
  }
}

export class ListRoadmapInitiativeSelectionsUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly roadmapRepo: IRoadmapRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string
  ): Promise<readonly InitiativeSelectionRecord[]> {
    this.authz.authorize(actor, 'product:manage');
    const productId = createProductId(productIdRaw);
    assertNonLegacyProductScope(createProductScope(productId));
    const product = await this.requirementsRepo.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    return this.roadmapRepo.listInitiativeSelectionsByProduct(productId);
  }
}

export class GetInitiativeSelectionUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly roadmapRepo: IRoadmapRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    initiativeIdRaw: string
  ): Promise<{
    readonly selection: InitiativeSelectionRecord | null;
    readonly history: readonly InitiativeSelectionRecord[];
  }> {
    this.authz.authorize(actor, 'product:manage');
    const productId = createProductId(productIdRaw);
    assertNonLegacyProductScope(createProductScope(productId));
    const product = await this.requirementsRepo.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    const initiativeId = createInitiativeId(initiativeIdRaw);
    const initiative = await this.requirementsRepo.getInitiative(initiativeId, productId);
    if (!initiative) {
      throw new UnknownInitiativeError(initiativeId, productId);
    }
    const history = await this.roadmapRepo.listInitiativeSelectionsByInitiative(
      productId,
      initiativeId
    );
    return {
      selection: history[0] ?? null,
      history
    };
  }
}

export class CreateDirectEpicInitiativeUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly featureInventoryRepo: IFeatureInventoryRepository,
    private readonly roadmapRepo: IRoadmapRepository,
    private readonly createSourceUseCase: CreateSourceUseCase,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    actor: AuthenticatedActor,
    productIdRaw: string,
    input: CreateDirectEpicInitiativeRequest
  ): Promise<{
    readonly initiative: Initiative;
    readonly selection: InitiativeSelectionRecord;
    readonly intentSourceId?: string;
  }> {
    this.authz.authorize(actor, 'product:manage');
    if (actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        'Creating a direct epic initiative requires an authenticated human actor.'
      );
    }
    const productId = createProductId(productIdRaw);
    assertNonLegacyProductScope(createProductScope(productId));
    const product = await this.requirementsRepo.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    assertProductCanInitiateWork(product, 'create direct epic initiative');

    const repoId = createRegisteredRepositoryId(input.targetRepositoryId);
    const targetRepo = await this.requirementsRepo.getRegisteredRepository(repoId, productId);
    if (!targetRepo || targetRepo.productId !== productId || targetRepo.status !== 'ACTIVE') {
      throw new InvalidRoadmapTargetRepositoryError(
        `Target repository '${repoId}' must be an ACTIVE repository belonging to product '${productId}'`,
        undefined,
        repoId
      );
    }

    const pinnedFeatureRefs = [];
    for (const rawFeatureId of input.featureIds ?? []) {
      const feature = await this.featureInventoryRepo.getFeature(
        productId,
        rawFeatureId as FeatureId
      );
      if (!feature || feature.archivedAt !== undefined) {
        throw new InitiativeSelectionConflictError(
          `Cannot pin missing or archived feature '${rawFeatureId}' to direct epic`
        );
      }
      const rev = await this.featureInventoryRepo.getFeatureRevision(
        productId,
        feature.activeRevisionId
      );
      if (!rev) {
        throw new InitiativeSelectionConflictError(
          `Active revision '${feature.activeRevisionId}' for feature '${feature.id}' not found`
        );
      }
      pinnedFeatureRefs.push({
        featureId: feature.id,
        featureRevisionId: feature.activeRevisionId,
        featureContentDigest: rev.contentDigest,
        roleInEpic: 'primary' as const
      });
    }

    const initiativeId = createInitiativeId(`init-${randomUUID()}`);
    const selectedAt = now();

    const selection = createDirectEpicSelectionRecord({
      id: createInitiativeSelectionId(`sel-${randomUUID()}`),
      productId,
      initiativeId,
      targetRepository: targetRepo,
      founderIntentSummary: input.founderIntentSummary,
      pinnedFeatureRefs,
      selectedBy: actor.id,
      ...(actor.name ? { selectedByName: actor.name } : {}),
      selectedByActorType: actor.actorType,
      selectedAt
    });

    const initiative = createInitiative(
      {
        id: initiativeId,
        productId,
        name: input.name,
        slug: input.slug,
        description: input.description ?? input.founderIntentSummary,
        lifecycleState: 'ACTIVE',
        selectedRepositoryId: targetRepo.id,
        createdBy: actor.id,
        createdAt: selectedAt
      },
      {
        product,
        selectedRepository: targetRepo
      }
    );

    await this.requirementsRepo.saveInitiative(initiative);
    await this.roadmapRepo.saveInitiativeSelection(selection);

    let intentSourceId: string | undefined;
    if (input.createIntentSource !== false) {
      const sourceResult = await this.createSourceUseCase.execute({
        productId,
        initiativeId: initiative.id,
        title: `Direct Epic Intent: ${initiative.name}`,
        category: 'feature-intent',
        description: `Founder direct one-off epic intent for ${targetRepo.repositorySlug}`,
        intakeMethod: 'paste',
        content: input.founderIntentSummary,
        actorId: actor.id
      });
      intentSourceId = sourceResult.source.id;
    }

    return {
      initiative,
      selection,
      ...(intentSourceId !== undefined ? { intentSourceId } : {})
    };
  }
}
