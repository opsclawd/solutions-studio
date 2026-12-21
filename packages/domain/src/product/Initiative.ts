import type { ActorId, Instant } from '../requirements/ids.js';
import { createActorId, now } from '../requirements/ids.js';
import { DomainError } from '../requirements/errors.js';
import type { InitiativeId, ProductId, RegisteredRepositoryId } from './ids.js';
import { createInitiativeId, createProductId, createRegisteredRepositoryId } from './ids.js';
import {
  LEGACY_INITIATIVE_ID,
  LEGACY_PRODUCT_ID,
  isReservedLegacyInitiativeId,
  isReservedLegacyProductId
} from './Scope.js';
import type { Product } from './Product.js';
import {
  assertProductCanInitiateWork,
  validateProductName,
  validateProductSlug
} from './Product.js';
import type { RegisteredRepository } from './RegisteredRepository.js';
import {
  ArchivedScopeMutationError,
  CrossScopeOwnershipError,
  ImplementationRepositoryRequiredError,
  InvalidInitiativeLifecycleTransitionError,
  LegacyScopeAssignmentError,
  RepositoryProductMismatchError
} from './errors.js';

export const INITIATIVE_LIFECYCLE_STATES = ['DRAFT', 'ACTIVE', 'COMPLETED', 'ARCHIVED'] as const;
export type InitiativeLifecycleState = (typeof INITIATIVE_LIFECYCLE_STATES)[number];

const ALLOWED_INITIATIVE_TRANSITIONS: Readonly<
  Record<InitiativeLifecycleState, readonly InitiativeLifecycleState[]>
> = {
  DRAFT: ['ACTIVE', 'ARCHIVED'],
  ACTIVE: ['COMPLETED', 'ARCHIVED'],
  COMPLETED: ['ARCHIVED'],
  ARCHIVED: []
};

export interface Initiative {
  readonly id: InitiativeId;
  readonly productId: ProductId;
  readonly name: string;
  readonly slug: string;
  readonly description?: string;
  readonly lifecycleState: InitiativeLifecycleState;
  readonly selectedRepositoryId?: RegisteredRepositoryId;
  readonly isLegacy?: boolean;
  readonly createdAt: Instant;
  readonly createdBy: ActorId;
  readonly updatedAt: Instant;
  readonly archivedAt?: Instant;
  readonly archivedBy?: ActorId;
  readonly archiveRationale?: string;
}

export interface CreateInitiativeParams {
  readonly id: InitiativeId | string;
  readonly productId: ProductId | string;
  readonly name: string;
  readonly slug: string;
  readonly description?: string;
  readonly lifecycleState?: InitiativeLifecycleState;
  readonly selectedRepositoryId?: RegisteredRepositoryId | string;
  readonly createdAt?: Instant;
  readonly createdBy: ActorId | string;
  readonly updatedAt?: Instant;
  readonly archivedAt?: Instant;
  readonly archivedBy?: ActorId | string;
  readonly archiveRationale?: string;
}

export function createInitiative(
  params: CreateInitiativeParams,
  context?: {
    readonly product?: Product;
    readonly selectedRepository?: RegisteredRepository;
  }
): Initiative {
  const id = createInitiativeId(params.id);
  const productId = createProductId(params.productId);

  if (isReservedLegacyInitiativeId(id) || isReservedLegacyProductId(productId)) {
    throw new LegacyScopeAssignmentError(
      'Cannot create normal Initiative with reserved legacy identifiers; use createLegacyInitiative() instead'
    );
  }

  if (context?.product !== undefined) {
    if (context.product.id !== productId) {
      throw new CrossScopeOwnershipError(
        `Initiative '${id}' targets product '${productId}' which does not match provided product '${context.product.id}'`
      );
    }
    assertProductCanInitiateWork(context.product, 'create initiative');
  }

  const name = validateProductName(params.name);
  const slug = validateProductSlug(params.slug);
  const lifecycleState = params.lifecycleState ?? 'DRAFT';
  if (!INITIATIVE_LIFECYCLE_STATES.includes(lifecycleState)) {
    throw new DomainError(`Invalid InitiativeLifecycleState: '${String(lifecycleState)}'`);
  }

  const selectedRepositoryId =
    params.selectedRepositoryId !== undefined
      ? createRegisteredRepositoryId(params.selectedRepositoryId)
      : context?.selectedRepository?.id;

  if (context?.selectedRepository !== undefined) {
    if (
      selectedRepositoryId !== undefined &&
      context.selectedRepository.id !== selectedRepositoryId
    ) {
      throw new CrossScopeOwnershipError(
        `Provided selectedRepository '${context.selectedRepository.id}' does not match selectedRepositoryId '${selectedRepositoryId}'`
      );
    }
    if (context.selectedRepository.productId !== productId) {
      throw new RepositoryProductMismatchError(
        context.selectedRepository.id,
        context.selectedRepository.productId,
        id,
        productId
      );
    }
    if (context.selectedRepository.status === 'ARCHIVED') {
      throw new ArchivedScopeMutationError(
        'repository',
        context.selectedRepository.id,
        'select as implementation repository'
      );
    }
  }

  const createdBy = createActorId(params.createdBy);
  const createdAt = params.createdAt ?? now();
  const updatedAt = params.updatedAt ?? createdAt;

  let archivedAt: Instant | undefined;
  let archivedBy: ActorId | undefined;
  let archiveRationale: string | undefined;

  if (lifecycleState === 'ARCHIVED') {
    if (!params.archivedAt) {
      throw new DomainError('Archived initiative must specify archivedAt');
    }
    if (!params.archivedBy) {
      throw new DomainError('Archived initiative must specify archivedBy');
    }
    archivedAt = params.archivedAt;
    archivedBy = createActorId(params.archivedBy);
    archiveRationale =
      params.archiveRationale !== undefined && params.archiveRationale.trim().length > 0
        ? params.archiveRationale.trim()
        : undefined;
  } else if (params.archivedAt !== undefined || params.archivedBy !== undefined) {
    throw new DomainError(
      `Initiative in state '${lifecycleState}' cannot specify archivedAt or archivedBy`
    );
  }

  const description =
    params.description !== undefined && params.description.trim().length > 0
      ? params.description.trim()
      : undefined;

  return Object.freeze({
    id,
    productId,
    name,
    slug,
    ...(description !== undefined ? { description } : {}),
    lifecycleState,
    ...(selectedRepositoryId !== undefined ? { selectedRepositoryId } : {}),
    createdAt,
    createdBy,
    updatedAt,
    ...(archivedAt !== undefined ? { archivedAt } : {}),
    ...(archivedBy !== undefined ? { archivedBy } : {}),
    ...(archiveRationale !== undefined ? { archiveRationale } : {})
  });
}

export function createLegacyInitiative(params?: {
  readonly name?: string;
  readonly description?: string;
  readonly createdAt?: Instant;
  readonly createdBy?: ActorId | string;
}): Initiative {
  const createdAt = params?.createdAt ?? ('2025-01-01T00:00:00.000Z' as Instant);
  const createdBy = createActorId(params?.createdBy ?? 'system:legacy-migration');

  return Object.freeze({
    id: LEGACY_INITIATIVE_ID,
    productId: LEGACY_PRODUCT_ID,
    name: params?.name ? validateProductName(params.name) : 'Legacy Unscoped Initiative',
    slug: 'legacy-unscoped-initiative',
    description:
      params?.description?.trim() ??
      'Explicit read-only container for legacy unscoped initiative records created prior to Initiative scoping.',
    lifecycleState: 'ARCHIVED' as const,
    isLegacy: true,
    createdAt,
    createdBy,
    updatedAt: createdAt,
    archivedAt: createdAt,
    archivedBy: createdBy,
    archiveRationale: 'Legacy unscoped records are read-only until explicitly migrated.'
  });
}

export function renameInitiative(
  initiative: Initiative,
  changes: {
    readonly name?: string;
    readonly description?: string;
    readonly updatedAt?: Instant;
  }
): Initiative {
  if (initiative.lifecycleState === 'ARCHIVED' || initiative.isLegacy === true) {
    throw new ArchivedScopeMutationError('initiative', initiative.id, 'rename');
  }
  const name = changes.name !== undefined ? validateProductName(changes.name) : initiative.name;
  const description =
    changes.description !== undefined
      ? changes.description.trim().length > 0
        ? changes.description.trim()
        : undefined
      : initiative.description;

  return Object.freeze({
    ...initiative,
    name,
    ...(description !== undefined ? { description } : { description: undefined }),
    updatedAt: changes.updatedAt ?? now()
  });
}

export function selectInitiativeRepository(
  initiative: Initiative,
  repository: RegisteredRepository,
  options?: { readonly updatedAt?: Instant }
): Initiative {
  if (initiative.lifecycleState === 'ARCHIVED' || initiative.isLegacy === true) {
    throw new ArchivedScopeMutationError(
      'initiative',
      initiative.id,
      'select implementation repository'
    );
  }
  if (initiative.lifecycleState === 'COMPLETED') {
    throw new InvalidInitiativeLifecycleTransitionError(initiative.id, 'COMPLETED', 'COMPLETED');
  }
  if (repository.productId !== initiative.productId) {
    throw new RepositoryProductMismatchError(
      repository.id,
      repository.productId,
      initiative.id,
      initiative.productId
    );
  }
  if (repository.status === 'ARCHIVED') {
    throw new ArchivedScopeMutationError(
      'repository',
      repository.id,
      'select as implementation repository'
    );
  }

  return Object.freeze({
    ...initiative,
    selectedRepositoryId: repository.id,
    updatedAt: options?.updatedAt ?? now()
  });
}

export function clearInitiativeRepository(
  initiative: Initiative,
  options?: { readonly updatedAt?: Instant }
): Initiative {
  if (initiative.lifecycleState === 'ARCHIVED' || initiative.isLegacy === true) {
    throw new ArchivedScopeMutationError(
      'initiative',
      initiative.id,
      'clear implementation repository'
    );
  }
  if (initiative.lifecycleState === 'COMPLETED') {
    throw new InvalidInitiativeLifecycleTransitionError(initiative.id, 'COMPLETED', 'COMPLETED');
  }

  return Object.freeze({
    ...initiative,
    selectedRepositoryId: undefined,
    updatedAt: options?.updatedAt ?? now()
  });
}

export function transitionInitiativeLifecycle(
  initiative: Initiative,
  params: {
    readonly toState: InitiativeLifecycleState;
    readonly actorId?: ActorId | string;
    readonly transitionedAt?: Instant;
    readonly rationale?: string;
    readonly owningProduct?: Product;
  }
): Initiative {
  if (!INITIATIVE_LIFECYCLE_STATES.includes(params.toState)) {
    throw new DomainError(`Invalid InitiativeLifecycleState: '${String(params.toState)}'`);
  }

  const allowed = ALLOWED_INITIATIVE_TRANSITIONS[initiative.lifecycleState];
  if (!allowed.includes(params.toState)) {
    throw new InvalidInitiativeLifecycleTransitionError(
      initiative.id,
      initiative.lifecycleState,
      params.toState
    );
  }

  if (params.toState === 'ACTIVE' && params.owningProduct !== undefined) {
    if (params.owningProduct.id !== initiative.productId) {
      throw new CrossScopeOwnershipError(
        `Initiative '${initiative.id}' belongs to product '${initiative.productId}', not '${params.owningProduct.id}'`
      );
    }
    assertProductCanInitiateWork(params.owningProduct, 'activate initiative');
  }

  const transitionedAt = params.transitionedAt ?? now();
  if (params.toState === 'ARCHIVED') {
    if (!params.actorId) {
      throw new DomainError('Archiving an initiative requires actorId');
    }
    const archivedBy = createActorId(params.actorId);
    const archiveRationale =
      params.rationale !== undefined && params.rationale.trim().length > 0
        ? params.rationale.trim()
        : undefined;

    return Object.freeze({
      ...initiative,
      lifecycleState: 'ARCHIVED',
      updatedAt: transitionedAt,
      archivedAt: transitionedAt,
      archivedBy,
      ...(archiveRationale !== undefined ? { archiveRationale } : {})
    });
  }

  return Object.freeze({
    ...initiative,
    lifecycleState: params.toState,
    updatedAt: transitionedAt
  });
}

export function archiveInitiative(
  initiative: Initiative,
  params: {
    readonly archivedBy: ActorId | string;
    readonly archivedAt?: Instant;
    readonly rationale?: string;
  }
): Initiative {
  return transitionInitiativeLifecycle(initiative, {
    toState: 'ARCHIVED',
    actorId: params.archivedBy,
    transitionedAt: params.archivedAt,
    rationale: params.rationale
  });
}

/**
 * Enforces pre-compilation invariants:
 * - Initiative must belong to the owning Product.
 * - Product must be ACTIVE and non-legacy.
 * - Initiative must be ACTIVE and non-legacy (archived/completed/draft cannot compile).
 * - Initiative must have selected an ACTIVE RegisteredRepository belonging to the same Product.
 */
export function assertInitiativeReadyForCompilation(
  initiative: Initiative,
  product: Product,
  repository?: RegisteredRepository
): void {
  if (initiative.productId !== product.id) {
    throw new CrossScopeOwnershipError(
      `Initiative '${initiative.id}' belongs to product '${initiative.productId}', not '${product.id}'`
    );
  }

  assertProductCanInitiateWork(product, 'compile initiative');

  if (initiative.lifecycleState === 'ARCHIVED' || initiative.isLegacy === true) {
    throw new ArchivedScopeMutationError('initiative', initiative.id, 'compile');
  }
  if (initiative.lifecycleState !== 'ACTIVE') {
    throw new InvalidInitiativeLifecycleTransitionError(
      initiative.id,
      initiative.lifecycleState,
      'ACTIVE'
    );
  }

  if (!initiative.selectedRepositoryId) {
    throw new ImplementationRepositoryRequiredError(initiative.id);
  }

  if (!repository) {
    throw new ImplementationRepositoryRequiredError(initiative.id);
  }

  if (repository.id !== initiative.selectedRepositoryId) {
    throw new CrossScopeOwnershipError(
      `Provided repository '${repository.id}' does not match initiative '${initiative.id}' selectedRepositoryId '${initiative.selectedRepositoryId}'`
    );
  }

  if (repository.productId !== initiative.productId) {
    throw new RepositoryProductMismatchError(
      repository.id,
      repository.productId,
      initiative.id,
      initiative.productId
    );
  }

  if (repository.status === 'ARCHIVED') {
    throw new ArchivedScopeMutationError('repository', repository.id, 'compile against');
  }
}
