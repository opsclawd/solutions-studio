import type { RequirementRevisionId, RequirementsBaselineId } from '../requirements/ids.js';
import type { EvidenceReference } from '../requirements/EvidenceReference.js';
import type { CandidateFinding, FindingType } from '../requirements/CandidateFinding.js';
import { isBlockingCandidateFinding } from '../requirements/CandidateFinding.js';
import type {
  ClarificationProposal,
  NonDecisionRemediationPath
} from '../discovery/ClarificationProposal.js';
import { isBlockingClarificationProposal } from '../discovery/ClarificationProposal.js';
import type { ConfirmedDesignObservation } from '../discovery/ConfirmedDesignObservation.js';
import type { DesignArtifactRevisionId, RepositorySnapshotId } from '../product/ids.js';
import type {
  PinnedDecisionRevisionRef,
  PinnedSourceRevisionRef
} from './EpicCompilationManifest.js';
import {
  CORE_BEHAVIORAL_SPEC_SECTION_KEYS,
  type EpicBehavioralSpecRevision,
  type NormativeSpecClause
} from './EpicBehavioralSpec.js';

export const BEHAVIORAL_SPEC_READINESS_BLOCKER_CODES = [
  'MISSING_APPROVED_BASELINE',
  'UNRESOLVED_MATERIAL_FINDINGS',
  'UNRESOLVED_FOUNDER_DECISIONS',
  'UNACCEPTED_ASSUMPTIONS',
  'UNAPPROVED_PROPOSED_CLAUSES',
  'STALE_SPEC_INPUTS',
  'INCOMPLETE_SECTIONS',
  'UNRESOLVED_UI_BEHAVIORAL_GAPS',
  'GREENFIELD_FABRICATION_VIOLATION'
] as const;
export type BehavioralSpecReadinessBlockerCode =
  (typeof BEHAVIORAL_SPEC_READINESS_BLOCKER_CODES)[number];

export interface BehavioralSpecReadinessBlocker {
  readonly code: BehavioralSpecReadinessBlockerCode;
  readonly message: string;
  readonly refId?: string;
}

export interface EpicBehavioralSpecReadinessReport {
  readonly isReadyForApproval: boolean;
  readonly blockers: readonly BehavioralSpecReadinessBlocker[];
}

export type BehavioralSpecStalenessReasonCode =
  | 'BASELINE_CHANGED'
  | 'REQUIREMENT_REVISIONS_CHANGED'
  | 'POLICY_CONSTRAINTS_CHANGED'
  | 'SOURCE_REVISIONS_CHANGED'
  | 'REPOSITORY_SNAPSHOT_CHANGED'
  | 'DESIGN_REVISIONS_CHANGED'
  | 'CONFIRMED_DESIGN_OBSERVATIONS_CHANGED'
  | 'DECISION_REVISIONS_CHANGED';

export interface BehavioralSpecStalenessReason {
  readonly code: BehavioralSpecStalenessReasonCode;
  readonly message: string;
  readonly refId?: string;
}

export interface EpicBehavioralSpecStalenessReport {
  readonly isStale: boolean;
  readonly reasons: readonly BehavioralSpecStalenessReason[];
}

export interface DetectedBehavioralSpecGap {
  readonly stableKey: string;
  readonly findingType: FindingType;
  readonly severity: 'blocker';
  readonly summary: string;
  readonly affectedRequirementRevisionIds: readonly RequirementRevisionId[];
  readonly evidence: readonly EvidenceReference[];
  readonly missingEvidence: readonly string[];
}

const MUTATING_ACTION_REGEX =
  /\b(create|update|delete|remove|approve|reject|submit|mutate|write|modify|publish|cancel|transition|execute|revoke|grant|assign|freeze|supersede|deploy)\b/i;
const ACTOR_OR_PERMISSION_REGEX =
  /\b(actor|role|permission|authorize|authorization|authenticated|founder|admin|operator|reviewer|owner|capability|rbac|acl|forbidden|unauthorized|access control)\b/i;
const WORKFLOW_OR_STATE_REGEX =
  /\b(workflow|journey|step|transition|state|submit|approve|create|update|delete|process|compile|persist|sync|request|save)\b/i;
const FAILURE_RECOVERY_REGEX =
  /\b(error|fail|failure|recover|recovery|retry|rollback|fallback|timeout|reject|block|compensate|invalid|unavailable|denied)\b/i;
const EXCLUSION_PHRASE_REGEX =
  /\b(exclude|excluded|out of scope|out-of-scope|must not|shall not|not supported|prohibited|forbidden|non-goal)\b/i;

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'into',
  'must',
  'shall',
  'should',
  'will',
  'not',
  'only',
  'when',
  'where',
  'which',
  'have',
  'has',
  'are',
  'was',
  'were',
  'been',
  'being',
  'exclude',
  'excluded',
  'scope',
  'support',
  'supported',
  'behavior',
  'system',
  'user',
  'users'
]);

function extractSignificantTokens(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 4 && !STOP_WORDS.has(t));
  return new Set(tokens);
}

function collectAllClauses(spec: EpicBehavioralSpecRevision): readonly NormativeSpecClause[] {
  return spec.sections.flatMap((s) => s.clauses);
}

export function detectDeterministicBehavioralSpecGaps(
  spec: EpicBehavioralSpecRevision
): readonly DetectedBehavioralSpecGap[] {
  const gaps: DetectedBehavioralSpecGap[] = [];
  const allClauses = collectAllClauses(spec);

  const actorsSection = spec.sections.find((s) => s.sectionKey === 'actors');
  const stateSection = spec.sections.find(
    (s) => s.sectionKey === 'state-data-permission-error-recovery'
  );
  const scopeSection = spec.sections.find((s) => s.sectionKey === 'scope-and-exclusions');
  const functionalSection = spec.sections.find((s) => s.sectionKey === 'functional-requirements');
  const journeysSection = spec.sections.find((s) => s.sectionKey === 'journeys');

  const hasPermissionClauseInState =
    stateSection?.clauses.some((c) => ACTOR_OR_PERMISSION_REGEX.test(c.statement)) ?? false;
  const hasRecoveryClauseInState =
    stateSection?.clauses.some(
      (c) =>
        FAILURE_RECOVERY_REGEX.test(c.statement) || (c.failureAndRecoveryPaths?.length ?? 0) > 0
    ) ?? false;

  // 1. Missing actor / permission checks
  if (
    !actorsSection ||
    actorsSection.applicability === 'not-applicable' ||
    actorsSection.clauses.length === 0
  ) {
    gaps.push(
      Object.freeze({
        stableKey: 'spec-gap:missing-actors-section',
        findingType: 'missing-authorization',
        severity: 'blocker',
        summary: 'Behavioral specification is missing defined actors and authorization boundaries.',
        affectedRequirementRevisionIds: Object.freeze([]),
        evidence: Object.freeze([]),
        missingEvidence: Object.freeze(['Actor definitions and permission boundaries'])
      })
    );
  }

  const mutatingClauses = [
    ...(functionalSection?.clauses ?? []),
    ...(journeysSection?.clauses ?? [])
  ].filter(
    (c) => c.behaviorChangeKind !== 'removed-delta' && MUTATING_ACTION_REGEX.test(c.statement)
  );

  for (const clause of mutatingClauses) {
    const hasInlineActorOrPerm =
      (clause.actors && clause.actors.length > 0) ||
      ACTOR_OR_PERMISSION_REGEX.test(clause.statement);
    if (!hasInlineActorOrPerm && !hasPermissionClauseInState) {
      gaps.push(
        Object.freeze({
          stableKey: `spec-gap:missing-auth:${clause.clauseId}`,
          findingType: 'missing-authorization',
          severity: 'blocker',
          summary: `Mutating/privileged clause '${clause.clauseId}' lacks explicit actor or permission specification: "${clause.statement.slice(0, 120)}"`,
          affectedRequirementRevisionIds: clause.requirementRevisionIds,
          evidence: clause.sourceRefs,
          missingEvidence: Object.freeze([
            `Authorized actor/role and permission rule for clause '${clause.clauseId}'`
          ])
        })
      );
    }
  }

  // 2. Missing failure / recovery paths
  const workflowClauses = [
    ...(functionalSection?.clauses ?? []),
    ...(journeysSection?.clauses ?? []),
    ...(stateSection?.clauses ?? [])
  ].filter(
    (c) => c.behaviorChangeKind !== 'removed-delta' && WORKFLOW_OR_STATE_REGEX.test(c.statement)
  );

  if (workflowClauses.length > 0 && !hasRecoveryClauseInState) {
    const anyInlineRecovery = workflowClauses.some(
      (c) =>
        (c.failureAndRecoveryPaths && c.failureAndRecoveryPaths.length > 0) ||
        FAILURE_RECOVERY_REGEX.test(c.statement)
    );
    if (!anyInlineRecovery) {
      const reqIds = Array.from(new Set(workflowClauses.flatMap((c) => c.requirementRevisionIds)));
      gaps.push(
        Object.freeze({
          stableKey: 'spec-gap:missing-failure-recovery',
          findingType: 'missing-failure-recovery',
          severity: 'blocker',
          summary:
            'Workflow/state-changing clauses lack explicit failure, error-handling, or recovery paths.',
          affectedRequirementRevisionIds: Object.freeze(reqIds),
          evidence: Object.freeze([]),
          missingEvidence: Object.freeze([
            'Failure modes, error states, and recovery/rollback behavior'
          ])
        })
      );
    }
  }

  // 3. Conflicting scope / exclusions
  const exclusionClauses = (scopeSection?.clauses ?? []).filter(
    (c) => c.isExplicitExclusion === true || EXCLUSION_PHRASE_REGEX.test(c.statement)
  );
  const includedClauses = [
    ...(functionalSection?.clauses ?? []),
    ...(journeysSection?.clauses ?? [])
  ].filter((c) => c.behaviorChangeKind !== 'removed-delta' && c.isExplicitExclusion !== true);

  for (const excl of exclusionClauses) {
    const exclTokens = extractSignificantTokens(excl.statement);
    if (exclTokens.size < 2) continue;
    for (const incl of includedClauses) {
      const inclTokens = extractSignificantTokens(incl.statement);
      let overlapCount = 0;
      for (const token of exclTokens) {
        if (inclTokens.has(token)) overlapCount++;
      }
      if (overlapCount >= 2 && overlapCount / Math.min(exclTokens.size, inclTokens.size) >= 0.5) {
        gaps.push(
          Object.freeze({
            stableKey: `spec-gap:scope-conflict:${excl.clauseId}:${incl.clauseId}`,
            findingType: 'contradiction',
            severity: 'blocker',
            summary: `Scope exclusion '${excl.clauseId}' conflicts with included behavior '${incl.clauseId}'.`,
            affectedRequirementRevisionIds: Object.freeze(
              Array.from(new Set([...excl.requirementRevisionIds, ...incl.requirementRevisionIds]))
            ),
            evidence: Object.freeze([...excl.sourceRefs, ...incl.sourceRefs]),
            missingEvidence: Object.freeze([
              'Founder decision resolving scope inclusion vs exclusion contradiction'
            ])
          })
        );
      }
    }
  }

  // 4. UI behavioral gaps
  for (const uiGap of spec.uiContext.unresolvedBehavioralGaps) {
    gaps.push(
      Object.freeze({
        stableKey: `spec-gap:ui:${uiGap.gapId}`,
        findingType:
          uiGap.kind === 'design-behavior-conflict'
            ? 'design-conflict'
            : 'design-interaction-ambiguity',
        severity: 'blocker',
        summary: `UI behavioral gap (${uiGap.kind}): ${uiGap.description}`,
        affectedRequirementRevisionIds: Object.freeze([]),
        evidence: Object.freeze([]),
        missingEvidence: Object.freeze([
          `Canonical behavioral resolution for UI gap '${uiGap.gapId}'`
        ])
      })
    );
  }

  if (spec.uiContext.uiApplicability === 'applicable') {
    for (const interaction of spec.uiContext.knownInteractions) {
      if (interaction.authorityStatus === 'proposed-design-observation') {
        gaps.push(
          Object.freeze({
            stableKey: `spec-gap:ui-ungrounded:${interaction.interactionId}`,
            findingType: 'design-interaction-ambiguity',
            severity: 'blocker',
            summary: `UI interaction '${interaction.interactionId}' on screen '${interaction.screenId}' is a design observation without canonical requirement backing.`,
            affectedRequirementRevisionIds: interaction.requirementRevisionIds,
            evidence: Object.freeze([]),
            missingEvidence: Object.freeze([
              `Canonical requirement or founder decision confirming UI interaction '${interaction.interactionId}'`
            ])
          })
        );
      }
      if (interaction.stateRequirements.length === 0) {
        gaps.push(
          Object.freeze({
            stableKey: `spec-gap:ui-states:${interaction.interactionId}`,
            findingType: 'design-interaction-ambiguity',
            severity: 'blocker',
            summary: `UI interaction '${interaction.interactionId}' on screen '${interaction.screenId}' is missing required loading/empty/error/permission state requirements.`,
            affectedRequirementRevisionIds: interaction.requirementRevisionIds,
            evidence: Object.freeze([]),
            missingEvidence: Object.freeze([
              `State requirements for UI interaction '${interaction.interactionId}'`
            ])
          })
        );
      }
    }
  }

  // 5. Unaccepted assumptions
  for (const assumption of spec.assumptions) {
    if (assumption.status === 'unaccepted') {
      gaps.push(
        Object.freeze({
          stableKey: `spec-gap:assumption:${assumption.assumptionId}`,
          findingType: 'unsupported-assumption',
          severity: 'blocker',
          summary: `Unaccepted assumption '${assumption.assumptionId}': ${assumption.statement}`,
          affectedRequirementRevisionIds: Object.freeze([]),
          evidence: Object.freeze([]),
          missingEvidence: Object.freeze([
            `Founder decision accepting or rejecting assumption '${assumption.assumptionId}'`
          ])
        })
      );
    }
  }

  // Suppress unused warning if allClauses is inspected for future checks
  void allClauses;

  return Object.freeze(gaps);
}

export interface EvaluateBehavioralSpecStalenessInput {
  readonly spec: EpicBehavioralSpecRevision;
  readonly liveLatestBaselineId?: RequirementsBaselineId;
  readonly liveAcceptedRequirementRevisionIds: readonly RequirementRevisionId[];
  readonly liveAcceptedPolicyConstraintRevisionIds: readonly string[];
  readonly liveSourceRevisions: readonly PinnedSourceRevisionRef[];
  readonly liveRepositorySnapshotId?: RepositorySnapshotId;
  readonly liveCommitSha?: string;
  readonly liveDesignRevisionIds: readonly DesignArtifactRevisionId[];
  readonly liveConfirmedDesignObservations: readonly ConfirmedDesignObservation[];
  readonly liveDecisionRevisions?: readonly PinnedDecisionRevisionRef[];
}

function sameStringSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  if (setA.size !== b.length) {
    const setB = new Set(b);
    if (setA.size !== setB.size) return false;
    for (const item of setA) {
      if (!setB.has(item)) return false;
    }
    return true;
  }
  for (const item of b) {
    if (!setA.has(item)) return false;
  }
  return true;
}

export function evaluateBehavioralSpecStaleness(
  input: EvaluateBehavioralSpecStalenessInput
): EpicBehavioralSpecStalenessReport {
  const { spec } = input;
  const reasons: BehavioralSpecStalenessReason[] = [];

  const effectiveBaselineId =
    spec.approvalRecord?.exactBaselineId ??
    (spec.baselineResolution.mode === 'successor-frozen'
      ? spec.baselineResolution.pinnedBaselineId
      : spec.pinnedInputs.baselineId);

  if (effectiveBaselineId !== input.liveLatestBaselineId) {
    reasons.push(
      Object.freeze({
        code: 'BASELINE_CHANGED',
        message: `Effective baseline '${effectiveBaselineId ?? 'none'}' differs from live latest initiative baseline '${input.liveLatestBaselineId ?? 'none'}'`,
        ...(input.liveLatestBaselineId ? { refId: input.liveLatestBaselineId } : {})
      })
    );
  }

  if (
    !sameStringSet(
      spec.pinnedInputs.pinnedRequirementRevisionIds,
      input.liveAcceptedRequirementRevisionIds
    )
  ) {
    reasons.push(
      Object.freeze({
        code: 'REQUIREMENT_REVISIONS_CHANGED',
        message:
          'Canonical accepted requirement revisions for this initiative have changed since specification compilation'
      })
    );
  }

  if (
    !sameStringSet(
      spec.pinnedInputs.pinnedPolicyConstraintRevisionIds,
      input.liveAcceptedPolicyConstraintRevisionIds
    )
  ) {
    reasons.push(
      Object.freeze({
        code: 'POLICY_CONSTRAINTS_CHANGED',
        message: 'Accepted policy constraint revisions have changed since specification compilation'
      })
    );
  }

  const pinnedSourceKeys = spec.pinnedInputs.pinnedSourceRevisions.map(
    (s) => `${s.sourceId}:${s.revisionId}:${s.contentHash}`
  );
  const liveSourceKeys = input.liveSourceRevisions.map(
    (s) => `${s.sourceId}:${s.revisionId}:${s.contentHash}`
  );
  if (!sameStringSet(pinnedSourceKeys, liveSourceKeys)) {
    reasons.push(
      Object.freeze({
        code: 'SOURCE_REVISIONS_CHANGED',
        message: 'Active source revisions have changed since specification compilation'
      })
    );
  }

  if (spec.targetContext.hasObservedImplementation) {
    if (
      spec.pinnedInputs.repositorySnapshotId !== input.liveRepositorySnapshotId ||
      spec.pinnedInputs.commitSha !== input.liveCommitSha
    ) {
      reasons.push(
        Object.freeze({
          code: 'REPOSITORY_SNAPSHOT_CHANGED',
          message: `Repository snapshot changed from '${spec.pinnedInputs.repositorySnapshotId ?? 'none'}' to '${input.liveRepositorySnapshotId ?? 'none'}'`,
          ...(input.liveRepositorySnapshotId ? { refId: input.liveRepositorySnapshotId } : {})
        })
      );
    }
  }

  if (!sameStringSet(spec.pinnedInputs.designRevisionIds, input.liveDesignRevisionIds)) {
    reasons.push(
      Object.freeze({
        code: 'DESIGN_REVISIONS_CHANGED',
        message: 'Pinned design artifact revisions have changed since specification compilation'
      })
    );
  }

  const pinnedObsKeys = spec.pinnedInputs.confirmedDesignObservations.map(
    (o) =>
      `${o.observationId}:${o.designRevisionId}:${o.screenId}:${o.regionRef ?? ''}:${o.observedElement}:${o.behavioralNote ?? ''}`
  );
  const liveObsKeys = input.liveConfirmedDesignObservations.map(
    (o) =>
      `${o.observationId}:${o.designRevisionId}:${o.screenId}:${o.regionRef ?? ''}:${o.observedElement}:${o.behavioralNote ?? ''}`
  );
  if (!sameStringSet(pinnedObsKeys, liveObsKeys)) {
    reasons.push(
      Object.freeze({
        code: 'CONFIRMED_DESIGN_OBSERVATIONS_CHANGED',
        message: 'Confirmed design observations have changed since specification compilation'
      })
    );
  }

  if (input.liveDecisionRevisions) {
    const pinnedDecKeys = spec.pinnedInputs.pinnedDecisionRevisions.map(
      (d) => `${d.kind}:${d.id}:${d.revision ?? 0}:${d.digest}`
    );
    const liveDecKeys = input.liveDecisionRevisions.map(
      (d) => `${d.kind}:${d.id}:${d.revision ?? 0}:${d.digest}`
    );
    if (!sameStringSet(pinnedDecKeys, liveDecKeys)) {
      reasons.push(
        Object.freeze({
          code: 'DECISION_REVISIONS_CHANGED',
          message:
            'Founder or engineering decision revisions have changed since specification compilation'
        })
      );
    }
  }

  return Object.freeze({
    isStale: reasons.length > 0,
    reasons: Object.freeze(reasons)
  });
}

export interface EvaluateBehavioralSpecReadinessInput {
  readonly spec: EpicBehavioralSpecRevision;
  readonly staleness: EpicBehavioralSpecStalenessReport;
  readonly openFindings: readonly CandidateFinding[];
  readonly openProposals: readonly ClarificationProposal[];
  readonly openRemediationPaths?: readonly NonDecisionRemediationPath[];
}

export function evaluateBehavioralSpecReadiness(
  input: EvaluateBehavioralSpecReadinessInput
): EpicBehavioralSpecReadinessReport {
  const { spec, staleness } = input;
  const blockers: BehavioralSpecReadinessBlocker[] = [];

  if (staleness.isStale) {
    blockers.push(
      Object.freeze({
        code: 'STALE_SPEC_INPUTS',
        message: `Specification inputs are stale: ${staleness.reasons.map((r) => r.code).join(', ')}`
      })
    );
  }

  if (
    (spec.baselineResolution.mode === 'pending-baseline' &&
      spec.pinnedInputs.pinnedRequirementRevisionIds.length === 0) ||
    (spec.baselineResolution.mode === 'reused-existing' &&
      !spec.baselineResolution.pinnedBaselineId)
  ) {
    blockers.push(
      Object.freeze({
        code: 'MISSING_APPROVED_BASELINE',
        message:
          'An approved canonical baseline or accepted canonical requirements are required before specification approval'
      })
    );
  }

  const blockingFindings = input.openFindings.filter(isBlockingCandidateFinding);
  if (blockingFindings.length > 0) {
    blockers.push(
      Object.freeze({
        code: 'UNRESOLVED_MATERIAL_FINDINGS',
        message: `${blockingFindings.length} unresolved material finding(s) must be resolved before approval`,
        refId: blockingFindings[0]?.id
      })
    );
  }

  const blockingProposals = input.openProposals.filter(isBlockingClarificationProposal);
  const openRemediations = (input.openRemediationPaths ?? []).filter((r) => r.status === 'OPEN');
  if (blockingProposals.length > 0 || openRemediations.length > 0) {
    blockers.push(
      Object.freeze({
        code: 'UNRESOLVED_FOUNDER_DECISIONS',
        message: `${blockingProposals.length} open founder decision(s) and ${openRemediations.length} remediation path(s) remain unresolved`,
        refId: blockingProposals[0]?.id ?? openRemediations[0]?.id
      })
    );
  }

  const unacceptedAssumptions = spec.assumptions.filter((a) => a.status !== 'accepted-by-founder');
  if (unacceptedAssumptions.length > 0) {
    blockers.push(
      Object.freeze({
        code: 'UNACCEPTED_ASSUMPTIONS',
        message: `${unacceptedAssumptions.length} assumption(s) lack founder acceptance`,
        refId: unacceptedAssumptions[0]?.assumptionId
      })
    );
  }

  const unapprovedClauses = collectAllClauses(spec).filter(
    (c) => c.authorityStatus !== 'canonical-approved'
  );
  if (unapprovedClauses.length > 0) {
    blockers.push(
      Object.freeze({
        code: 'UNAPPROVED_PROPOSED_CLAUSES',
        message: `${unapprovedClauses.length} clause(s) are proposed or unaccepted assumptions and cannot establish specification authority`,
        refId: unapprovedClauses[0]?.clauseId
      })
    );
  }

  for (const section of spec.sections) {
    if (
      section.applicability === 'not-applicable' &&
      CORE_BEHAVIORAL_SPEC_SECTION_KEYS.includes(section.sectionKey)
    ) {
      blockers.push(
        Object.freeze({
          code: 'INCOMPLETE_SECTIONS',
          message: `Core section '${section.sectionKey}' cannot be marked not-applicable`,
          refId: section.sectionKey
        })
      );
    } else if (section.applicability === 'applicable' && section.clauses.length === 0) {
      blockers.push(
        Object.freeze({
          code: 'INCOMPLETE_SECTIONS',
          message: `Applicable section '${section.sectionKey}' must contain at least one grounded normative clause`,
          refId: section.sectionKey
        })
      );
    }
  }

  if (spec.uiContext.unresolvedBehavioralGaps.length > 0) {
    blockers.push(
      Object.freeze({
        code: 'UNRESOLVED_UI_BEHAVIORAL_GAPS',
        message: `${spec.uiContext.unresolvedBehavioralGaps.length} unresolved UI behavioral gap(s) remain`,
        refId: spec.uiContext.unresolvedBehavioralGaps[0]?.gapId
      })
    );
  }

  if (
    spec.targetContext.mode === 'greenfield-planning-only' &&
    !spec.targetContext.hasObservedImplementation
  ) {
    const fabricatedClauses = collectAllClauses(spec).filter(
      (c) => c.behaviorChangeKind === 'existing-observed' || c.observedRepoRefs.length > 0
    );
    if (fabricatedClauses.length > 0) {
      blockers.push(
        Object.freeze({
          code: 'GREENFIELD_FABRICATION_VIOLATION',
          message:
            'Unseeded greenfield specification contains prohibited observed repository references',
          refId: fabricatedClauses[0]?.clauseId
        })
      );
    }
  }

  return Object.freeze({
    isReadyForApproval: blockers.length === 0,
    blockers: Object.freeze(blockers)
  });
}
