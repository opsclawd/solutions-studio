import { randomUUID } from 'node:crypto';
import {
  archiveProduct,
  assertProductCanInitiateWork,
  createProduct,
  createProductId,
  renameProduct,
  validateProductSlug,
  type ActorId,
  type Initiative,
  type Instant,
  type Product,
  type ProductId
} from '@solutions-studio/domain';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import { DuplicateProductSlugError, UnknownProductError } from './ProductErrors.js';

export interface CreateProductInput {
  readonly id?: ProductId | string;
  readonly name: string;
  readonly slug: string;
  readonly description?: string;
  readonly createdBy: ActorId | string;
  readonly createdAt?: Instant;
}

export interface RenameProductInput {
  readonly productId: ProductId | string;
  readonly name?: string;
  readonly description?: string;
  readonly updatedAt?: Instant;
}

export interface ArchiveProductInput {
  readonly productId: ProductId | string;
  readonly archivedBy: ActorId | string;
  readonly archivedAt?: Instant;
  readonly rationale?: string;
}

export class CreateProductUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: CreateProductInput): Promise<Product> {
    const id = input.id ? createProductId(input.id) : createProductId(`prod-${randomUUID()}`);
    const slug = validateProductSlug(input.slug);

    const existingBySlug = await this.repository.getProductBySlug(slug);
    if (existingBySlug) {
      throw new DuplicateProductSlugError(slug);
    }

    const product = createProduct({
      id,
      name: input.name,
      slug,
      description: input.description,
      createdBy: input.createdBy,
      createdAt: input.createdAt
    });

    await this.repository.saveProduct(product);
    return product;
  }
}

export class ListProductsUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(options?: {
    readonly includeArchived?: boolean;
    readonly includeLegacy?: boolean;
  }): Promise<readonly Product[]> {
    return this.repository.listProducts(options);
  }
}

export class GetProductUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(
    productId: ProductId | string
  ): Promise<{ readonly product: Product; readonly initiatives: readonly Initiative[] }> {
    const normalizedId = createProductId(productId);
    const product = await this.repository.getProduct(normalizedId);
    if (!product) {
      throw new UnknownProductError(normalizedId);
    }
    const initiatives = await this.repository.listInitiatives(normalizedId, {
      includeArchived: true
    });
    return { product, initiatives };
  }
}

export class RenameProductUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: RenameProductInput): Promise<Product> {
    const normalizedId = createProductId(input.productId);
    const existing = await this.repository.getProduct(normalizedId);
    if (!existing) {
      throw new UnknownProductError(normalizedId);
    }

    const updated = renameProduct(existing, {
      name: input.name,
      description: input.description,
      updatedAt: input.updatedAt
    });

    await this.repository.updateProduct(updated);
    return updated;
  }
}

export class ArchiveProductUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: ArchiveProductInput): Promise<Product> {
    const normalizedId = createProductId(input.productId);
    const existing = await this.repository.getProduct(normalizedId);
    if (!existing) {
      throw new UnknownProductError(normalizedId);
    }

    assertProductCanInitiateWork(existing, 'archive');

    const archived = archiveProduct(existing, {
      archivedBy: input.archivedBy,
      archivedAt: input.archivedAt,
      rationale: input.rationale
    });

    await this.repository.updateProduct(archived);
    return archived;
  }
}
