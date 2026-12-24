import type { AuthenticatedActor } from '../identity/AuthenticatedActor.js';
import { HumanActorRequiredForApprovalError } from '../governance/errors.js';
import type {
  ActorId,
  EngineeringDecisionId,
  Instant,
  PolicyConstraintRevisionId,
  RequirementRevisionId,
  RequirementsBaselineId,
  StoryId
} from '../requirements/ids.js';
import {
  createActorId,
  createEngineeringDecisionId,
  createPolicyConstraintRevisionId,
  createRequirementRevisionId,
  createRequirementsBaselineId,
  createStoryId,
  isValidInstant
} from '../requirements/ids.js';
import type { Story, StoryPrerequisiteLink } from '../requirements/Story.js';
import type { InitiativeId, ProductId, RepositorySnapshotId } from '../product/ids.js';
import { createInitiativeId, createProductId, createRepositorySnapshotId } from '../product/ids.js';
import { isLegacyScope, validatePlanningScope } from '../product/Scope.js';
import { LegacyScopeAssignmentError } from '../product/errors.js';
import type { ArchitecturePolicyRevisionId } from '../architecture-policy/ids.js';
import { createArchitecturePolicyRevisionId } from '../architecture-policy/ids.js';
import { canonicalJsonStringify } from '../architecture-policy/ArchitecturePolicy.js';
import { sha256Hex } from '../roadmap/sha256.js';
import { FOUNDATION_LAYER_KINDS, type FoundationLayerKind } from './EpicArchitectureFoundation.js';
import type {
  ArchitecturePolicyExceptionRef,
  EpicDesignBranchMode,
  PinnedDecisionRevisionRef
} from './EpicCompilationManifest.js';
import type {
  EpicArchitectureFoundationRevisionId,
  EpicBehavioralSpecRevisionId,
  EpicCompilationCandidateId,
  EpicConditionalArtifactPlanRevisionId,
  EpicSharedSolutionDesignRevisionId,
  EpicStorySetId,
  EpicStorySetRevisionId,
  EpicVisualIntentContractRevisionId
} from './ids.js';
import {
  createEpicArchitectureFoundationRevisionId,
  createEpicBehavioralSpecRevisionId,
  createEpicCompilationCandidateId,
  createEpicConditionalArtifactPlanRevisionId,
  createEpicSharedSolutionDesignRevisionId,
  createEpicStorySetId,
  createEpicStorySetRevisionId,
  createEpicVisualIntentContractRevisionId
} from './ids.js';
import {
  EpicStorySetApprovalBlockedError,
  EpicStorySetAuthorityViolationError,
  EpicStorySetValidationError
} from './errors.js';

const SHA256_64_REGEX = /^[0-9a-f]{64}$/;

export const EPIC_STORY_SET_STATUSES = [
  'DRAFT',
  'PENDING_DECISIONS',
  'READY_FOR_APPROVAL',
  'APPROVED',
  'STALE',
  'SUPERSEDED'
] as const;
export type EpicStorySetStatus = (typeof EPIC_STORY_SET_STATUSES)[number];

export const STORY_SET_AUTHORITY_CLASSIFICATIONS = [
  'proposed-story-set',
  'founder-approved-story-set',
  'superseded-story-set'
] as const;
export type StorySetAuthorityClassification = (typeof STORY_SET_AUTHORITY_CLASSIFICATIONS)[number];

export const STORY_SET_PROMOTION_STATUSES = ['staged', 'promoted'] as const;
export type StorySetPromotionStatus = (typeof STORY_SET_PROMOTION_STATUSES)[number];

export const STORY_SLICE_KINDS = [
  'foundation',
  'domain-capability',
  'ui-capability',
  'integration-boundary',
  'crud-capability'
] as const;
export type StorySliceKind = (typeof STORY_SLICE_KINDS)[number];

export const STORY_SET_SLICING_STRATEGIES = [
  'greenfield-foundation-then-capabilities',
  'brownfield-capability-slices',
  'lightweight-crud-slices',
  'ui-capability-with-shared-contracts'
] as const;
export type StorySetSlicingStrategy = (typeof STORY_SET_SLICING_STRATEGIES)[number];

export const STAGED_STORY_STATUSES = [
  'pending',
  'generated',
  'validation-failed',
  'generation-failed'
] as const;
export type StagedStoryStatus = (typeof STAGED_STORY_STATUSES)[number];

export interface StorySetPinnedInputs {
  readonly approvedBaselineId: RequirementsBaselineId;
  readonly approvedBaselineDigest: string;
  readonly inScopeRequirementRevisionIds: readonly RequirementRevisionId[];
  readonly pinnedDecisionRefs: readonly PinnedDecisionRevisionRef[];
  readonly behavioralSpecRevisionId?: EpicBehavioralSpecRevisionId;
  readonly behavioralSpecDigest?: string;
  readonly architecturePolicyRevisionId?: ArchitecturePolicyRevisionId;
  readonly architecturePolicyDigest?: string;
  readonly effectivePolicyDigest?: string;
  readonly approvedExceptionRefs: readonly ArchitecturePolicyExceptionRef[];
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

export interface StoryArchitectureTraceability {
  readonly policyRevisionId: ArchitecturePolicyRevisionId;
  readonly policyDigest: string;
  readonly architectureFoundationRevisionId?: EpicArchitectureFoundationRevisionId;
  readonly architectureFoundationContentDigest?: string;
  readonly executableFoundationStoryKey?: string;
  readonly boundedContextKey?: string;
  readonly layerScope: readonly FoundationLayerKind[];
  readonly requiredPolicyRuleKeys: readonly string[];
  readonly requiredInvariantIds: readonly string[];
  readonly allowedInteractionContractKeys: readonly string[];
  readonly adrKeys: readonly string[];
  readonly appliedExceptionRefs: readonly ArchitecturePolicyExceptionRef[];
}

export interface StorySharedDesignRefs {
  readonly sharedSolutionDesignRevisionId?: EpicSharedSolutionDesignRevisionId;
  readonly sharedSolutionDesignDigest?: string;
  readonly contractKeys: readonly string[];
  readonly dataModelKeys: readonly string[];
  readonly integrationBoundaryKeys: readonly string[];
  readonly adrKeys: readonly string[];
}

export interface StoryUiDesignScreenRef {
  readonly screenId: string;
  readonly coveredStates: readonly string[];
  readonly assetHashes: readonly string[];
  readonly slicingNote?: string;
}

export interface StoryUiDesignRefs {
  readonly visualIntentContractRevisionId: EpicVisualIntentContractRevisionId;
  readonly visualIntentContractDigest: string;
  readonly designAuthorityDisclaimer: 'visual-intent-only-not-business-authority';
  readonly screenRefs: readonly StoryUiDesignScreenRef[];
  readonly sharedComponentTokenRuleKeys: readonly string[];
}

export interface EpicStorySliceSpec {
  readonly sliceKey: string;
  readonly storyId: StoryId;
  readonly title: string;
  readonly sliceKind: StorySliceKind;
  readonly objective: string;
  readonly inScope: readonly string[];
  readonly outOfScope: readonly string[];
  readonly requirementRevisionIds: readonly RequirementRevisionId[];
  readonly prerequisiteSliceKeys: readonly string[];
  readonly prerequisiteStoryIds: readonly StoryId[];
  readonly prerequisiteLinks?: readonly StoryPrerequisiteLink[];
  readonly independentVerificationSummary: string;
  readonly architectureTraceability?: StoryArchitectureTraceability;
  readonly sharedDesignRefs?: StorySharedDesignRefs;
  readonly uiDesignRefs?: StoryUiDesignRefs;
  readonly postSeedOnly?: boolean;
}

export interface UncoveredRequirementReport {
  readonly requirementRevisionId: RequirementRevisionId;
  readonly reason: string;
  readonly blocking: boolean;
}

export interface SliceSplitDecision {
  readonly originalSliceKey: string;
  readonly resultingSliceKeys: readonly string[];
  readonly rationale: string;
}

export interface EpicDecompositionPlan {
  readonly strategy: StorySetSlicingStrategy;
  readonly slicingRationale: string;
  readonly slices: readonly EpicStorySliceSpec[];
  readonly uncoveredRequirements: readonly UncoveredRequirementReport[];
  readonly excludedOperatorSeedTaskIds: readonly string[];
  readonly splitDecisions: readonly SliceSplitDecision[];
  readonly executionOrder?: readonly StoryId[];
}

export interface PromotedStorySnapshot {
  readonly storyId: StoryId;
  readonly version: number;
  readonly normativeContentHash: string;
}

export interface StagedCompiledStory {
  readonly sliceKey: string;
  readonly storyId: StoryId;
  readonly projectionId: string;
  readonly sliceInputDigest: string;
  readonly status: StagedStoryStatus;
  readonly story?: Story;
  readonly contentHash?: string;
  readonly normativeContentHash?: string;
  readonly provider?: string;
  readonly model?: string;
  readonly attemptCount: number;
  readonly repairsNeeded: number;
  readonly declaredBaselineId?: RequirementsBaselineId;
  readonly declaredRequirementRevisionIds: readonly RequirementRevisionId[];
  readonly declaredPolicyConstraintRevisionIds: readonly PolicyConstraintRevisionId[];
  readonly declaredEngineeringDecisionIds: readonly EngineeringDecisionId[];
  readonly validationErrors: readonly string[];
  readonly verifiedAt?: Instant;
}

export interface StorySetCoverageReport {
  readonly inScopeRequirementRevisionIds: readonly RequirementRevisionId[];
  readonly assignedRequirementRevisionIds: readonly RequirementRevisionId[];
  readonly uncoveredRequirementRevisionIds: readonly RequirementRevisionId[];
  readonly silentScopeExpansionIds: readonly RequirementRevisionId[];
  readonly overlappingRequirementIds: readonly RequirementRevisionId[];
  readonly coveredUiScreens: readonly string[];
  readonly uncoveredUiScreens: readonly string[];
  readonly uncoveredUiStates: readonly string[];
  readonly coveragePercentage: number;
  readonly isComplete: boolean;
}

export type StorySetValidationSeverity = 'error' | 'warning';

export interface StorySetValidationIssue {
  readonly code: string;
  readonly severity: StorySetValidationSeverity;
  readonly message: string;
  readonly sliceKey?: string;
  readonly storyId?: StoryId;
  readonly refId?: string;
}

export interface StorySetValidationReport {
  readonly isValid: boolean;
  readonly issues: readonly StorySetValidationIssue[];
  readonly validatedAt: Instant;
}

export interface EpicStorySetApprovalRecord {
  readonly actorId: ActorId;
  readonly actorType: 'human';
  readonly actorRole?: string;
  readonly approvedAt: Instant;
  readonly rationale?: string;
}

export interface EpicStorySetRevision {
  readonly id: EpicStorySetRevisionId;
  readonly storySetId: EpicStorySetId;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: EpicStorySetRevisionId;
  readonly supersededByRevisionId?: EpicStorySetRevisionId;
  readonly status: EpicStorySetStatus;
  readonly authorityClassification: StorySetAuthorityClassification;
  readonly promotionStatus: StorySetPromotionStatus;
  readonly promotedStoryIds: readonly StoryId[];
  readonly promotedStorySnapshots?: readonly PromotedStorySnapshot[];
  readonly executionOrder?: readonly StoryId[];
  readonly pinnedInputs: StorySetPinnedInputs;
  readonly storySetInputDigest: string;
  readonly decompositionPlan: EpicDecompositionPlan;
  readonly decompositionPlanDigest: string;
  readonly stagedStories: readonly StagedCompiledStory[];
  readonly stagedStoriesDigest: string;
  readonly coverageReport: StorySetCoverageReport;
  readonly validationReport: StorySetValidationReport;
  readonly storySetContentDigest: string;
  readonly staleReasons: readonly string[];
  readonly approvalRecord?: EpicStorySetApprovalRecord;
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
}

export interface CreateEpicStorySetRevisionParams {
  readonly id: EpicStorySetRevisionId | string;
  readonly storySetId: EpicStorySetId | string;
  readonly productId: ProductId | string;
  readonly initiativeId: InitiativeId | string;
  readonly candidateId: EpicCompilationCandidateId | string;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: EpicStorySetRevisionId | string;
  readonly supersededByRevisionId?: EpicStorySetRevisionId | string;
  readonly status: EpicStorySetStatus;
  readonly authorityClassification?: StorySetAuthorityClassification;
  readonly promotionStatus?: StorySetPromotionStatus;
  readonly promotedStoryIds?: readonly (StoryId | string)[];
  readonly promotedStorySnapshots?: readonly PromotedStorySnapshot[];
  readonly executionOrder?: readonly (StoryId | string)[];
  readonly pinnedInputs: StorySetPinnedInputs;
  readonly decompositionPlan: EpicDecompositionPlan;
  readonly stagedStories: readonly StagedCompiledStory[];
  readonly coverageReport: StorySetCoverageReport;
  readonly validationReport: StorySetValidationReport;
  readonly staleReasons?: readonly string[];
  readonly approvalRecord?: EpicStorySetApprovalRecord;
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
}

function assertSha256(value: string, label: string): string {
  if (typeof value !== 'string' || !SHA256_64_REGEX.test(value)) {
    throw new EpicStorySetValidationError(
      `${label} must be a 64-char lowercase SHA-256 hex digest`
    );
  }
  return value;
}

function assertNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EpicStorySetValidationError(`${label} must be a non-empty string`);
  }
  return value.trim();
}

function uniqueSortedStrings(values: readonly string[]): readonly string[] {
  return Object.freeze(
    Array.from(new Set(values.map((v) => v.trim()).filter((v) => v.length > 0))).sort((a, b) =>
      a.localeCompare(b)
    )
  );
}

function canonicalizeExceptionRefs(
  refs: readonly ArchitecturePolicyExceptionRef[]
): readonly ArchitecturePolicyExceptionRef[] {
  return Object.freeze(
    [...refs]
      .map((ref) =>
        Object.freeze({
          exceptionId: assertNonEmptyString(ref.exceptionId, 'exceptionRef.exceptionId'),
          exceptionDigest: assertSha256(ref.exceptionDigest, 'exceptionRef.exceptionDigest')
        })
      )
      .sort((a, b) => a.exceptionId.localeCompare(b.exceptionId))
  );
}

function canonicalizePinnedInputs(inputs: StorySetPinnedInputs): StorySetPinnedInputs {
  const approvedBaselineId = createRequirementsBaselineId(inputs.approvedBaselineId);
  const approvedBaselineDigest = assertSha256(
    inputs.approvedBaselineDigest,
    'pinnedInputs.approvedBaselineDigest'
  );
  const inScopeRequirementRevisionIds = Object.freeze(
    Array.from(new Set(inputs.inScopeRequirementRevisionIds.map(createRequirementRevisionId))).sort(
      (a, b) => a.localeCompare(b)
    )
  );
  if (inScopeRequirementRevisionIds.length === 0) {
    throw new EpicStorySetValidationError(
      'pinnedInputs.inScopeRequirementRevisionIds must contain at least one requirement revision'
    );
  }

  const pinnedDecisionRefs = Object.freeze(
    [...inputs.pinnedDecisionRefs]
      .map((d) =>
        Object.freeze({
          kind: d.kind,
          id: assertNonEmptyString(d.id, 'pinnedDecisionRef.id'),
          ...(d.revision !== undefined ? { revision: d.revision } : {}),
          digest: assertSha256(d.digest, 'pinnedDecisionRef.digest')
        })
      )
      .sort((a, b) => `${a.kind}:${a.id}`.localeCompare(`${b.kind}:${b.id}`))
  );

  const approvedExceptionRefs = canonicalizeExceptionRefs(inputs.approvedExceptionRefs);

  return Object.freeze({
    approvedBaselineId,
    approvedBaselineDigest,
    inScopeRequirementRevisionIds,
    pinnedDecisionRefs,
    ...(inputs.behavioralSpecRevisionId
      ? {
          behavioralSpecRevisionId: createEpicBehavioralSpecRevisionId(
            inputs.behavioralSpecRevisionId
          )
        }
      : {}),
    ...(inputs.behavioralSpecDigest
      ? {
          behavioralSpecDigest: assertSha256(
            inputs.behavioralSpecDigest,
            'pinnedInputs.behavioralSpecDigest'
          )
        }
      : {}),
    ...(inputs.architecturePolicyRevisionId
      ? {
          architecturePolicyRevisionId: createArchitecturePolicyRevisionId(
            inputs.architecturePolicyRevisionId
          )
        }
      : {}),
    ...(inputs.architecturePolicyDigest
      ? {
          architecturePolicyDigest: assertSha256(
            inputs.architecturePolicyDigest,
            'pinnedInputs.architecturePolicyDigest'
          )
        }
      : {}),
    ...(inputs.effectivePolicyDigest
      ? {
          effectivePolicyDigest: assertSha256(
            inputs.effectivePolicyDigest,
            'pinnedInputs.effectivePolicyDigest'
          )
        }
      : {}),
    approvedExceptionRefs,
    ...(inputs.architectureFoundationRevisionId
      ? {
          architectureFoundationRevisionId: createEpicArchitectureFoundationRevisionId(
            inputs.architectureFoundationRevisionId
          )
        }
      : {}),
    ...(inputs.architectureFoundationDigest
      ? {
          architectureFoundationDigest: assertSha256(
            inputs.architectureFoundationDigest,
            'pinnedInputs.architectureFoundationDigest'
          )
        }
      : {}),
    ...(inputs.sharedSolutionDesignRevisionId
      ? {
          sharedSolutionDesignRevisionId: createEpicSharedSolutionDesignRevisionId(
            inputs.sharedSolutionDesignRevisionId
          )
        }
      : {}),
    ...(inputs.sharedSolutionDesignDigest
      ? {
          sharedSolutionDesignDigest: assertSha256(
            inputs.sharedSolutionDesignDigest,
            'pinnedInputs.sharedSolutionDesignDigest'
          )
        }
      : {}),
    ...(inputs.visualIntentContractRevisionId
      ? {
          visualIntentContractRevisionId: createEpicVisualIntentContractRevisionId(
            inputs.visualIntentContractRevisionId
          )
        }
      : {}),
    ...(inputs.visualIntentContractDigest
      ? {
          visualIntentContractDigest: assertSha256(
            inputs.visualIntentContractDigest,
            'pinnedInputs.visualIntentContractDigest'
          )
        }
      : {}),
    ...(inputs.conditionalArtifactPlanRevisionId
      ? {
          conditionalArtifactPlanRevisionId: createEpicConditionalArtifactPlanRevisionId(
            inputs.conditionalArtifactPlanRevisionId
          )
        }
      : {}),
    ...(inputs.conditionalArtifactPlanDigest
      ? {
          conditionalArtifactPlanDigest: assertSha256(
            inputs.conditionalArtifactPlanDigest,
            'pinnedInputs.conditionalArtifactPlanDigest'
          )
        }
      : {}),
    designBranchMode: inputs.designBranchMode,
    designRequired: Boolean(inputs.designRequired),
    ...(inputs.repositorySnapshotId
      ? { repositorySnapshotId: createRepositorySnapshotId(inputs.repositorySnapshotId) }
      : {}),
    ...(inputs.repositoryCommitSha
      ? { repositoryCommitSha: inputs.repositoryCommitSha.trim() }
      : {})
  });
}

function canonicalizeArchitectureTraceability(
  trace: StoryArchitectureTraceability
): StoryArchitectureTraceability {
  for (const layer of trace.layerScope) {
    if (!(FOUNDATION_LAYER_KINDS as readonly string[]).includes(layer)) {
      throw new EpicStorySetValidationError(
        `architectureTraceability.layerScope contains invalid layer '${String(layer)}'`
      );
    }
  }
  return Object.freeze({
    policyRevisionId: createArchitecturePolicyRevisionId(trace.policyRevisionId),
    policyDigest: assertSha256(trace.policyDigest, 'architectureTraceability.policyDigest'),
    ...(trace.architectureFoundationRevisionId
      ? {
          architectureFoundationRevisionId: createEpicArchitectureFoundationRevisionId(
            trace.architectureFoundationRevisionId
          )
        }
      : {}),
    ...(trace.architectureFoundationContentDigest
      ? {
          architectureFoundationContentDigest: assertSha256(
            trace.architectureFoundationContentDigest,
            'architectureTraceability.architectureFoundationContentDigest'
          )
        }
      : {}),
    ...(trace.executableFoundationStoryKey
      ? {
          executableFoundationStoryKey: assertNonEmptyString(
            trace.executableFoundationStoryKey,
            'architectureTraceability.executableFoundationStoryKey'
          )
        }
      : {}),
    ...(trace.boundedContextKey
      ? {
          boundedContextKey: assertNonEmptyString(
            trace.boundedContextKey,
            'architectureTraceability.boundedContextKey'
          )
        }
      : {}),
    layerScope: Object.freeze([...new Set(trace.layerScope)].sort((a, b) => a.localeCompare(b))),
    requiredPolicyRuleKeys: uniqueSortedStrings(trace.requiredPolicyRuleKeys),
    requiredInvariantIds: uniqueSortedStrings(trace.requiredInvariantIds),
    allowedInteractionContractKeys: uniqueSortedStrings(trace.allowedInteractionContractKeys),
    adrKeys: uniqueSortedStrings(trace.adrKeys),
    appliedExceptionRefs: canonicalizeExceptionRefs(trace.appliedExceptionRefs)
  });
}

function canonicalizeSharedDesignRefs(refs: StorySharedDesignRefs): StorySharedDesignRefs {
  return Object.freeze({
    ...(refs.sharedSolutionDesignRevisionId
      ? {
          sharedSolutionDesignRevisionId: createEpicSharedSolutionDesignRevisionId(
            refs.sharedSolutionDesignRevisionId
          )
        }
      : {}),
    ...(refs.sharedSolutionDesignDigest
      ? {
          sharedSolutionDesignDigest: assertSha256(
            refs.sharedSolutionDesignDigest,
            'sharedDesignRefs.sharedSolutionDesignDigest'
          )
        }
      : {}),
    contractKeys: uniqueSortedStrings(refs.contractKeys),
    dataModelKeys: uniqueSortedStrings(refs.dataModelKeys),
    integrationBoundaryKeys: uniqueSortedStrings(refs.integrationBoundaryKeys),
    adrKeys: uniqueSortedStrings(refs.adrKeys)
  });
}

function canonicalizeUiDesignRefs(refs: StoryUiDesignRefs): StoryUiDesignRefs {
  if (refs.designAuthorityDisclaimer !== 'visual-intent-only-not-business-authority') {
    throw new EpicStorySetValidationError(
      'uiDesignRefs.designAuthorityDisclaimer must be "visual-intent-only-not-business-authority"'
    );
  }
  const screenRefs = Object.freeze(
    [...refs.screenRefs]
      .map((sr) =>
        Object.freeze({
          screenId: assertNonEmptyString(sr.screenId, 'uiDesignRefs.screenRef.screenId'),
          coveredStates: uniqueSortedStrings(sr.coveredStates),
          assetHashes: Object.freeze(
            Array.from(new Set(sr.assetHashes.map((h) => assertSha256(h, 'assetHash')))).sort(
              (a, b) => a.localeCompare(b)
            )
          ),
          ...(sr.slicingNote !== undefined && sr.slicingNote.trim().length > 0
            ? { slicingNote: sr.slicingNote.trim() }
            : {})
        })
      )
      .sort((a, b) => a.screenId.localeCompare(b.screenId))
  );
  return Object.freeze({
    visualIntentContractRevisionId: createEpicVisualIntentContractRevisionId(
      refs.visualIntentContractRevisionId
    ),
    visualIntentContractDigest: assertSha256(
      refs.visualIntentContractDigest,
      'uiDesignRefs.visualIntentContractDigest'
    ),
    designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
    screenRefs,
    sharedComponentTokenRuleKeys: uniqueSortedStrings(refs.sharedComponentTokenRuleKeys)
  });
}

function canonicalizeSlice(slice: EpicStorySliceSpec): EpicStorySliceSpec {
  if (!(STORY_SLICE_KINDS as readonly string[]).includes(slice.sliceKind)) {
    throw new EpicStorySetValidationError(
      `slice.sliceKind '${String(slice.sliceKind)}' is not a valid StorySliceKind`
    );
  }
  const sliceKey = assertNonEmptyString(slice.sliceKey, 'slice.sliceKey');
  const storyId = createStoryId(slice.storyId);
  const title = assertNonEmptyString(slice.title, 'slice.title');
  const objective = assertNonEmptyString(slice.objective, 'slice.objective');
  const independentVerificationSummary = assertNonEmptyString(
    slice.independentVerificationSummary,
    'slice.independentVerificationSummary'
  );
  const inScope = Object.freeze(
    slice.inScope.map((item) => assertNonEmptyString(item, 'slice.inScope[]'))
  );
  const outOfScope = Object.freeze(
    slice.outOfScope.map((item) => assertNonEmptyString(item, 'slice.outOfScope[]'))
  );
  const requirementRevisionIds = Object.freeze(
    Array.from(new Set(slice.requirementRevisionIds.map(createRequirementRevisionId))).sort(
      (a, b) => a.localeCompare(b)
    )
  );
  const prerequisiteSliceKeys = uniqueSortedStrings(slice.prerequisiteSliceKeys);
  const prerequisiteStoryIds = Object.freeze(
    Array.from(new Set(slice.prerequisiteStoryIds.map(createStoryId))).sort((a, b) =>
      a.localeCompare(b)
    )
  );

  return Object.freeze({
    sliceKey,
    storyId,
    title,
    sliceKind: slice.sliceKind,
    objective,
    inScope,
    outOfScope,
    requirementRevisionIds,
    prerequisiteSliceKeys,
    prerequisiteStoryIds,
    independentVerificationSummary,
    ...(slice.architectureTraceability
      ? {
          architectureTraceability: canonicalizeArchitectureTraceability(
            slice.architectureTraceability
          )
        }
      : {}),
    ...(slice.sharedDesignRefs
      ? { sharedDesignRefs: canonicalizeSharedDesignRefs(slice.sharedDesignRefs) }
      : {}),
    ...(slice.uiDesignRefs ? { uiDesignRefs: canonicalizeUiDesignRefs(slice.uiDesignRefs) } : {}),
    ...(slice.postSeedOnly !== undefined ? { postSeedOnly: Boolean(slice.postSeedOnly) } : {})
  });
}

function canonicalizeDecompositionPlan(plan: EpicDecompositionPlan): EpicDecompositionPlan {
  if (!(STORY_SET_SLICING_STRATEGIES as readonly string[]).includes(plan.strategy)) {
    throw new EpicStorySetValidationError(
      `decompositionPlan.strategy '${String(plan.strategy)}' is not a valid StorySetSlicingStrategy`
    );
  }
  return Object.freeze({
    strategy: plan.strategy,
    slicingRationale: assertNonEmptyString(
      plan.slicingRationale,
      'decompositionPlan.slicingRationale'
    ),
    slices: Object.freeze(plan.slices.map(canonicalizeSlice)),
    uncoveredRequirements: Object.freeze(
      [...plan.uncoveredRequirements]
        .map((u) =>
          Object.freeze({
            requirementRevisionId: createRequirementRevisionId(u.requirementRevisionId),
            reason: assertNonEmptyString(u.reason, 'uncoveredRequirement.reason'),
            blocking: Boolean(u.blocking)
          })
        )
        .sort((a, b) => a.requirementRevisionId.localeCompare(b.requirementRevisionId))
    ),
    excludedOperatorSeedTaskIds: uniqueSortedStrings(plan.excludedOperatorSeedTaskIds),
    splitDecisions: Object.freeze(
      [...plan.splitDecisions]
        .map((d) =>
          Object.freeze({
            originalSliceKey: assertNonEmptyString(
              d.originalSliceKey,
              'splitDecision.originalSliceKey'
            ),
            resultingSliceKeys: uniqueSortedStrings(d.resultingSliceKeys),
            rationale: assertNonEmptyString(d.rationale, 'splitDecision.rationale')
          })
        )
        .sort((a, b) => a.originalSliceKey.localeCompare(b.originalSliceKey))
    )
  });
}

function canonicalizeStagedStory(staged: StagedCompiledStory): StagedCompiledStory {
  return Object.freeze({
    sliceKey: assertNonEmptyString(staged.sliceKey, 'stagedStory.sliceKey'),
    storyId: createStoryId(staged.storyId),
    projectionId: assertNonEmptyString(staged.projectionId, 'stagedStory.projectionId'),
    sliceInputDigest: assertSha256(staged.sliceInputDigest, 'stagedStory.sliceInputDigest'),
    status: staged.status,
    ...(staged.story ? { story: staged.story } : {}),
    ...(staged.contentHash
      ? { contentHash: assertSha256(staged.contentHash, 'stagedStory.contentHash') }
      : {}),
    ...(staged.normativeContentHash
      ? {
          normativeContentHash: assertSha256(
            staged.normativeContentHash,
            'stagedStory.normativeContentHash'
          )
        }
      : {}),
    ...(staged.provider ? { provider: staged.provider.trim() } : {}),
    ...(staged.model ? { model: staged.model.trim() } : {}),
    attemptCount: staged.attemptCount,
    repairsNeeded: staged.repairsNeeded,
    ...(staged.declaredBaselineId
      ? { declaredBaselineId: createRequirementsBaselineId(staged.declaredBaselineId) }
      : {}),
    declaredRequirementRevisionIds: Object.freeze(
      Array.from(
        new Set(staged.declaredRequirementRevisionIds.map(createRequirementRevisionId))
      ).sort((a, b) => a.localeCompare(b))
    ),
    declaredPolicyConstraintRevisionIds: Object.freeze(
      Array.from(
        new Set(staged.declaredPolicyConstraintRevisionIds.map(createPolicyConstraintRevisionId))
      ).sort((a, b) => a.localeCompare(b))
    ),
    declaredEngineeringDecisionIds: Object.freeze(
      Array.from(
        new Set(staged.declaredEngineeringDecisionIds.map(createEngineeringDecisionId))
      ).sort((a, b) => a.localeCompare(b))
    ),
    validationErrors: Object.freeze([...staged.validationErrors]),
    ...(staged.verifiedAt ? { verifiedAt: staged.verifiedAt } : {})
  });
}

export function computeSliceInputDigest(
  slice: EpicStorySliceSpec,
  pinnedInputs: StorySetPinnedInputs
): string {
  return sha256Hex(
    canonicalJsonStringify({
      slice: canonicalizeSlice(slice),
      approvedBaselineId: pinnedInputs.approvedBaselineId,
      approvedBaselineDigest: pinnedInputs.approvedBaselineDigest,
      behavioralSpecDigest: pinnedInputs.behavioralSpecDigest ?? null,
      architecturePolicyDigest: pinnedInputs.architecturePolicyDigest ?? null,
      effectivePolicyDigest: pinnedInputs.effectivePolicyDigest ?? null,
      architectureFoundationDigest: pinnedInputs.architectureFoundationDigest ?? null,
      sharedSolutionDesignDigest: pinnedInputs.sharedSolutionDesignDigest ?? null,
      visualIntentContractDigest: pinnedInputs.visualIntentContractDigest ?? null,
      conditionalArtifactPlanDigest: pinnedInputs.conditionalArtifactPlanDigest ?? null,
      repositoryCommitSha: pinnedInputs.repositoryCommitSha ?? null
    })
  );
}

export function computeStorySetInputDigest(pinnedInputs: StorySetPinnedInputs): string {
  return sha256Hex(canonicalJsonStringify(canonicalizePinnedInputs(pinnedInputs)));
}

export function computeDecompositionPlanDigest(plan: EpicDecompositionPlan): string {
  return sha256Hex(canonicalJsonStringify(canonicalizeDecompositionPlan(plan)));
}

export function computeStagedStoriesDigest(stagedStories: readonly StagedCompiledStory[]): string {
  const sorted = [...stagedStories]
    .map(canonicalizeStagedStory)
    .sort((a, b) => a.sliceKey.localeCompare(b.sliceKey));
  return sha256Hex(canonicalJsonStringify(sorted));
}

export function computeStorySetContentDigest(params: {
  readonly storySetInputDigest: string;
  readonly decompositionPlanDigest: string;
  readonly stagedStoriesDigest: string;
  readonly coverageReport: StorySetCoverageReport;
  readonly validationReport: StorySetValidationReport;
}): string {
  return sha256Hex(
    canonicalJsonStringify({
      storySetInputDigest: params.storySetInputDigest,
      decompositionPlanDigest: params.decompositionPlanDigest,
      stagedStoriesDigest: params.stagedStoriesDigest,
      coverageReport: params.coverageReport,
      validationReport: params.validationReport
    })
  );
}

export function createEpicStorySetRevision(
  params: CreateEpicStorySetRevisionParams
): EpicStorySetRevision {
  const id = createEpicStorySetRevisionId(params.id);
  const storySetId = createEpicStorySetId(params.storySetId);
  const productId = createProductId(params.productId);
  const initiativeId = createInitiativeId(params.initiativeId);
  const candidateId = createEpicCompilationCandidateId(params.candidateId);

  const scope = { kind: 'initiative' as const, productId, initiativeId };
  if (isLegacyScope(scope)) {
    throw new LegacyScopeAssignmentError('EpicStorySetRevision cannot be assigned to legacy scope');
  }
  validatePlanningScope(scope);

  if (!Number.isInteger(params.revisionNumber) || params.revisionNumber < 1) {
    throw new EpicStorySetValidationError('revisionNumber must be an integer >= 1');
  }
  if (!isValidInstant(params.createdAt) || !isValidInstant(params.updatedAt)) {
    throw new EpicStorySetValidationError('createdAt and updatedAt must be valid ISO instants');
  }

  const pinnedInputs = canonicalizePinnedInputs(params.pinnedInputs);
  const decompositionPlan = canonicalizeDecompositionPlan(params.decompositionPlan);
  const stagedStories = Object.freeze(params.stagedStories.map(canonicalizeStagedStory));

  const storySetInputDigest = computeStorySetInputDigest(pinnedInputs);
  const decompositionPlanDigest = computeDecompositionPlanDigest(decompositionPlan);
  const stagedStoriesDigest = computeStagedStoriesDigest(stagedStories);

  const coverageReport: StorySetCoverageReport = Object.freeze({
    inScopeRequirementRevisionIds: Object.freeze(
      [...params.coverageReport.inScopeRequirementRevisionIds]
        .map(createRequirementRevisionId)
        .sort((a, b) => a.localeCompare(b))
    ),
    assignedRequirementRevisionIds: Object.freeze(
      [...params.coverageReport.assignedRequirementRevisionIds]
        .map(createRequirementRevisionId)
        .sort((a, b) => a.localeCompare(b))
    ),
    uncoveredRequirementRevisionIds: Object.freeze(
      [...params.coverageReport.uncoveredRequirementRevisionIds]
        .map(createRequirementRevisionId)
        .sort((a, b) => a.localeCompare(b))
    ),
    silentScopeExpansionIds: Object.freeze(
      [...params.coverageReport.silentScopeExpansionIds]
        .map(createRequirementRevisionId)
        .sort((a, b) => a.localeCompare(b))
    ),
    overlappingRequirementIds: Object.freeze(
      [...params.coverageReport.overlappingRequirementIds]
        .map(createRequirementRevisionId)
        .sort((a, b) => a.localeCompare(b))
    ),
    coveredUiScreens: uniqueSortedStrings(params.coverageReport.coveredUiScreens),
    uncoveredUiScreens: uniqueSortedStrings(params.coverageReport.uncoveredUiScreens),
    uncoveredUiStates: uniqueSortedStrings(params.coverageReport.uncoveredUiStates),
    coveragePercentage: params.coverageReport.coveragePercentage,
    isComplete: Boolean(params.coverageReport.isComplete)
  });

  const validationReport: StorySetValidationReport = Object.freeze({
    isValid: Boolean(params.validationReport.isValid),
    issues: Object.freeze(
      params.validationReport.issues.map((issue) =>
        Object.freeze({
          code: assertNonEmptyString(issue.code, 'validationIssue.code'),
          severity: issue.severity,
          message: assertNonEmptyString(issue.message, 'validationIssue.message'),
          ...(issue.sliceKey ? { sliceKey: issue.sliceKey } : {}),
          ...(issue.storyId ? { storyId: createStoryId(issue.storyId) } : {}),
          ...(issue.refId ? { refId: issue.refId } : {})
        })
      )
    ),
    validatedAt: params.validationReport.validatedAt
  });

  const storySetContentDigest = computeStorySetContentDigest({
    storySetInputDigest,
    decompositionPlanDigest,
    stagedStoriesDigest,
    coverageReport,
    validationReport
  });

  const promotionStatus: StorySetPromotionStatus =
    params.promotionStatus ?? (params.status === 'APPROVED' ? 'promoted' : 'staged');

  const promotedStoryIds = Object.freeze(
    (params.promotedStoryIds ?? []).map((sid) => createStoryId(sid))
  );

  const authorityClassification: StorySetAuthorityClassification =
    params.authorityClassification ??
    (params.status === 'APPROVED'
      ? 'founder-approved-story-set'
      : params.status === 'SUPERSEDED'
        ? 'superseded-story-set'
        : 'proposed-story-set');

  const staleReasons = Object.freeze([...(params.staleReasons ?? [])]);

  // Conditional lifecycle invariants
  if (
    params.status === 'DRAFT' ||
    params.status === 'PENDING_DECISIONS' ||
    params.status === 'READY_FOR_APPROVAL'
  ) {
    if (promotionStatus !== 'staged') {
      throw new EpicStorySetValidationError(
        `Story set in status '${params.status}' must have promotionStatus 'staged'`
      );
    }
    if (promotedStoryIds.length > 0) {
      throw new EpicStorySetValidationError(
        `Story set in status '${params.status}' must have empty promotedStoryIds`
      );
    }
    if (params.approvalRecord !== undefined) {
      throw new EpicStorySetValidationError(
        `Story set in status '${params.status}' must not carry an approvalRecord`
      );
    }
    if (authorityClassification !== 'proposed-story-set') {
      throw new EpicStorySetAuthorityViolationError(
        `Story set in status '${params.status}' must have authorityClassification 'proposed-story-set'`
      );
    }
  } else if (params.status === 'APPROVED') {
    if (promotionStatus !== 'promoted') {
      throw new EpicStorySetValidationError(
        `Approved story set must have promotionStatus 'promoted'`
      );
    }
    if (authorityClassification !== 'founder-approved-story-set') {
      throw new EpicStorySetAuthorityViolationError(
        `Approved story set must have authorityClassification 'founder-approved-story-set'`
      );
    }
    if (!params.approvalRecord || params.approvalRecord.actorType !== 'human') {
      throw new EpicStorySetAuthorityViolationError(
        'Approved story set requires a human approvalRecord'
      );
    }
    if (!validationReport.isValid) {
      throw new EpicStorySetApprovalBlockedError(id, ['validationReport.isValid must be true']);
    }
    if (stagedStories.length === 0) {
      throw new EpicStorySetApprovalBlockedError(id, ['stagedStories must not be empty']);
    }
    const expectedIds = stagedStories.map((s) => s.storyId);
    if (
      promotedStoryIds.length !== expectedIds.length ||
      promotedStoryIds.some((pid, idx) => pid !== expectedIds[idx])
    ) {
      throw new EpicStorySetValidationError(
        'Approved story set promotedStoryIds must match stagedStories storyIds in exact order'
      );
    }
  } else {
    // STALE or SUPERSEDED: either staged (never approved) or promoted (previously approved)
    if (promotionStatus === 'promoted') {
      if (!params.approvalRecord || params.approvalRecord.actorType !== 'human') {
        throw new EpicStorySetValidationError(
          `Previously promoted '${params.status}' story set must retain its human approvalRecord`
        );
      }
      if (promotedStoryIds.length === 0) {
        throw new EpicStorySetValidationError(
          `Previously promoted '${params.status}' story set must retain promotedStoryIds`
        );
      }
    } else {
      if (promotedStoryIds.length > 0) {
        throw new EpicStorySetValidationError(
          `Staged '${params.status}' story set must have empty promotedStoryIds`
        );
      }
      if (params.approvalRecord !== undefined) {
        throw new EpicStorySetValidationError(
          `Staged '${params.status}' story set must not carry an approvalRecord`
        );
      }
    }
  }

  const promotedStorySnapshots = params.promotedStorySnapshots
    ? Object.freeze(
        params.promotedStorySnapshots.map((s) =>
          Object.freeze({
            storyId: createStoryId(s.storyId),
            version: s.version,
            normativeContentHash: assertSha256(
              s.normativeContentHash,
              'promotedStorySnapshot.normativeContentHash'
            )
          })
        )
      )
    : undefined;

  const executionOrder = params.executionOrder
    ? Object.freeze(params.executionOrder.map((id) => createStoryId(id)))
    : undefined;

  return Object.freeze({
    id,
    storySetId,
    productId,
    initiativeId,
    candidateId,
    revisionNumber: params.revisionNumber,
    ...(params.supersedesRevisionId
      ? { supersedesRevisionId: createEpicStorySetRevisionId(params.supersedesRevisionId) }
      : {}),
    ...(params.supersededByRevisionId
      ? { supersededByRevisionId: createEpicStorySetRevisionId(params.supersededByRevisionId) }
      : {}),
    status: params.status,
    authorityClassification,
    promotionStatus,
    promotedStoryIds,
    ...(promotedStorySnapshots ? { promotedStorySnapshots } : {}),
    ...(executionOrder ? { executionOrder } : {}),
    pinnedInputs,
    storySetInputDigest,
    decompositionPlan,
    decompositionPlanDigest,
    stagedStories,
    stagedStoriesDigest,
    coverageReport,
    validationReport,
    storySetContentDigest,
    staleReasons,
    ...(params.approvalRecord
      ? { approvalRecord: Object.freeze({ ...params.approvalRecord }) }
      : {}),
    createdAt: params.createdAt,
    updatedAt: params.updatedAt
  });
}

export function approveEpicStorySetRevision(params: {
  readonly revision: EpicStorySetRevision;
  readonly actor: AuthenticatedActor;
  readonly expectedStorySetContentDigest: string;
  readonly approvedAt: Instant;
  readonly rationale?: string;
}): EpicStorySetRevision {
  const { revision, actor, expectedStorySetContentDigest, approvedAt, rationale } = params;

  if (actor.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError('approve EpicStorySetRevision');
  }
  if (!isValidInstant(approvedAt)) {
    throw new EpicStorySetValidationError('approvedAt must be a valid ISO instant');
  }
  if (revision.status === 'STALE' || revision.staleReasons.length > 0) {
    throw new EpicStorySetApprovalBlockedError(revision.id, [
      `Story set is stale: ${revision.staleReasons.join('; ') || 'upstream inputs changed'}`
    ]);
  }
  if (revision.status !== 'READY_FOR_APPROVAL') {
    throw new EpicStorySetApprovalBlockedError(revision.id, [
      `Story set status '${revision.status}' is not READY_FOR_APPROVAL`
    ]);
  }
  if (revision.storySetContentDigest !== expectedStorySetContentDigest) {
    throw new EpicStorySetApprovalBlockedError(revision.id, [
      `Content digest mismatch: expected '${expectedStorySetContentDigest}', actual '${revision.storySetContentDigest}'`
    ]);
  }
  if (!revision.validationReport.isValid) {
    const errorMsgs = revision.validationReport.issues
      .filter((i) => i.severity === 'error')
      .map((i) => i.message);
    throw new EpicStorySetApprovalBlockedError(
      revision.id,
      errorMsgs.length > 0 ? errorMsgs : ['Validation report is not valid']
    );
  }
  if (revision.stagedStories.length === 0) {
    throw new EpicStorySetApprovalBlockedError(revision.id, ['No staged stories to promote']);
  }
  const incomplete = revision.stagedStories.filter(
    (s) => s.status !== 'generated' || !s.story || s.validationErrors.length > 0
  );
  if (incomplete.length > 0) {
    throw new EpicStorySetApprovalBlockedError(revision.id, [
      `${incomplete.length} staged story/stories are incomplete or failed validation`
    ]);
  }

  const approvalRecord: EpicStorySetApprovalRecord = Object.freeze({
    actorId: createActorId(actor.id),
    actorType: 'human',
    ...(actor.name ? { actorRole: actor.name } : {}),
    approvedAt,
    ...(rationale && rationale.trim().length > 0 ? { rationale: rationale.trim() } : {})
  });

  const promotedStoryIds = revision.stagedStories.map((s) => s.storyId);

  return createEpicStorySetRevision({
    ...revision,
    status: 'APPROVED',
    authorityClassification: 'founder-approved-story-set',
    promotionStatus: 'promoted',
    promotedStoryIds,
    approvalRecord,
    updatedAt: approvedAt
  });
}

export function markEpicStorySetStale(params: {
  readonly revision: EpicStorySetRevision;
  readonly staleReasons: readonly string[];
  readonly updatedAt: Instant;
}): EpicStorySetRevision {
  const { revision, staleReasons, updatedAt } = params;
  if (revision.status === 'SUPERSEDED') {
    return revision;
  }
  const reasons =
    staleReasons.length > 0 ? staleReasons : ['Upstream epic compilation inputs changed'];
  return createEpicStorySetRevision({
    ...revision,
    status: 'STALE',
    staleReasons: reasons,
    updatedAt
  });
}

export function supersedeEpicStorySetRevision(params: {
  readonly revision: EpicStorySetRevision;
  readonly supersededByRevisionId: EpicStorySetRevisionId | string;
  readonly updatedAt: Instant;
}): EpicStorySetRevision {
  const { revision, supersededByRevisionId, updatedAt } = params;
  return createEpicStorySetRevision({
    ...revision,
    status: 'SUPERSEDED',
    authorityClassification: 'superseded-story-set',
    supersededByRevisionId: createEpicStorySetRevisionId(supersededByRevisionId),
    updatedAt
  });
}
