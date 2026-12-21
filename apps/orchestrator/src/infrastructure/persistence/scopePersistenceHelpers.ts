import { createHash } from 'node:crypto';
import {
  assertSourceVisibleToScope,
  createBinaryEvidenceDescriptor,
  createInitiativeScope,
  createProductScope,
  InvalidScopeError,
  isReservedLegacyProductId,
  LEGACY_INITIATIVE_SCOPE,
  LEGACY_PRODUCT_SCOPE,
  resolveInitiativeScope,
  resolveRecordScope,
  scopesEqual,
  validatePlanningScope,
  type InitiativeScope,
  type PlanningScope
} from '@solutions-studio/domain';
import type { ScopedBinaryObjectRecord } from '../../application/ports/persistence/IRequirementsRepository.js';

export function resolveEffectiveInitiativeScope(scope?: InitiativeScope): InitiativeScope {
  return resolveInitiativeScope(scope);
}

export function resolveEffectivePlanningScope(
  scope?: PlanningScope,
  defaultKind: 'product' | 'initiative' = 'product'
): PlanningScope {
  return resolveRecordScope(scope, defaultKind);
}

export function planningScopeToColumns(
  scope?: PlanningScope,
  defaultKind: 'product' | 'initiative' = 'product'
): {
  readonly productId: string;
  readonly initiativeId: string | null;
  readonly scopeKind: 'product' | 'initiative';
  readonly planningScope: PlanningScope;
} {
  const resolved = resolveRecordScope(scope, defaultKind);
  if (resolved.kind === 'initiative') {
    return {
      productId: resolved.productId,
      initiativeId: resolved.initiativeId,
      scopeKind: 'initiative',
      planningScope: resolved
    };
  }
  return {
    productId: resolved.productId,
    initiativeId: null,
    scopeKind: 'product',
    planningScope: resolved
  };
}

export function columnsToPlanningScope(
  productId?: string | null,
  initiativeId?: string | null,
  scopeKind?: string | null
): PlanningScope {
  if (!productId) {
    return LEGACY_PRODUCT_SCOPE;
  }
  const isLegacy = isReservedLegacyProductId(productId);
  if (scopeKind === 'initiative' && initiativeId) {
    return createInitiativeScope(
      productId,
      initiativeId,
      isLegacy ? { isLegacy: true } : undefined
    );
  }
  return createProductScope(productId, isLegacy ? { isLegacy: true } : undefined);
}

export function columnsToInitiativeScope(
  productId?: string | null,
  initiativeId?: string | null
): InitiativeScope {
  if (!productId || !initiativeId) {
    return LEGACY_INITIATIVE_SCOPE;
  }
  const isLegacy = isReservedLegacyProductId(productId);
  return createInitiativeScope(productId, initiativeId, isLegacy ? { isLegacy: true } : undefined);
}

export function isPlanningScopeVisible(
  recordScope: PlanningScope | undefined,
  queryScope: PlanningScope
): boolean {
  try {
    assertSourceVisibleToScope(recordScope, queryScope);
    return true;
  } catch {
    return false;
  }
}

export function isInitiativeScopeMatch(
  recordScope: InitiativeScope | undefined,
  queryScope: InitiativeScope
): boolean {
  const left = resolveInitiativeScope(recordScope);
  const right = resolveInitiativeScope(queryScope);
  return scopesEqual(left, right);
}

export function validateScopedBinaryObjectRecordAndContent(
  record: ScopedBinaryObjectRecord,
  content: Uint8Array
): void {
  const scope: PlanningScope =
    record.scopeKind === 'initiative'
      ? createInitiativeScope(
          record.productId,
          record.initiativeId ?? '',
          isReservedLegacyProductId(record.productId) ? { isLegacy: true } : undefined
        )
      : createProductScope(
          record.productId,
          isReservedLegacyProductId(record.productId) ? { isLegacy: true } : undefined
        );

  validatePlanningScope(scope);

  if (record.scopeKind === 'product' && record.initiativeId !== undefined) {
    throw new InvalidScopeError(
      `Product-scoped binary object '${record.id}' cannot specify initiativeId`
    );
  }
  if (record.scopeKind === 'initiative' && !record.initiativeId) {
    throw new InvalidScopeError(
      `Initiative-scoped binary object '${record.id}' requires initiativeId`
    );
  }
  if (record.artifactKind === 'product-design-system' && record.scopeKind !== 'product') {
    throw new InvalidScopeError(
      `artifactKind 'product-design-system' requires scopeKind='product'`
    );
  }
  if (record.artifactKind === 'initiative-design-package' && record.scopeKind !== 'initiative') {
    throw new InvalidScopeError(
      `artifactKind 'initiative-design-package' requires scopeKind='initiative'`
    );
  }

  const expectedPrefix =
    record.scopeKind === 'product'
      ? `products/${record.productId}/objects/`
      : `products/${record.productId}/initiatives/${record.initiativeId}/`;

  if (!record.objectKey.startsWith(expectedPrefix)) {
    throw new InvalidScopeError(
      `Scoped binary objectKey '${record.objectKey}' must start with '${expectedPrefix}'`
    );
  }
  if (
    record.scopeKind === 'product' &&
    record.objectKey.startsWith(`products/${record.productId}/initiatives/`)
  ) {
    throw new InvalidScopeError(
      `Product-scoped binary objectKey '${record.objectKey}' cannot reside under initiatives/ namespace`
    );
  }

  const measuredHash = createHash('sha256').update(content).digest('hex');
  if (content.byteLength !== record.byteCount) {
    throw new InvalidScopeError(
      `Scoped binary object '${record.id}' byteCount mismatch: declared ${record.byteCount}, measured ${content.byteLength}`
    );
  }
  if (measuredHash !== record.contentHash) {
    throw new InvalidScopeError(
      `Scoped binary object '${record.id}' contentHash mismatch: declared ${record.contentHash}, measured ${measuredHash}`
    );
  }

  createBinaryEvidenceDescriptor({
    objectKey: record.objectKey,
    originalPath: record.originalPath,
    mimeType: record.mimeType,
    byteCount: record.byteCount,
    contentHash: record.contentHash
  });
}

export function buildRelocatedBinaryObjectKey(
  record: ScopedBinaryObjectRecord,
  targetProductId: string,
  targetInitiativeId?: string
): string {
  if (record.scopeKind === 'product') {
    const oldPrefix = `products/${record.productId}/objects/`;
    const suffix = record.objectKey.startsWith(oldPrefix)
      ? record.objectKey.slice(oldPrefix.length)
      : record.id;
    return `products/${targetProductId}/objects/${suffix}`;
  }
  if (!targetInitiativeId) {
    throw new InvalidScopeError(
      'Relocating initiative-scoped binary object requires targetInitiativeId'
    );
  }
  const oldPrefix = `products/${record.productId}/initiatives/${record.initiativeId}/`;
  const suffix = record.objectKey.startsWith(oldPrefix)
    ? record.objectKey.slice(oldPrefix.length)
    : record.id;
  return `products/${targetProductId}/initiatives/${targetInitiativeId}/${suffix}`;
}
