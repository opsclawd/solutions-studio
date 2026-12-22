import crypto, { randomUUID } from 'node:crypto';
import {
  approveArchitecturePolicyException,
  approveArchitecturePolicyRevision,
  archiveProductArchitecturePolicy,
  ArchivedScopeMutationError,
  ArchitecturePolicyExceptionNotFoundError,
  ArchitecturePolicyInvalidStateError,
  ArchitecturePolicyNotFoundError,
  ArchitecturePolicyRevisionNotFoundError,
  buildPreserveExistingPolicyProposalFromSnapshot,
  canonicalJsonStringify,
  createArchitecturePolicyException,
  createArchitecturePolicyExceptionId,
  createArchitecturePolicyId,
  createArchitecturePolicyRevision,
  createArchitecturePolicyRevisionId,
  createInitiativeId,
  createProductArchitecturePolicy,
  createProductId,
  createRegisteredRepositoryId,
  createRepositorySnapshotId,
  CrossScopeOwnershipError,
  getArchitecturePolicyProfileTemplate,
  HumanActorRequiredForApprovalError,
  listArchitecturePolicyProfileTemplates,
  markArchitecturePolicyRevisionArchived,
  now as nowInstant,
  resolveEffectiveArchitecturePolicy,
  revokeArchitecturePolicyException,
  supersedeArchitecturePolicyRevision,
  type ArchitectureExceptionScopeKind,
  type ArchitectureObservedEvidenceRef,
  type ArchitecturePolicyException,
  type ArchitecturePolicyOverrideItem,
  type ArchitecturePolicyProfileKind,
  type ArchitecturePolicyProfileTemplate,
  type ArchitecturePolicyRevision,
  type ArchitecturePolicySpecification,
  type ArchitectureTargetMode,
  type AuthenticatedActor,
  type Instant,
  type Product,
  type ProductArchitecturePolicy,
  type ProductId,
  type RegisteredRepositoryId,
  type ResolvedEffectiveArchitecturePolicy
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type {
  ArchitecturePolicyIdempotencySpec,
  IArchitecturePolicyRepository
} from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import { UnknownInitiativeError, UnknownProductError } from '../product/ProductErrors.js';

export interface ArchitecturePolicyUseCasesDeps {
  readonly architecturePolicyRepo: IArchitecturePolicyRepository;
  readonly requirementsRepo: IRequirementsRepository;
  readonly authorizer: IAuthorizationPolicy;
}

function buildIdempotencySpec(
  operation: string,
  idempotencyKey: string | undefined,
  payload: unknown
): ArchitecturePolicyIdempotencySpec | undefined {
  if (!idempotencyKey || idempotencyKey.trim().length === 0) {
    return undefined;
  }
  const requestDigest = crypto
    .createHash('sha256')
    .update(canonicalJsonStringify(payload))
    .digest('hex');
  return {
    operation,
    idempotencyKey: idempotencyKey.trim(),
    requestDigest
  };
}

async function requireProduct(
  requirementsRepo: IRequirementsRepository,
  productIdRaw: string,
  options?: { readonly requireActive?: boolean; readonly operation?: string }
): Promise<Product> {
  const productId = createProductId(productIdRaw);
  const product = await requirementsRepo.getProduct(productId);
  if (!product) {
    throw new UnknownProductError(productId);
  }
  if (options?.requireActive && product.lifecycleState === 'ARCHIVED') {
    throw new ArchivedScopeMutationError(
      'product',
      productId,
      options.operation ?? 'mutate architecture policy'
    );
  }
  return product;
}

async function verifyRepositoryBelongsToProduct(
  requirementsRepo: IRequirementsRepository,
  productId: ProductId,
  repositoryIdRaw: string
): Promise<RegisteredRepositoryId> {
  const repositoryId = createRegisteredRepositoryId(repositoryIdRaw);
  const repo = await requirementsRepo.getRegisteredRepository(repositoryId, productId);
  if (!repo || repo.productId !== productId) {
    throw new CrossScopeOwnershipError(
      `Repository '${repositoryId}' does not belong to product '${productId}'`
    );
  }
  return repositoryId;
}

export class ListArchitecturePolicyProfilesUseCase {
  constructor(private readonly authorizer: IAuthorizationPolicy) {}

  execute(actor: AuthenticatedActor): readonly ArchitecturePolicyProfileTemplate[] {
    this.authorizer.authorize(actor, 'product:manage');
    return listArchitecturePolicyProfileTemplates();
  }
}

export class ListArchitecturePoliciesUseCase {
  constructor(private readonly deps: ArchitecturePolicyUseCasesDeps) {}

  async execute(input: {
    readonly productId: string;
    readonly includeArchived?: boolean;
    readonly actor: AuthenticatedActor;
  }): Promise<{
    readonly policies: readonly ProductArchitecturePolicy[];
    readonly activePolicy?: ProductArchitecturePolicy;
    readonly activeApprovedRevision?: ArchitecturePolicyRevision;
  }> {
    this.deps.authorizer.authorize(input.actor, 'product:manage');
    const product = await requireProduct(this.deps.requirementsRepo, input.productId);
    const policies = await this.deps.architecturePolicyRepo.listPoliciesForProduct(product.id, {
      includeArchived: input.includeArchived ?? true
    });
    const activePolicy = policies.find((p) => p.lifecycleState === 'ACTIVE');
    const activeApprovedRevision =
      activePolicy && activePolicy.activeApprovedRevisionId
        ? await this.deps.architecturePolicyRepo.findRevisionById(
            product.id,
            activePolicy.id,
            activePolicy.activeApprovedRevisionId
          )
        : undefined;
    return {
      policies,
      ...(activePolicy ? { activePolicy } : {}),
      ...(activeApprovedRevision ? { activeApprovedRevision } : {})
    };
  }
}

export class GetArchitecturePolicyUseCase {
  constructor(private readonly deps: ArchitecturePolicyUseCasesDeps) {}

  async execute(input: {
    readonly productId: string;
    readonly policyId: string;
    readonly actor: AuthenticatedActor;
  }): Promise<{
    readonly policy: ProductArchitecturePolicy;
    readonly revisions: readonly ArchitecturePolicyRevision[];
    readonly exceptions: readonly ArchitecturePolicyException[];
  }> {
    this.deps.authorizer.authorize(input.actor, 'product:manage');
    const product = await requireProduct(this.deps.requirementsRepo, input.productId);
    const policyId = createArchitecturePolicyId(input.policyId);
    const policy = await this.deps.architecturePolicyRepo.findPolicyById(product.id, policyId);
    if (!policy) {
      throw new ArchitecturePolicyNotFoundError(policyId, product.id);
    }
    const [revisions, exceptions] = await Promise.all([
      this.deps.architecturePolicyRepo.listRevisionsForPolicy(product.id, policy.id),
      this.deps.architecturePolicyRepo.listExceptionsForPolicy(product.id, policy.id)
    ]);
    return { policy, revisions, exceptions };
  }
}

export class CreateArchitecturePolicyUseCase {
  constructor(private readonly deps: ArchitecturePolicyUseCasesDeps) {}

  async execute(input: {
    readonly productId: string;
    readonly slug: string;
    readonly name: string;
    readonly profileKind: ArchitecturePolicyProfileKind;
    readonly specification?: ArchitecturePolicySpecification;
    readonly rationale?: string;
    readonly actor: AuthenticatedActor;
    readonly idempotencyKey?: string;
  }): Promise<{
    readonly policy: ProductArchitecturePolicy;
    readonly revision: ArchitecturePolicyRevision;
    readonly replayed: boolean;
  }> {
    this.deps.authorizer.authorize(input.actor, 'policy-constraint:author');
    const product = await requireProduct(this.deps.requirementsRepo, input.productId, {
      requireActive: true,
      operation: 'create architecture policy'
    });

    const template = getArchitecturePolicyProfileTemplate(input.profileKind);
    const specification = input.specification ?? template.defaultSpecification;
    const rationale = input.rationale ?? template.defaultRationale;

    if (specification.applicability.appliesToRepositoryIds) {
      for (const repoId of specification.applicability.appliesToRepositoryIds) {
        await verifyRepositoryBelongsToProduct(this.deps.requirementsRepo, product.id, repoId);
      }
    }

    const idempotency = buildIdempotencySpec('create-policy', input.idempotencyKey, {
      productId: product.id,
      slug: input.slug,
      name: input.name,
      profileKind: input.profileKind,
      specification,
      rationale
    });
    if (idempotency) {
      const replayed = await this.deps.architecturePolicyRepo.findIdempotencyRecord<{
        readonly policy: ProductArchitecturePolicy;
        readonly revision: ArchitecturePolicyRevision;
      }>(product.id, idempotency);
      if (replayed) {
        return { ...replayed, replayed: true };
      }
    }

    const existingActive = await this.deps.architecturePolicyRepo.findActivePolicyForProduct(
      product.id
    );
    if (existingActive) {
      throw new ArchitecturePolicyInvalidStateError(
        `Product '${product.id}' already has active architecture policy '${existingActive.id}'. Create a new revision or archive it first.`
      );
    }

    const createdAt = nowInstant();
    const policyId = createArchitecturePolicyId(`archpol-${randomUUID()}`);
    const revisionId = createArchitecturePolicyRevisionId(`archpolrev-${randomUUID()}`);

    const policy = createProductArchitecturePolicy({
      id: policyId,
      productId: product.id,
      slug: input.slug,
      name: input.name,
      createdBy: input.actor.id,
      createdAt
    });
    const updatedPolicy: ProductArchitecturePolicy = Object.freeze({
      ...policy,
      latestRevisionNumber: 1
    });

    const revision = createArchitecturePolicyRevision({
      id: revisionId,
      policyId: policy.id,
      productId: product.id,
      revisionNumber: 1,
      profileKind: input.profileKind,
      specification,
      rationale,
      createdBy: input.actor.id,
      createdAt
    });

    return this.deps.architecturePolicyRepo.createPolicyWithInitialRevision({
      policy: updatedPolicy,
      revision,
      idempotency
    });
  }
}

export class ProposePreserveExistingArchitecturePolicyUseCase {
  constructor(private readonly deps: ArchitecturePolicyUseCasesDeps) {}

  async execute(input: {
    readonly productId: string;
    readonly repositoryId: string;
    readonly snapshotId?: string;
    readonly policyId?: string;
    readonly slug?: string;
    readonly name?: string;
    readonly rationale?: string;
    readonly actor: AuthenticatedActor;
    readonly idempotencyKey?: string;
  }): Promise<{
    readonly policy: ProductArchitecturePolicy;
    readonly revision: ArchitecturePolicyRevision;
    readonly observedEvidence: ArchitectureObservedEvidenceRef;
    readonly replayed: boolean;
  }> {
    this.deps.authorizer.authorize(input.actor, 'policy-constraint:author');
    const product = await requireProduct(this.deps.requirementsRepo, input.productId, {
      requireActive: true,
      operation: 'propose preserve-existing architecture policy'
    });
    const repositoryId = await verifyRepositoryBelongsToProduct(
      this.deps.requirementsRepo,
      product.id,
      input.repositoryId
    );

    const idempotency = buildIdempotencySpec('propose-preserve-existing', input.idempotencyKey, {
      productId: product.id,
      repositoryId,
      snapshotId: input.snapshotId ?? null,
      policyId: input.policyId ?? null,
      slug: input.slug ?? null,
      name: input.name ?? null,
      rationale: input.rationale ?? null
    });
    if (idempotency) {
      const replayed = await this.deps.architecturePolicyRepo.findIdempotencyRecord<{
        readonly policy: ProductArchitecturePolicy;
        readonly revision: ArchitecturePolicyRevision;
      }>(product.id, idempotency);
      if (replayed) {
        return {
          policy: replayed.policy,
          revision: replayed.revision,
          observedEvidence: replayed.revision.observedEvidence!,
          replayed: true
        };
      }
    }

    const snapshot = input.snapshotId
      ? await this.deps.requirementsRepo.getRepositoryContextSnapshot(
          createRepositorySnapshotId(input.snapshotId),
          product.id
        )
      : await this.deps.requirementsRepo.getLatestRepositoryContextSnapshot(
          product.id,
          repositoryId
        );

    if (!snapshot || snapshot.repositoryId !== repositoryId) {
      throw new ArchitecturePolicyInvalidStateError(
        `No verified repository context snapshot found for repository '${repositoryId}' in product '${product.id}'.`
      );
    }

    const proposal = buildPreserveExistingPolicyProposalFromSnapshot(snapshot, {
      repositoryId,
      snapshotId: snapshot.id
    });
    const rationale = input.rationale ?? proposal.rationale;
    const createdAt = nowInstant();

    const targetPolicy = input.policyId
      ? await this.deps.architecturePolicyRepo.findPolicyById(
          product.id,
          createArchitecturePolicyId(input.policyId)
        )
      : await this.deps.architecturePolicyRepo.findActivePolicyForProduct(product.id);

    if (targetPolicy) {
      if (targetPolicy.lifecycleState === 'ARCHIVED') {
        throw new ArchivedScopeMutationError(
          'product',
          targetPolicy.id,
          'add revision to archived architecture policy'
        );
      }
      const nextRevNumber = targetPolicy.latestRevisionNumber + 1;
      const revision = createArchitecturePolicyRevision({
        id: createArchitecturePolicyRevisionId(`archpolrev-${randomUUID()}`),
        policyId: targetPolicy.id,
        productId: product.id,
        revisionNumber: nextRevNumber,
        ...(targetPolicy.activeApprovedRevisionId
          ? { supersedesRevisionId: targetPolicy.activeApprovedRevisionId }
          : {}),
        profileKind: 'preserve-existing',
        specification: proposal.specification,
        observedEvidence: proposal.observedEvidence,
        rationale,
        createdBy: input.actor.id,
        createdAt
      });
      const updatedPolicy: ProductArchitecturePolicy = Object.freeze({
        ...targetPolicy,
        latestRevisionNumber: nextRevNumber,
        updatedAt: createdAt
      });
      const saved = await this.deps.architecturePolicyRepo.saveRevision({
        policy: updatedPolicy,
        revision,
        idempotency
      });
      return {
        policy: saved.policy,
        revision: saved.revision,
        observedEvidence: proposal.observedEvidence,
        replayed: saved.replayed
      };
    }

    const policyId = createArchitecturePolicyId(`archpol-${randomUUID()}`);
    const slug =
      input.slug ??
      `preserve-existing-${repositoryId.slice(-8).toLowerCase()}`.replace(/[^a-z0-9-]/g, '-');
    const name = input.name ?? `Preserve Existing (${snapshot.repositorySlug})`;

    const policy = createProductArchitecturePolicy({
      id: policyId,
      productId: product.id,
      slug,
      name,
      createdBy: input.actor.id,
      createdAt
    });
    const updatedPolicy: ProductArchitecturePolicy = Object.freeze({
      ...policy,
      latestRevisionNumber: 1
    });
    const revision = createArchitecturePolicyRevision({
      id: createArchitecturePolicyRevisionId(`archpolrev-${randomUUID()}`),
      policyId: policy.id,
      productId: product.id,
      revisionNumber: 1,
      profileKind: 'preserve-existing',
      specification: proposal.specification,
      observedEvidence: proposal.observedEvidence,
      rationale,
      createdBy: input.actor.id,
      createdAt
    });

    const saved = await this.deps.architecturePolicyRepo.createPolicyWithInitialRevision({
      policy: updatedPolicy,
      revision,
      idempotency
    });
    return {
      policy: saved.policy,
      revision: saved.revision,
      observedEvidence: proposal.observedEvidence,
      replayed: saved.replayed
    };
  }
}

export class CreateArchitecturePolicyRevisionUseCase {
  constructor(private readonly deps: ArchitecturePolicyUseCasesDeps) {}

  async execute(input: {
    readonly productId: string;
    readonly policyId: string;
    readonly profileKind?: ArchitecturePolicyProfileKind;
    readonly specification: ArchitecturePolicySpecification;
    readonly rationale: string;
    readonly supersedesRevisionId?: string;
    readonly actor: AuthenticatedActor;
    readonly idempotencyKey?: string;
  }): Promise<{
    readonly policy: ProductArchitecturePolicy;
    readonly revision: ArchitecturePolicyRevision;
    readonly replayed: boolean;
  }> {
    this.deps.authorizer.authorize(input.actor, 'policy-constraint:author');
    const product = await requireProduct(this.deps.requirementsRepo, input.productId, {
      requireActive: true,
      operation: 'create architecture policy revision'
    });
    const policyId = createArchitecturePolicyId(input.policyId);

    const idempotency = buildIdempotencySpec('create-revision', input.idempotencyKey, {
      productId: product.id,
      policyId,
      profileKind: input.profileKind ?? null,
      specification: input.specification,
      rationale: input.rationale,
      supersedesRevisionId: input.supersedesRevisionId ?? null
    });
    if (idempotency) {
      const replayed = await this.deps.architecturePolicyRepo.findIdempotencyRecord<{
        readonly policy: ProductArchitecturePolicy;
        readonly revision: ArchitecturePolicyRevision;
      }>(product.id, idempotency);
      if (replayed) {
        return { ...replayed, replayed: true };
      }
    }

    const policy = await this.deps.architecturePolicyRepo.findPolicyById(product.id, policyId);
    if (!policy) {
      throw new ArchitecturePolicyNotFoundError(policyId, product.id);
    }
    if (policy.lifecycleState === 'ARCHIVED') {
      throw new ArchivedScopeMutationError(
        'product',
        policy.id,
        'create revision on archived architecture policy'
      );
    }

    if (input.specification.applicability.appliesToRepositoryIds) {
      for (const repoId of input.specification.applicability.appliesToRepositoryIds) {
        await verifyRepositoryBelongsToProduct(this.deps.requirementsRepo, product.id, repoId);
      }
    }

    const existingRevisions = await this.deps.architecturePolicyRepo.listRevisionsForPolicy(
      product.id,
      policy.id
    );
    const latestRev = existingRevisions[existingRevisions.length - 1];
    const profileKind = input.profileKind ?? latestRev?.profileKind ?? 'custom';
    const supersedesRevisionId =
      input.supersedesRevisionId ?? policy.activeApprovedRevisionId ?? latestRev?.id;

    const createdAt = nowInstant();
    const nextNumber = Math.max(policy.latestRevisionNumber, latestRev?.revisionNumber ?? 0) + 1;
    const revision = createArchitecturePolicyRevision({
      id: createArchitecturePolicyRevisionId(`archpolrev-${randomUUID()}`),
      policyId: policy.id,
      productId: product.id,
      revisionNumber: nextNumber,
      ...(supersedesRevisionId ? { supersedesRevisionId } : {}),
      profileKind,
      specification: input.specification,
      rationale: input.rationale,
      createdBy: input.actor.id,
      createdAt
    });

    const updatedPolicy: ProductArchitecturePolicy = Object.freeze({
      ...policy,
      latestRevisionNumber: nextNumber,
      updatedAt: createdAt
    });

    return this.deps.architecturePolicyRepo.saveRevision({
      policy: updatedPolicy,
      revision,
      idempotency
    });
  }
}

export class ApproveArchitecturePolicyRevisionUseCase {
  constructor(private readonly deps: ArchitecturePolicyUseCasesDeps) {}

  async execute(input: {
    readonly productId: string;
    readonly policyId: string;
    readonly revisionId: string;
    readonly rationale: string;
    readonly expectedPolicyDigest?: string;
    readonly actor: AuthenticatedActor;
    readonly idempotencyKey?: string;
  }): Promise<{
    readonly policy: ProductArchitecturePolicy;
    readonly revision: ArchitecturePolicyRevision;
    readonly replayed: boolean;
  }> {
    this.deps.authorizer.authorize(input.actor, 'policy-constraint:author');
    if (input.actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        'Approving a product architecture policy requires an authenticated human actor.'
      );
    }

    const product = await requireProduct(this.deps.requirementsRepo, input.productId, {
      requireActive: true,
      operation: 'approve architecture policy revision'
    });
    const policyId = createArchitecturePolicyId(input.policyId);
    const revisionId = createArchitecturePolicyRevisionId(input.revisionId);

    const idempotency = buildIdempotencySpec('approve-revision', input.idempotencyKey, {
      productId: product.id,
      policyId,
      revisionId,
      rationale: input.rationale,
      expectedPolicyDigest: input.expectedPolicyDigest ?? null
    });
    if (idempotency) {
      const replayed = await this.deps.architecturePolicyRepo.findIdempotencyRecord<{
        readonly policy: ProductArchitecturePolicy;
        readonly revision: ArchitecturePolicyRevision;
      }>(product.id, idempotency);
      if (replayed) {
        return { ...replayed, replayed: true };
      }
    }

    const policy = await this.deps.architecturePolicyRepo.findPolicyById(product.id, policyId);
    if (!policy) {
      throw new ArchitecturePolicyNotFoundError(policyId, product.id);
    }
    const revision = await this.deps.architecturePolicyRepo.findRevisionById(
      product.id,
      policyId,
      revisionId
    );
    if (!revision) {
      throw new ArchitecturePolicyRevisionNotFoundError(revisionId, policyId);
    }

    const approvedAt = nowInstant();
    const { policy: updatedPolicy, revision: approvedRevision } = approveArchitecturePolicyRevision(
      policy,
      revision,
      {
        actor: input.actor,
        rationale: input.rationale,
        expectedPolicyDigest: input.expectedPolicyDigest,
        approvedAt
      }
    );

    let supersededRevision: ArchitecturePolicyRevision | undefined;
    if (
      policy.activeApprovedRevisionId &&
      policy.activeApprovedRevisionId !== approvedRevision.id
    ) {
      const prevApproved = await this.deps.architecturePolicyRepo.findRevisionById(
        product.id,
        policy.id,
        policy.activeApprovedRevisionId
      );
      if (prevApproved && prevApproved.status === 'APPROVED') {
        supersededRevision = supersedeArchitecturePolicyRevision(prevApproved);
      }
    }

    return this.deps.architecturePolicyRepo.approveRevisionAtomic({
      policy: updatedPolicy,
      approvedRevision,
      ...(supersededRevision ? { supersededRevision } : {}),
      idempotency
    });
  }
}

export class ArchiveArchitecturePolicyUseCase {
  constructor(private readonly deps: ArchitecturePolicyUseCasesDeps) {}

  async execute(input: {
    readonly productId: string;
    readonly policyId: string;
    readonly rationale: string;
    readonly actor: AuthenticatedActor;
    readonly idempotencyKey?: string;
  }): Promise<{
    readonly policy: ProductArchitecturePolicy;
    readonly replayed: boolean;
  }> {
    this.deps.authorizer.authorize(input.actor, 'policy-constraint:author');
    if (input.actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        'Archiving a product architecture policy requires an authenticated human actor.'
      );
    }

    const product = await requireProduct(this.deps.requirementsRepo, input.productId, {
      requireActive: true,
      operation: 'archive architecture policy'
    });
    const policyId = createArchitecturePolicyId(input.policyId);

    const idempotency = buildIdempotencySpec('archive-policy', input.idempotencyKey, {
      productId: product.id,
      policyId,
      rationale: input.rationale
    });
    if (idempotency) {
      const replayed = await this.deps.architecturePolicyRepo.findIdempotencyRecord<{
        readonly policy: ProductArchitecturePolicy;
      }>(product.id, idempotency);
      if (replayed) {
        return { ...replayed, replayed: true };
      }
    }

    const policy = await this.deps.architecturePolicyRepo.findPolicyById(product.id, policyId);
    if (!policy) {
      throw new ArchitecturePolicyNotFoundError(policyId, product.id);
    }

    const archivedPolicy = archiveProductArchitecturePolicy(policy, {
      actor: input.actor,
      rationale: input.rationale,
      archivedAt: nowInstant()
    });

    const revisions = await this.deps.architecturePolicyRepo.listRevisionsForPolicy(
      product.id,
      policy.id
    );
    const archivedRevisions = revisions
      .filter((r) => r.status === 'APPROVED' || r.status === 'DRAFT')
      .map((r) => markArchitecturePolicyRevisionArchived(r));

    return this.deps.architecturePolicyRepo.archivePolicyAtomic({
      policy: archivedPolicy,
      archivedRevisions,
      idempotency
    });
  }
}

export class CreateArchitecturePolicyExceptionUseCase {
  constructor(private readonly deps: ArchitecturePolicyUseCasesDeps) {}

  async execute(input: {
    readonly productId: string;
    readonly policyId: string;
    readonly basePolicyRevisionId?: string;
    readonly scopeKind: ArchitectureExceptionScopeKind;
    readonly repositoryId?: string;
    readonly initiativeId?: string;
    readonly overrides: readonly ArchitecturePolicyOverrideItem[];
    readonly compatibleWithRepositoryExceptionIds?: readonly string[];
    readonly supersedesRepositoryRuleKeys?: readonly string[];
    readonly applicabilityNotes: string;
    readonly rationale: string;
    readonly expiresAt?: string;
    readonly reviewCondition?: string;
    readonly actor: AuthenticatedActor;
    readonly idempotencyKey?: string;
  }): Promise<{
    readonly exception: ArchitecturePolicyException;
    readonly replayed: boolean;
  }> {
    this.deps.authorizer.authorize(input.actor, 'policy-constraint:author');
    const product = await requireProduct(this.deps.requirementsRepo, input.productId, {
      requireActive: true,
      operation: 'create architecture policy exception'
    });
    const policyId = createArchitecturePolicyId(input.policyId);

    const idempotency = buildIdempotencySpec('create-exception', input.idempotencyKey, {
      productId: product.id,
      policyId,
      basePolicyRevisionId: input.basePolicyRevisionId ?? null,
      scopeKind: input.scopeKind,
      repositoryId: input.repositoryId ?? null,
      initiativeId: input.initiativeId ?? null,
      overrides: input.overrides,
      compatibleWithRepositoryExceptionIds: input.compatibleWithRepositoryExceptionIds ?? null,
      supersedesRepositoryRuleKeys: input.supersedesRepositoryRuleKeys ?? null,
      applicabilityNotes: input.applicabilityNotes,
      rationale: input.rationale,
      expiresAt: input.expiresAt ?? null,
      reviewCondition: input.reviewCondition ?? null
    });
    if (idempotency) {
      const replayed = await this.deps.architecturePolicyRepo.findIdempotencyRecord<{
        readonly exception: ArchitecturePolicyException;
      }>(product.id, idempotency);
      if (replayed) {
        return { ...replayed, replayed: true };
      }
    }

    const policy = await this.deps.architecturePolicyRepo.findPolicyById(product.id, policyId);
    if (!policy) {
      throw new ArchitecturePolicyNotFoundError(policyId, product.id);
    }
    if (policy.lifecycleState === 'ARCHIVED') {
      throw new ArchivedScopeMutationError(
        'product',
        policy.id,
        'create exception on archived architecture policy'
      );
    }

    const targetRevId = input.basePolicyRevisionId
      ? createArchitecturePolicyRevisionId(input.basePolicyRevisionId)
      : policy.activeApprovedRevisionId;
    if (!targetRevId) {
      throw new ArchitecturePolicyInvalidStateError(
        `Policy '${policy.id}' has no active approved revision; approve a revision or specify basePolicyRevisionId.`
      );
    }
    const baseRevision = await this.deps.architecturePolicyRepo.findRevisionById(
      product.id,
      policy.id,
      targetRevId
    );
    if (!baseRevision) {
      throw new ArchitecturePolicyRevisionNotFoundError(targetRevId, policy.id);
    }

    let repositoryId: RegisteredRepositoryId | undefined;
    if (input.repositoryId !== undefined) {
      repositoryId = await verifyRepositoryBelongsToProduct(
        this.deps.requirementsRepo,
        product.id,
        input.repositoryId
      );
    }

    if (input.initiativeId !== undefined) {
      const initId = createInitiativeId(input.initiativeId);
      const initiative = await this.deps.requirementsRepo.getInitiative(initId, product.id);
      if (!initiative || initiative.productId !== product.id) {
        throw new UnknownInitiativeError(initId, product.id);
      }
    }

    const exception = createArchitecturePolicyException({
      id: createArchitecturePolicyExceptionId(`archpolexc-${randomUUID()}`),
      policyId: policy.id,
      productId: product.id,
      basePolicyRevisionId: baseRevision.id,
      basePolicyDigest: baseRevision.policyDigest,
      scopeKind: input.scopeKind,
      ...(repositoryId ? { repositoryId } : {}),
      ...(input.initiativeId ? { initiativeId: input.initiativeId } : {}),
      overrides: input.overrides,
      ...(input.compatibleWithRepositoryExceptionIds
        ? { compatibleWithRepositoryExceptionIds: input.compatibleWithRepositoryExceptionIds }
        : {}),
      ...(input.supersedesRepositoryRuleKeys
        ? { supersedesRepositoryRuleKeys: input.supersedesRepositoryRuleKeys }
        : {}),
      applicabilityNotes: input.applicabilityNotes,
      rationale: input.rationale,
      ...(input.expiresAt ? { expiresAt: input.expiresAt } : {}),
      ...(input.reviewCondition ? { reviewCondition: input.reviewCondition } : {}),
      createdBy: input.actor.id,
      createdAt: nowInstant()
    });

    return this.deps.architecturePolicyRepo.saveException({
      exception,
      idempotency
    });
  }
}

export class ApproveArchitecturePolicyExceptionUseCase {
  constructor(private readonly deps: ArchitecturePolicyUseCasesDeps) {}

  async execute(input: {
    readonly productId: string;
    readonly policyId: string;
    readonly exceptionId: string;
    readonly rationale: string;
    readonly expectedExceptionDigest?: string;
    readonly actor: AuthenticatedActor;
    readonly idempotencyKey?: string;
  }): Promise<{
    readonly exception: ArchitecturePolicyException;
    readonly replayed: boolean;
  }> {
    this.deps.authorizer.authorize(input.actor, 'policy-constraint:author');
    if (input.actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        'Approving an architecture policy exception requires an authenticated human actor.'
      );
    }

    const product = await requireProduct(this.deps.requirementsRepo, input.productId, {
      requireActive: true,
      operation: 'approve architecture policy exception'
    });
    const policyId = createArchitecturePolicyId(input.policyId);
    const exceptionId = createArchitecturePolicyExceptionId(input.exceptionId);

    const idempotency = buildIdempotencySpec('approve-exception', input.idempotencyKey, {
      productId: product.id,
      policyId,
      exceptionId,
      rationale: input.rationale,
      expectedExceptionDigest: input.expectedExceptionDigest ?? null
    });
    if (idempotency) {
      const replayed = await this.deps.architecturePolicyRepo.findIdempotencyRecord<{
        readonly exception: ArchitecturePolicyException;
      }>(product.id, idempotency);
      if (replayed) {
        return { ...replayed, replayed: true };
      }
    }

    const policy = await this.deps.architecturePolicyRepo.findPolicyById(product.id, policyId);
    if (!policy) {
      throw new ArchitecturePolicyNotFoundError(policyId, product.id);
    }
    const existing = await this.deps.architecturePolicyRepo.findExceptionById(
      product.id,
      policyId,
      exceptionId
    );
    if (!existing) {
      throw new ArchitecturePolicyExceptionNotFoundError(exceptionId, policyId);
    }
    if (policy.activeApprovedRevisionId !== existing.basePolicyRevisionId) {
      throw new ArchitecturePolicyInvalidStateError(
        `Exception '${existing.id}' is pinned to revision '${existing.basePolicyRevisionId}', which is not the active approved revision '${policy.activeApprovedRevisionId ?? 'none'}'.`
      );
    }

    const approved = approveArchitecturePolicyException(existing, {
      actor: input.actor,
      rationale: input.rationale,
      expectedExceptionDigest: input.expectedExceptionDigest,
      approvedAt: nowInstant()
    });

    return this.deps.architecturePolicyRepo.updateExceptionAtomic({
      exception: approved,
      idempotency
    });
  }
}

export class RevokeArchitecturePolicyExceptionUseCase {
  constructor(private readonly deps: ArchitecturePolicyUseCasesDeps) {}

  async execute(input: {
    readonly productId: string;
    readonly policyId: string;
    readonly exceptionId: string;
    readonly rationale: string;
    readonly actor: AuthenticatedActor;
    readonly idempotencyKey?: string;
  }): Promise<{
    readonly exception: ArchitecturePolicyException;
    readonly replayed: boolean;
  }> {
    this.deps.authorizer.authorize(input.actor, 'policy-constraint:author');
    if (input.actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        'Revoking an architecture policy exception requires an authenticated human actor.'
      );
    }

    const product = await requireProduct(this.deps.requirementsRepo, input.productId, {
      requireActive: true,
      operation: 'revoke architecture policy exception'
    });
    const policyId = createArchitecturePolicyId(input.policyId);
    const exceptionId = createArchitecturePolicyExceptionId(input.exceptionId);

    const idempotency = buildIdempotencySpec('revoke-exception', input.idempotencyKey, {
      productId: product.id,
      policyId,
      exceptionId,
      rationale: input.rationale
    });
    if (idempotency) {
      const replayed = await this.deps.architecturePolicyRepo.findIdempotencyRecord<{
        readonly exception: ArchitecturePolicyException;
      }>(product.id, idempotency);
      if (replayed) {
        return { ...replayed, replayed: true };
      }
    }

    const existing = await this.deps.architecturePolicyRepo.findExceptionById(
      product.id,
      policyId,
      exceptionId
    );
    if (!existing) {
      throw new ArchitecturePolicyExceptionNotFoundError(exceptionId, policyId);
    }

    const revoked = revokeArchitecturePolicyException(existing, {
      actor: input.actor,
      rationale: input.rationale,
      revokedAt: nowInstant()
    });

    return this.deps.architecturePolicyRepo.updateExceptionAtomic({
      exception: revoked,
      idempotency
    });
  }
}

export class ResolveEffectiveArchitecturePolicyUseCase {
  constructor(private readonly deps: ArchitecturePolicyUseCasesDeps) {}

  async execute(input: {
    readonly productId: string;
    readonly initiativeId?: string;
    readonly repositoryId?: string;
    readonly targetMode?: ArchitectureTargetMode;
    readonly now?: Instant;
    readonly actor: AuthenticatedActor;
  }): Promise<ResolvedEffectiveArchitecturePolicy> {
    this.deps.authorizer.authorize(input.actor, 'product:manage');
    const product = await requireProduct(this.deps.requirementsRepo, input.productId);

    let repositoryId: RegisteredRepositoryId | undefined;
    if (input.repositoryId !== undefined) {
      repositoryId = await verifyRepositoryBelongsToProduct(
        this.deps.requirementsRepo,
        product.id,
        input.repositoryId
      );
    }

    const initiativeId =
      input.initiativeId !== undefined ? createInitiativeId(input.initiativeId) : undefined;
    if (initiativeId !== undefined) {
      const initiative = await this.deps.requirementsRepo.getInitiative(initiativeId, product.id);
      if (!initiative || initiative.productId !== product.id) {
        throw new UnknownInitiativeError(initiativeId, product.id);
      }
    }

    const policy = await this.deps.architecturePolicyRepo.findActivePolicyForProduct(product.id);
    const revisions = policy
      ? await this.deps.architecturePolicyRepo.listRevisionsForPolicy(product.id, policy.id)
      : [];
    const exceptions = policy
      ? await this.deps.architecturePolicyRepo.listExceptionsForPolicy(product.id, policy.id)
      : [];

    return resolveEffectiveArchitecturePolicy({
      productId: product.id,
      target: {
        ...(input.targetMode ? { mode: input.targetMode } : {}),
        ...(repositoryId ? { repositoryId } : {})
      },
      ...(initiativeId ? { initiativeId } : {}),
      policy,
      revisions,
      exceptions,
      now: input.now ?? nowInstant()
    });
  }
}
