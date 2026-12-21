import type { ActorId, Instant } from '../requirements/ids.js';
import type { ProductId, InitiativeId } from './ids.js';
import { createProductId, createInitiativeId } from './ids.js';
import {
  InvalidScopeError,
  LegacyScopeAssignmentError,
  CrossScopeOwnershipError
} from './errors.js';

export const LEGACY_PRODUCT_ID: ProductId = createProductId('LEGACY-UNSCOPED-PRODUCT');
export const LEGACY_INITIATIVE_ID: InitiativeId = createInitiativeId('LEGACY-UNSCOPED-INITIATIVE');

export interface ProductScope {
  readonly kind: 'product';
  readonly productId: ProductId;
  readonly isLegacy?: boolean;
}

export interface InitiativeScope {
  readonly kind: 'initiative';
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly isLegacy?: boolean;
}

export type PlanningScope = ProductScope | InitiativeScope;

export const LEGACY_PRODUCT_SCOPE: ProductScope = Object.freeze({
  kind: 'product',
  productId: LEGACY_PRODUCT_ID,
  isLegacy: true
});

export const LEGACY_INITIATIVE_SCOPE: InitiativeScope = Object.freeze({
  kind: 'initiative',
  productId: LEGACY_PRODUCT_ID,
  initiativeId: LEGACY_INITIATIVE_ID,
  isLegacy: true
});

export function isReservedLegacyProductId(productId: string): boolean {
  return productId.trim() === LEGACY_PRODUCT_ID;
}

export function isReservedLegacyInitiativeId(initiativeId: string): boolean {
  return initiativeId.trim() === LEGACY_INITIATIVE_ID;
}

export function isLegacyScope(scope: PlanningScope): boolean {
  if (scope.kind === 'product') {
    return scope.productId === LEGACY_PRODUCT_ID;
  }
  return scope.productId === LEGACY_PRODUCT_ID && scope.initiativeId === LEGACY_INITIATIVE_ID;
}

export function createProductScope(
  productId: ProductId | string,
  options?: { readonly isLegacy?: boolean }
): ProductScope {
  const normalizedProductId = createProductId(productId);
  const isReserved = isReservedLegacyProductId(normalizedProductId);

  if (isReserved && options?.isLegacy !== true) {
    throw new LegacyScopeAssignmentError(
      `Reserved legacy product ID '${LEGACY_PRODUCT_ID}' requires isLegacy=true or LEGACY_PRODUCT_SCOPE`
    );
  }
  if (!isReserved && options?.isLegacy === true) {
    throw new InvalidScopeError(
      `Non-legacy product ID '${normalizedProductId}' cannot be marked with isLegacy=true`
    );
  }

  return Object.freeze({
    kind: 'product',
    productId: normalizedProductId,
    ...(isReserved ? { isLegacy: true } : {})
  });
}

export function createInitiativeScope(
  productId: ProductId | string,
  initiativeId: InitiativeId | string,
  options?: { readonly isLegacy?: boolean }
): InitiativeScope {
  const normalizedProductId = createProductId(productId);
  const normalizedInitiativeId = createInitiativeId(initiativeId);
  const productIsLegacy = isReservedLegacyProductId(normalizedProductId);
  const initiativeIsLegacy = isReservedLegacyInitiativeId(normalizedInitiativeId);

  if (productIsLegacy !== initiativeIsLegacy) {
    throw new CrossScopeOwnershipError(
      `Cannot mix legacy and non-legacy identifiers in InitiativeScope (productId='${normalizedProductId}', initiativeId='${normalizedInitiativeId}')`
    );
  }

  if (productIsLegacy && options?.isLegacy !== true) {
    throw new LegacyScopeAssignmentError(
      `Reserved legacy initiative scope requires isLegacy=true or LEGACY_INITIATIVE_SCOPE`
    );
  }

  if (!productIsLegacy && options?.isLegacy === true) {
    throw new InvalidScopeError(
      `Non-legacy initiative scope '${normalizedProductId}/${normalizedInitiativeId}' cannot be marked with isLegacy=true`
    );
  }

  return Object.freeze({
    kind: 'initiative',
    productId: normalizedProductId,
    initiativeId: normalizedInitiativeId,
    ...(productIsLegacy ? { isLegacy: true } : {})
  });
}

export function validatePlanningScope(scope: PlanningScope): PlanningScope {
  if (!scope || typeof scope !== 'object') {
    throw new InvalidScopeError('PlanningScope must be a non-null object');
  }
  if (scope.kind === 'product') {
    return createProductScope(scope.productId, {
      ...(scope.isLegacy !== undefined ? { isLegacy: scope.isLegacy } : {})
    });
  }
  if (scope.kind === 'initiative') {
    return createInitiativeScope(scope.productId, scope.initiativeId, {
      ...(scope.isLegacy !== undefined ? { isLegacy: scope.isLegacy } : {})
    });
  }
  throw new InvalidScopeError(
    `Invalid PlanningScope kind: '${String((scope as { kind?: unknown }).kind)}'`
  );
}

export function resolveProductScope(scope?: ProductScope): ProductScope {
  if (scope === undefined) {
    return LEGACY_PRODUCT_SCOPE;
  }
  if (scope.kind !== 'product') {
    throw new InvalidScopeError(`Expected 'product' scope, received '${String(scope.kind)}'`);
  }
  return createProductScope(scope.productId, {
    ...(scope.isLegacy !== undefined ? { isLegacy: scope.isLegacy } : {})
  });
}

export function resolveInitiativeScope(scope?: InitiativeScope): InitiativeScope {
  if (scope === undefined) {
    return LEGACY_INITIATIVE_SCOPE;
  }
  if (scope.kind !== 'initiative') {
    throw new InvalidScopeError(`Expected 'initiative' scope, received '${String(scope.kind)}'`);
  }
  return createInitiativeScope(scope.productId, scope.initiativeId, {
    ...(scope.isLegacy !== undefined ? { isLegacy: scope.isLegacy } : {})
  });
}

export function resolveRecordScope(
  scope: PlanningScope | undefined,
  defaultKind: 'product' | 'initiative' = 'initiative'
): PlanningScope {
  if (scope === undefined) {
    return defaultKind === 'product' ? LEGACY_PRODUCT_SCOPE : LEGACY_INITIATIVE_SCOPE;
  }
  return validatePlanningScope(scope);
}

export function scopesEqual(left: PlanningScope, right: PlanningScope): boolean {
  if (left.kind !== right.kind) {
    return false;
  }
  if (left.kind === 'product' && right.kind === 'product') {
    return left.productId === right.productId && isLegacyScope(left) === isLegacyScope(right);
  }
  if (left.kind === 'initiative' && right.kind === 'initiative') {
    return (
      left.productId === right.productId &&
      left.initiativeId === right.initiativeId &&
      isLegacyScope(left) === isLegacyScope(right)
    );
  }
  return false;
}

export interface LegacyScopeMigrationTargetProduct {
  readonly id: ProductId;
  readonly lifecycleState: 'ACTIVE' | 'ARCHIVED';
  readonly isLegacy?: boolean;
}

export interface LegacyScopeMigrationTargetInitiative {
  readonly id: InitiativeId;
  readonly productId: ProductId;
  readonly lifecycleState: 'DRAFT' | 'ACTIVE' | 'COMPLETED' | 'ARCHIVED';
  readonly isLegacy?: boolean;
}

export interface LegacyScopeMigrationPlan {
  readonly sourceScope: PlanningScope;
  readonly targetProduct: LegacyScopeMigrationTargetProduct;
  readonly targetInitiative?: LegacyScopeMigrationTargetInitiative;
  readonly preservedEntityIds: readonly string[];
  readonly migratedBy: ActorId;
  readonly migratedAt: Instant;
  readonly rationale: string;
}

/**
 * Validates an explicit operator-driven migration from legacy unscoped records
 * to a target product (and optional initiative). Preserves immutable entity IDs
 * and forbids silent or cross-product assignment.
 */
export function validateLegacyScopeMigration(
  plan: LegacyScopeMigrationPlan
): LegacyScopeMigrationPlan {
  const validatedSource = validatePlanningScope(plan.sourceScope);
  if (!isLegacyScope(validatedSource)) {
    throw new LegacyScopeAssignmentError(
      'Legacy scope migration sourceScope must be a reserved legacy scope'
    );
  }

  if (plan.targetProduct.isLegacy === true || isReservedLegacyProductId(plan.targetProduct.id)) {
    throw new LegacyScopeAssignmentError(
      'Legacy scope migration targetProduct cannot be the reserved legacy product'
    );
  }
  if (plan.targetProduct.lifecycleState !== 'ACTIVE') {
    throw new LegacyScopeAssignmentError(
      `Legacy scope migration targetProduct '${plan.targetProduct.id}' must be ACTIVE (actual: ${plan.targetProduct.lifecycleState})`
    );
  }

  if (validatedSource.kind === 'initiative' && !plan.targetInitiative) {
    throw new LegacyScopeAssignmentError(
      'Migrating legacy initiative-scoped records requires an explicit targetInitiative'
    );
  }

  if (plan.targetInitiative) {
    if (
      plan.targetInitiative.isLegacy === true ||
      isReservedLegacyInitiativeId(plan.targetInitiative.id)
    ) {
      throw new LegacyScopeAssignmentError(
        'Legacy scope migration targetInitiative cannot be the reserved legacy initiative'
      );
    }
    if (plan.targetInitiative.productId !== plan.targetProduct.id) {
      throw new CrossScopeOwnershipError(
        `Migration targetInitiative '${plan.targetInitiative.id}' belongs to product '${plan.targetInitiative.productId}', not targetProduct '${plan.targetProduct.id}'`
      );
    }
    if (plan.targetInitiative.lifecycleState === 'ARCHIVED') {
      throw new LegacyScopeAssignmentError(
        `Legacy scope migration targetInitiative '${plan.targetInitiative.id}' cannot be ARCHIVED`
      );
    }
  }

  if (!plan.preservedEntityIds || plan.preservedEntityIds.length === 0) {
    throw new LegacyScopeAssignmentError(
      'Legacy scope migration must specify at least one preservedEntityId'
    );
  }
  for (const id of plan.preservedEntityIds) {
    if (typeof id !== 'string' || id.trim().length === 0) {
      throw new LegacyScopeAssignmentError(
        'Legacy scope migration preservedEntityIds must not contain empty identifiers'
      );
    }
  }

  if (typeof plan.rationale !== 'string' || plan.rationale.trim().length === 0) {
    throw new LegacyScopeAssignmentError(
      'Legacy scope migration requires a non-empty operator rationale'
    );
  }

  return Object.freeze({
    sourceScope: validatedSource,
    targetProduct: plan.targetProduct,
    ...(plan.targetInitiative ? { targetInitiative: plan.targetInitiative } : {}),
    preservedEntityIds: Object.freeze(plan.preservedEntityIds.map((id) => id.trim())),
    migratedBy: plan.migratedBy,
    migratedAt: plan.migratedAt,
    rationale: plan.rationale.trim()
  });
}
