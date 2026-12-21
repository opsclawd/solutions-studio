import type { RequirementId } from './ids.js';
import type { InitiativeScope } from '../product/Scope.js';
import { resolveInitiativeScope } from '../product/Scope.js';

export const REQUIREMENT_CATEGORIES = [
  'actors-permissions',
  'business-rule',
  'lifecycle-state',
  'data-constraint',
  'integration',
  'failure-behavior',
  'exception',
  'nfr'
] as const;

export type RequirementCategory = (typeof REQUIREMENT_CATEGORIES)[number];

export interface Requirement {
  readonly id: RequirementId;
  readonly scope?: InitiativeScope;
}

export function createRequirement(
  id: RequirementId,
  options?: { readonly scope?: InitiativeScope }
): Requirement {
  const scope = options?.scope !== undefined ? resolveInitiativeScope(options.scope) : undefined;
  return Object.freeze({
    id,
    ...(scope !== undefined ? { scope } : {})
  });
}
