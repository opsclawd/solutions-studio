import type {
  RequirementId,
  RequirementRevisionId,
  ActorId,
  RequirementsBaselineId
} from './ids.js';
import type { EvidenceReference } from './EvidenceReference.js';
import type { RequirementCategory } from './Requirement.js';
import { REQUIREMENT_CATEGORIES } from './Requirement.js';
import type { RequirementOrigin } from './RequirementOrigin.js';
import { REQUIREMENT_ORIGINS } from './RequirementOrigin.js';
import type { RequirementReviewState } from './RequirementReviewState.js';
import { REQUIREMENT_REVIEW_STATES } from './RequirementReviewState.js';
import type { RequirementResolutionState } from './RequirementResolutionState.js';
import { REQUIREMENT_RESOLUTION_STATES } from './RequirementResolutionState.js';
import { DomainError, InvalidRevisionNumberError } from './errors.js';
import type { InitiativeScope } from '../product/Scope.js';
import { resolveInitiativeScope, scopesEqual } from '../product/Scope.js';
import { CrossScopeOwnershipError } from '../product/errors.js';

export const REQUIREMENT_EVIDENCE_BASES = [
  'explicit-source',
  'inferred-from-evidence',
  'design-observed-element',
  'design-inferred-behavior',
  'proposed-default',
  'assumption'
] as const;

export type RequirementEvidenceBasis = (typeof REQUIREMENT_EVIDENCE_BASES)[number];

export interface RequirementRevision {
  readonly id: RequirementRevisionId;
  readonly requirementId: RequirementId;
  readonly revision: number;
  readonly statement: string;
  readonly category: RequirementCategory;
  readonly origin: RequirementOrigin;
  readonly evidenceBasis?: RequirementEvidenceBasis;
  readonly reviewState: RequirementReviewState;
  readonly resolutionState: RequirementResolutionState;
  readonly evidence: readonly EvidenceReference[];
  readonly rationale?: string;
  readonly actorId?: ActorId;
  readonly baselineId?: RequirementsBaselineId;
  readonly originatingProjectionId?: string;
  readonly affectedActors?: readonly ActorId[];
  readonly dependencies?: readonly RequirementId[];
  readonly supersedes?: RequirementRevisionId;
  readonly scope?: InitiativeScope;
}

export function createRequirementRevision(params: {
  id: RequirementRevisionId;
  requirementId: RequirementId;
  revision: number;
  statement: string;
  category: RequirementCategory;
  origin: RequirementOrigin;
  evidenceBasis?: RequirementEvidenceBasis;
  reviewState?: RequirementReviewState;
  resolutionState?: RequirementResolutionState;
  evidence?: readonly EvidenceReference[];
  rationale?: string;
  actorId?: ActorId;
  baselineId?: RequirementsBaselineId;
  originatingProjectionId?: string;
  affectedActors?: readonly ActorId[];
  dependencies?: readonly RequirementId[];
  supersedes?: RequirementRevisionId;
  scope?: InitiativeScope;
}): RequirementRevision {
  if (!Number.isInteger(params.revision) || params.revision < 1) {
    throw new InvalidRevisionNumberError(params.revision);
  }

  if (typeof params.statement !== 'string' || params.statement.trim().length === 0) {
    throw new DomainError('RequirementRevision statement must be a non-empty string');
  }

  if (!REQUIREMENT_CATEGORIES.includes(params.category)) {
    throw new DomainError(`Invalid RequirementCategory: '${String(params.category)}'`);
  }

  if (!REQUIREMENT_ORIGINS.includes(params.origin)) {
    throw new DomainError(`Invalid RequirementOrigin: '${String(params.origin)}'`);
  }

  if (
    params.evidenceBasis !== undefined &&
    !REQUIREMENT_EVIDENCE_BASES.includes(params.evidenceBasis)
  ) {
    throw new DomainError(`Invalid RequirementEvidenceBasis: '${String(params.evidenceBasis)}'`);
  }

  const reviewState = params.reviewState ?? 'PENDING';
  if (!REQUIREMENT_REVIEW_STATES.includes(reviewState)) {
    throw new DomainError(`Invalid RequirementReviewState: '${String(reviewState)}'`);
  }

  const resolutionState = params.resolutionState ?? 'UNRESOLVED';
  if (!REQUIREMENT_RESOLUTION_STATES.includes(resolutionState)) {
    throw new DomainError(`Invalid RequirementResolutionState: '${String(resolutionState)}'`);
  }

  const evidence = Object.freeze(
    params.evidence
      ? params.evidence.map((ref) =>
          Object.freeze({
            sourceRevisionId: ref.sourceRevisionId,
            locator: ref.locator
          })
        )
      : []
  );

  const affectedActors = params.affectedActors
    ? Object.freeze([...params.affectedActors])
    : undefined;

  const dependencies = params.dependencies ? Object.freeze([...params.dependencies]) : undefined;
  const scope = params.scope !== undefined ? resolveInitiativeScope(params.scope) : undefined;

  return Object.freeze({
    id: params.id,
    requirementId: params.requirementId,
    revision: params.revision,
    statement: params.statement.trim(),
    category: params.category,
    origin: params.origin,
    ...(params.evidenceBasis !== undefined ? { evidenceBasis: params.evidenceBasis } : {}),
    reviewState,
    resolutionState,
    evidence,
    ...(params.rationale !== undefined ? { rationale: params.rationale } : {}),
    ...(params.actorId !== undefined ? { actorId: params.actorId } : {}),
    ...(params.baselineId !== undefined ? { baselineId: params.baselineId } : {}),
    ...(params.originatingProjectionId !== undefined
      ? { originatingProjectionId: params.originatingProjectionId }
      : {}),
    ...(affectedActors !== undefined ? { affectedActors } : {}),
    ...(dependencies !== undefined ? { dependencies } : {}),
    ...(params.supersedes !== undefined ? { supersedes: params.supersedes } : {}),
    ...(scope !== undefined ? { scope } : {})
  });
}

function stringArraysEqual(a?: readonly string[], b?: readonly string[]): boolean {
  if (a === undefined && b === undefined) return true;
  if (a === undefined || b === undefined) return false;
  if (a.length !== b.length) return false;
  const sortedA = [...a].sort();
  const sortedB = [...b].sort();
  return sortedA.every((val, idx) => val === sortedB[idx]);
}

function evidenceEqual(
  a?: readonly EvidenceReference[],
  b?: readonly EvidenceReference[]
): boolean {
  if (a === undefined && b === undefined) return true;
  if (a === undefined || b === undefined) return false;
  if (a.length !== b.length) return false;
  return a.every((refA, idx) => {
    const refB = b[idx];
    return (
      refB !== undefined &&
      refA.sourceRevisionId === refB.sourceRevisionId &&
      refA.locator === refB.locator
    );
  });
}

export function reviseRequirement(
  previous: RequirementRevision,
  changes: {
    id: RequirementRevisionId;
    statement?: string;
    category?: RequirementCategory;
    origin?: RequirementOrigin;
    evidenceBasis?: RequirementEvidenceBasis;
    reviewState?: RequirementReviewState;
    resolutionState?: RequirementResolutionState;
    evidence?: readonly EvidenceReference[];
    rationale?: string;
    actorId?: ActorId;
    baselineId?: RequirementsBaselineId;
    originatingProjectionId?: string;
    affectedActors?: readonly ActorId[];
    dependencies?: readonly RequirementId[];
    scope?: InitiativeScope;
  }
): RequirementRevision {
  if (changes.id === previous.id) {
    throw new DomainError(
      `Successor revision ID cannot be identical to previous revision ID: '${changes.id}'`
    );
  }

  if (changes.scope !== undefined) {
    const validatedNext = resolveInitiativeScope(changes.scope);
    if (previous.scope === undefined || !scopesEqual(previous.scope, validatedNext)) {
      throw new CrossScopeOwnershipError(
        `Cannot change owning scope when revising RequirementRevision '${previous.id}'`
      );
    }
  }

  const statementChanged =
    changes.statement !== undefined && changes.statement.trim() !== previous.statement;
  const categoryChanged = changes.category !== undefined && changes.category !== previous.category;
  const originChanged = changes.origin !== undefined && changes.origin !== previous.origin;
  const evidenceBasisChanged =
    changes.evidenceBasis !== undefined && changes.evidenceBasis !== previous.evidenceBasis;
  const evidenceChanged =
    changes.evidence !== undefined && !evidenceEqual(changes.evidence, previous.evidence);
  const actorsChanged =
    changes.affectedActors !== undefined &&
    !stringArraysEqual(changes.affectedActors, previous.affectedActors);
  const dependenciesChanged =
    changes.dependencies !== undefined &&
    !stringArraysEqual(changes.dependencies, previous.dependencies);

  const meaningOrProvenanceChanged =
    statementChanged ||
    categoryChanged ||
    originChanged ||
    evidenceBasisChanged ||
    evidenceChanged ||
    actorsChanged ||
    dependenciesChanged;

  const reviewState =
    changes.reviewState ?? (meaningOrProvenanceChanged ? 'PENDING' : previous.reviewState);
  const resolutionState =
    changes.resolutionState ??
    (meaningOrProvenanceChanged ? 'UNRESOLVED' : previous.resolutionState);

  return createRequirementRevision({
    id: changes.id,
    requirementId: previous.requirementId,
    revision: previous.revision + 1,
    statement: changes.statement ?? previous.statement,
    category: changes.category ?? previous.category,
    origin: changes.origin ?? previous.origin,
    ...(changes.evidenceBasis !== undefined
      ? { evidenceBasis: changes.evidenceBasis }
      : previous.evidenceBasis !== undefined
        ? { evidenceBasis: previous.evidenceBasis }
        : {}),
    reviewState,
    resolutionState,
    evidence: changes.evidence ?? previous.evidence,
    rationale: changes.rationale !== undefined ? changes.rationale : previous.rationale,
    actorId: changes.actorId !== undefined ? changes.actorId : previous.actorId,
    baselineId: changes.baselineId !== undefined ? changes.baselineId : previous.baselineId,
    originatingProjectionId:
      changes.originatingProjectionId !== undefined
        ? changes.originatingProjectionId
        : previous.originatingProjectionId,
    affectedActors: changes.affectedActors ?? previous.affectedActors,
    dependencies: changes.dependencies ?? previous.dependencies,
    supersedes: previous.id,
    ...(previous.scope !== undefined ? { scope: previous.scope } : {})
  });
}
