import type { InitiativeScope, PlanningScope, ProductScope } from './Scope.js';
import {
  isLegacyScope,
  resolveInitiativeScope,
  resolveProductScope,
  validatePlanningScope
} from './Scope.js';
import type { Initiative } from './Initiative.js';
import type { RegisteredRepository } from './RegisteredRepository.js';
import { CrossScopeOwnershipError, RepositoryProductMismatchError } from './errors.js';

export function assertSameProductScope(
  left: ProductScope | InitiativeScope,
  right: ProductScope | InitiativeScope,
  context: string
): void {
  const validatedLeft = validatePlanningScope(left);
  const validatedRight = validatePlanningScope(right);

  if (isLegacyScope(validatedLeft) !== isLegacyScope(validatedRight)) {
    throw new CrossScopeOwnershipError(
      `${context}: cannot mix legacy and non-legacy scopes ('${validatedLeft.productId}' vs '${validatedRight.productId}')`
    );
  }

  if (validatedLeft.productId !== validatedRight.productId) {
    throw new CrossScopeOwnershipError(
      `${context}: cross-product reference forbidden ('${validatedLeft.productId}' vs '${validatedRight.productId}')`
    );
  }
}

export function assertSameInitiativeScope(
  left: InitiativeScope | undefined,
  right: InitiativeScope | undefined,
  context: string
): InitiativeScope {
  const resolvedLeft = resolveInitiativeScope(left);
  const resolvedRight = resolveInitiativeScope(right);

  assertSameProductScope(resolvedLeft, resolvedRight, context);

  if (resolvedLeft.initiativeId !== resolvedRight.initiativeId) {
    throw new CrossScopeOwnershipError(
      `${context}: cross-initiative reference forbidden ('${resolvedLeft.initiativeId}' vs '${resolvedRight.initiativeId}')`
    );
  }

  return resolvedLeft;
}

/**
 * Product-wide sources are visible to the same product and any initiative within it.
 * Initiative-scoped sources are visible only to that exact initiative.
 */
export function assertSourceVisibleToScope(
  sourceScope: PlanningScope | undefined,
  targetScope: PlanningScope | undefined,
  context = 'Source visibility check'
): void {
  const resolvedTarget =
    targetScope === undefined
      ? resolveInitiativeScope(undefined)
      : validatePlanningScope(targetScope);
  const resolvedSource =
    sourceScope === undefined
      ? resolvedTarget.kind === 'product'
        ? resolveProductScope(undefined)
        : resolveInitiativeScope(undefined)
      : validatePlanningScope(sourceScope);

  assertSameProductScope(resolvedSource, resolvedTarget, context);

  if (resolvedSource.kind === 'initiative') {
    if (resolvedTarget.kind !== 'initiative') {
      throw new CrossScopeOwnershipError(
        `${context}: initiative-scoped source '${resolvedSource.initiativeId}' is not visible at product scope '${resolvedTarget.productId}'`
      );
    }
    if (resolvedSource.initiativeId !== resolvedTarget.initiativeId) {
      throw new CrossScopeOwnershipError(
        `${context}: initiative-scoped source '${resolvedSource.initiativeId}' is not visible to initiative '${resolvedTarget.initiativeId}'`
      );
    }
  }
}

export function assertPolicyConstraintVisibleToInitiative(
  constraintScope: PlanningScope | undefined,
  initiativeScope: InitiativeScope | undefined,
  context = 'PolicyConstraint baseline membership'
): void {
  const resolvedInitiative = resolveInitiativeScope(initiativeScope);
  if (constraintScope === undefined) {
    if (!isLegacyScope(resolvedInitiative)) {
      throw new CrossScopeOwnershipError(
        `${context}: unscoped/legacy policy constraint cannot be included in non-legacy initiative '${resolvedInitiative.initiativeId}'`
      );
    }
    return;
  }

  assertSourceVisibleToScope(constraintScope, resolvedInitiative, context);
}

export function assertProjectionScopeMatchesBaseline(
  projectionScope: InitiativeScope | undefined,
  baselineScope: InitiativeScope | undefined
): InitiativeScope {
  return assertSameInitiativeScope(
    projectionScope,
    baselineScope,
    'Projection scope must match baseline scope'
  );
}

export function assertStoryScopeMatchesBaseline(
  storyScope: InitiativeScope | undefined,
  baselineScope: InitiativeScope | undefined
): InitiativeScope {
  return assertSameInitiativeScope(
    storyScope,
    baselineScope,
    'Story scope must match baseline scope'
  );
}

export function assertFindingScopeMatchesRevisions(
  findingScope: InitiativeScope | undefined,
  revisionScopes: readonly (InitiativeScope | undefined)[]
): InitiativeScope {
  const resolvedFinding = resolveInitiativeScope(findingScope);
  for (const revScope of revisionScopes) {
    assertSameInitiativeScope(
      resolvedFinding,
      revScope,
      'CandidateFinding scope must match affected requirement revision scope'
    );
  }
  return resolvedFinding;
}

export function assertExportMappingScopeMatchesInitiative(
  mappingScope: InitiativeScope | undefined,
  initiative: Initiative,
  targetRepository?: RegisteredRepository
): void {
  const resolvedMapping = resolveInitiativeScope(mappingScope);
  if (resolvedMapping.productId !== initiative.productId) {
    throw new CrossScopeOwnershipError(
      `Export mapping product '${resolvedMapping.productId}' does not match initiative product '${initiative.productId}'`
    );
  }
  if (resolvedMapping.initiativeId !== initiative.id) {
    throw new CrossScopeOwnershipError(
      `Export mapping initiative '${resolvedMapping.initiativeId}' does not match initiative '${initiative.id}'`
    );
  }
  if (targetRepository !== undefined && targetRepository.productId !== initiative.productId) {
    throw new RepositoryProductMismatchError(
      targetRepository.id,
      targetRepository.productId,
      initiative.id,
      initiative.productId
    );
  }
}
