import { DomainError } from '../requirements/errors.js';

export class ActiveEpicCompilationJobExistsError extends DomainError {
  constructor(
    public readonly productId: string,
    public readonly initiativeId: string,
    public readonly existingCandidateId: string,
    public readonly existingJobId: string
  ) {
    super(
      `An active epic compilation job '${existingJobId}' (candidate '${existingCandidateId}') already exists for initiative '${initiativeId}' in product '${productId}'`
    );
  }
}

export class InvalidEpicCompilationTargetError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicCompilationCandidateNotFoundError extends DomainError {
  constructor(
    public readonly candidateId: string,
    public readonly productId?: string
  ) {
    super(
      `Epic compilation candidate '${candidateId}' not found` +
        (productId ? ` in product '${productId}'` : '')
    );
  }
}

export class EpicCompilationInvalidStateError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicBehavioralSpecNotFoundError extends DomainError {
  constructor(
    public readonly identifier: string,
    public readonly productId?: string
  ) {
    super(
      `Epic behavioral specification '${identifier}' not found` +
        (productId ? ` in product '${productId}'` : '')
    );
  }
}

export class EpicBehavioralSpecValidationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicBehavioralSpecApprovalBlockedError extends DomainError {
  constructor(
    public readonly specRevisionId: string,
    public readonly reasons: readonly string[]
  ) {
    super(
      `Epic behavioral specification '${specRevisionId}' cannot be approved: ${reasons.join('; ')}`
    );
  }
}

export class EpicBehavioralSpecAuthorityViolationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicArchitectureFoundationNotFoundError extends DomainError {
  constructor(
    public readonly identifier: string,
    public readonly productId?: string
  ) {
    super(
      `Epic architecture foundation '${identifier}' not found` +
        (productId ? ` in product '${productId}'` : '')
    );
  }
}

export class EpicArchitectureFoundationValidationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicArchitectureFoundationApprovalBlockedError extends DomainError {
  constructor(
    public readonly foundationRevisionId: string,
    public readonly reasons: readonly string[]
  ) {
    super(
      `Epic architecture foundation '${foundationRevisionId}' cannot be approved: ${reasons.join('; ')}`
    );
  }
}

export class EpicArchitectureFoundationAuthorityViolationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class InvalidGreenfieldSeedEvidenceError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicSharedSolutionDesignNotFoundError extends DomainError {
  constructor(
    public readonly identifier: string,
    public readonly productId?: string
  ) {
    super(
      `Epic shared solution design '${identifier}' not found` +
        (productId ? ` in product '${productId}'` : '')
    );
  }
}

export class EpicSharedSolutionDesignValidationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicSharedSolutionDesignApprovalBlockedError extends DomainError {
  constructor(
    public readonly designRevisionId: string,
    public readonly reasons: readonly string[]
  ) {
    super(
      `Epic shared solution design '${designRevisionId}' cannot be approved: ${reasons.join('; ')}`
    );
  }
}

export class EpicSharedSolutionDesignAuthorityViolationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicDesignBriefNotFoundError extends DomainError {
  constructor(
    public readonly identifier: string,
    public readonly productId?: string
  ) {
    super(
      `Epic design brief '${identifier}' not found` +
        (productId ? ` in product '${productId}'` : '')
    );
  }
}

export class EpicDesignBriefValidationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicVisualIntentContractNotFoundError extends DomainError {
  constructor(
    public readonly identifier: string,
    public readonly productId?: string
  ) {
    super(
      `Epic visual intent contract '${identifier}' not found` +
        (productId ? ` in product '${productId}'` : '')
    );
  }
}

export class EpicVisualIntentContractValidationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicVisualIntentContractApprovalBlockedError extends DomainError {
  constructor(
    public readonly contractRevisionId: string,
    public readonly reasons: readonly string[]
  ) {
    super(
      `Epic visual intent contract '${contractRevisionId}' cannot be approved: ${reasons.join('; ')}`
    );
  }
}

export class EpicVisualIntentContractAuthorityViolationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class VisualInspectionConsentRequiredError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class VisualInspectionUnsupportedProviderError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class VisualInspectionBoundsExceededError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class FabricatedVisualObservationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicConditionalArtifactPlanNotFoundError extends DomainError {
  constructor(
    public readonly identifier: string,
    public readonly productId?: string
  ) {
    super(
      `Epic conditional artifact plan '${identifier}' not found` +
        (productId ? ` in product '${productId}'` : '')
    );
  }
}

export class EpicConditionalArtifactPlanValidationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicConditionalArtifactPlanApprovalBlockedError extends DomainError {
  constructor(
    public readonly planRevisionId: string,
    public readonly reasons: readonly string[]
  ) {
    super(
      `Epic conditional artifact plan '${planRevisionId}' cannot be approved: ${reasons.join('; ')}`
    );
  }
}

export class EpicConditionalArtifactPlanAuthorityViolationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicStorySetNotFoundError extends DomainError {
  constructor(
    public readonly identifier: string,
    public readonly productId?: string
  ) {
    super(
      `Epic story set '${identifier}' not found` + (productId ? ` in product '${productId}'` : '')
    );
  }
}

export class EpicStorySetValidationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicStorySetApprovalBlockedError extends DomainError {
  constructor(
    public readonly storySetRevisionId: string,
    public readonly reasons: readonly string[]
  ) {
    super(`Epic story set '${storySetRevisionId}' cannot be approved: ${reasons.join('; ')}`);
  }
}

export class EpicStorySetAuthorityViolationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicStorySetPromotionError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicIndependentReviewNotFoundError extends DomainError {
  constructor(
    public readonly identifier: string,
    public readonly productId?: string
  ) {
    super(
      `Epic independent review '${identifier}' not found` +
        (productId ? ` in product '${productId}'` : '')
    );
  }
}

export class EpicIndependentReviewValidationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicRemediationAuthorityViolationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicRemediationBoundExceededError extends DomainError {
  constructor(
    public readonly maxAttempts: number,
    public readonly attemptedCount: number
  ) {
    super(`Bounded remediation exceeded maximum attempts (${attemptedCount} > ${maxAttempts})`);
  }
}

export class EpicAcceptanceContractNotFoundError extends DomainError {
  constructor(
    public readonly identifier: string,
    public readonly productId?: string
  ) {
    super(
      `Epic acceptance contract '${identifier}' not found` +
        (productId ? ` in product '${productId}'` : '')
    );
  }
}

export class EpicAcceptanceContractValidationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicCandidateApprovalBlockedError extends DomainError {
  constructor(
    public readonly candidateId: string,
    public readonly reasons: readonly string[]
  ) {
    super(`Epic compilation candidate '${candidateId}' cannot be approved: ${reasons.join('; ')}`);
  }
}

export class EpicCandidateApprovalConflictError extends DomainError {
  constructor(
    public readonly candidateId: string,
    message: string
  ) {
    super(`Epic compilation candidate '${candidateId}' approval conflict: ${message}`);
  }
}

export class EpicCandidateApprovalStaleError extends DomainError {
  constructor(
    public readonly candidateId: string,
    public readonly reasons: readonly string[]
  ) {
    super(`Epic compilation candidate '${candidateId}' approval is stale: ${reasons.join('; ')}`);
  }
}

export class EpicCandidateApprovalNotFoundError extends DomainError {
  constructor(
    public readonly identifier: string,
    public readonly productId?: string
  ) {
    super(
      `Epic candidate approval '${identifier}' not found` +
        (productId ? ` in product '${productId}'` : '')
    );
  }
}

export class EpicPlanningSpecBlockedError extends DomainError {
  constructor(
    public readonly candidateId: string,
    public readonly reasons: readonly string[]
  ) {
    super(
      `Planning specification for candidate '${candidateId}' cannot be exported: ${reasons.join('; ')}`
    );
  }
}

export class EpicHandoffPackageNotFoundError extends DomainError {
  constructor(
    public readonly identifier: string,
    public readonly productId?: string
  ) {
    super(
      `Epic handoff package '${identifier}' not found` +
        (productId ? ` in product '${productId}'` : '')
    );
  }
}

export class EpicHandoffPackageBlockedError extends DomainError {
  constructor(
    public readonly candidateId: string,
    public readonly blockerCodes: readonly string[],
    public readonly reasons: readonly string[]
  ) {
    super(`Epic handoff package for candidate '${candidateId}' is blocked: ${reasons.join('; ')}`);
  }
}

export class UnsafeHandoffPackagePathError extends DomainError {
  constructor(
    public readonly path: string,
    public readonly reason: string
  ) {
    super(`Unsafe handoff package path '${path}': ${reason}`);
  }
}

export class HandoffPackageSensitiveDataError extends DomainError {
  constructor(
    public readonly location: string,
    public readonly reason: string
  ) {
    super(`Sensitive data detected in handoff package at '${location}': ${reason}`);
  }
}

export class HandoffPackageMissingArtifactError extends DomainError {
  constructor(
    public readonly artifactRef: string,
    public readonly reason: string
  ) {
    super(`Missing required artifact '${artifactRef}' for handoff package: ${reason}`);
  }
}

export class HandoffPackageArtifactIntegrityError extends DomainError {
  constructor(
    public readonly artifactRef: string,
    public readonly reason: string
  ) {
    super(`Artifact integrity check failed for '${artifactRef}': ${reason}`);
  }
}

export class HandoffPackageMissingArchitectureContentError extends DomainError {
  constructor(
    public readonly candidateId: string,
    public readonly reason: string
  ) {
    super(`Missing required architecture content for candidate '${candidateId}': ${reason}`);
  }
}

export class ExternalDesignAssetLocatorValidationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class ExternalDesignAssetVerificationError extends DomainError {
  constructor(
    public readonly locatorRef: string,
    public readonly reason: string
  ) {
    super(`External design asset verification failed for '${locatorRef}': ${reason}`);
  }
}

export class HandoffPackageDisclosureMismatchError extends DomainError {
  constructor(
    public readonly expectedDigest: string,
    public readonly actualDigest: string
  ) {
    super(
      `Handoff package disclosure preview digest mismatch: expected '${expectedDigest}', got '${actualDigest}'`
    );
  }
}

export interface SdlcIssueBlockerDetail {
  readonly code: string;
  readonly message: string;
  readonly refId?: string;
}

export class SdlcIssueRenderBlockedError extends DomainError {
  constructor(
    public readonly storyId: string,
    public readonly blockerCodes: readonly string[],
    public readonly reasons: readonly string[],
    public readonly blockers: readonly SdlcIssueBlockerDetail[] = []
  ) {
    super(`SDLC GitHub issue rendering for story '${storyId}' is blocked: ${reasons.join('; ')}`);
  }
}

export class EpicExportBlockedError extends DomainError {
  constructor(
    public readonly candidateId: string,
    public readonly blockers: readonly {
      readonly code: string;
      readonly message: string;
      readonly entityId?: string;
    }[],
    public readonly runId?: string
  ) {
    super(
      `Epic export for candidate '${candidateId}' is blocked: ${blockers.map((b) => b.message).join('; ')}`
    );
  }
}

export class EpicExportAuthorizationMismatchError extends DomainError {
  constructor(
    public readonly field: string,
    public readonly expectedValue: string,
    public readonly actualValue: string,
    public readonly runId?: string
  ) {
    super(
      `Epic export authorization mismatch for '${field}': expected '${expectedValue}', got '${actualValue}'`
    );
  }
}

export class EpicExportRunNotFoundError extends DomainError {
  constructor(
    public readonly runId: string,
    public readonly candidateId?: string
  ) {
    super(
      `Epic export run '${runId}' not found` +
        (candidateId ? ` for candidate '${candidateId}'` : '')
    );
  }
}

export class SdlcBatchManifestBlockedError extends DomainError {
  constructor(
    public readonly candidateId: string,
    public readonly blockers: readonly {
      readonly code: string;
      readonly message: string;
      readonly entityId?: string;
    }[]
  ) {
    super(
      `SDLC batch manifest for candidate '${candidateId}' is blocked: ${blockers.map((b) => b.message).join('; ')}`
    );
  }
}

export class SdlcBatchManifestNotFoundError extends DomainError {
  constructor(
    public readonly manifestId: string,
    public readonly candidateId?: string
  ) {
    super(
      `SDLC batch manifest '${manifestId}' not found` +
        (candidateId ? ` for candidate '${candidateId}'` : '')
    );
  }
}

export class InvalidSdlcBatchCommandInputError extends DomainError {
  constructor(
    public readonly field: string,
    message: string
  ) {
    super(message);
  }
}
