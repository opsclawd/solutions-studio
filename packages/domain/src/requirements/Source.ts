import type { SourceId } from './ids.js';
import { DomainError } from './errors.js';
import type { PlanningScope } from '../product/Scope.js';
import { validatePlanningScope } from '../product/Scope.js';

export const SOURCE_TYPES = [
  'interview',
  'sop',
  'policy',
  'schema',
  'spreadsheet',
  'design-system',
  'design-package'
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export interface Source {
  readonly id: SourceId;
  readonly sourceType: SourceType;
  readonly scope?: PlanningScope;
}

export function createSource(params: {
  id: SourceId;
  sourceType: SourceType;
  scope?: PlanningScope;
}): Source {
  if (!SOURCE_TYPES.includes(params.sourceType)) {
    throw new DomainError(`Invalid SourceType: '${String(params.sourceType)}'`);
  }
  const scope = params.scope !== undefined ? validatePlanningScope(params.scope) : undefined;
  return Object.freeze({
    id: params.id,
    sourceType: params.sourceType,
    ...(scope !== undefined ? { scope } : {})
  });
}
