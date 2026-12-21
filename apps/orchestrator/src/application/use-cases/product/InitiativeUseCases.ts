import { randomUUID } from 'node:crypto';
import {
  archiveInitiative,
  assertProductCanInitiateWork,
  createInitiative,
  createInitiativeId,
  createProductId,
  CrossScopeOwnershipError,
  renameInitiative,
  transitionInitiativeLifecycle,
  validateProductSlug,
  type ActorId,
  type Initiative,
  type InitiativeId,
  type InitiativeLifecycleState,
  type Instant,
  type ProductId
} from '@solutions-studio/domain';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import {
  DuplicateInitiativeSlugError,
  UnknownInitiativeError,
  UnknownProductError
} from './ProductErrors.js';

export interface CreateInitiativeInput {
  readonly id?: InitiativeId | string;
  readonly productId: ProductId | string;
  readonly name: string;
  readonly slug: string;
  readonly description?: string;
  readonly lifecycleState?: InitiativeLifecycleState;
  readonly selectedRepositoryId?: string;
  readonly createdBy: ActorId | string;
  readonly createdAt?: Instant;
}

export interface UpdateInitiativeInput {
  readonly productId: ProductId | string;
  readonly initiativeId: InitiativeId | string;
  readonly name?: string;
  readonly description?: string;
  readonly toState?: InitiativeLifecycleState;
  readonly actorId?: ActorId | string;
  readonly rationale?: string;
  readonly updatedAt?: Instant;
}

export interface ArchiveInitiativeInput {
  readonly productId: ProductId | string;
  readonly initiativeId: InitiativeId | string;
  readonly archivedBy: ActorId | string;
  readonly archivedAt?: Instant;
  readonly rationale?: string;
}

export class CreateInitiativeUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: CreateInitiativeInput): Promise<Initiative> {
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    assertProductCanInitiateWork(product, 'create initiative');

    const id = input.id ? createInitiativeId(input.id) : createInitiativeId(`init-${randomUUID()}`);
    const slug = validateProductSlug(input.slug);

    const existingBySlug = await this.repository.getInitiativeBySlug(productId, slug);
    if (existingBySlug) {
      throw new DuplicateInitiativeSlugError(productId, slug);
    }

    const initiative = createInitiative(
      {
        id,
        productId,
        name: input.name,
        slug,
        description: input.description,
        lifecycleState: input.lifecycleState ?? 'ACTIVE',
        selectedRepositoryId: input.selectedRepositoryId,
        createdBy: input.createdBy,
        createdAt: input.createdAt
      },
      { product }
    );

    await this.repository.saveInitiative(initiative);
    return initiative;
  }
}

export class ListInitiativesUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(
    productId: ProductId | string,
    options?: { readonly includeArchived?: boolean }
  ): Promise<readonly Initiative[]> {
    const normalizedProductId = createProductId(productId);
    const product = await this.repository.getProduct(normalizedProductId);
    if (!product) {
      throw new UnknownProductError(normalizedProductId);
    }
    return this.repository.listInitiatives(normalizedProductId, options);
  }
}

export class GetInitiativeUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(
    productId: ProductId | string,
    initiativeId: InitiativeId | string
  ): Promise<Initiative> {
    const normalizedProductId = createProductId(productId);
    const normalizedInitiativeId = createInitiativeId(initiativeId);

    const product = await this.repository.getProduct(normalizedProductId);
    if (!product) {
      throw new UnknownProductError(normalizedProductId);
    }

    const initiative = await this.repository.getInitiative(normalizedInitiativeId);
    if (!initiative) {
      throw new UnknownInitiativeError(normalizedInitiativeId, normalizedProductId);
    }
    if (initiative.productId !== normalizedProductId) {
      throw new CrossScopeOwnershipError(
        `Initiative '${normalizedInitiativeId}' belongs to product '${initiative.productId}', not '${normalizedProductId}'`
      );
    }
    return initiative;
  }
}

export class UpdateInitiativeUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: UpdateInitiativeInput): Promise<Initiative> {
    const normalizedProductId = createProductId(input.productId);
    const normalizedInitiativeId = createInitiativeId(input.initiativeId);

    const product = await this.repository.getProduct(normalizedProductId);
    if (!product) {
      throw new UnknownProductError(normalizedProductId);
    }
    assertProductCanInitiateWork(product, 'update initiative');

    const existing = await this.repository.getInitiative(normalizedInitiativeId);
    if (!existing) {
      throw new UnknownInitiativeError(normalizedInitiativeId, normalizedProductId);
    }
    if (existing.productId !== normalizedProductId) {
      throw new CrossScopeOwnershipError(
        `Initiative '${normalizedInitiativeId}' belongs to product '${existing.productId}', not '${normalizedProductId}'`
      );
    }

    let updated = existing;
    if (input.name !== undefined || input.description !== undefined) {
      updated = renameInitiative(updated, {
        name: input.name,
        description: input.description,
        updatedAt: input.updatedAt
      });
    }

    if (input.toState !== undefined && input.toState !== updated.lifecycleState) {
      updated = transitionInitiativeLifecycle(updated, {
        toState: input.toState,
        actorId: input.actorId,
        transitionedAt: input.updatedAt,
        rationale: input.rationale,
        owningProduct: product
      });
    }

    await this.repository.updateInitiative(updated);
    return updated;
  }
}

export class ArchiveInitiativeUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: ArchiveInitiativeInput): Promise<Initiative> {
    const normalizedProductId = createProductId(input.productId);
    const normalizedInitiativeId = createInitiativeId(input.initiativeId);

    const product = await this.repository.getProduct(normalizedProductId);
    if (!product) {
      throw new UnknownProductError(normalizedProductId);
    }
    assertProductCanInitiateWork(product, 'archive initiative');

    const existing = await this.repository.getInitiative(normalizedInitiativeId);
    if (!existing) {
      throw new UnknownInitiativeError(normalizedInitiativeId, normalizedProductId);
    }
    if (existing.productId !== normalizedProductId) {
      throw new CrossScopeOwnershipError(
        `Initiative '${normalizedInitiativeId}' belongs to product '${existing.productId}', not '${normalizedProductId}'`
      );
    }

    const archived = archiveInitiative(existing, {
      archivedBy: input.archivedBy,
      archivedAt: input.archivedAt,
      rationale: input.rationale
    });

    await this.repository.updateInitiative(archived);
    return archived;
  }
}
