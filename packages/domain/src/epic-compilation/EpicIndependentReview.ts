import { canonicalJsonStringify } from '../architecture-policy/ArchitecturePolicy.js';
import type { ArchitecturePolicyRevisionId } from '../architecture-policy/ids.js';
import { HumanActorRequiredForApprovalError } from '../governance/errors.js';
import type { AuthenticatedActor } from '../identity/AuthenticatedActor.js';
import { LegacyScopeAssignmentError } from '../product/errors.js';
import type { InitiativeId, ProductId, RepositorySnapshotId } from '../product/ids.js';
import { isLegacyScope, validatePlanningScope, type InitiativeScope } from '../product/Scope.js';
import type {
  ActorId,
  Instant,
  RequirementRevisionId,
  RequirementsBaselineId,
  StoryId
} from '../requirements/ids.js';
import { isValidInstant } from '../requirements/ids.js';
import { sha256Hex } from '../roadmap/sha256.js';
import type { EpicDesignBranchMode } from './EpicCompilationManifest.js';
import {
  EpicIndependentReviewValidationError,
  EpicRemediationBoundExceededError
} from './errors.js';
import {
  createEpicIndependentReviewId,
  createEpicRemediationAttemptId,
  createEpicReviewAttemptId,
  deriveEpicReviewEscalationId,
  deriveEpicReviewFindingId,
  type EpicArchitectureFoundationRevisionId,
  type EpicBehavioralSpecRevisionId,
  type EpicCompilationCandidateId,
  type EpicConditionalArtifactPlanRevisionId,
  type EpicIndependentReviewId,
  type EpicRemediationAttemptId,
  type EpicReviewAttemptId,
  type EpicReviewEscalationId,
  type EpicReviewFindingId,
  type EpicSharedSolutionDesignRevisionId,
  type EpicStorySetId,
  type EpicStorySetRevisionId,
  type EpicVisualIntentContractRevisionId,
  type VisualInspectionRecordId
} from './ids.js';

export const MAX_EPIC_REMEDIATION_ATTEMPTS_HARD_CAP = 3;
export const DEFAULT_MAX_EPIC_REMEDIATION_ATTEMPTS = 2;

export const EPIC_REVIEW_STATUSES = [
  'PASSED',
  'BLOCKED_FINDINGS',
  'ESCALATED_TO_FOUNDER',
  'BLOCKED_EXHAUSTED'
] as const;
export type EpicReviewStatus = (typeof EPIC_REVIEW_STATUSES)[number];

export const EPIC_REVIEW_CONVERGENCE_STATUSES = [
  'not-started',
  'converged',
  'in-progress',
  'nonconvergent-repeated-findings',
  'exhausted',
  'escalated-material'
] as const;
export type EpicReviewConvergenceStatus = (typeof EPIC_REVIEW_CONVERGENCE_STATUSES)[number];

export const EPIC_REVIEW_FINDING_ORIGINS = ['deterministic-structural', 'semantic-review'] as const;
export type EpicReviewFindingOrigin = (typeof EPIC_REVIEW_FINDING_ORIGINS)[number];

export const EPIC_REVIEW_VISUAL_EVIDENCE_MODES = [
  'not-applicable',
  'deterministic-check',
  'visual-observation',
  'visual-inference'
] as const;
export type EpicReviewVisualEvidenceMode = (typeof EPIC_REVIEW_VISUAL_EVIDENCE_MODES)[number];

export const EPIC_REVIEW_FINDING_CATEGORIES = [
  'missing-ac',
  'untestable-ac',
  'contradictory-behavior',
  'duplicate-work',
  'missing-prerequisite',
  'dependency-error',
  'scope-creep',
  'incompatible-shared-contract',
  'material-assumption',
  'granularity-issue',
  'invalid-cross-context-dependency',
  'missing-foundation-prerequisite',
  'unauthorized-architecture-change',
  'missing-boundary-ac',
  'omitted-ui-screen-or-state',
  'design-behavior-conflict',
  'missing-exact-design-ref',
  'invalid-required-design-artifact',
  'ui-constraint-gap'
] as const;
export type EpicReviewFindingCategory = (typeof EPIC_REVIEW_FINDING_CATEGORIES)[number];

export const EPIC_REVIEW_FINDING_SEVERITIES = ['blocking', 'warning', 'info'] as const;
export type EpicReviewFindingSeverity = (typeof EPIC_REVIEW_FINDING_SEVERITIES)[number];

export const EPIC_REVIEW_FINDING_MATERIALITIES = ['material', 'minor'] as const;
export type EpicReviewFindingMateriality = (typeof EPIC_REVIEW_FINDING_MATERIALITIES)[number];

export const EPIC_REMEDIATION_ELIGIBILITIES = [
  'auto-remediable-in-scope',
  'founder-decision-required',
  'non-remediable'
] as const;
export type EpicRemediationEligibility = (typeof EPIC_REMEDIATION_ELIGIBILITIES)[number];

export const EPIC_REVIEW_FINDING_STATUSES = [
  'open',
  'resolved-by-remediation',
  'accepted-by-founder'
] as const;
export type EpicReviewFindingStatus = (typeof EPIC_REVIEW_FINDING_STATUSES)[number];

export const EPIC_REVIEW_ESCALATION_STATUSES = [
  'open',
  'resolved-accepted',
  'acknowledged-awaiting-rerun'
] as const;
export type EpicReviewEscalationStatus = (typeof EPIC_REVIEW_ESCALATION_STATUSES)[number];

export const EPIC_REVIEW_ESCALATION_DISPOSITIONS = [
  'accepted-by-founder',
  'requires-upstream-change-and-rerun'
] as const;
export type EpicReviewEscalationDisposition = (typeof EPIC_REVIEW_ESCALATION_DISPOSITIONS)[number];

export const NON_WAIVABLE_FINDING_CATEGORIES: ReadonlySet<EpicReviewFindingCategory> = new Set([
  'unauthorized-architecture-change',
  'invalid-required-design-artifact',
  'design-behavior-conflict',
  'missing-foundation-prerequisite',
  'invalid-cross-context-dependency',
  'missing-boundary-ac',
  'omitted-ui-screen-or-state',
  'missing-exact-design-ref',
  'incompatible-shared-contract',
  'missing-ac',
  'dependency-error',
  'scope-creep'
]);

export interface EpicReviewFindingEvidence {
  readonly artifactKind: string;
  readonly artifactId: string;
  readonly fieldPath?: string;
  readonly excerpt: string;
  readonly visualInspectionRecordId?: VisualInspectionRecordId;
  readonly confirmedObservationId?: string;
  readonly designAssetContentHash?: string;
}

export interface EpicReviewFinding {
  readonly id: EpicReviewFindingId;
  readonly fingerprint: string;
  readonly category: EpicReviewFindingCategory;
  readonly origin: EpicReviewFindingOrigin;
  readonly visualEvidenceMode: EpicReviewVisualEvidenceMode;
  readonly ruleCode: string;
  readonly severity: EpicReviewFindingSeverity;
  readonly materiality: EpicReviewFindingMateriality;
  readonly remediationEligibility: EpicRemediationEligibility;
  readonly status: EpicReviewFindingStatus;
  readonly title: string;
  readonly description: string;
  readonly evidence: readonly EpicReviewFindingEvidence[];
  readonly targetStoryIds: readonly StoryId[];
  readonly targetSliceKeys: readonly string[];
  readonly targetRequirementRevisionIds: readonly RequirementRevisionId[];
  readonly targetScreenIds: readonly string[];
  readonly targetPolicyRuleKeys: readonly string[];
  readonly recommendedAction: string;
  readonly firstDetectedAttemptNumber: number;
  readonly lastDetectedAttemptNumber: number;
  readonly occurrenceCount: number;
}

export interface EpicReviewAttempt {
  readonly id: EpicReviewAttemptId;
  readonly attemptNumber: number;
  readonly storySetRevisionId: EpicStorySetRevisionId;
  readonly storySetContentDigest: string;
  readonly freshInvocationMarker: string;
  readonly generatorVerdictExcluded: true;
  readonly provider?: string;
  readonly model?: string;
  readonly deterministicFindingCount: number;
  readonly semanticFindingCount: number;
  readonly openBlockingCount: number;
  readonly findingFingerprints: readonly string[];
  readonly executedAt: Instant;
}

export interface EpicRemediationOperation {
  readonly operationKind:
    | 'add-foundation-prerequisite'
    | 'populate-design-ref'
    | 'add-boundary-ac'
    | 'strip-scope-creep'
    | 'repair-story-ac'
    | 'other-in-scope-repair';
  readonly targetSliceKey: string;
  readonly targetStoryId: StoryId;
  readonly description: string;
  readonly findingFingerprints: readonly string[];
}

export interface EpicRemediationAttempt {
  readonly id: EpicRemediationAttemptId;
  readonly attemptNumber: number;
  readonly sourceStorySetRevisionId: EpicStorySetRevisionId;
  readonly targetStorySetRevisionId: EpicStorySetRevisionId;
  readonly targetedFindingFingerprints: readonly string[];
  readonly operations: readonly EpicRemediationOperation[];
  readonly authorityGuardPassed: true;
  readonly provider?: string;
  readonly model?: string;
  readonly executedAt: Instant;
}

export interface EpicReviewEscalation {
  readonly id: EpicReviewEscalationId;
  readonly reason:
    | 'material-conflict'
    | 'nonconvergent-repeated-findings'
    | 'remediation-exhausted'
    | 'founder-decision-required';
  readonly summary: string;
  readonly linkedFindingIds: readonly EpicReviewFindingId[];
  readonly linkedFindingFingerprints: readonly string[];
  readonly waivableByFounderDecision: boolean;
  readonly status: EpicReviewEscalationStatus;
  readonly disposition?: EpicReviewEscalationDisposition;
  readonly resolvedBy?: ActorId;
  readonly resolvedAt?: Instant;
  readonly resolutionRationale?: string;
}

export interface EpicReviewPinnedInputs {
  readonly approvedBaselineId: RequirementsBaselineId;
  readonly approvedBaselineDigest: string;
  readonly inScopeRequirementRevisionIds: readonly RequirementRevisionId[];
  readonly behavioralSpecRevisionId?: EpicBehavioralSpecRevisionId;
  readonly behavioralSpecDigest?: string;
  readonly architecturePolicyRevisionId?: ArchitecturePolicyRevisionId;
  readonly architecturePolicyDigest?: string;
  readonly effectivePolicyDigest?: string;
  readonly architectureFoundationRevisionId?: EpicArchitectureFoundationRevisionId;
  readonly architectureFoundationDigest?: string;
  readonly sharedSolutionDesignRevisionId?: EpicSharedSolutionDesignRevisionId;
  readonly sharedSolutionDesignDigest?: string;
  readonly visualIntentContractRevisionId?: EpicVisualIntentContractRevisionId;
  readonly visualIntentContractDigest?: string;
  readonly conditionalArtifactPlanRevisionId?: EpicConditionalArtifactPlanRevisionId;
  readonly conditionalArtifactPlanDigest?: string;
  readonly designBranchMode: EpicDesignBranchMode;
  readonly designRequired: boolean;
  readonly repositorySnapshotId?: RepositorySnapshotId;
  readonly repositoryCommitSha?: string;
}

export interface EpicIndependentReview {
  readonly id: EpicIndependentReviewId;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly scope: InitiativeScope;
  readonly reviewNumber: number;
  readonly supersedesReviewId?: EpicIndependentReviewId;
  readonly idempotencyKey?: string;
  readonly storySetId: EpicStorySetId;
  readonly initialStorySetRevisionId: EpicStorySetRevisionId;
  readonly initialStorySetContentDigest: string;
  readonly initialReviewInputDigest: string;
  readonly finalStorySetRevisionId: EpicStorySetRevisionId;
  readonly finalStorySetContentDigest: string;
  readonly finalReviewInputDigest: string;
  readonly remediatedStorySetRevisionIds: readonly EpicStorySetRevisionId[];
  readonly pinnedInputs: EpicReviewPinnedInputs;
  readonly pinnedVisualInspectionRecordIds: readonly VisualInspectionRecordId[];
  readonly pinnedConfirmedObservationIds: readonly string[];
  readonly maxRemediationAttempts: number;
  readonly status: EpicReviewStatus;
  readonly convergenceStatus: EpicReviewConvergenceStatus;
  readonly reviewAttempts: readonly EpicReviewAttempt[];
  readonly findings: readonly EpicReviewFinding[];
  readonly remediationAttempts: readonly EpicRemediationAttempt[];
  readonly escalations: readonly EpicReviewEscalation[];
  readonly reviewContentDigest: string;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
}

export function isFindingWaivableByFounder(
  finding: Pick<EpicReviewFinding, 'origin' | 'category'>
): boolean {
  if (finding.origin === 'deterministic-structural') {
    return false;
  }
  return !NON_WAIVABLE_FINDING_CATEGORIES.has(finding.category);
}

export function computeFindingFingerprint(input: {
  readonly category: EpicReviewFindingCategory;
  readonly origin: EpicReviewFindingOrigin;
  readonly ruleCode: string;
  readonly targetStoryIds?: readonly StoryId[];
  readonly targetSliceKeys?: readonly string[];
  readonly targetRequirementRevisionIds?: readonly RequirementRevisionId[];
  readonly targetScreenIds?: readonly string[];
  readonly targetPolicyRuleKeys?: readonly string[];
}): string {
  const canonical = canonicalJsonStringify({
    category: input.category,
    origin: input.origin,
    ruleCode: input.ruleCode.trim(),
    targetStoryIds: [...(input.targetStoryIds ?? [])].sort(),
    targetSliceKeys: [...(input.targetSliceKeys ?? [])].sort(),
    targetRequirementRevisionIds: [...(input.targetRequirementRevisionIds ?? [])].sort(),
    targetScreenIds: [...(input.targetScreenIds ?? [])].sort(),
    targetPolicyRuleKeys: [...(input.targetPolicyRuleKeys ?? [])].sort()
  });
  return sha256Hex(canonical);
}

export function computeReviewInputDigest(input: {
  readonly storySetRevisionId: EpicStorySetRevisionId;
  readonly storySetContentDigest: string;
  readonly pinnedInputs: EpicReviewPinnedInputs;
  readonly pinnedVisualInspectionRecordIds?: readonly VisualInspectionRecordId[];
  readonly pinnedConfirmedObservationIds?: readonly string[];
}): string {
  return sha256Hex(
    canonicalJsonStringify({
      storySetRevisionId: input.storySetRevisionId,
      storySetContentDigest: input.storySetContentDigest,
      pinnedInputs: {
        ...input.pinnedInputs,
        inScopeRequirementRevisionIds: [...input.pinnedInputs.inScopeRequirementRevisionIds].sort()
      },
      pinnedVisualInspectionRecordIds: [...(input.pinnedVisualInspectionRecordIds ?? [])].sort(),
      pinnedConfirmedObservationIds: [...(input.pinnedConfirmedObservationIds ?? [])].sort()
    })
  );
}

export function computeReviewContentDigest(input: {
  readonly initialStorySetRevisionId: EpicStorySetRevisionId;
  readonly finalStorySetRevisionId: EpicStorySetRevisionId;
  readonly finalStorySetContentDigest: string;
  readonly finalReviewInputDigest: string;
  readonly status: EpicReviewStatus;
  readonly convergenceStatus: EpicReviewConvergenceStatus;
  readonly findings: readonly EpicReviewFinding[];
  readonly escalations: readonly EpicReviewEscalation[];
}): string {
  return sha256Hex(
    canonicalJsonStringify({
      initialStorySetRevisionId: input.initialStorySetRevisionId,
      finalStorySetRevisionId: input.finalStorySetRevisionId,
      finalStorySetContentDigest: input.finalStorySetContentDigest,
      finalReviewInputDigest: input.finalReviewInputDigest,
      status: input.status,
      convergenceStatus: input.convergenceStatus,
      findings: input.findings.map((f) => ({
        id: f.id,
        fingerprint: f.fingerprint,
        status: f.status,
        severity: f.severity,
        origin: f.origin,
        visualEvidenceMode: f.visualEvidenceMode
      })),
      escalations: input.escalations.map((e) => ({
        id: e.id,
        status: e.status,
        disposition: e.disposition ?? null,
        waivableByFounderDecision: e.waivableByFounderDecision
      }))
    })
  );
}

function validateVisualProvenanceInvariants(params: {
  readonly findingTitle: string;
  readonly origin: EpicReviewFindingOrigin;
  readonly visualEvidenceMode: EpicReviewVisualEvidenceMode;
  readonly evidence: readonly EpicReviewFindingEvidence[];
  readonly pinnedVisualInspectionRecordIds: ReadonlySet<string>;
  readonly pinnedConfirmedObservationIds: ReadonlySet<string>;
}): void {
  if (params.origin === 'deterministic-structural') {
    if (
      params.visualEvidenceMode !== 'deterministic-check' &&
      params.visualEvidenceMode !== 'not-applicable'
    ) {
      throw new EpicIndependentReviewValidationError(
        `Deterministic finding '${params.findingTitle}' cannot use visualEvidenceMode '${params.visualEvidenceMode}'`
      );
    }
  } else if (params.origin === 'semantic-review') {
    if (params.visualEvidenceMode === 'deterministic-check') {
      throw new EpicIndependentReviewValidationError(
        `Semantic finding '${params.findingTitle}' cannot use visualEvidenceMode 'deterministic-check'`
      );
    }
  }

  if (params.visualEvidenceMode === 'visual-observation') {
    if (params.origin !== 'semantic-review') {
      throw new EpicIndependentReviewValidationError(
        `Finding '${params.findingTitle}' with visualEvidenceMode 'visual-observation' must have origin 'semantic-review'`
      );
    }
    const citedObservations = params.evidence.filter(
      (ev) =>
        (typeof ev.visualInspectionRecordId === 'string' &&
          ev.visualInspectionRecordId.trim().length > 0) ||
        (typeof ev.confirmedObservationId === 'string' &&
          ev.confirmedObservationId.trim().length > 0)
    );
    if (citedObservations.length === 0) {
      throw new EpicIndependentReviewValidationError(
        `Finding '${params.findingTitle}' with visualEvidenceMode 'visual-observation' must cite at least one visualInspectionRecordId or confirmedObservationId`
      );
    }
    for (const ev of citedObservations) {
      if (
        ev.visualInspectionRecordId &&
        !params.pinnedVisualInspectionRecordIds.has(ev.visualInspectionRecordId)
      ) {
        throw new EpicIndependentReviewValidationError(
          `Finding '${params.findingTitle}' cites unpinned visualInspectionRecordId '${ev.visualInspectionRecordId}'`
        );
      }
      if (
        ev.confirmedObservationId &&
        !params.pinnedConfirmedObservationIds.has(ev.confirmedObservationId)
      ) {
        throw new EpicIndependentReviewValidationError(
          `Finding '${params.findingTitle}' cites unpinned confirmedObservationId '${ev.confirmedObservationId}'`
        );
      }
    }
  }
}

export interface CreateEpicReviewFindingInput {
  readonly category: EpicReviewFindingCategory;
  readonly origin: EpicReviewFindingOrigin;
  readonly visualEvidenceMode: EpicReviewVisualEvidenceMode;
  readonly ruleCode: string;
  readonly severity: EpicReviewFindingSeverity;
  readonly materiality: EpicReviewFindingMateriality;
  readonly remediationEligibility: EpicRemediationEligibility;
  readonly status?: EpicReviewFindingStatus;
  readonly title: string;
  readonly description: string;
  readonly evidence: readonly EpicReviewFindingEvidence[];
  readonly targetStoryIds?: readonly StoryId[];
  readonly targetSliceKeys?: readonly string[];
  readonly targetRequirementRevisionIds?: readonly RequirementRevisionId[];
  readonly targetScreenIds?: readonly string[];
  readonly targetPolicyRuleKeys?: readonly string[];
  readonly recommendedAction: string;
  readonly attemptNumber: number;
}

export function createEpicReviewFinding(params: {
  readonly reviewId: EpicIndependentReviewId;
  readonly finding: CreateEpicReviewFindingInput;
  readonly pinnedVisualInspectionRecordIds?: readonly VisualInspectionRecordId[];
  readonly pinnedConfirmedObservationIds?: readonly string[];
}): EpicReviewFinding {
  const f = params.finding;
  if (!f.title.trim()) {
    throw new EpicIndependentReviewValidationError('Epic review finding title must be non-empty');
  }
  if (!f.ruleCode.trim()) {
    throw new EpicIndependentReviewValidationError(
      'Epic review finding ruleCode must be non-empty'
    );
  }
  if (!f.description.trim()) {
    throw new EpicIndependentReviewValidationError(
      'Epic review finding description must be non-empty'
    );
  }
  if (!f.recommendedAction.trim()) {
    throw new EpicIndependentReviewValidationError(
      'Epic review finding recommendedAction must be non-empty'
    );
  }

  validateVisualProvenanceInvariants({
    findingTitle: f.title,
    origin: f.origin,
    visualEvidenceMode: f.visualEvidenceMode,
    evidence: f.evidence,
    pinnedVisualInspectionRecordIds: new Set(params.pinnedVisualInspectionRecordIds ?? []),
    pinnedConfirmedObservationIds: new Set(params.pinnedConfirmedObservationIds ?? [])
  });

  const targetStoryIds = [...(f.targetStoryIds ?? [])].sort();
  const targetSliceKeys = [...(f.targetSliceKeys ?? [])].sort();
  const targetRequirementRevisionIds = [...(f.targetRequirementRevisionIds ?? [])].sort();
  const targetScreenIds = [...(f.targetScreenIds ?? [])].sort();
  const targetPolicyRuleKeys = [...(f.targetPolicyRuleKeys ?? [])].sort();

  const fingerprint = computeFindingFingerprint({
    category: f.category,
    origin: f.origin,
    ruleCode: f.ruleCode,
    targetStoryIds,
    targetSliceKeys,
    targetRequirementRevisionIds,
    targetScreenIds,
    targetPolicyRuleKeys
  });

  return Object.freeze({
    id: deriveEpicReviewFindingId(params.reviewId, fingerprint),
    fingerprint,
    category: f.category,
    origin: f.origin,
    visualEvidenceMode: f.visualEvidenceMode,
    ruleCode: f.ruleCode.trim(),
    severity: f.severity,
    materiality: f.materiality,
    remediationEligibility: f.remediationEligibility,
    status: f.status ?? 'open',
    title: f.title.trim(),
    description: f.description.trim(),
    evidence: Object.freeze(f.evidence.map((e) => Object.freeze({ ...e }))),
    targetStoryIds: Object.freeze(targetStoryIds),
    targetSliceKeys: Object.freeze(targetSliceKeys),
    targetRequirementRevisionIds: Object.freeze(targetRequirementRevisionIds),
    targetScreenIds: Object.freeze(targetScreenIds),
    targetPolicyRuleKeys: Object.freeze(targetPolicyRuleKeys),
    recommendedAction: f.recommendedAction.trim(),
    firstDetectedAttemptNumber: f.attemptNumber,
    lastDetectedAttemptNumber: f.attemptNumber,
    occurrenceCount: 1
  });
}

export function mergeAttemptFindings(params: {
  readonly existingFindings: readonly EpicReviewFinding[];
  readonly attemptFindings: readonly EpicReviewFinding[];
  readonly attemptNumber: number;
  readonly markDisappearedAsResolved: boolean;
}): readonly EpicReviewFinding[] {
  const byFingerprint = new Map<string, EpicReviewFinding>();
  for (const ef of params.existingFindings) {
    byFingerprint.set(ef.fingerprint, ef);
  }

  const seenInAttempt = new Set<string>();
  for (const nf of params.attemptFindings) {
    seenInAttempt.add(nf.fingerprint);
    const prev = byFingerprint.get(nf.fingerprint);
    if (!prev) {
      byFingerprint.set(nf.fingerprint, nf);
    } else {
      byFingerprint.set(
        nf.fingerprint,
        Object.freeze({
          ...prev,
          status: prev.status === 'accepted-by-founder' ? 'accepted-by-founder' : 'open',
          lastDetectedAttemptNumber: params.attemptNumber,
          occurrenceCount: prev.occurrenceCount + 1,
          evidence: nf.evidence.length > 0 ? nf.evidence : prev.evidence
        })
      );
    }
  }

  if (params.markDisappearedAsResolved) {
    for (const [fp, ef] of byFingerprint.entries()) {
      if (!seenInAttempt.has(fp) && ef.status === 'open') {
        byFingerprint.set(
          fp,
          Object.freeze({
            ...ef,
            status: 'resolved-by-remediation'
          })
        );
      }
    }
  }

  return Object.freeze(
    [...byFingerprint.values()].sort((a, b) => a.fingerprint.localeCompare(b.fingerprint))
  );
}

export function createEpicReviewEscalation(params: {
  readonly reviewId: EpicIndependentReviewId;
  readonly reason: EpicReviewEscalation['reason'];
  readonly summary: string;
  readonly linkedFindings: readonly EpicReviewFinding[];
}): EpicReviewEscalation {
  if (!params.summary.trim()) {
    throw new EpicIndependentReviewValidationError('Escalation summary must be non-empty');
  }
  if (params.linkedFindings.length === 0) {
    throw new EpicIndependentReviewValidationError('Escalation must link at least one finding');
  }
  const sortedFindings = [...params.linkedFindings].sort((a, b) =>
    a.fingerprint.localeCompare(b.fingerprint)
  );
  const linkedFindingIds = sortedFindings.map((f) => f.id);
  const linkedFindingFingerprints = sortedFindings.map((f) => f.fingerprint);
  const waivableByFounderDecision = sortedFindings.every((f) => isFindingWaivableByFounder(f));
  const compositeKey = `${params.reason}:${linkedFindingFingerprints.join(',')}`;

  return Object.freeze({
    id: deriveEpicReviewEscalationId(params.reviewId, compositeKey),
    reason: params.reason,
    summary: params.summary.trim(),
    linkedFindingIds: Object.freeze(linkedFindingIds),
    linkedFindingFingerprints: Object.freeze(linkedFindingFingerprints),
    waivableByFounderDecision,
    status: 'open'
  });
}

export interface CreateEpicIndependentReviewParams {
  readonly id: EpicIndependentReviewId | string;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly scope: InitiativeScope;
  readonly reviewNumber: number;
  readonly supersedesReviewId?: EpicIndependentReviewId;
  readonly idempotencyKey?: string;
  readonly storySetId: EpicStorySetId;
  readonly storySetRevisionId: EpicStorySetRevisionId;
  readonly storySetContentDigest: string;
  readonly pinnedInputs: EpicReviewPinnedInputs;
  readonly pinnedVisualInspectionRecordIds?: readonly VisualInspectionRecordId[];
  readonly pinnedConfirmedObservationIds?: readonly string[];
  readonly maxRemediationAttempts?: number;
  readonly initialAttempt: {
    readonly attemptId: EpicReviewAttemptId | string;
    readonly freshInvocationMarker: string;
    readonly provider?: string;
    readonly model?: string;
    readonly executedAt: Instant;
  };
  readonly initialFindings: readonly CreateEpicReviewFindingInput[];
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
}

export function createEpicIndependentReview(
  params: CreateEpicIndependentReviewParams
): EpicIndependentReview {
  if (isLegacyScope(params.scope)) {
    throw new LegacyScopeAssignmentError('EpicIndependentReview');
  }
  validatePlanningScope(params.scope);

  if (params.reviewNumber < 1 || !Number.isInteger(params.reviewNumber)) {
    throw new EpicIndependentReviewValidationError('reviewNumber must be a positive integer');
  }

  const maxRemediationAttempts =
    params.maxRemediationAttempts ?? DEFAULT_MAX_EPIC_REMEDIATION_ATTEMPTS;
  if (
    !Number.isInteger(maxRemediationAttempts) ||
    maxRemediationAttempts < 0 ||
    maxRemediationAttempts > MAX_EPIC_REMEDIATION_ATTEMPTS_HARD_CAP
  ) {
    throw new EpicIndependentReviewValidationError(
      `maxRemediationAttempts must be an integer between 0 and ${MAX_EPIC_REMEDIATION_ATTEMPTS_HARD_CAP}`
    );
  }

  if (!isValidInstant(params.createdAt) || !isValidInstant(params.initialAttempt.executedAt)) {
    throw new EpicIndependentReviewValidationError('Invalid timestamp on EpicIndependentReview');
  }
  if (!params.initialAttempt.freshInvocationMarker.trim()) {
    throw new EpicIndependentReviewValidationError(
      'freshInvocationMarker must be non-empty for independent review'
    );
  }

  const id = createEpicIndependentReviewId(params.id);
  const pinnedVisualInspectionRecordIds = Object.freeze([
    ...(params.pinnedVisualInspectionRecordIds ?? [])
  ]);
  const pinnedConfirmedObservationIds = Object.freeze([
    ...(params.pinnedConfirmedObservationIds ?? [])
  ]);

  const createdFindings = params.initialFindings.map((f) =>
    createEpicReviewFinding({
      reviewId: id,
      finding: f,
      pinnedVisualInspectionRecordIds,
      pinnedConfirmedObservationIds
    })
  );
  const findings = mergeAttemptFindings({
    existingFindings: [],
    attemptFindings: createdFindings,
    attemptNumber: 1,
    markDisappearedAsResolved: false
  });

  const openBlocking = findings.filter((f) => f.status === 'open' && f.severity === 'blocking');
  const attempt: EpicReviewAttempt = Object.freeze({
    id: createEpicReviewAttemptId(params.initialAttempt.attemptId),
    attemptNumber: 1,
    storySetRevisionId: params.storySetRevisionId,
    storySetContentDigest: params.storySetContentDigest,
    freshInvocationMarker: params.initialAttempt.freshInvocationMarker,
    generatorVerdictExcluded: true,
    provider: params.initialAttempt.provider,
    model: params.initialAttempt.model,
    deterministicFindingCount: findings.filter((f) => f.origin === 'deterministic-structural')
      .length,
    semanticFindingCount: findings.filter((f) => f.origin === 'semantic-review').length,
    openBlockingCount: openBlocking.length,
    findingFingerprints: Object.freeze(findings.map((f) => f.fingerprint)),
    executedAt: params.initialAttempt.executedAt
  });

  const initialReviewInputDigest = computeReviewInputDigest({
    storySetRevisionId: params.storySetRevisionId,
    storySetContentDigest: params.storySetContentDigest,
    pinnedInputs: params.pinnedInputs,
    pinnedVisualInspectionRecordIds,
    pinnedConfirmedObservationIds
  });

  const escalations: EpicReviewEscalation[] = [];
  const founderRequiredFindings = openBlocking.filter(
    (f) => f.remediationEligibility === 'founder-decision-required'
  );
  let status: EpicReviewStatus = 'PASSED';
  let convergenceStatus: EpicReviewConvergenceStatus = 'converged';

  if (openBlocking.length > 0) {
    if (founderRequiredFindings.length > 0) {
      status = 'ESCALATED_TO_FOUNDER';
      convergenceStatus = 'escalated-material';
      escalations.push(
        createEpicReviewEscalation({
          reviewId: id,
          reason: 'founder-decision-required',
          summary: `${founderRequiredFindings.length} material/authority finding(s) require founder decision or upstream resolution`,
          linkedFindings: founderRequiredFindings
        })
      );
    } else if (maxRemediationAttempts === 0) {
      status = 'BLOCKED_EXHAUSTED';
      convergenceStatus = 'exhausted';
      escalations.push(
        createEpicReviewEscalation({
          reviewId: id,
          reason: 'remediation-exhausted',
          summary: `Review found ${openBlocking.length} blocking finding(s) in review-only mode (maxRemediationAttempts=0)`,
          linkedFindings: openBlocking
        })
      );
    } else {
      status = 'BLOCKED_FINDINGS';
      convergenceStatus = 'in-progress';
    }
  }

  const reviewContentDigest = computeReviewContentDigest({
    initialStorySetRevisionId: params.storySetRevisionId,
    finalStorySetRevisionId: params.storySetRevisionId,
    finalStorySetContentDigest: params.storySetContentDigest,
    finalReviewInputDigest: initialReviewInputDigest,
    status,
    convergenceStatus,
    findings,
    escalations
  });

  return Object.freeze({
    id,
    productId: params.productId,
    initiativeId: params.initiativeId,
    candidateId: params.candidateId,
    scope: params.scope,
    reviewNumber: params.reviewNumber,
    supersedesReviewId: params.supersedesReviewId,
    idempotencyKey: params.idempotencyKey,
    storySetId: params.storySetId,
    initialStorySetRevisionId: params.storySetRevisionId,
    initialStorySetContentDigest: params.storySetContentDigest,
    initialReviewInputDigest,
    finalStorySetRevisionId: params.storySetRevisionId,
    finalStorySetContentDigest: params.storySetContentDigest,
    finalReviewInputDigest: initialReviewInputDigest,
    remediatedStorySetRevisionIds: Object.freeze([]),
    pinnedInputs: Object.freeze({ ...params.pinnedInputs }),
    pinnedVisualInspectionRecordIds,
    pinnedConfirmedObservationIds,
    maxRemediationAttempts,
    status,
    convergenceStatus,
    reviewAttempts: Object.freeze([attempt]),
    findings,
    remediationAttempts: Object.freeze([]),
    escalations: Object.freeze(escalations),
    reviewContentDigest,
    createdBy: params.createdBy,
    createdAt: params.createdAt,
    updatedAt: params.createdAt
  });
}

export function recordRemediationAndReReview(params: {
  readonly review: EpicIndependentReview;
  readonly remediation: {
    readonly remediationAttemptId: EpicRemediationAttemptId | string;
    readonly sourceStorySetRevisionId: EpicStorySetRevisionId;
    readonly targetStorySetRevisionId: EpicStorySetRevisionId;
    readonly targetStorySetContentDigest: string;
    readonly targetedFindingFingerprints: readonly string[];
    readonly operations: readonly EpicRemediationOperation[];
    readonly provider?: string;
    readonly model?: string;
    readonly executedAt: Instant;
  };
  readonly reReview: {
    readonly attemptId: EpicReviewAttemptId | string;
    readonly freshInvocationMarker: string;
    readonly provider?: string;
    readonly model?: string;
    readonly executedAt: Instant;
    readonly findings: readonly CreateEpicReviewFindingInput[];
  };
  readonly convergenceDecision: {
    readonly status: EpicReviewStatus;
    readonly convergenceStatus: EpicReviewConvergenceStatus;
    readonly newEscalations?: readonly {
      readonly reason: EpicReviewEscalation['reason'];
      readonly summary: string;
      readonly linkedFindingFingerprints: readonly string[];
    }[];
  };
}): EpicIndependentReview {
  const { review } = params;
  const nextAttemptNum = review.remediationAttempts.length + 1;
  if (nextAttemptNum > review.maxRemediationAttempts) {
    throw new EpicRemediationBoundExceededError(review.maxRemediationAttempts, nextAttemptNum);
  }
  if (!params.reReview.freshInvocationMarker.trim()) {
    throw new EpicIndependentReviewValidationError(
      'freshInvocationMarker must be non-empty on re-review'
    );
  }

  const remediationAttempt: EpicRemediationAttempt = Object.freeze({
    id: createEpicRemediationAttemptId(params.remediation.remediationAttemptId),
    attemptNumber: nextAttemptNum,
    sourceStorySetRevisionId: params.remediation.sourceStorySetRevisionId,
    targetStorySetRevisionId: params.remediation.targetStorySetRevisionId,
    targetedFindingFingerprints: Object.freeze([...params.remediation.targetedFindingFingerprints]),
    operations: Object.freeze(params.remediation.operations.map((o) => Object.freeze({ ...o }))),
    authorityGuardPassed: true,
    provider: params.remediation.provider,
    model: params.remediation.model,
    executedAt: params.remediation.executedAt
  });

  const nextReviewAttemptNumber = review.reviewAttempts.length + 1;
  const createdAttemptFindings = params.reReview.findings.map((f) =>
    createEpicReviewFinding({
      reviewId: review.id,
      finding: { ...f, attemptNumber: nextReviewAttemptNumber },
      pinnedVisualInspectionRecordIds: review.pinnedVisualInspectionRecordIds,
      pinnedConfirmedObservationIds: review.pinnedConfirmedObservationIds
    })
  );

  const mergedFindings = mergeAttemptFindings({
    existingFindings: review.findings,
    attemptFindings: createdAttemptFindings,
    attemptNumber: nextReviewAttemptNumber,
    markDisappearedAsResolved: true
  });

  const openBlocking = mergedFindings.filter(
    (f) => f.status === 'open' && f.severity === 'blocking'
  );

  const reReviewAttempt: EpicReviewAttempt = Object.freeze({
    id: createEpicReviewAttemptId(params.reReview.attemptId),
    attemptNumber: nextReviewAttemptNumber,
    storySetRevisionId: params.remediation.targetStorySetRevisionId,
    storySetContentDigest: params.remediation.targetStorySetContentDigest,
    freshInvocationMarker: params.reReview.freshInvocationMarker,
    generatorVerdictExcluded: true,
    provider: params.reReview.provider,
    model: params.reReview.model,
    deterministicFindingCount: createdAttemptFindings.filter(
      (f) => f.origin === 'deterministic-structural'
    ).length,
    semanticFindingCount: createdAttemptFindings.filter((f) => f.origin === 'semantic-review')
      .length,
    openBlockingCount: openBlocking.length,
    findingFingerprints: Object.freeze(createdAttemptFindings.map((f) => f.fingerprint)),
    executedAt: params.reReview.executedAt
  });

  const findingsByFingerprint = new Map(mergedFindings.map((f) => [f.fingerprint, f]));
  const escalationsById = new Map(review.escalations.map((e) => [e.id, e]));
  for (const esc of params.convergenceDecision.newEscalations ?? []) {
    const linked = esc.linkedFindingFingerprints
      .map((fp) => findingsByFingerprint.get(fp))
      .filter((f): f is EpicReviewFinding => Boolean(f));
    if (linked.length > 0) {
      const createdEsc = createEpicReviewEscalation({
        reviewId: review.id,
        reason: esc.reason,
        summary: esc.summary,
        linkedFindings: linked
      });
      if (!escalationsById.has(createdEsc.id)) {
        escalationsById.set(createdEsc.id, createdEsc);
      }
    }
  }

  const finalStorySetRevisionId = params.remediation.targetStorySetRevisionId;
  const finalStorySetContentDigest = params.remediation.targetStorySetContentDigest;
  const finalReviewInputDigest = computeReviewInputDigest({
    storySetRevisionId: finalStorySetRevisionId,
    storySetContentDigest: finalStorySetContentDigest,
    pinnedInputs: review.pinnedInputs,
    pinnedVisualInspectionRecordIds: review.pinnedVisualInspectionRecordIds,
    pinnedConfirmedObservationIds: review.pinnedConfirmedObservationIds
  });
  const remediatedStorySetRevisionIds = Object.freeze([
    ...review.remediatedStorySetRevisionIds,
    finalStorySetRevisionId
  ]);
  const escalations = Object.freeze([...escalationsById.values()]);

  const reviewContentDigest = computeReviewContentDigest({
    initialStorySetRevisionId: review.initialStorySetRevisionId,
    finalStorySetRevisionId,
    finalStorySetContentDigest,
    finalReviewInputDigest,
    status: params.convergenceDecision.status,
    convergenceStatus: params.convergenceDecision.convergenceStatus,
    findings: mergedFindings,
    escalations
  });

  return Object.freeze({
    ...review,
    finalStorySetRevisionId,
    finalStorySetContentDigest,
    finalReviewInputDigest,
    remediatedStorySetRevisionIds,
    status: params.convergenceDecision.status,
    convergenceStatus: params.convergenceDecision.convergenceStatus,
    reviewAttempts: Object.freeze([...review.reviewAttempts, reReviewAttempt]),
    findings: mergedFindings,
    remediationAttempts: Object.freeze([...review.remediationAttempts, remediationAttempt]),
    escalations,
    reviewContentDigest,
    updatedAt: params.reReview.executedAt
  });
}

export function escalateEpicIndependentReview(params: {
  readonly review: EpicIndependentReview;
  readonly reason: EpicReviewEscalation['reason'];
  readonly summary: string;
  readonly linkedFindings: readonly EpicReviewFinding[];
  readonly convergenceStatus?: EpicReviewConvergenceStatus;
  readonly updatedAt: Instant;
}): EpicIndependentReview {
  if (!isValidInstant(params.updatedAt)) {
    throw new EpicIndependentReviewValidationError('Invalid updatedAt timestamp');
  }
  const { review } = params;
  const escalationsById = new Map(review.escalations.map((e) => [e.id, e]));
  const createdEsc = createEpicReviewEscalation({
    reviewId: review.id,
    reason: params.reason,
    summary: params.summary,
    linkedFindings: params.linkedFindings
  });
  if (!escalationsById.has(createdEsc.id)) {
    escalationsById.set(createdEsc.id, createdEsc);
  }
  const escalations = Object.freeze([...escalationsById.values()]);
  const convergenceStatus = params.convergenceStatus ?? 'nonconvergent-repeated-findings';
  const status: EpicReviewStatus = 'ESCALATED_TO_FOUNDER';
  const reviewContentDigest = computeReviewContentDigest({
    initialStorySetRevisionId: review.initialStorySetRevisionId,
    finalStorySetRevisionId: review.finalStorySetRevisionId,
    finalStorySetContentDigest: review.finalStorySetContentDigest,
    finalReviewInputDigest: review.finalReviewInputDigest,
    status,
    convergenceStatus,
    findings: review.findings,
    escalations
  });

  return Object.freeze({
    ...review,
    status,
    convergenceStatus,
    escalations,
    reviewContentDigest,
    updatedAt: params.updatedAt
  });
}

export function resolveEpicReviewEscalation(params: {
  readonly review: EpicIndependentReview;
  readonly escalationId: EpicReviewEscalationId;
  readonly actor: AuthenticatedActor;
  readonly disposition: EpicReviewEscalationDisposition;
  readonly rationale: string;
  readonly resolvedAt: Instant;
}): EpicIndependentReview {
  if (params.actor.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(
      'Only an authenticated human actor can resolve an epic review escalation'
    );
  }
  if (!params.rationale.trim()) {
    throw new EpicIndependentReviewValidationError(
      'Escalation resolution requires a non-empty rationale'
    );
  }
  if (!isValidInstant(params.resolvedAt)) {
    throw new EpicIndependentReviewValidationError('Invalid resolvedAt timestamp');
  }

  const target = params.review.escalations.find((e) => e.id === params.escalationId);
  if (!target) {
    throw new EpicIndependentReviewValidationError(
      `Escalation '${params.escalationId}' not found on review '${params.review.id}'`
    );
  }
  if (target.status !== 'open') {
    throw new EpicIndependentReviewValidationError(
      `Escalation '${params.escalationId}' is already in status '${target.status}'`
    );
  }

  if (params.disposition === 'accepted-by-founder' && !target.waivableByFounderDecision) {
    throw new EpicIndependentReviewValidationError(
      `Escalation '${params.escalationId}' contains deterministic structural or material authority/design-artifact blockers and cannot be waived via 'accepted-by-founder'. Use 'requires-upstream-change-and-rerun' after resolving the upstream defect.`
    );
  }

  const nextEscalationStatus: EpicReviewEscalationStatus =
    params.disposition === 'accepted-by-founder'
      ? 'resolved-accepted'
      : 'acknowledged-awaiting-rerun';

  const updatedEscalations = Object.freeze(
    params.review.escalations.map((esc) =>
      esc.id === params.escalationId
        ? Object.freeze({
            ...esc,
            status: nextEscalationStatus,
            disposition: params.disposition,
            resolvedBy: params.actor.id,
            resolvedAt: params.resolvedAt,
            resolutionRationale: params.rationale.trim()
          })
        : esc
    )
  );

  const linkedFingerprints = new Set(target.linkedFindingFingerprints);
  const updatedFindings = Object.freeze(
    params.review.findings.map((f) => {
      if (
        params.disposition === 'accepted-by-founder' &&
        linkedFingerprints.has(f.fingerprint) &&
        f.status === 'open'
      ) {
        return Object.freeze({
          ...f,
          status: 'accepted-by-founder' as const
        });
      }
      return f;
    })
  );

  const openBlocking = updatedFindings.filter(
    (f) => f.status === 'open' && f.severity === 'blocking'
  );
  const openEscalations = updatedEscalations.filter((e) => e.status === 'open');
  const awaitingRerunEscalations = updatedEscalations.filter(
    (e) => e.status === 'acknowledged-awaiting-rerun'
  );

  let nextStatus: EpicReviewStatus = params.review.status;
  if (
    openBlocking.length === 0 &&
    openEscalations.length === 0 &&
    awaitingRerunEscalations.length === 0
  ) {
    nextStatus = 'PASSED';
  } else if (awaitingRerunEscalations.length > 0 && openEscalations.length === 0) {
    nextStatus =
      params.review.convergenceStatus === 'exhausted'
        ? 'BLOCKED_EXHAUSTED'
        : 'ESCALATED_TO_FOUNDER';
  }

  const reviewContentDigest = computeReviewContentDigest({
    initialStorySetRevisionId: params.review.initialStorySetRevisionId,
    finalStorySetRevisionId: params.review.finalStorySetRevisionId,
    finalStorySetContentDigest: params.review.finalStorySetContentDigest,
    finalReviewInputDigest: params.review.finalReviewInputDigest,
    status: nextStatus,
    convergenceStatus: params.review.convergenceStatus,
    findings: updatedFindings,
    escalations: updatedEscalations
  });

  return Object.freeze({
    ...params.review,
    status: nextStatus,
    findings: updatedFindings,
    escalations: updatedEscalations,
    reviewContentDigest,
    updatedAt: params.resolvedAt
  });
}
