import type { ActorId, Instant } from '../requirements/ids.js';
import { createActorId, now } from '../requirements/ids.js';
import { DomainError } from '../requirements/errors.js';
import type { ProductId } from './ids.js';
import { createProductId } from './ids.js';
import { LEGACY_PRODUCT_ID, isReservedLegacyProductId } from './Scope.js';
import {
  ArchivedScopeMutationError,
  InvalidProductLifecycleTransitionError,
  LegacyScopeAssignmentError
} from './errors.js';

export const PRODUCT_LIFECYCLE_STATES = ['ACTIVE', 'ARCHIVED'] as const;
export type ProductLifecycleState = (typeof PRODUCT_LIFECYCLE_STATES)[number];

const PRODUCT_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;
const MAX_PRODUCT_NAME_LENGTH = 200;
const MAX_PRODUCT_SLUG_LENGTH = 100;

export function validateProductName(name: string): string {
  if (typeof name !== 'string' || name.trim().length === 0) {
    throw new DomainError('Product name must be a non-empty string');
  }
  const trimmed = name.trim();
  if (trimmed.length > MAX_PRODUCT_NAME_LENGTH) {
    throw new DomainError(`Product name must not exceed ${MAX_PRODUCT_NAME_LENGTH} characters`);
  }
  if (CONTROL_CHAR_REGEX.test(trimmed)) {
    throw new DomainError('Product name must not contain ASCII control characters');
  }
  return trimmed;
}

export function validateProductSlug(slug: string): string {
  if (typeof slug !== 'string' || slug.trim().length === 0) {
    throw new DomainError('Product slug must be a non-empty string');
  }
  const trimmed = slug.trim();
  if (trimmed.length > MAX_PRODUCT_SLUG_LENGTH) {
    throw new DomainError(`Product slug must not exceed ${MAX_PRODUCT_SLUG_LENGTH} characters`);
  }
  if (!PRODUCT_SLUG_REGEX.test(trimmed)) {
    throw new DomainError(
      `Product slug '${trimmed}' must be lowercase alphanumeric segments separated by single hyphens`
    );
  }
  return trimmed;
}

export interface Product {
  readonly id: ProductId;
  readonly name: string;
  readonly slug: string;
  readonly description?: string;
  readonly lifecycleState: ProductLifecycleState;
  readonly isLegacy?: boolean;
  readonly createdAt: Instant;
  readonly createdBy: ActorId;
  readonly updatedAt: Instant;
  readonly archivedAt?: Instant;
  readonly archivedBy?: ActorId;
  readonly archiveRationale?: string;
}

export interface CreateProductParams {
  readonly id: ProductId | string;
  readonly name: string;
  readonly slug: string;
  readonly description?: string;
  readonly lifecycleState?: ProductLifecycleState;
  readonly createdAt?: Instant;
  readonly createdBy: ActorId | string;
  readonly updatedAt?: Instant;
  readonly archivedAt?: Instant;
  readonly archivedBy?: ActorId | string;
  readonly archiveRationale?: string;
}

export function createProduct(params: CreateProductParams): Product {
  const id = createProductId(params.id);
  if (isReservedLegacyProductId(id)) {
    throw new LegacyScopeAssignmentError(
      `Cannot create normal Product with reserved legacy ID '${LEGACY_PRODUCT_ID}'; use createLegacyProduct() instead`
    );
  }

  const name = validateProductName(params.name);
  const slug = validateProductSlug(params.slug);
  const lifecycleState = params.lifecycleState ?? 'ACTIVE';
  if (!PRODUCT_LIFECYCLE_STATES.includes(lifecycleState)) {
    throw new DomainError(`Invalid ProductLifecycleState: '${String(lifecycleState)}'`);
  }

  const createdBy = createActorId(params.createdBy);
  const createdAt = params.createdAt ?? now();
  const updatedAt = params.updatedAt ?? createdAt;

  let archivedAt: Instant | undefined;
  let archivedBy: ActorId | undefined;
  let archiveRationale: string | undefined;

  if (lifecycleState === 'ARCHIVED') {
    if (!params.archivedAt) {
      throw new DomainError('Archived product must specify archivedAt');
    }
    if (!params.archivedBy) {
      throw new DomainError('Archived product must specify archivedBy');
    }
    archivedAt = params.archivedAt;
    archivedBy = createActorId(params.archivedBy);
    archiveRationale =
      params.archiveRationale !== undefined && params.archiveRationale.trim().length > 0
        ? params.archiveRationale.trim()
        : undefined;
  } else if (params.archivedAt !== undefined || params.archivedBy !== undefined) {
    throw new DomainError('ACTIVE product cannot specify archivedAt or archivedBy');
  }

  const description =
    params.description !== undefined && params.description.trim().length > 0
      ? params.description.trim()
      : undefined;

  return Object.freeze({
    id,
    name,
    slug,
    ...(description !== undefined ? { description } : {}),
    lifecycleState,
    createdAt,
    createdBy,
    updatedAt,
    ...(archivedAt !== undefined ? { archivedAt } : {}),
    ...(archivedBy !== undefined ? { archivedBy } : {}),
    ...(archiveRationale !== undefined ? { archiveRationale } : {})
  });
}

export function createLegacyProduct(params?: {
  readonly name?: string;
  readonly description?: string;
  readonly createdAt?: Instant;
  readonly createdBy?: ActorId | string;
}): Product {
  const createdAt = params?.createdAt ?? ('2025-01-01T00:00:00.000Z' as Instant);
  const createdBy = createActorId(params?.createdBy ?? 'system:legacy-migration');

  return Object.freeze({
    id: LEGACY_PRODUCT_ID,
    name: params?.name ? validateProductName(params.name) : 'Legacy Unscoped Product',
    slug: 'legacy-unscoped-product',
    description:
      params?.description?.trim() ??
      'Explicit read-only container for legacy unscoped planning records created prior to Product scoping.',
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

export function assertProductCanInitiateWork(
  product: Product,
  operation = 'initiate new work'
): void {
  if (product.lifecycleState === 'ARCHIVED' || product.isLegacy === true) {
    throw new ArchivedScopeMutationError('product', product.id, operation);
  }
}

export function renameProduct(
  product: Product,
  changes: {
    readonly name?: string;
    readonly description?: string;
    readonly updatedAt?: Instant;
  }
): Product {
  assertProductCanInitiateWork(product, 'rename');

  const name = changes.name !== undefined ? validateProductName(changes.name) : product.name;
  const description =
    changes.description !== undefined
      ? changes.description.trim().length > 0
        ? changes.description.trim()
        : undefined
      : product.description;

  return Object.freeze({
    ...product,
    name,
    ...(description !== undefined ? { description } : { description: undefined }),
    updatedAt: changes.updatedAt ?? now()
  });
}

export function archiveProduct(
  product: Product,
  params: {
    readonly archivedBy: ActorId | string;
    readonly archivedAt?: Instant;
    readonly rationale?: string;
  }
): Product {
  if (product.lifecycleState === 'ARCHIVED') {
    throw new InvalidProductLifecycleTransitionError(product.id, 'ARCHIVED', 'ARCHIVED');
  }
  const archivedBy = createActorId(params.archivedBy);
  const archivedAt = params.archivedAt ?? now();
  const archiveRationale =
    params.rationale !== undefined && params.rationale.trim().length > 0
      ? params.rationale.trim()
      : undefined;

  return Object.freeze({
    ...product,
    lifecycleState: 'ARCHIVED',
    updatedAt: archivedAt,
    archivedAt,
    archivedBy,
    ...(archiveRationale !== undefined ? { archiveRationale } : {})
  });
}
