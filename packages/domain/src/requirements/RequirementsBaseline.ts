import type {
  RequirementsBaselineId,
  RequirementRevisionId,
  RequirementId,
  PolicyConstraintRevisionId,
  PolicyConstraintId,
  ReviewerId,
  Instant
} from './ids.js';
import { createRequirementsBaselineId, now } from './ids.js';
import type { RequirementRevision } from './RequirementRevision.js';
import type { PolicyConstraintRevision } from './PolicyConstraintRevision.js';
import {
  DomainError,
  InvalidBaselineMembershipError,
  EmptyBaselineError,
  type BaselineMembershipViolation as GenericBaselineMembershipViolation
} from './errors.js';
import type { InitiativeScope } from '../product/Scope.js';
import { resolveInitiativeScope } from '../product/Scope.js';
import {
  assertPolicyConstraintVisibleToInitiative,
  assertSameInitiativeScope
} from '../product/ScopeInvariants.js';
import type {
  ContextManifestId,
  DesignArtifactId,
  DesignArtifactRevisionId
} from '../product/ids.js';
import {
  createContextManifestId,
  createDesignArtifactId,
  createDesignArtifactRevisionId
} from '../product/ids.js';
import { VISUAL_INTENT_STATUSES, type VisualIntentStatus } from '../product/DesignArtifact.js';
import type { DiscoverySessionId } from '../discovery/ids.js';
import { createDiscoverySessionId } from '../discovery/ids.js';

const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/;

export interface BaselinePinnedDesignRevision {
  readonly designArtifactId: DesignArtifactId;
  readonly designRevisionId: DesignArtifactRevisionId;
  readonly revisionNumber: number;
  readonly manifestDigest: string;
  readonly visualIntentStatus: VisualIntentStatus;
}

export interface RequirementsBaseline {
  readonly id: RequirementsBaselineId;
  readonly requirementRevisions: readonly RequirementRevisionId[];
  readonly policyConstraintRevisions: readonly PolicyConstraintRevisionId[];
  readonly createdAt: Instant;
  readonly createdBy: ReviewerId;
  readonly scope?: InitiativeScope;
  readonly supersedesBaselineId?: RequirementsBaselineId;
  readonly supersessionRationale?: string;
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
  readonly pinnedDesignRevisions?: readonly BaselinePinnedDesignRevision[];
  readonly sessionId?: DiscoverySessionId;
}

export type RequirementBaselineMembershipViolation = GenericBaselineMembershipViolation<
  RequirementRevisionId,
  RequirementId
>;

type BaselineMembershipViolation = RequirementBaselineMembershipViolation;

export type PolicyConstraintBaselineMembershipViolation = GenericBaselineMembershipViolation<
  PolicyConstraintRevisionId,
  PolicyConstraintId
>;

export function validateBaselineMembership(
  candidates: readonly RequirementRevision[]
): readonly BaselineMembershipViolation[] {
  const violations: BaselineMembershipViolation[] = [];
  const seenRequirementIds = new Map<RequirementId, RequirementRevisionId>();

  for (const candidate of candidates) {
    const reasons: string[] = [];

    // Rule 1: reviewState must be ACCEPTED
    if (candidate.reviewState !== 'ACCEPTED') {
      reasons.push(`Must have reviewState=ACCEPTED (actual: ${candidate.reviewState})`);
    }

    // Rule 2: resolutionState must be CLEAR
    if (candidate.resolutionState !== 'CLEAR') {
      reasons.push(`Must have resolutionState=CLEAR (actual: ${candidate.resolutionState})`);
    }

    // Rule 3: Provenance requirement:
    // EXPLICIT or INFERRED requirements must have evidence references.
    // ASSUMED, GENERATED_PROPOSAL, REVIEWER_PROPOSAL represent accepted assumptions/proposals,
    // which may not have direct source evidence references, but EXPLICIT/INFERRED must.
    if (
      (candidate.origin === 'EXPLICIT' || candidate.origin === 'INFERRED') &&
      candidate.evidence.length === 0
    ) {
      reasons.push(
        `Requirements with origin=${candidate.origin} must have at least one evidence reference`
      );
    }

    // Rule 4: Duplicate check - at most one revision per logical requirement in a baseline
    const previousRevision = seenRequirementIds.get(candidate.requirementId);
    if (previousRevision) {
      reasons.push(
        `Duplicate requirement in baseline: revision ${candidate.id} conflicts with previously included revision ${previousRevision} for requirement ${candidate.requirementId}`
      );
    } else {
      seenRequirementIds.set(candidate.requirementId, candidate.id);
    }

    if (reasons.length > 0) {
      violations.push({
        revisionId: candidate.id,
        requirementId: candidate.requirementId,
        reasons: Object.freeze(reasons)
      });
    }
  }

  return Object.freeze(violations);
}

export function validatePolicyConstraintBaselineMembership(
  candidates: readonly PolicyConstraintRevision[]
): readonly PolicyConstraintBaselineMembershipViolation[] {
  const violations: PolicyConstraintBaselineMembershipViolation[] = [];
  const seenPolicyConstraintIds = new Map<PolicyConstraintId, PolicyConstraintRevisionId>();

  for (const candidate of candidates) {
    const reasons: string[] = [];

    // Rule 1: state must be ACCEPTED
    if (candidate.state !== 'ACCEPTED') {
      reasons.push(`Must have state=ACCEPTED (actual: ${candidate.state})`);
    }

    // Rule 2: non-empty authorityReference
    if (!candidate.authorityReference || candidate.authorityReference.trim().length === 0) {
      reasons.push('Policy constraint must have a non-empty authorityReference');
    }

    // Rule 3: Duplicate check - at most one revision per logical policy constraint in a baseline
    const previousRevision = seenPolicyConstraintIds.get(candidate.policyConstraintId);
    if (previousRevision) {
      reasons.push(
        `Duplicate policy constraint in baseline: revision ${candidate.id} conflicts with previously included revision ${previousRevision} for policy constraint ${candidate.policyConstraintId}`
      );
    } else {
      seenPolicyConstraintIds.set(candidate.policyConstraintId, candidate.id);
    }

    if (reasons.length > 0) {
      violations.push({
        revisionId: candidate.id,
        requirementId: candidate.policyConstraintId,
        reasons: Object.freeze(reasons)
      });
    }
  }

  return Object.freeze(violations);
}

export function createRequirementsBaseline(params: {
  id: RequirementsBaselineId;
  requirements: readonly RequirementRevision[];
  policyConstraints?: readonly PolicyConstraintRevision[];
  createdAt?: Instant;
  createdBy: ReviewerId;
  scope?: InitiativeScope;
  supersedesBaselineId?: RequirementsBaselineId;
  supersessionRationale?: string;
  contextManifestId?: ContextManifestId;
  contextManifestHash?: string;
  pinnedDesignRevisions?: readonly BaselinePinnedDesignRevision[];
  sessionId?: DiscoverySessionId;
}): RequirementsBaseline {
  if (!params.requirements || params.requirements.length === 0) {
    throw new EmptyBaselineError(
      'Cannot create requirements baseline: requirements list must not be empty'
    );
  }

  const explicitScope =
    params.scope !== undefined ? resolveInitiativeScope(params.scope) : undefined;
  const effectiveScope = resolveInitiativeScope(explicitScope ?? params.requirements[0].scope);
  const persistedScope =
    explicitScope ?? (params.requirements[0].scope !== undefined ? effectiveScope : undefined);

  for (const req of params.requirements) {
    assertSameInitiativeScope(
      effectiveScope,
      req.scope,
      `Baseline requirement revision '${req.id}'`
    );
  }

  if (params.policyConstraints) {
    for (const pol of params.policyConstraints) {
      assertPolicyConstraintVisibleToInitiative(
        pol.scope,
        effectiveScope,
        `Baseline policy constraint revision '${pol.id}'`
      );
    }
  }

  const reqViolations = validateBaselineMembership(params.requirements);
  const polViolations = params.policyConstraints
    ? validatePolicyConstraintBaselineMembership(params.policyConstraints)
    : [];

  const allViolations: readonly GenericBaselineMembershipViolation<string, string>[] = [
    ...reqViolations,
    ...polViolations
  ];

  if (allViolations.length > 0) {
    throw new InvalidBaselineMembershipError(allViolations);
  }

  const createdAt = params.createdAt ?? now();
  const requirementRevisions = Object.freeze(params.requirements.map((r) => r.id));
  const policyConstraintRevisions = Object.freeze(
    (params.policyConstraints ?? []).map((p) => p.id)
  );

  const supersedesBaselineId =
    params.supersedesBaselineId !== undefined
      ? createRequirementsBaselineId(params.supersedesBaselineId)
      : undefined;
  const supersessionRationale =
    params.supersessionRationale !== undefined ? params.supersessionRationale.trim() : undefined;

  if (supersedesBaselineId !== undefined && supersedesBaselineId === params.id) {
    throw new DomainError('RequirementsBaseline cannot supersede itself');
  }
  const hasSupersedesId = supersedesBaselineId !== undefined;
  const hasRationale = supersessionRationale !== undefined && supersessionRationale.length > 0;
  if (hasSupersedesId !== hasRationale) {
    throw new DomainError(
      'supersedesBaselineId and non-empty supersessionRationale must both be provided or both omitted'
    );
  }
  if (params.supersessionRationale !== undefined && !hasRationale) {
    throw new DomainError('supersessionRationale must be a non-empty string when provided');
  }

  const hasManifestId = params.contextManifestId !== undefined;
  const hasManifestHash = params.contextManifestHash !== undefined;
  if (hasManifestId !== hasManifestHash) {
    throw new DomainError(
      'contextManifestId and contextManifestHash must both be provided or both omitted'
    );
  }
  const contextManifestId = hasManifestId
    ? createContextManifestId(params.contextManifestId!)
    : undefined;
  const contextManifestHash = hasManifestHash
    ? (() => {
        if (!SHA256_HEX_REGEX.test(params.contextManifestHash!)) {
          throw new DomainError(
            'contextManifestHash must be a 64-character lowercase hex SHA-256 digest'
          );
        }
        return params.contextManifestHash!;
      })()
    : undefined;

  const pinnedDesignRevisions =
    params.pinnedDesignRevisions !== undefined
      ? Object.freeze(
          params.pinnedDesignRevisions.map((item, idx) => {
            if (!Number.isInteger(item.revisionNumber) || item.revisionNumber < 1) {
              throw new DomainError(
                `pinnedDesignRevisions[${idx}].revisionNumber must be an integer >= 1`
              );
            }
            if (!SHA256_HEX_REGEX.test(item.manifestDigest)) {
              throw new DomainError(
                `pinnedDesignRevisions[${idx}].manifestDigest must be a 64-character lowercase hex SHA-256 digest`
              );
            }
            if (!VISUAL_INTENT_STATUSES.includes(item.visualIntentStatus)) {
              throw new DomainError(
                `pinnedDesignRevisions[${idx}].visualIntentStatus is invalid: '${String(item.visualIntentStatus)}'`
              );
            }
            return Object.freeze({
              designArtifactId: createDesignArtifactId(item.designArtifactId),
              designRevisionId: createDesignArtifactRevisionId(item.designRevisionId),
              revisionNumber: item.revisionNumber,
              manifestDigest: item.manifestDigest,
              visualIntentStatus: item.visualIntentStatus
            });
          })
        )
      : undefined;

  const sessionId =
    params.sessionId !== undefined ? createDiscoverySessionId(params.sessionId) : undefined;

  return Object.freeze({
    id: params.id,
    requirementRevisions,
    policyConstraintRevisions,
    createdAt,
    createdBy: params.createdBy,
    ...(persistedScope !== undefined ? { scope: persistedScope } : {}),
    ...(supersedesBaselineId !== undefined ? { supersedesBaselineId } : {}),
    ...(supersessionRationale !== undefined && supersessionRationale.length > 0
      ? { supersessionRationale }
      : {}),
    ...(contextManifestId !== undefined && contextManifestHash !== undefined
      ? { contextManifestId, contextManifestHash }
      : {}),
    ...(pinnedDesignRevisions !== undefined ? { pinnedDesignRevisions } : {}),
    ...(sessionId !== undefined ? { sessionId } : {})
  });
}
