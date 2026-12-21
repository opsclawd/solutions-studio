import type { PolicyConstraintId } from './ids.js';
import type { PlanningScope } from '../product/Scope.js';
import { validatePlanningScope } from '../product/Scope.js';

export interface PolicyConstraint {
  readonly id: PolicyConstraintId;
  readonly scope?: PlanningScope;
}

export function createPolicyConstraint(
  id: PolicyConstraintId,
  options?: { readonly scope?: PlanningScope }
): PolicyConstraint {
  const scope = options?.scope !== undefined ? validatePlanningScope(options.scope) : undefined;
  return Object.freeze({
    id,
    ...(scope !== undefined ? { scope } : {})
  });
}
