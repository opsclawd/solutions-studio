import { DomainError, EmptyIdentifierError } from '../requirements/errors.js';
import type { EngineeringDecisionId, StoryId } from '../requirements/ids.js';
import { createEngineeringDecisionId, createStoryId } from '../requirements/ids.js';
import { sha256Hex } from '../roadmap/sha256.js';

export type EpicCompilationCandidateId = string & {
  readonly __brand: 'EpicCompilationCandidateId';
};
export type EpicCompilationStageOutputId = string & {
  readonly __brand: 'EpicCompilationStageOutputId';
};
export type EpicBehavioralSpecId = string & {
  readonly __brand: 'EpicBehavioralSpecId';
};
export type EpicBehavioralSpecRevisionId = string & {
  readonly __brand: 'EpicBehavioralSpecRevisionId';
};
export type EpicArchitectureFoundationId = string & {
  readonly __brand: 'EpicArchitectureFoundationId';
};
export type EpicArchitectureFoundationRevisionId = string & {
  readonly __brand: 'EpicArchitectureFoundationRevisionId';
};
export type GreenfieldSeedEvidenceId = string & {
  readonly __brand: 'GreenfieldSeedEvidenceId';
};
export type EpicSharedSolutionDesignId = string & {
  readonly __brand: 'EpicSharedSolutionDesignId';
};
export type EpicSharedSolutionDesignRevisionId = string & {
  readonly __brand: 'EpicSharedSolutionDesignRevisionId';
};
export type EpicDesignBriefId = string & {
  readonly __brand: 'EpicDesignBriefId';
};
export type EpicDesignBriefRevisionId = string & {
  readonly __brand: 'EpicDesignBriefRevisionId';
};
export type EpicVisualIntentContractId = string & {
  readonly __brand: 'EpicVisualIntentContractId';
};
export type EpicVisualIntentContractRevisionId = string & {
  readonly __brand: 'EpicVisualIntentContractRevisionId';
};
export type VisualInspectionRecordId = string & {
  readonly __brand: 'VisualInspectionRecordId';
};
export type VisualTransmissionConsentId = string & {
  readonly __brand: 'VisualTransmissionConsentId';
};
export type EpicConditionalArtifactPlanId = string & {
  readonly __brand: 'EpicConditionalArtifactPlanId';
};
export type EpicConditionalArtifactPlanRevisionId = string & {
  readonly __brand: 'EpicConditionalArtifactPlanRevisionId';
};
export type EpicStorySetId = string & {
  readonly __brand: 'EpicStorySetId';
};
export type EpicStorySetRevisionId = string & {
  readonly __brand: 'EpicStorySetRevisionId';
};
export type EpicIndependentReviewId = string & {
  readonly __brand: 'EpicIndependentReviewId';
};
export type EpicReviewAttemptId = string & {
  readonly __brand: 'EpicReviewAttemptId';
};
export type EpicReviewFindingId = string & {
  readonly __brand: 'EpicReviewFindingId';
};
export type EpicRemediationAttemptId = string & {
  readonly __brand: 'EpicRemediationAttemptId';
};
export type EpicReviewEscalationId = string & {
  readonly __brand: 'EpicReviewEscalationId';
};
export type EpicAcceptanceContractId = string & {
  readonly __brand: 'EpicAcceptanceContractId';
};
export type EpicAcceptanceContractRevisionId = string & {
  readonly __brand: 'EpicAcceptanceContractRevisionId';
};
export type EpicAcceptanceOutcomeId = string & {
  readonly __brand: 'EpicAcceptanceOutcomeId';
};
export type EpicCandidateApprovalId = string & {
  readonly __brand: 'EpicCandidateApprovalId';
};
export type EpicHandoffPackageId = string & {
  readonly __brand: 'EpicHandoffPackageId';
};
export type ExternalDesignAssetLocatorId = string & {
  readonly __brand: 'ExternalDesignAssetLocatorId';
};
export type ApprovedSourceExcerptId = string & {
  readonly __brand: 'ApprovedSourceExcerptId';
};
export type SdlcBatchManifestId = string & {
  readonly __brand: 'SdlcBatchManifestId';
};

// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;

function assertValidEpicCompilationId(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EmptyIdentifierError(name);
  }
  const trimmed = value.trim();
  if (CONTROL_CHAR_REGEX.test(trimmed)) {
    throw new DomainError(`Identifier for '${name}' must not contain ASCII control characters`);
  }
  return trimmed;
}

export function createEpicCompilationCandidateId(value: string): EpicCompilationCandidateId {
  return assertValidEpicCompilationId(
    value,
    'EpicCompilationCandidateId'
  ) as EpicCompilationCandidateId;
}

export function createEpicCompilationStageOutputId(value: string): EpicCompilationStageOutputId {
  return assertValidEpicCompilationId(
    value,
    'EpicCompilationStageOutputId'
  ) as EpicCompilationStageOutputId;
}

export function createEpicBehavioralSpecId(value: string): EpicBehavioralSpecId {
  return assertValidEpicCompilationId(value, 'EpicBehavioralSpecId') as EpicBehavioralSpecId;
}

export function createEpicBehavioralSpecRevisionId(value: string): EpicBehavioralSpecRevisionId {
  return assertValidEpicCompilationId(
    value,
    'EpicBehavioralSpecRevisionId'
  ) as EpicBehavioralSpecRevisionId;
}

export function createEpicArchitectureFoundationId(value: string): EpicArchitectureFoundationId {
  return assertValidEpicCompilationId(
    value,
    'EpicArchitectureFoundationId'
  ) as EpicArchitectureFoundationId;
}

export function createEpicArchitectureFoundationRevisionId(
  value: string
): EpicArchitectureFoundationRevisionId {
  return assertValidEpicCompilationId(
    value,
    'EpicArchitectureFoundationRevisionId'
  ) as EpicArchitectureFoundationRevisionId;
}

export function createGreenfieldSeedEvidenceId(value: string): GreenfieldSeedEvidenceId {
  return assertValidEpicCompilationId(
    value,
    'GreenfieldSeedEvidenceId'
  ) as GreenfieldSeedEvidenceId;
}

export function createEpicSharedSolutionDesignId(value: string): EpicSharedSolutionDesignId {
  return assertValidEpicCompilationId(
    value,
    'EpicSharedSolutionDesignId'
  ) as EpicSharedSolutionDesignId;
}

export function createEpicSharedSolutionDesignRevisionId(
  value: string
): EpicSharedSolutionDesignRevisionId {
  return assertValidEpicCompilationId(
    value,
    'EpicSharedSolutionDesignRevisionId'
  ) as EpicSharedSolutionDesignRevisionId;
}

export function createEpicDesignBriefId(value: string): EpicDesignBriefId {
  return assertValidEpicCompilationId(value, 'EpicDesignBriefId') as EpicDesignBriefId;
}

export function createEpicDesignBriefRevisionId(value: string): EpicDesignBriefRevisionId {
  return assertValidEpicCompilationId(
    value,
    'EpicDesignBriefRevisionId'
  ) as EpicDesignBriefRevisionId;
}

export function createEpicVisualIntentContractId(value: string): EpicVisualIntentContractId {
  return assertValidEpicCompilationId(
    value,
    'EpicVisualIntentContractId'
  ) as EpicVisualIntentContractId;
}

export function createEpicVisualIntentContractRevisionId(
  value: string
): EpicVisualIntentContractRevisionId {
  return assertValidEpicCompilationId(
    value,
    'EpicVisualIntentContractRevisionId'
  ) as EpicVisualIntentContractRevisionId;
}

export function createVisualInspectionRecordId(value: string): VisualInspectionRecordId {
  return assertValidEpicCompilationId(
    value,
    'VisualInspectionRecordId'
  ) as VisualInspectionRecordId;
}

export function createVisualTransmissionConsentId(value: string): VisualTransmissionConsentId {
  return assertValidEpicCompilationId(
    value,
    'VisualTransmissionConsentId'
  ) as VisualTransmissionConsentId;
}

export function createEpicConditionalArtifactPlanId(value: string): EpicConditionalArtifactPlanId {
  return assertValidEpicCompilationId(
    value,
    'EpicConditionalArtifactPlanId'
  ) as EpicConditionalArtifactPlanId;
}

export function createEpicConditionalArtifactPlanRevisionId(
  value: string
): EpicConditionalArtifactPlanRevisionId {
  return assertValidEpicCompilationId(
    value,
    'EpicConditionalArtifactPlanRevisionId'
  ) as EpicConditionalArtifactPlanRevisionId;
}

export function deriveSharedSolutionDesignEngineeringDecisionId(
  candidateId: EpicCompilationCandidateId | string,
  decisionKey: string
): EngineeringDecisionId {
  const validCandidate = assertValidEpicCompilationId(candidateId, 'EpicCompilationCandidateId');
  const validKey = assertValidEpicCompilationId(decisionKey, 'decisionKey');
  const hash = sha256Hex(`shared-solution-design-decision:${validCandidate}:${validKey}`);
  return createEngineeringDecisionId(`ssd-eng-${hash.slice(0, 24)}`);
}

export function deriveSharedSolutionDesignAssumptionDecisionId(
  candidateId: EpicCompilationCandidateId | string,
  assumptionKey: string
): EngineeringDecisionId {
  const validCandidate = assertValidEpicCompilationId(candidateId, 'EpicCompilationCandidateId');
  const validKey = assertValidEpicCompilationId(assumptionKey, 'assumptionKey');
  const hash = sha256Hex(`shared-solution-design-assumption:${validCandidate}:${validKey}`);
  return createEngineeringDecisionId(`ssd-asm-${hash.slice(0, 24)}`);
}

export function deriveSharedSolutionDesignConflictDecisionId(
  candidateId: EpicCompilationCandidateId | string,
  conflictKey: string
): EngineeringDecisionId {
  const validCandidate = assertValidEpicCompilationId(candidateId, 'EpicCompilationCandidateId');
  const validKey = assertValidEpicCompilationId(conflictKey, 'conflictKey');
  const hash = sha256Hex(`shared-solution-design-conflict:${validCandidate}:${validKey}`);
  return createEngineeringDecisionId(`ssd-cnf-${hash.slice(0, 24)}`);
}

export function createEpicStorySetId(value: string): EpicStorySetId {
  return assertValidEpicCompilationId(value, 'EpicStorySetId') as EpicStorySetId;
}

export function createEpicStorySetRevisionId(value: string): EpicStorySetRevisionId {
  return assertValidEpicCompilationId(value, 'EpicStorySetRevisionId') as EpicStorySetRevisionId;
}

export function deriveEpicStorySetId(
  candidateId: EpicCompilationCandidateId | string
): EpicStorySetId {
  const validCandidate = assertValidEpicCompilationId(candidateId, 'EpicCompilationCandidateId');
  const hash = sha256Hex(`epic-story-set:${validCandidate}`);
  return createEpicStorySetId(`ess-${hash.slice(0, 24)}`);
}

export function deriveEpicStorySetStoryId(
  candidateId: EpicCompilationCandidateId | string,
  sliceKey: string
): StoryId {
  const validCandidate = assertValidEpicCompilationId(candidateId, 'EpicCompilationCandidateId');
  const validSliceKey = assertValidEpicCompilationId(sliceKey, 'sliceKey');
  const hash = sha256Hex(`epic-story-set-story:${validCandidate}:${validSliceKey}`);
  return createStoryId(`STORY-${hash.slice(0, 16).toUpperCase()}`);
}

export function deriveEpicStorySetProjectionId(storyId: StoryId | string): string {
  const validStoryId = assertValidEpicCompilationId(storyId, 'StoryId');
  return `PROJ-${validStoryId}`;
}

export function createEpicIndependentReviewId(value: string): EpicIndependentReviewId {
  return assertValidEpicCompilationId(value, 'EpicIndependentReviewId') as EpicIndependentReviewId;
}

export function createEpicReviewAttemptId(value: string): EpicReviewAttemptId {
  return assertValidEpicCompilationId(value, 'EpicReviewAttemptId') as EpicReviewAttemptId;
}

export function createEpicReviewFindingId(value: string): EpicReviewFindingId {
  return assertValidEpicCompilationId(value, 'EpicReviewFindingId') as EpicReviewFindingId;
}

export function createEpicRemediationAttemptId(value: string): EpicRemediationAttemptId {
  return assertValidEpicCompilationId(
    value,
    'EpicRemediationAttemptId'
  ) as EpicRemediationAttemptId;
}

export function createEpicReviewEscalationId(value: string): EpicReviewEscalationId {
  return assertValidEpicCompilationId(value, 'EpicReviewEscalationId') as EpicReviewEscalationId;
}

export function deriveEpicReviewFindingId(
  reviewId: EpicIndependentReviewId | string,
  fingerprint: string
): EpicReviewFindingId {
  const validReview = assertValidEpicCompilationId(reviewId, 'EpicIndependentReviewId');
  const validFingerprint = assertValidEpicCompilationId(fingerprint, 'fingerprint');
  const hash = sha256Hex(`epic-review-finding:${validReview}:${validFingerprint}`);
  return createEpicReviewFindingId(`erf-${hash.slice(0, 24)}`);
}

export function deriveEpicReviewEscalationId(
  reviewId: EpicIndependentReviewId | string,
  findingFingerprint: string
): EpicReviewEscalationId {
  const validReview = assertValidEpicCompilationId(reviewId, 'EpicIndependentReviewId');
  const validFingerprint = assertValidEpicCompilationId(findingFingerprint, 'findingFingerprint');
  const hash = sha256Hex(`epic-review-escalation:${validReview}:${validFingerprint}`);
  return createEpicReviewEscalationId(`ere-${hash.slice(0, 24)}`);
}

export function createEpicAcceptanceContractId(value: string): EpicAcceptanceContractId {
  return assertValidEpicCompilationId(
    value,
    'EpicAcceptanceContractId'
  ) as EpicAcceptanceContractId;
}

export function createEpicAcceptanceContractRevisionId(
  value: string
): EpicAcceptanceContractRevisionId {
  return assertValidEpicCompilationId(
    value,
    'EpicAcceptanceContractRevisionId'
  ) as EpicAcceptanceContractRevisionId;
}

export function createEpicAcceptanceOutcomeId(value: string): EpicAcceptanceOutcomeId {
  return assertValidEpicCompilationId(value, 'EpicAcceptanceOutcomeId') as EpicAcceptanceOutcomeId;
}

export function createEpicCandidateApprovalId(value: string): EpicCandidateApprovalId {
  return assertValidEpicCompilationId(value, 'EpicCandidateApprovalId') as EpicCandidateApprovalId;
}

export function deriveEpicAcceptanceContractId(
  candidateId: EpicCompilationCandidateId | string
): EpicAcceptanceContractId {
  const validCandidate = assertValidEpicCompilationId(candidateId, 'EpicCompilationCandidateId');
  const hash = sha256Hex(`epic-acceptance-contract:${validCandidate}`);
  return createEpicAcceptanceContractId(`eac-${hash.slice(0, 24)}`);
}

export function deriveFinalIntegrationStoryId(
  candidateId: EpicCompilationCandidateId | string
): StoryId {
  const validCandidate = assertValidEpicCompilationId(candidateId, 'EpicCompilationCandidateId');
  const hash = sha256Hex(`epic-final-integration-story:${validCandidate}`);
  return createStoryId(`STORY-INT-${hash.slice(0, 12).toUpperCase()}`);
}

export function createEpicHandoffPackageId(value: string): EpicHandoffPackageId {
  return assertValidEpicCompilationId(value, 'EpicHandoffPackageId') as EpicHandoffPackageId;
}

export function createExternalDesignAssetLocatorId(value: string): ExternalDesignAssetLocatorId {
  return assertValidEpicCompilationId(
    value,
    'ExternalDesignAssetLocatorId'
  ) as ExternalDesignAssetLocatorId;
}

export function createApprovedSourceExcerptId(value: string): ApprovedSourceExcerptId {
  return assertValidEpicCompilationId(value, 'ApprovedSourceExcerptId') as ApprovedSourceExcerptId;
}

export function deriveEpicHandoffPackageId(
  candidateId: EpicCompilationCandidateId | string,
  packageDigest: string
): EpicHandoffPackageId {
  const validCandidate = assertValidEpicCompilationId(candidateId, 'EpicCompilationCandidateId');
  const validDigest = assertValidEpicCompilationId(packageDigest, 'packageDigest');
  const hash = sha256Hex(`epic-handoff-package:${validCandidate}:${validDigest}`);
  return createEpicHandoffPackageId(`ehp-${hash.slice(0, 24)}`);
}

export function createSdlcBatchManifestId(value: string): SdlcBatchManifestId {
  return assertValidEpicCompilationId(value, 'SdlcBatchManifestId') as SdlcBatchManifestId;
}

export function deriveSdlcBatchManifestId(
  candidateId: EpicCompilationCandidateId | string,
  manifestDigest: string
): SdlcBatchManifestId {
  const validCandidate = assertValidEpicCompilationId(candidateId, 'EpicCompilationCandidateId');
  const validDigest = assertValidEpicCompilationId(manifestDigest, 'manifestDigest');
  const hash = sha256Hex(`sdlc-batch-manifest:${validCandidate}:${validDigest}`);
  return createSdlcBatchManifestId(`sbm-${hash.slice(0, 24)}`);
}
