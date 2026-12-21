import type { FastifyRequest } from 'fastify';
import {
  ArchivedScopeMutationError,
  assertProductCanInitiateWork,
  createInitiativeId,
  createInitiativeScope,
  createProductId,
  createProductScope,
  CrossScopeOwnershipError,
  InvalidScopeError,
  isReservedLegacyInitiativeId,
  isReservedLegacyProductId,
  LEGACY_INITIATIVE_SCOPE,
  LEGACY_PRODUCT_ID,
  LEGACY_PRODUCT_SCOPE,
  type InitiativeScope,
  type PlanningScope
} from '@solutions-studio/domain';
import type { IRequirementsRepository } from '../application/ports/persistence/IRequirementsRepository.js';
import {
  UnknownInitiativeError,
  UnknownProductError
} from '../application/use-cases/product/ProductErrors.js';

export interface ResolveRequestScopeOptions {
  readonly access: 'read' | 'mutate';
  readonly allowProductScope?: boolean;
}

function readSingleValue(val: unknown, fieldName: string): string | undefined {
  if (val === undefined || val === null) return undefined;
  if (Array.isArray(val)) {
    throw new InvalidScopeError(`Multiple values provided for scope parameter '${fieldName}'`);
  }
  if (typeof val !== 'string') {
    throw new InvalidScopeError(`Invalid type for scope parameter '${fieldName}'`);
  }
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function extractScopeParam(
  request: FastifyRequest,
  headerName: string,
  queryName: string
): string | undefined {
  const fromHeader = readSingleValue(request.headers[headerName], headerName);
  const queryObj = (request.query ?? {}) as Record<string, unknown>;
  const fromQuery = readSingleValue(queryObj[queryName], queryName);

  if (fromHeader !== undefined && fromQuery !== undefined && fromHeader !== fromQuery) {
    throw new InvalidScopeError(
      `Conflicting '${queryName}' values between header '${headerName}' ('${fromHeader}') and query ('${fromQuery}')`
    );
  }
  return fromHeader ?? fromQuery;
}

export async function resolveRequestScope(
  request: FastifyRequest,
  repository: IRequirementsRepository | undefined,
  options: ResolveRequestScopeOptions & { readonly allowProductScope: true }
): Promise<PlanningScope>;
export async function resolveRequestScope(
  request: FastifyRequest,
  repository: IRequirementsRepository | undefined,
  options: ResolveRequestScopeOptions & { readonly allowProductScope?: false }
): Promise<InitiativeScope>;
export async function resolveRequestScope(
  request: FastifyRequest,
  repository: IRequirementsRepository | undefined,
  options: ResolveRequestScopeOptions
): Promise<PlanningScope> {
  const rawProductId = extractScopeParam(request, 'x-product-id', 'productId');
  const rawInitiativeId = extractScopeParam(request, 'x-initiative-id', 'initiativeId');

  // Case 1: No scope provided at all
  if (rawProductId === undefined && rawInitiativeId === undefined) {
    if (options.access === 'mutate') {
      throw new ArchivedScopeMutationError(
        'product',
        LEGACY_PRODUCT_ID,
        'mutate without an explicit active product/initiative scope'
      );
    }
    return options.allowProductScope ? LEGACY_PRODUCT_SCOPE : LEGACY_INITIATIVE_SCOPE;
  }

  // Case 2: Initiative without product
  if (rawProductId === undefined && rawInitiativeId !== undefined) {
    throw new InvalidScopeError(
      `Scope parameter 'initiativeId' requires 'productId' to also be specified`
    );
  }

  // Case 3: Product only
  if (rawProductId !== undefined && rawInitiativeId === undefined) {
    if (!options.allowProductScope) {
      throw new InvalidScopeError(
        `Scope parameter 'initiativeId' is required when 'productId' is specified for this endpoint`
      );
    }
    const productId = createProductId(rawProductId);
    if (isReservedLegacyProductId(productId)) {
      if (options.access === 'mutate') {
        throw new ArchivedScopeMutationError('product', LEGACY_PRODUCT_ID, 'mutate');
      }
      return LEGACY_PRODUCT_SCOPE;
    }
    if (!repository) {
      throw new UnknownProductError(productId);
    }
    const product = await repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    if (options.access === 'mutate') {
      assertProductCanInitiateWork(product, 'mutate');
    }
    return createProductScope(product.id);
  }

  // Case 4: Both productId and initiativeId provided
  const productId = createProductId(rawProductId!);
  const initiativeId = createInitiativeId(rawInitiativeId!);

  if (isReservedLegacyProductId(productId) || isReservedLegacyInitiativeId(initiativeId)) {
    if (isReservedLegacyProductId(productId) !== isReservedLegacyInitiativeId(initiativeId)) {
      throw new CrossScopeOwnershipError(
        `Cannot mix legacy and non-legacy identifiers ('${productId}' / '${initiativeId}')`
      );
    }
    if (options.access === 'mutate') {
      throw new ArchivedScopeMutationError('product', LEGACY_PRODUCT_ID, 'mutate');
    }
    return LEGACY_INITIATIVE_SCOPE;
  }

  if (!repository) {
    throw new UnknownProductError(productId);
  }

  const product = await repository.getProduct(productId);
  if (!product) {
    throw new UnknownProductError(productId);
  }

  const initiative = await repository.getInitiative(initiativeId);
  if (!initiative) {
    throw new UnknownInitiativeError(initiativeId, productId);
  }
  if (initiative.productId !== product.id) {
    throw new CrossScopeOwnershipError(
      `Initiative '${initiative.id}' belongs to product '${initiative.productId}', not '${product.id}'`
    );
  }

  if (options.access === 'mutate') {
    assertProductCanInitiateWork(product, 'mutate');
    if (initiative.lifecycleState === 'ARCHIVED' || initiative.isLegacy === true) {
      throw new ArchivedScopeMutationError('initiative', initiative.id, 'mutate');
    }
  }

  return createInitiativeScope(product.id, initiative.id);
}

export async function resolveInitiativeRequestScope(
  request: FastifyRequest,
  repository: IRequirementsRepository | undefined,
  access: 'read' | 'mutate'
): Promise<InitiativeScope> {
  return resolveRequestScope(request, repository, { access, allowProductScope: false });
}
