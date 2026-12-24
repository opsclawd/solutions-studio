import { ZodError } from 'zod';
import {
  DomainError,
  EmptyBaselineError,
  FindingRationaleRequiredError,
  InvalidBaselineMembershipError,
  HumanActorRequiredForApprovalError,
  EmptyValidationArtifactsError,
  ValidationEvidenceMismatchError,
  CandidateShaMismatchError,
  UnknownValidationRunError,
  UnknownGovernanceApprovalError,
  InvalidGovernanceApprovalStateError,
  StaleGovernanceApprovalError,
  InvalidCandidateShaError,
  StoryNotReadyForExportError,
  CrossScopeOwnershipError,
  RepositoryProductMismatchError,
  ArchivedScopeMutationError,
  ArchivedSourceAuthorityError,
  ArchivedSourceMutationError,
  InvalidSourceLocatorError,
  InvalidSourceSupersessionError,
  SupersededSourceRevisionError,
  InvalidProductLifecycleTransitionError,
  InvalidInitiativeLifecycleTransitionError,
  ImplementationRepositoryRequiredError,
  LegacyScopeAssignmentError,
  InvalidScopeError,
  InvalidSnapshotCitationError,
  UngroundedCapabilityClaimError,
  RequiredContextUnavailableError,
  RequiredContextBudgetExceededError,
  InvalidContextBudgetError,
  IdempotencyConflictError,
  InvalidJobStateTransitionError,
  StaleJobAttemptError,
  JobCancelledError,
  JobRetryBudgetExhaustedError,
  InvalidJobCheckpointError,
  InvalidJobInputManifestError,
  InvalidFeatureInventoryError,
  FeatureLifecycleTransitionError,
  FeatureArchivedMutationError,
  UngroundedSourcePriorityError,
  InvalidFeatureOverlapError,
  FeatureEvidenceScopeError,
  InvalidFeatureAlignmentError,
  UngroundedAlignmentClassificationError,
  FabricatedAbsenceClassificationError,
  InvalidTrackerOverlapError,
  InvalidBusinessGoalError,
  InvalidFeaturePriorityError,
  UnsupportedFinancialOrScheduleClaimError,
  UnknownDependencyNodeError,
  SelfDependencyEdgeError,
  DuplicateDependencyEdgeError,
  FeatureDependencyCycleError,
  IncompatiblePriorityOverrideError,
  InvalidDependencyEdgeError,
  InvalidRoadmapError,
  InvalidRoadmapTargetRepositoryError,
  CrossRepositoryBatchViolationError,
  DroppedAcceptedFeaturesError,
  DuplicateRoadmapFeatureMappingError,
  UnknownRoadmapFeatureError,
  RoadmapApprovalBlockedError,
  RoadmapDependencyCycleError,
  RoadmapRevisionImmutabilityError,
  RoadmapSequenceInversionError,
  StaleRoadmapRevisionError,
  RoadmapRevisionNotApprovedError,
  RoadmapEpicNotFoundError,
  RoadmapEpicNotExecutableError,
  ActiveEpicCompilationJobExistsError,
  EpicArchitectureFoundationApprovalBlockedError,
  EpicArchitectureFoundationAuthorityViolationError,
  EpicArchitectureFoundationNotFoundError,
  EpicArchitectureFoundationValidationError,
  EpicSharedSolutionDesignApprovalBlockedError,
  EpicSharedSolutionDesignAuthorityViolationError,
  EpicSharedSolutionDesignNotFoundError,
  EpicSharedSolutionDesignValidationError,
  EpicDesignBriefNotFoundError,
  EpicDesignBriefValidationError,
  EpicVisualIntentContractNotFoundError,
  EpicVisualIntentContractValidationError,
  EpicVisualIntentContractApprovalBlockedError,
  EpicVisualIntentContractAuthorityViolationError,
  EpicConditionalArtifactPlanNotFoundError,
  EpicConditionalArtifactPlanValidationError,
  EpicConditionalArtifactPlanApprovalBlockedError,
  EpicConditionalArtifactPlanAuthorityViolationError,
  EpicStorySetNotFoundError,
  EpicStorySetValidationError,
  EpicStorySetApprovalBlockedError,
  EpicStorySetAuthorityViolationError,
  EpicStorySetPromotionError,
  EpicIndependentReviewNotFoundError,
  EpicIndependentReviewValidationError,
  EpicRemediationAuthorityViolationError,
  EpicRemediationBoundExceededError,
  EpicAcceptanceContractNotFoundError,
  EpicAcceptanceContractValidationError,
  EpicCandidateApprovalBlockedError,
  EpicCandidateApprovalConflictError,
  EpicCandidateApprovalStaleError,
  EpicCandidateApprovalNotFoundError,
  EpicPlanningSpecBlockedError,
  EpicHandoffPackageNotFoundError,
  EpicHandoffPackageBlockedError,
  UnsafeHandoffPackagePathError,
  HandoffPackageSensitiveDataError,
  HandoffPackageMissingArtifactError,
  HandoffPackageArtifactIntegrityError,
  HandoffPackageMissingArchitectureContentError,
  ExternalDesignAssetLocatorValidationError,
  ExternalDesignAssetVerificationError,
  HandoffPackageDisclosureMismatchError,
  SdlcIssueRenderBlockedError,
  EpicExportBlockedError,
  EpicExportAuthorizationMismatchError,
  EpicExportRunNotFoundError,
  SdlcBatchManifestBlockedError,
  SdlcBatchManifestNotFoundError,
  InvalidSdlcBatchCommandInputError,
  VisualInspectionConsentRequiredError,
  VisualInspectionUnsupportedProviderError,
  VisualInspectionBoundsExceededError,
  EpicBehavioralSpecApprovalBlockedError,
  EpicBehavioralSpecAuthorityViolationError,
  EpicBehavioralSpecNotFoundError,
  EpicBehavioralSpecValidationError,
  InvalidGreenfieldSeedEvidenceError,
  EpicCompilationCandidateNotFoundError,
  EpicCompilationInvalidStateError,
  InitiativeSelectionConflictError,
  InvalidEpicCompilationTargetError,
  ArchitecturePolicyNotFoundError,
  ArchitecturePolicyRevisionNotFoundError,
  ArchitecturePolicyExceptionNotFoundError,
  ArchitecturePolicyInvalidStateError,
  ArchitecturePolicyImmutabilityError,
  ArchitecturePolicyCompatibilityError,
  ArchitecturePolicyConflictError,
  StaleArchitecturePolicyExceptionError,
  NonExecutableStoryDependencyError,
  MissingStoryDependencyRationaleError,
  StoryInvariantViolationError
} from '@solutions-studio/domain';
import {
  BusinessGoalNotFoundError,
  DependencyEdgeNotFoundError,
  FeaturePriorityNotFoundError,
  InvalidPrioritizationRequestError,
  MalformedPrioritizationOutputError,
  PriorityConflictNotFoundError,
  PriorityProposalRunNotFoundError
} from '../application/use-cases/roadmap/FeaturePrioritizationErrors.js';
import {
  EmptyAcceptedFeatureInventoryError,
  InvalidRoadmapGenerationRequestError,
  MalformedRoadmapGenerationOutputError,
  RoadmapConcurrencyError,
  RoadmapGenerationRunNotFoundError,
  RoadmapNotFoundError,
  RoadmapRevisionNotFoundError
} from '../application/use-cases/roadmap/RoadmapGenerationErrors.js';
import {
  FeatureNotFoundError,
  FeatureRevisionNotFoundError,
  FeatureExtractionRunNotFoundError,
  FeatureOverlapNotFoundError,
  FeatureInventoryConcurrencyError,
  MalformedFeatureExtractionOutputError,
  EmptyFeatureExtractionSourcesError,
  FeatureExtractionLimitExceededError
} from '../application/use-cases/roadmap/FeatureInventoryErrors.js';
import {
  AmbiguousAlignmentRepositorySelectionError,
  AmbiguousFeatureAlignmentSelectorError,
  CapabilityAlignmentConcurrencyError,
  CapabilityAlignmentRunNotFoundError,
  FeatureAlignmentNotFoundError,
  InvalidCapabilityAlignmentRequestError,
  MalformedAlignmentOutputError,
  TrackerOverlapNotFoundError
} from '../application/use-cases/roadmap/CapabilityAlignmentErrors.js';
import {
  DiscoverySessionNotFoundError,
  BackgroundJobNotFoundError
} from '../application/ports/persistence/IBackgroundJobRepository.js';
import {
  UnknownContextManifestError,
  ContextEvidenceIntegrityError
} from '../application/use-cases/product/ContextAssemblyErrors.js';
import {
  CompilationError,
  FabricatedVisualObservationError,
  IncompleteCompilationContextError,
  InvalidCandidateReferenceError
} from '../application/use-cases/CompileRequirementsErrors.js';
import {
  BlockedByUnresolvedDecisionsError,
  ClarificationProposalNotFoundError,
  ConflictingClarificationProposalError,
  ConflictingFounderDecisionError,
  DiscoveryReadinessBlockedError,
  DuplicateClarificationProposalError,
  InvalidProposalReferenceError,
  MalformedClarificationProposalError,
  StaleClarificationProposalError,
  StaleDiscoveryReadinessError,
  StaleReconciliationInputError,
  UncoveredBlockingFindingsError,
  UnsupportedProposalChoiceError
} from '../application/use-cases/ClarificationProposalErrors.js';
import {
  UnknownProductError,
  UnknownInitiativeError,
  DuplicateProductSlugError,
  DuplicateInitiativeSlugError,
  UnknownScopedBinaryObjectError
} from '../application/use-cases/product/ProductErrors.js';
import {
  DuplicateRegisteredRepositoryError,
  RepositoryIdentityMismatchError,
  UnknownRepositoryError,
  UnknownRepositorySnapshotError,
  UnsupportedRepositoryProviderError
} from '../application/use-cases/product/RepositoryErrors.js';
import {
  EmptySourceContentError,
  SourceContentTooLargeError,
  SourceLimitExceededError,
  UnknownSourceError,
  UnsafeSourceFilenameError,
  UnsupportedSourceFormatError
} from '../application/use-cases/product/SourceErrors.js';
import {
  ArchivedDesignArtifactMutationError,
  CompanionDesignSourceMutationError,
  DesignMimeMismatchError,
  DesignPackageLimitExceededError,
  DesignPackageValidationError,
  UnknownDesignArtifactError,
  UnknownDesignArtifactRevisionError,
  UnknownDesignAssetError,
  UnsafeDesignContentError,
  UnsafeDesignPathError,
  UnsupportedDesignAssetFormatError
} from '../application/use-cases/product/DesignArtifactErrors.js';
import type { ApiErrorDto } from '@solutions-studio/contracts';
import {
  AlreadyClearError,
  BlockedByOpenFindingsError,
  InvalidTransitionError,
  RationaleRequiredError,
  StaleRevisionTargetError,
  UnauditedFindingDispositionError,
  UnauditedRequirementRevisionError,
  UnknownCandidateFindingError,
  UnknownRequirementRevisionError,
  UnknownRequirementsBaselineError,
  UnknownPolicyConstraintRevisionError,
  UnknownEngineeringDecisionError,
  InvalidEngineeringDecisionStateError,
  FindingDispositionConflictError,
  RequirementRevisionConflictError,
  OptimisticConcurrencyConflictError
} from '../application/use-cases/ReconciliationErrors.js';
import { RepairRetryExhaustionError } from '../application/use-cases/RepairErrors.js';
import { PrototypeProvenanceValidationError } from '../application/use-cases/PrototypeProjectionErrors.js';
import {
  SqlProvenanceValidationError,
  UnacceptedEngineeringDecisionError,
  SqlExecutionValidationError
} from '../application/use-cases/SqlSchemaProjectionErrors.js';
import {
  OpenApiProvenanceValidationError,
  OpenApiStructuralValidationError
} from '../application/use-cases/OpenApiProjectionErrors.js';
import {
  StoryProvenanceValidationError,
  GherkinSyntaxValidationError,
  UnknownStoryError
} from '../application/use-cases/StoryProjectionErrors.js';
import {
  UnknownProjectionError,
  ProjectionBaselineMismatchError,
  ProjectionArtifactTypeMismatchError,
  ConflictingSqlProjectionAuthorityError,
  RequirementAlreadyExistsError
} from '../application/use-cases/DiscoveryErrors.js';
import {
  UnknownSourceRevisionError,
  UnresolvedLocatorError
} from '../application/use-cases/CompileRequirementsErrors.js';
import { ImmutableRecordConflictError } from '../application/ports/persistence/IRequirementsRepository.js';
import {
  AuthenticationError,
  ForbiddenError
} from '../application/ports/identity/IdentityErrors.js';
import {
  RealBacklogMutationForbiddenError,
  ProviderAuthenticationError,
  ProviderRateLimitError,
  BacklogExportGatewayError
} from '../application/ports/backlog/BacklogExportErrors.js';
import {
  ExecutableNotFoundError,
  AuthenticationOrConfigError,
  GenerationQuotaExceededError,
  CliExecutionTimeoutError,
  MalformedOutputError,
  NonZeroExitError,
  GenerationGatewayError
} from '../application/ports/generation/GenerationErrors.js';
import {
  RepositoryAccessDeniedError,
  RepositoryInvalidIdentifierError,
  RepositoryMutationForbiddenError,
  RepositoryNotAllowlistedError,
  RepositoryNotFoundError,
  RepositoryRateLimitError,
  RepositoryReaderError,
  RepositoryTimeoutError,
  RepositoryUnavailableError,
  RepositoryUnsafeEndpointError,
  RepositoryUnsafePathError
} from '../application/ports/repository/RepositoryReaderErrors.js';
import { redactSensitiveText } from '../application/ports/observability/RedactionUtils.js';

export interface MappedErrorResponse {
  readonly statusCode: number;
  readonly body: ApiErrorDto;
}

export function mapErrorToResponse(error: unknown): MappedErrorResponse {
  if (error instanceof ZodError || (error as { name?: string }).name === 'ZodError') {
    const issues = (error as ZodError).issues ?? [];
    return {
      statusCode: 400,
      body: {
        code: 'VALIDATION_ERROR',
        message: issues.length > 0 ? issues.map((i) => i.message).join('; ') : 'Validation failed',
        details: issues
      }
    };
  }

  // Fastify validation errors
  if ((error as { validation?: unknown; statusCode?: number }).validation) {
    const err = error as { message: string; validation: unknown };
    return {
      statusCode: 400,
      body: {
        code: 'VALIDATION_ERROR',
        message: err.message || 'Validation failed',
        details: err.validation
      }
    };
  }

  // Fastify bodyLimit / payload too large
  if (
    (error as { code?: string; statusCode?: number }).code === 'FST_ERR_CTP_BODY_TOO_LARGE' ||
    (error as { statusCode?: number }).statusCode === 413
  ) {
    return {
      statusCode: 413,
      body: {
        code: 'VALIDATION_ERROR',
        message: (error as { message?: string }).message || 'Request body is too large'
      }
    };
  }

  if (error instanceof RationaleRequiredError || error instanceof FindingRationaleRequiredError) {
    return {
      statusCode: 400,
      body: {
        code: 'RATIONALE_REQUIRED',
        message: error.message
      }
    };
  }

  if (error instanceof EmptyBaselineError) {
    return {
      statusCode: 400,
      body: {
        code: 'EMPTY_BASELINE',
        message: error.message
      }
    };
  }

  if (error instanceof UnknownRequirementRevisionError) {
    return {
      statusCode: 404,
      body: {
        code: 'REQUIREMENT_REVISION_NOT_FOUND',
        message: error.message,
        details: { revisionId: error.revisionId }
      }
    };
  }

  if (error instanceof UnknownCandidateFindingError) {
    return {
      statusCode: 404,
      body: {
        code: 'FINDING_NOT_FOUND',
        message: error.message,
        details: { findingId: error.findingId }
      }
    };
  }

  if (error instanceof UnknownRequirementsBaselineError) {
    return {
      statusCode: 404,
      body: {
        code: 'BASELINE_NOT_FOUND',
        message: error.message,
        details: { baselineId: error.baselineId }
      }
    };
  }

  if (error instanceof UnknownPolicyConstraintRevisionError) {
    return {
      statusCode: 404,
      body: {
        code: 'POLICY_CONSTRAINT_NOT_FOUND',
        message: error.message,
        details: { revisionId: error.revisionId }
      }
    };
  }

  if (error instanceof UnknownEngineeringDecisionError) {
    return {
      statusCode: 404,
      body: {
        code: 'ENGINEERING_DECISION_NOT_FOUND',
        message: error.message,
        details: { decisionId: error.decisionId }
      }
    };
  }

  if (error instanceof UnknownProjectionError) {
    return {
      statusCode: 404,
      body: {
        code: 'PROJECTION_NOT_FOUND',
        message: error.message,
        details: { projectionId: error.projectionId }
      }
    };
  }

  if (error instanceof UnknownSourceRevisionError) {
    return {
      statusCode: 404,
      body: {
        code: 'SOURCE_REVISION_NOT_FOUND',
        message: error.message,
        details: { sourceRevisionId: error.sourceRevisionId }
      }
    };
  }

  if (error instanceof ProjectionBaselineMismatchError) {
    return {
      statusCode: 400,
      body: {
        code: 'VALIDATION_ERROR',
        message: error.message,
        details: {
          projectionId: error.projectionId,
          baselineId: error.expectedBaselineId,
          projectionBaselineId: error.projectionBaselineId
        }
      }
    };
  }

  if (error instanceof ProjectionArtifactTypeMismatchError) {
    return {
      statusCode: 400,
      body: {
        code: 'VALIDATION_ERROR',
        message: error.message,
        details: {
          projectionId: error.projectionId,
          artifactType: error.projectionArtifactType,
          expectedArtifactType: error.expectedArtifactType
        }
      }
    };
  }

  if (error instanceof ConflictingSqlProjectionAuthorityError) {
    return {
      statusCode: 409,
      body: {
        code: 'VALIDATION_ERROR',
        message: error.message,
        details: {
          projectionId: error.projectionId,
          decisionId: error.decisionId
        }
      }
    };
  }

  if (error instanceof UnresolvedLocatorError) {
    return {
      statusCode: 400,
      body: {
        code: 'VALIDATION_ERROR',
        message: error.message,
        details: {
          sourceRevisionId: error.sourceRevisionId,
          locator: error.locator
        }
      }
    };
  }

  if (error instanceof StaleRevisionTargetError) {
    return {
      statusCode: 409,
      body: {
        code: 'STALE_REVISION_TARGET',
        message: error.message,
        details: {
          revisionId: error.revisionId,
          latestRevisionId: error.latestRevisionId
        }
      }
    };
  }

  if (error instanceof FindingDispositionConflictError) {
    return {
      statusCode: 409,
      body: {
        code: 'CONCURRENCY_CONFLICT',
        message: error.message,
        details: {
          entityId: error.findingId,
          expectedDisposition: error.expectedDisposition,
          currentDisposition: error.currentDisposition
        }
      }
    };
  }

  if (error instanceof RequirementRevisionConflictError) {
    return {
      statusCode: 409,
      body: {
        code: 'CONCURRENCY_CONFLICT',
        message: error.message,
        details: {
          requirementId: error.requirementId,
          expectedRevisionId: error.expectedRevisionId,
          currentRevisionId: error.currentRevisionId
        }
      }
    };
  }

  if (error instanceof OptimisticConcurrencyConflictError) {
    return {
      statusCode: 409,
      body: {
        code: 'CONCURRENCY_CONFLICT',
        message: error.message
      }
    };
  }

  if (error instanceof RequirementAlreadyExistsError) {
    return {
      statusCode: 409,
      body: {
        code: 'INVALID_TRANSITION',
        message: error.message,
        details: { requirementId: error.requirementId }
      }
    };
  }

  if (error instanceof ImmutableRecordConflictError) {
    return {
      statusCode: 409,
      body: {
        code: 'INVALID_TRANSITION',
        message: error.message,
        details: { recordPath: error.recordPath }
      }
    };
  }

  if (
    error instanceof InvalidTransitionError ||
    error instanceof AlreadyClearError ||
    error instanceof InvalidEngineeringDecisionStateError
  ) {
    return {
      statusCode: 409,
      body: {
        code: 'INVALID_TRANSITION',
        message: error.message
      }
    };
  }

  if (error instanceof BlockedByOpenFindingsError) {
    return {
      statusCode: 409,
      body: {
        code: 'BLOCKED_BY_OPEN_FINDINGS',
        message: error.message,
        details: {
          blockingFindings: error.blockingFindings.map((b) => ({
            findingId: b.id,
            matchedRevisionId: b.matchedRevisionId,
            proposedRevisionId: b.proposedRevisionId,
            type: b.type,
            disposition: b.disposition
          }))
        }
      }
    };
  }

  if (
    error instanceof UnauditedRequirementRevisionError ||
    error instanceof UnauditedFindingDispositionError
  ) {
    return {
      statusCode: 409,
      body: {
        code: 'UNAUDITED_RECONCILIATION',
        message: error.message
      }
    };
  }

  if (error instanceof PrototypeProvenanceValidationError) {
    return {
      statusCode: 400,
      body: {
        code: 'VALIDATION_ERROR',
        message: error.message,
        details: {
          baselineId: error.baselineId,
          invalidRequirementRevisionIds: error.invalidRequirementRevisionIds,
          allowedRequirementRevisionIds: error.allowedRequirementRevisionIds
        }
      }
    };
  }

  if (error instanceof SqlProvenanceValidationError) {
    return {
      statusCode: 400,
      body: {
        code: 'VALIDATION_ERROR',
        message: error.message,
        details: {
          baselineId: error.baselineId,
          invalidRequirementRevisionIds: error.invalidRequirementRevisionIds,
          allowedRequirementRevisionIds: error.allowedRequirementRevisionIds,
          invalidPolicyConstraintRevisionIds: error.invalidPolicyConstraintRevisionIds,
          allowedPolicyConstraintRevisionIds: error.allowedPolicyConstraintRevisionIds,
          invalidEngineeringDecisionIds: error.invalidEngineeringDecisionIds,
          allowedEngineeringDecisionIds: error.allowedEngineeringDecisionIds
        }
      }
    };
  }

  if (error instanceof UnacceptedEngineeringDecisionError) {
    return {
      statusCode: 400,
      body: {
        code: 'VALIDATION_ERROR',
        message: error.message,
        details: {
          decisionId: error.decisionId,
          state: error.state,
          baselineId: error.baselineId
        }
      }
    };
  }

  if (error instanceof SqlExecutionValidationError) {
    return {
      statusCode: 400,
      body: {
        code: 'VALIDATION_ERROR',
        message: error.message,
        details: error.errorDetails
      }
    };
  }

  if (error instanceof OpenApiProvenanceValidationError) {
    return {
      statusCode: 400,
      body: {
        code: 'VALIDATION_ERROR',
        message: error.message,
        details: {
          baselineId: error.baselineId,
          invalidRequirementRevisionIds: error.invalidRequirementRevisionIds,
          allowedRequirementRevisionIds: error.allowedRequirementRevisionIds,
          invalidPolicyConstraintRevisionIds: error.invalidPolicyConstraintRevisionIds,
          allowedPolicyConstraintRevisionIds: error.allowedPolicyConstraintRevisionIds,
          invalidEngineeringDecisionIds: error.invalidEngineeringDecisionIds,
          allowedEngineeringDecisionIds: error.allowedEngineeringDecisionIds
        }
      }
    };
  }

  if (error instanceof OpenApiStructuralValidationError) {
    return {
      statusCode: 400,
      body: {
        code: 'VALIDATION_ERROR',
        message: error.message,
        details: error.errorDetails
      }
    };
  }

  if (error instanceof UnknownStoryError) {
    return {
      statusCode: 404,
      body: {
        code: 'STORY_NOT_FOUND',
        message: error.message,
        details: { storyId: error.storyId }
      }
    };
  }

  if (
    error instanceof NonExecutableStoryDependencyError ||
    error instanceof MissingStoryDependencyRationaleError ||
    error instanceof StoryInvariantViolationError
  ) {
    return {
      statusCode: 422,
      body: {
        code: 'VALIDATION_ERROR',
        message: error.message
      }
    };
  }

  if (error instanceof StoryProvenanceValidationError) {
    return {
      statusCode: 400,
      body: {
        code: 'VALIDATION_ERROR',
        message: error.message,
        details: {
          baselineId: error.baselineId,
          invalidRequirementRevisionIds: error.invalidRequirementRevisionIds,
          allowedRequirementRevisionIds: error.allowedRequirementRevisionIds,
          invalidPolicyConstraintRevisionIds: error.invalidPolicyConstraintRevisionIds,
          allowedPolicyConstraintRevisionIds: error.allowedPolicyConstraintRevisionIds
        }
      }
    };
  }

  if (error instanceof GherkinSyntaxValidationError) {
    return {
      statusCode: 400,
      body: {
        code: 'VALIDATION_ERROR',
        message: error.message,
        details: error.errorDetails
      }
    };
  }

  if (error instanceof RepairRetryExhaustionError) {
    return {
      statusCode: 502,
      body: {
        code: 'ARTIFACT_GENERATION_FAILED',
        message: error.message,
        details: {
          attempts: error.attempts,
          errors: error.errors
        }
      }
    };
  }

  if (error instanceof InvalidBaselineMembershipError) {
    return {
      statusCode: 400,
      body: {
        code: 'INVALID_BASELINE_MEMBERSHIP',
        message: error.message,
        details: {
          violations: error.violations
        }
      }
    };
  }

  if (error instanceof AuthenticationError) {
    return {
      statusCode: 401,
      body: {
        code: 'UNAUTHENTICATED',
        message: error.message,
        details: error.details
      }
    };
  }

  if (error instanceof ForbiddenError) {
    return {
      statusCode: 403,
      body: {
        code: 'FORBIDDEN',
        message: error.message,
        details: {
          requiredCapability: error.requiredCapability,
          actorId: error.actorId
        }
      }
    };
  }

  if (error instanceof HumanActorRequiredForApprovalError) {
    return {
      statusCode: 403,
      body: {
        code: 'HUMAN_ACTOR_REQUIRED',
        message: error.message
      }
    };
  }

  if (error instanceof EmptyValidationArtifactsError) {
    return {
      statusCode: 400,
      body: {
        code: 'EMPTY_EVIDENCE',
        message: error.message
      }
    };
  }

  if (error instanceof ValidationEvidenceMismatchError) {
    return {
      statusCode: 400,
      body: {
        code: 'EVIDENCE_MISMATCH',
        message: error.message,
        details: {
          expectedDigest: error.expectedDigest,
          actualDigest: error.actualDigest
        }
      }
    };
  }

  if (error instanceof CandidateShaMismatchError) {
    return {
      statusCode: 400,
      body: {
        code: 'CANDIDATE_SHA_MISMATCH',
        message: error.message,
        details: {
          expectedSha: error.expectedSha,
          actualSha: error.actualSha
        }
      }
    };
  }

  if (error instanceof UnknownValidationRunError) {
    return {
      statusCode: 404,
      body: {
        code: 'VALIDATION_RUN_NOT_FOUND',
        message: error.message,
        details: { runId: error.runId }
      }
    };
  }

  if (error instanceof UnknownGovernanceApprovalError) {
    return {
      statusCode: 404,
      body: {
        code: 'APPROVAL_NOT_FOUND',
        message: error.message,
        details: { approvalId: error.approvalId }
      }
    };
  }

  if (error instanceof InvalidGovernanceApprovalStateError) {
    return {
      statusCode: 409,
      body: {
        code: 'INVALID_APPROVAL_STATE',
        message: error.message,
        details: {
          approvalId: error.approvalId,
          currentState: error.currentState,
          requestedAction: error.requestedAction
        }
      }
    };
  }

  if (error instanceof StaleGovernanceApprovalError) {
    return {
      statusCode: 409,
      body: {
        code: 'STALE_APPROVAL',
        message: error.message,
        details: {
          approvalId: error.approvalId,
          reason: error.reason
        }
      }
    };
  }

  if (error instanceof InvalidCandidateShaError) {
    return {
      statusCode: 400,
      body: {
        code: 'INVALID_CANDIDATE_SHA',
        message: error.message,
        details: { invalidValue: error.invalidValue }
      }
    };
  }

  if (error instanceof StoryNotReadyForExportError) {
    return {
      statusCode: 400,
      body: {
        code: 'STORY_NOT_READY_FOR_EXPORT',
        message: error.message,
        details: {
          storyId: error.storyId,
          violations: error.rejectionReasons
        }
      }
    };
  }

  if (error instanceof RealBacklogMutationForbiddenError) {
    return {
      statusCode: 403,
      body: {
        code: 'REAL_MUTATION_FORBIDDEN',
        message: error.message
      }
    };
  }

  if (error instanceof ProviderAuthenticationError) {
    return {
      statusCode: 502,
      body: {
        code: 'PROVIDER_AUTHENTICATION_ERROR',
        message: error.message
      }
    };
  }

  if (error instanceof ProviderRateLimitError) {
    return {
      statusCode: 502,
      body: {
        code: 'PROVIDER_RATE_LIMIT_ERROR',
        message: error.message,
        details: {
          retryAfterSeconds: error.retryAfterSeconds
        }
      }
    };
  }

  if (error instanceof BacklogExportGatewayError) {
    return {
      statusCode: 502,
      body: {
        code: 'BACKLOG_EXPORT_FAILED',
        message: error.message
      }
    };
  }

  if (error instanceof ExecutableNotFoundError) {
    return {
      statusCode: 503,
      body: {
        code: 'GENERATION_EXECUTABLE_NOT_FOUND',
        message: redactSensitiveText(error.message),
        details: {
          executableName: error.executableName,
          remediation:
            'Install the configured generation CLI binary or set AGY_BIN_PATH / OPENCODE_BIN_PATH.'
        }
      }
    };
  }

  if (error instanceof AuthenticationOrConfigError) {
    return {
      statusCode: 502,
      body: {
        code: 'GENERATION_AUTH_OR_CONFIG_ERROR',
        message: redactSensitiveText(error.message),
        details: {
          remediation:
            'Verify provider credentials/login and GENERATION_PROVIDER / GENERATION_MODEL configuration.'
        }
      }
    };
  }

  if (error instanceof GenerationQuotaExceededError) {
    return {
      statusCode: 429,
      body: {
        code: 'GENERATION_QUOTA_EXCEEDED',
        message: redactSensitiveText(error.message),
        details: {
          ...(error.retryAfterSeconds !== undefined
            ? { retryAfterSeconds: error.retryAfterSeconds }
            : {}),
          ...(error.provider ? { provider: error.provider } : {}),
          remediation: 'Wait for quota reset, retry later, or switch to an available model/account.'
        }
      }
    };
  }

  if (error instanceof CliExecutionTimeoutError) {
    return {
      statusCode: 504,
      body: {
        code: 'GENERATION_TIMEOUT',
        message: error.message,
        details: {
          timeoutMs: error.timeoutMs,
          remediation: 'Increase GENERATION_TIMEOUT_MS or retry with a smaller prompt.'
        }
      }
    };
  }

  if (error instanceof MalformedOutputError) {
    return {
      statusCode: 502,
      body: {
        code: 'GENERATION_MALFORMED_OUTPUT',
        message: redactSensitiveText(error.message),
        details: {
          remediation: 'Inspect provider/model compatibility and retry generation.'
        }
      }
    };
  }

  if (error instanceof NonZeroExitError) {
    return {
      statusCode: 502,
      body: {
        code: 'GENERATION_PROVIDER_ERROR',
        message: redactSensitiveText(`Generation CLI exited with code ${error.exitCode ?? 'null'}`),
        details: {
          exitCode: error.exitCode,
          remediation: 'Verify provider CLI health and credentials.'
        }
      }
    };
  }

  if (error instanceof GenerationGatewayError) {
    return {
      statusCode: 502,
      body: {
        code: 'GENERATION_PROVIDER_ERROR',
        message: redactSensitiveText(error.message)
      }
    };
  }

  if (error instanceof UnknownProductError) {
    return {
      statusCode: 404,
      body: {
        code: 'PRODUCT_NOT_FOUND',
        message: error.message,
        details: { productId: error.productId }
      }
    };
  }

  if (error instanceof UnknownInitiativeError) {
    return {
      statusCode: 404,
      body: {
        code: 'INITIATIVE_NOT_FOUND',
        message: error.message,
        details: { initiativeId: error.initiativeId, productId: error.productId }
      }
    };
  }

  if (error instanceof UnknownScopedBinaryObjectError) {
    return {
      statusCode: 404,
      body: {
        code: 'VALIDATION_ERROR',
        message: error.message,
        details: { objectId: error.objectId }
      }
    };
  }

  if (error instanceof DuplicateProductSlugError || error instanceof DuplicateInitiativeSlugError) {
    return {
      statusCode: 409,
      body: {
        code: 'CONCURRENCY_CONFLICT',
        message: error.message
      }
    };
  }

  if (error instanceof UnknownRepositoryError) {
    return {
      statusCode: 404,
      body: {
        code: 'REPOSITORY_NOT_FOUND',
        message: redactSensitiveText(error.message),
        details: { repositoryId: error.repositoryId, productId: error.productId }
      }
    };
  }

  if (error instanceof UnknownRepositorySnapshotError) {
    return {
      statusCode: 404,
      body: {
        code: 'REPOSITORY_SNAPSHOT_NOT_FOUND',
        message: redactSensitiveText(error.message),
        details: { snapshotId: error.snapshotId, repositoryId: error.repositoryId }
      }
    };
  }

  if (error instanceof InvalidSnapshotCitationError) {
    return {
      statusCode: 400,
      body: {
        code: 'INVALID_SNAPSHOT_CITATION',
        message: redactSensitiveText(error.message)
      }
    };
  }

  if (error instanceof UngroundedCapabilityClaimError) {
    return {
      statusCode: 400,
      body: {
        code: 'UNGROUNDED_CAPABILITY_CLAIM',
        message: redactSensitiveText(error.message)
      }
    };
  }

  if (error instanceof DuplicateRegisteredRepositoryError) {
    return {
      statusCode: 409,
      body: {
        code: 'DUPLICATE_REGISTERED_REPOSITORY',
        message: redactSensitiveText(error.message),
        details: {
          productId: error.productId,
          provider: error.provider,
          repositorySlug: error.repositorySlug
        }
      }
    };
  }

  if (error instanceof UnsupportedRepositoryProviderError) {
    return {
      statusCode: 400,
      body: {
        code: 'UNSUPPORTED_REPOSITORY_PROVIDER',
        message: redactSensitiveText(error.message),
        details: { provider: error.provider }
      }
    };
  }

  if (error instanceof RepositoryIdentityMismatchError) {
    return {
      statusCode: 409,
      body: {
        code: 'REPOSITORY_IDENTITY_MISMATCH',
        message: redactSensitiveText(error.message),
        details: {
          repositoryId: error.repositoryId,
          expectedExternalId: error.expectedExternalId,
          observedExternalId: error.observedExternalId
        }
      }
    };
  }

  if (error instanceof RepositoryNotAllowlistedError) {
    return {
      statusCode: 403,
      body: {
        code: 'REPOSITORY_NOT_ALLOWLISTED',
        message: redactSensitiveText(error.message),
        details: { repositorySlug: error.repositorySlug }
      }
    };
  }

  if (error instanceof RepositoryAccessDeniedError) {
    return {
      statusCode: 403,
      body: {
        code: 'REPOSITORY_ACCESS_DENIED',
        message: redactSensitiveText(error.message)
      }
    };
  }

  if (error instanceof RepositoryNotFoundError) {
    return {
      statusCode: 404,
      body: {
        code: 'REPOSITORY_NOT_FOUND',
        message: redactSensitiveText(error.message)
      }
    };
  }

  if (error instanceof RepositoryRateLimitError) {
    return {
      statusCode: 429,
      body: {
        code: 'REPOSITORY_RATE_LIMITED',
        message: redactSensitiveText(error.message),
        ...(error.retryAfterSeconds !== undefined
          ? { details: { retryAfterSeconds: error.retryAfterSeconds } }
          : {})
      }
    };
  }

  if (error instanceof RepositoryUnsafeEndpointError) {
    return {
      statusCode: 400,
      body: {
        code: 'REPOSITORY_UNSAFE_ENDPOINT',
        message: redactSensitiveText(error.message)
      }
    };
  }

  if (error instanceof RepositoryUnsafePathError) {
    return {
      statusCode: 400,
      body: {
        code: 'REPOSITORY_UNSAFE_PATH',
        message: redactSensitiveText(error.message),
        details: { unsafePath: error.unsafePath }
      }
    };
  }

  if (error instanceof RepositoryInvalidIdentifierError) {
    return {
      statusCode: 400,
      body: {
        code: 'REPOSITORY_INVALID_IDENTIFIER',
        message: redactSensitiveText(error.message)
      }
    };
  }

  if (error instanceof RepositoryTimeoutError) {
    return {
      statusCode: 504,
      body: {
        code: 'REPOSITORY_TIMEOUT',
        message: redactSensitiveText(error.message)
      }
    };
  }

  if (error instanceof RepositoryMutationForbiddenError) {
    return {
      statusCode: 403,
      body: {
        code: 'REPOSITORY_MUTATION_FORBIDDEN',
        message: redactSensitiveText(error.message)
      }
    };
  }

  if (error instanceof RepositoryUnavailableError || error instanceof RepositoryReaderError) {
    return {
      statusCode: 502,
      body: {
        code: 'REPOSITORY_UNAVAILABLE',
        message: redactSensitiveText(error.message)
      }
    };
  }

  if (error instanceof RepositoryProductMismatchError) {
    return {
      statusCode: 403,
      body: {
        code: 'REPOSITORY_PRODUCT_MISMATCH',
        message: error.message
      }
    };
  }

  if (error instanceof DiscoverySessionNotFoundError) {
    return {
      statusCode: 404,
      body: {
        code: 'DISCOVERY_SESSION_NOT_FOUND',
        message: error.message,
        details: { sessionId: error.sessionId }
      }
    };
  }

  if (error instanceof BackgroundJobNotFoundError) {
    return {
      statusCode: 404,
      body: {
        code: 'BACKGROUND_JOB_NOT_FOUND',
        message: error.message,
        details: { jobId: error.jobId }
      }
    };
  }

  if (
    error instanceof FeatureNotFoundError ||
    error instanceof FeatureRevisionNotFoundError ||
    error instanceof FeatureExtractionRunNotFoundError ||
    error instanceof FeatureOverlapNotFoundError
  ) {
    return {
      statusCode: 404,
      body: {
        code: 'FEATURE_INVENTORY_NOT_FOUND',
        message: error.message
      }
    };
  }

  if (
    error instanceof FeatureInventoryConcurrencyError ||
    error instanceof FeatureLifecycleTransitionError ||
    error instanceof FeatureArchivedMutationError
  ) {
    return {
      statusCode: 409,
      body: {
        code: 'FEATURE_INVENTORY_CONFLICT',
        message: error.message
      }
    };
  }

  if (
    error instanceof InvalidFeatureInventoryError ||
    error instanceof UngroundedSourcePriorityError ||
    error instanceof InvalidFeatureOverlapError ||
    error instanceof FeatureEvidenceScopeError
  ) {
    return {
      statusCode: 400,
      body: {
        code: 'INVALID_FEATURE_INVENTORY',
        message: error.message
      }
    };
  }

  if (
    error instanceof EmptyFeatureExtractionSourcesError ||
    error instanceof FeatureExtractionLimitExceededError
  ) {
    return {
      statusCode: 422,
      body: {
        code: 'FEATURE_EXTRACTION_UNPROCESSABLE',
        message: error.message
      }
    };
  }

  if (error instanceof MalformedFeatureExtractionOutputError) {
    return {
      statusCode: 502,
      body: {
        code: 'MALFORMED_FEATURE_EXTRACTION_OUTPUT',
        message: error.message
      }
    };
  }

  if (
    error instanceof CapabilityAlignmentRunNotFoundError ||
    error instanceof FeatureAlignmentNotFoundError ||
    error instanceof TrackerOverlapNotFoundError
  ) {
    return {
      statusCode: 404,
      body: {
        code: 'CAPABILITY_ALIGNMENT_NOT_FOUND',
        message: error.message
      }
    };
  }

  if (error instanceof CapabilityAlignmentConcurrencyError) {
    return {
      statusCode: 409,
      body: {
        code: 'CAPABILITY_ALIGNMENT_CONFLICT',
        message: error.message
      }
    };
  }

  if (
    error instanceof InvalidFeatureAlignmentError ||
    error instanceof InvalidTrackerOverlapError ||
    error instanceof AmbiguousFeatureAlignmentSelectorError ||
    error instanceof AmbiguousAlignmentRepositorySelectionError ||
    error instanceof InvalidCapabilityAlignmentRequestError
  ) {
    return {
      statusCode: 400,
      body: {
        code: 'INVALID_CAPABILITY_ALIGNMENT',
        message: error.message
      }
    };
  }

  if (
    error instanceof UngroundedAlignmentClassificationError ||
    error instanceof FabricatedAbsenceClassificationError
  ) {
    return {
      statusCode: 422,
      body: {
        code: 'ALIGNMENT_UNPROCESSABLE',
        message: error.message
      }
    };
  }

  if (error instanceof MalformedAlignmentOutputError) {
    return {
      statusCode: 502,
      body: {
        code: 'MALFORMED_ALIGNMENT_OUTPUT',
        message: error.message
      }
    };
  }

  if (error instanceof IdempotencyConflictError) {
    return {
      statusCode: 409,
      body: {
        code: 'IDEMPOTENCY_CONFLICT',
        message: error.message,
        details: {
          idempotencyKey: error.idempotencyKey,
          existingJobId: error.existingJobId
        }
      }
    };
  }

  if (error instanceof InvalidJobStateTransitionError) {
    return {
      statusCode: 409,
      body: {
        code: 'INVALID_JOB_STATE_TRANSITION',
        message: error.message,
        details: {
          jobId: error.jobId,
          fromStatus: error.fromStatus,
          toStatus: error.toStatus
        }
      }
    };
  }

  if (error instanceof StaleJobAttemptError) {
    return {
      statusCode: 409,
      body: {
        code: 'STALE_JOB_ATTEMPT',
        message: error.message,
        details: {
          jobId: error.jobId,
          expectedAttemptId: error.expectedAttemptId
        }
      }
    };
  }

  if (error instanceof JobCancelledError) {
    return {
      statusCode: 409,
      body: {
        code: 'JOB_CANCELLED',
        message: error.message,
        details: { jobId: error.jobId }
      }
    };
  }

  if (error instanceof JobRetryBudgetExhaustedError) {
    return {
      statusCode: 409,
      body: {
        code: 'JOB_RETRY_BUDGET_EXHAUSTED',
        message: error.message,
        details: {
          jobId: error.jobId,
          attemptCount: error.attemptCount,
          maxAttempts: error.maxAttempts
        }
      }
    };
  }

  if (error instanceof InvalidJobCheckpointError || error instanceof InvalidJobInputManifestError) {
    return {
      statusCode: 400,
      body: {
        code: 'VALIDATION_ERROR',
        message: error.message
      }
    };
  }

  if (error instanceof UnknownSourceError) {
    return {
      statusCode: 404,
      body: {
        code: 'SOURCE_NOT_FOUND',
        message: error.message
      }
    };
  }

  if (error instanceof EmptySourceContentError) {
    return {
      statusCode: 400,
      body: {
        code: 'EMPTY_SOURCE_CONTENT',
        message: error.message
      }
    };
  }

  if (error instanceof UnsafeSourceFilenameError) {
    return {
      statusCode: 400,
      body: {
        code: 'UNSAFE_SOURCE_FILENAME',
        message: error.message
      }
    };
  }

  if (error instanceof UnsupportedSourceFormatError) {
    return {
      statusCode: 415,
      body: {
        code: 'UNSUPPORTED_SOURCE_FORMAT',
        message: error.message
      }
    };
  }

  if (error instanceof SourceContentTooLargeError) {
    return {
      statusCode: 413,
      body: {
        code: 'SOURCE_CONTENT_TOO_LARGE',
        message: error.message,
        details: {
          actualBytes: error.actualBytes,
          maxBytes: error.maxBytes
        }
      }
    };
  }

  if (error instanceof SourceLimitExceededError) {
    return {
      statusCode: 422,
      body: {
        code: 'SOURCE_LIMIT_EXCEEDED',
        message: error.message,
        details: {
          limitKind: error.limitKind,
          currentCount: error.currentCount,
          maxCount: error.maxCount
        }
      }
    };
  }

  if (error instanceof UnknownDesignArtifactError) {
    return {
      statusCode: 404,
      body: { code: 'DESIGN_ARTIFACT_NOT_FOUND', message: error.message }
    };
  }

  if (error instanceof UnknownContextManifestError) {
    return {
      statusCode: 404,
      body: { code: 'UNKNOWN_CONTEXT_MANIFEST', message: error.message }
    };
  }

  if (error instanceof RequiredContextUnavailableError) {
    return {
      statusCode: 422,
      body: { code: 'REQUIRED_CONTEXT_UNAVAILABLE', message: error.message }
    };
  }

  if (error instanceof RequiredContextBudgetExceededError) {
    return {
      statusCode: 422,
      body: { code: 'REQUIRED_CONTEXT_BUDGET_EXCEEDED', message: error.message }
    };
  }

  if (error instanceof InvalidContextBudgetError) {
    return {
      statusCode: 400,
      body: { code: 'INVALID_CONTEXT_BUDGET', message: error.message }
    };
  }

  if (error instanceof ContextEvidenceIntegrityError) {
    return {
      statusCode: 409,
      body: { code: 'CONTEXT_EVIDENCE_INTEGRITY_ERROR', message: error.message }
    };
  }

  if (error instanceof FabricatedVisualObservationError) {
    return {
      statusCode: 422,
      body: { code: 'FABRICATED_VISUAL_OBSERVATION', message: error.message }
    };
  }

  if (error instanceof InvalidCandidateReferenceError) {
    return {
      statusCode: 422,
      body: { code: 'INVALID_CANDIDATE_REFERENCE', message: error.message }
    };
  }

  if (error instanceof IncompleteCompilationContextError) {
    return {
      statusCode: 422,
      body: { code: 'INCOMPLETE_COMPILATION_CONTEXT', message: error.message }
    };
  }

  if (error instanceof ClarificationProposalNotFoundError) {
    return {
      statusCode: 404,
      body: { code: 'CLARIFICATION_PROPOSAL_NOT_FOUND', message: error.message }
    };
  }

  if (error instanceof StaleClarificationProposalError) {
    return {
      statusCode: 409,
      body: {
        code: 'STALE_CLARIFICATION_PROPOSAL',
        message: error.message,
        details: {
          proposalId: error.proposalId,
          reason: error.reason,
          ...(error.staleDetails !== undefined ? { staleDetails: error.staleDetails } : {})
        }
      }
    };
  }

  if (error instanceof BlockedByUnresolvedDecisionsError) {
    return {
      statusCode: 409,
      body: {
        code: 'BLOCKED_BY_UNRESOLVED_DECISIONS',
        message: error.message,
        details: {
          blockingProposalIds: error.blockingProposalIds,
          blockingReasons: error.blockingReasons
        }
      }
    };
  }

  if (error instanceof ConflictingFounderDecisionError) {
    return {
      statusCode: 409,
      body: {
        code: 'CONFLICTING_FOUNDER_DECISION',
        message: error.message,
        details: {
          conflicts: error.conflicts
        }
      }
    };
  }

  if (error instanceof StaleReconciliationInputError) {
    return {
      statusCode: 409,
      body: {
        code: 'STALE_RECONCILIATION_INPUT',
        message: error.message,
        details: {
          staleDetails: error.staleDetails
        }
      }
    };
  }

  if (error instanceof DiscoveryReadinessBlockedError) {
    return {
      statusCode: 409,
      body: {
        code: 'DISCOVERY_READINESS_BLOCKED',
        message: error.message,
        details: {
          readinessInputDigest: error.readinessInputDigest,
          blockers: error.blockers
        }
      }
    };
  }

  if (error instanceof StaleDiscoveryReadinessError) {
    return {
      statusCode: 409,
      body: {
        code: 'STALE_DISCOVERY_READINESS',
        message: error.message,
        details: {
          expectedDigest: error.expectedDigest,
          actualDigest: error.actualDigest
        }
      }
    };
  }

  if (
    error instanceof MalformedClarificationProposalError ||
    error instanceof InvalidProposalReferenceError ||
    error instanceof UnsupportedProposalChoiceError ||
    error instanceof DuplicateClarificationProposalError ||
    error instanceof ConflictingClarificationProposalError ||
    error instanceof UncoveredBlockingFindingsError
  ) {
    return {
      statusCode: 422,
      body: { code: 'INVALID_CLARIFICATION_PROPOSAL', message: error.message }
    };
  }

  if (error instanceof CompilationError) {
    return {
      statusCode: 422,
      body: { code: 'COMPILATION_ERROR', message: error.message }
    };
  }

  if (error instanceof UnknownDesignArtifactRevisionError) {
    return {
      statusCode: 404,
      body: { code: 'DESIGN_REVISION_NOT_FOUND', message: error.message }
    };
  }

  if (error instanceof UnknownDesignAssetError) {
    return {
      statusCode: 404,
      body: { code: 'DESIGN_ASSET_NOT_FOUND', message: error.message }
    };
  }

  if (error instanceof DesignPackageValidationError) {
    return {
      statusCode: 400,
      body: { code: 'DESIGN_PACKAGE_VALIDATION_ERROR', message: error.message }
    };
  }

  if (error instanceof UnsupportedDesignAssetFormatError) {
    return {
      statusCode: 415,
      body: { code: 'UNSUPPORTED_DESIGN_FORMAT', message: error.message }
    };
  }

  if (error instanceof DesignMimeMismatchError) {
    return {
      statusCode: 422,
      body: { code: 'DESIGN_MIME_MISMATCH', message: error.message }
    };
  }

  if (error instanceof UnsafeDesignPathError) {
    return {
      statusCode: 400,
      body: { code: 'UNSAFE_DESIGN_PATH', message: error.message }
    };
  }

  if (error instanceof UnsafeDesignContentError) {
    return {
      statusCode: 422,
      body: { code: 'UNSAFE_DESIGN_CONTENT', message: error.message }
    };
  }

  if (error instanceof DesignPackageLimitExceededError) {
    return {
      statusCode: 413,
      body: { code: 'DESIGN_PACKAGE_LIMIT_EXCEEDED', message: error.message }
    };
  }

  if (error instanceof ArchivedDesignArtifactMutationError) {
    return {
      statusCode: 409,
      body: { code: 'ARCHIVED_DESIGN_ARTIFACT_MUTATION', message: error.message }
    };
  }

  if (error instanceof CompanionDesignSourceMutationError) {
    return {
      statusCode: 409,
      body: { code: 'COMPANION_DESIGN_SOURCE_MUTATION_FORBIDDEN', message: error.message }
    };
  }

  if (error instanceof CrossScopeOwnershipError) {
    return {
      statusCode: 403,
      body: {
        code: 'CROSS_SCOPE_OWNERSHIP_VIOLATION',
        message: error.message
      }
    };
  }

  if (error instanceof ArchivedScopeMutationError) {
    return {
      statusCode: 409,
      body: {
        code: 'ARCHIVED_SCOPE_MUTATION',
        message: error.message,
        details: {
          scopeKind: error.scopeKind,
          entityId: error.entityId,
          operation: error.operation
        }
      }
    };
  }

  if (error instanceof ArchivedSourceMutationError) {
    return {
      statusCode: 409,
      body: {
        code: 'ARCHIVED_SOURCE_MUTATION',
        message: error.message,
        details: {
          sourceId: error.sourceId,
          operation: error.operation
        }
      }
    };
  }

  if (error instanceof ArchivedSourceAuthorityError) {
    return {
      statusCode: 409,
      body: {
        code: 'ARCHIVED_SOURCE_AUTHORITY',
        message: error.message,
        details: {
          sourceId: error.sourceId,
          ...(error.revisionId !== undefined ? { revisionId: error.revisionId } : {})
        }
      }
    };
  }

  if (error instanceof SupersededSourceRevisionError) {
    return {
      statusCode: 409,
      body: {
        code: 'SUPERSEDED_SOURCE_REVISION',
        message: error.message,
        details: {
          sourceId: error.sourceId,
          revisionId: error.revisionId,
          ...(error.activeRevisionId !== undefined
            ? { activeRevisionId: error.activeRevisionId }
            : {})
        }
      }
    };
  }

  if (error instanceof InvalidSourceSupersessionError) {
    return {
      statusCode: 400,
      body: {
        code: 'INVALID_SOURCE_SUPERSESSION',
        message: error.message
      }
    };
  }

  if (error instanceof InvalidSourceLocatorError) {
    return {
      statusCode: 400,
      body: {
        code: 'UNRESOLVED_LOCATOR',
        message: error.message,
        details: {
          locator: error.locator,
          ...(error.revisionId !== undefined ? { revisionId: error.revisionId } : {})
        }
      }
    };
  }

  if (
    error instanceof InvalidProductLifecycleTransitionError ||
    error instanceof InvalidInitiativeLifecycleTransitionError
  ) {
    return {
      statusCode: 409,
      body: {
        code: 'INVALID_LIFECYCLE_TRANSITION',
        message: error.message
      }
    };
  }

  if (error instanceof ImplementationRepositoryRequiredError) {
    return {
      statusCode: 409,
      body: {
        code: 'IMPLEMENTATION_REPOSITORY_REQUIRED',
        message: error.message,
        details: { initiativeId: error.initiativeId }
      }
    };
  }

  if (error instanceof LegacyScopeAssignmentError) {
    return {
      statusCode: 400,
      body: {
        code: 'LEGACY_SCOPE_ASSIGNMENT_FORBIDDEN',
        message: error.message
      }
    };
  }

  if (error instanceof InvalidScopeError) {
    return {
      statusCode: 400,
      body: {
        code: 'VALIDATION_ERROR',
        message: error.message
      }
    };
  }

  if (error instanceof BusinessGoalNotFoundError) {
    return {
      statusCode: 404,
      body: { code: 'BUSINESS_GOAL_NOT_FOUND', message: error.message }
    };
  }
  if (error instanceof FeaturePriorityNotFoundError) {
    return {
      statusCode: 404,
      body: { code: 'FEATURE_PRIORITY_NOT_FOUND', message: error.message }
    };
  }
  if (error instanceof PriorityProposalRunNotFoundError) {
    return {
      statusCode: 404,
      body: { code: 'PRIORITY_PROPOSAL_RUN_NOT_FOUND', message: error.message }
    };
  }
  if (error instanceof DependencyEdgeNotFoundError) {
    return {
      statusCode: 404,
      body: { code: 'DEPENDENCY_EDGE_NOT_FOUND', message: error.message }
    };
  }
  if (error instanceof PriorityConflictNotFoundError) {
    return {
      statusCode: 404,
      body: { code: 'PRIORITY_CONFLICT_NOT_FOUND', message: error.message }
    };
  }
  if (error instanceof FeatureDependencyCycleError) {
    return {
      statusCode: 409,
      body: {
        code: 'DEPENDENCY_CYCLE_DETECTED',
        message: error.message,
        details: { cycles: error.cycles }
      }
    };
  }
  if (
    error instanceof UnknownDependencyNodeError ||
    error instanceof SelfDependencyEdgeError ||
    error instanceof DuplicateDependencyEdgeError ||
    error instanceof InvalidDependencyEdgeError
  ) {
    return {
      statusCode: 400,
      body: { code: 'INVALID_DEPENDENCY_GRAPH', message: error.message }
    };
  }
  if (error instanceof IncompatiblePriorityOverrideError) {
    return {
      statusCode: 409,
      body: {
        code: 'INCOMPATIBLE_PRIORITY_OVERRIDE',
        message: error.message,
        details: { constraintViolations: error.constraintViolations }
      }
    };
  }
  if (error instanceof UnsupportedFinancialOrScheduleClaimError) {
    return {
      statusCode: 422,
      body: {
        code: 'UNSUPPORTED_FINANCIAL_ASSUMPTION',
        message: error.message,
        details: { violations: error.violations }
      }
    };
  }
  if (
    error instanceof InvalidBusinessGoalError ||
    error instanceof InvalidFeaturePriorityError ||
    error instanceof InvalidPrioritizationRequestError
  ) {
    return {
      statusCode: 400,
      body: { code: 'VALIDATION_ERROR', message: error.message }
    };
  }
  if (error instanceof MalformedPrioritizationOutputError) {
    return {
      statusCode: 502,
      body: { code: 'MALFORMED_PRIORITIZATION_OUTPUT', message: error.message }
    };
  }
  if (error instanceof RoadmapNotFoundError) {
    return {
      statusCode: 404,
      body: { code: 'ROADMAP_NOT_FOUND', message: error.message }
    };
  }
  if (error instanceof RoadmapRevisionNotFoundError) {
    return {
      statusCode: 404,
      body: { code: 'ROADMAP_REVISION_NOT_FOUND', message: error.message }
    };
  }
  if (error instanceof RoadmapGenerationRunNotFoundError) {
    return {
      statusCode: 404,
      body: { code: 'ROADMAP_GENERATION_RUN_NOT_FOUND', message: error.message }
    };
  }
  if (error instanceof EmptyAcceptedFeatureInventoryError) {
    return {
      statusCode: 422,
      body: { code: 'EMPTY_ACCEPTED_FEATURE_INVENTORY', message: error.message }
    };
  }
  if (error instanceof RoadmapApprovalBlockedError) {
    return {
      statusCode: 409,
      body: {
        code: 'ROADMAP_APPROVAL_BLOCKED',
        message: error.message,
        details: {
          blockingConflictIds: error.blockingConflictIds,
          nonExecutableEpicIds: error.nonExecutableEpicIds
        }
      }
    };
  }
  if (error instanceof StaleRoadmapRevisionError) {
    return {
      statusCode: 409,
      body: {
        code: 'STALE_ROADMAP_REVISION',
        message: error.message,
        details: { reasons: error.reasons }
      }
    };
  }
  if (error instanceof RoadmapRevisionNotApprovedError) {
    return {
      statusCode: 409,
      body: {
        code: 'ROADMAP_REVISION_NOT_APPROVED',
        message: error.message,
        details: { revisionId: error.revisionId }
      }
    };
  }
  if (error instanceof RoadmapEpicNotFoundError) {
    return {
      statusCode: 404,
      body: {
        code: 'ROADMAP_EPIC_NOT_FOUND',
        message: error.message,
        details: { revisionId: error.revisionId, epicId: error.epicId }
      }
    };
  }
  if (error instanceof RoadmapEpicNotExecutableError) {
    return {
      statusCode: 409,
      body: {
        code: 'ROADMAP_EPIC_NOT_EXECUTABLE',
        message: error.message,
        details: { epicId: error.epicId, executability: error.executability }
      }
    };
  }
  if (error instanceof InitiativeSelectionConflictError) {
    return {
      statusCode: 409,
      body: { code: 'INITIATIVE_SELECTION_CONFLICT', message: error.message }
    };
  }
  if (error instanceof RoadmapConcurrencyError) {
    return {
      statusCode: 409,
      body: { code: 'CONCURRENCY_CONFLICT', message: error.message }
    };
  }
  if (error instanceof CrossRepositoryBatchViolationError) {
    return {
      statusCode: 409,
      body: { code: 'CROSS_REPO_BATCH_VIOLATION', message: error.message }
    };
  }
  if (
    error instanceof InvalidRoadmapError ||
    error instanceof InvalidRoadmapTargetRepositoryError ||
    error instanceof DroppedAcceptedFeaturesError ||
    error instanceof DuplicateRoadmapFeatureMappingError ||
    error instanceof UnknownRoadmapFeatureError ||
    error instanceof RoadmapDependencyCycleError ||
    error instanceof RoadmapSequenceInversionError ||
    error instanceof RoadmapRevisionImmutabilityError ||
    error instanceof InvalidRoadmapGenerationRequestError
  ) {
    return {
      statusCode: 400,
      body: { code: 'INVALID_ROADMAP', message: error.message }
    };
  }
  if (error instanceof ActiveEpicCompilationJobExistsError) {
    return {
      statusCode: 409,
      body: {
        code: 'ACTIVE_EPIC_COMPILATION_EXISTS',
        message: error.message,
        details: {
          productId: error.productId,
          initiativeId: error.initiativeId,
          existingCandidateId: error.existingCandidateId,
          existingJobId: error.existingJobId
        }
      }
    };
  }
  if (error instanceof InvalidEpicCompilationTargetError) {
    return {
      statusCode: 422,
      body: { code: 'INVALID_EPIC_COMPILATION_TARGET', message: error.message }
    };
  }
  if (error instanceof EpicCompilationCandidateNotFoundError) {
    return {
      statusCode: 404,
      body: {
        code: 'EPIC_COMPILATION_CANDIDATE_NOT_FOUND',
        message: error.message,
        details: { candidateId: error.candidateId, productId: error.productId }
      }
    };
  }
  if (error instanceof EpicCompilationInvalidStateError) {
    return {
      statusCode: 409,
      body: { code: 'EPIC_COMPILATION_INVALID_STATE', message: error.message }
    };
  }
  if (error instanceof EpicBehavioralSpecNotFoundError) {
    return {
      statusCode: 404,
      body: {
        code: 'EPIC_BEHAVIORAL_SPEC_NOT_FOUND',
        message: error.message,
        details: { identifier: error.identifier, productId: error.productId }
      }
    };
  }
  if (error instanceof EpicBehavioralSpecValidationError) {
    return {
      statusCode: 422,
      body: { code: 'EPIC_BEHAVIORAL_SPEC_VALIDATION_ERROR', message: error.message }
    };
  }
  if (error instanceof EpicBehavioralSpecApprovalBlockedError) {
    return {
      statusCode: 409,
      body: {
        code: 'EPIC_BEHAVIORAL_SPEC_APPROVAL_BLOCKED',
        message: error.message,
        details: { specRevisionId: error.specRevisionId, reasons: error.reasons }
      }
    };
  }
  if (error instanceof EpicBehavioralSpecAuthorityViolationError) {
    return {
      statusCode: 403,
      body: { code: 'EPIC_BEHAVIORAL_SPEC_AUTHORITY_VIOLATION', message: error.message }
    };
  }
  if (error instanceof EpicArchitectureFoundationNotFoundError) {
    return {
      statusCode: 404,
      body: {
        code: 'EPIC_ARCHITECTURE_FOUNDATION_NOT_FOUND',
        message: error.message,
        details: { identifier: error.identifier, productId: error.productId }
      }
    };
  }
  if (error instanceof EpicArchitectureFoundationValidationError) {
    return {
      statusCode: 422,
      body: { code: 'EPIC_ARCHITECTURE_FOUNDATION_VALIDATION_ERROR', message: error.message }
    };
  }
  if (error instanceof EpicArchitectureFoundationApprovalBlockedError) {
    return {
      statusCode: 409,
      body: {
        code: 'EPIC_ARCHITECTURE_FOUNDATION_APPROVAL_BLOCKED',
        message: error.message,
        details: {
          foundationRevisionId: error.foundationRevisionId,
          reasons: error.reasons
        }
      }
    };
  }
  if (error instanceof EpicArchitectureFoundationAuthorityViolationError) {
    return {
      statusCode: 403,
      body: { code: 'EPIC_ARCHITECTURE_FOUNDATION_AUTHORITY_VIOLATION', message: error.message }
    };
  }
  if (error instanceof EpicSharedSolutionDesignNotFoundError) {
    return {
      statusCode: 404,
      body: {
        code: 'EPIC_SHARED_SOLUTION_DESIGN_NOT_FOUND',
        message: error.message,
        details: { identifier: error.identifier, productId: error.productId }
      }
    };
  }
  if (error instanceof EpicSharedSolutionDesignValidationError) {
    return {
      statusCode: 422,
      body: { code: 'EPIC_SHARED_SOLUTION_DESIGN_VALIDATION_ERROR', message: error.message }
    };
  }
  if (error instanceof EpicSharedSolutionDesignApprovalBlockedError) {
    return {
      statusCode: 409,
      body: {
        code: 'EPIC_SHARED_SOLUTION_DESIGN_APPROVAL_BLOCKED',
        message: error.message,
        details: {
          designRevisionId: error.designRevisionId,
          reasons: error.reasons
        }
      }
    };
  }
  if (error instanceof EpicSharedSolutionDesignAuthorityViolationError) {
    return {
      statusCode: 403,
      body: { code: 'EPIC_SHARED_SOLUTION_DESIGN_AUTHORITY_VIOLATION', message: error.message }
    };
  }
  if (error instanceof EpicDesignBriefNotFoundError) {
    return {
      statusCode: 404,
      body: {
        code: 'EPIC_DESIGN_BRIEF_NOT_FOUND',
        message: error.message,
        details: { identifier: error.identifier, productId: error.productId }
      }
    };
  }
  if (error instanceof EpicDesignBriefValidationError) {
    return {
      statusCode: 422,
      body: { code: 'EPIC_DESIGN_BRIEF_VALIDATION_ERROR', message: error.message }
    };
  }
  if (error instanceof EpicVisualIntentContractNotFoundError) {
    return {
      statusCode: 404,
      body: {
        code: 'EPIC_VISUAL_INTENT_CONTRACT_NOT_FOUND',
        message: error.message,
        details: { identifier: error.identifier, productId: error.productId }
      }
    };
  }
  if (error instanceof EpicVisualIntentContractValidationError) {
    return {
      statusCode: 422,
      body: { code: 'EPIC_VISUAL_INTENT_CONTRACT_VALIDATION_ERROR', message: error.message }
    };
  }
  if (error instanceof EpicVisualIntentContractApprovalBlockedError) {
    return {
      statusCode: 409,
      body: {
        code: 'EPIC_VISUAL_INTENT_CONTRACT_APPROVAL_BLOCKED',
        message: error.message,
        details: {
          contractRevisionId: error.contractRevisionId,
          reasons: error.reasons
        }
      }
    };
  }
  if (error instanceof EpicVisualIntentContractAuthorityViolationError) {
    return {
      statusCode: 403,
      body: { code: 'EPIC_VISUAL_INTENT_CONTRACT_AUTHORITY_VIOLATION', message: error.message }
    };
  }
  if (error instanceof EpicConditionalArtifactPlanNotFoundError) {
    return {
      statusCode: 404,
      body: {
        code: 'EPIC_CONDITIONAL_ARTIFACT_PLAN_NOT_FOUND',
        message: error.message,
        details: { identifier: error.identifier, productId: error.productId }
      }
    };
  }
  if (error instanceof EpicConditionalArtifactPlanValidationError) {
    return {
      statusCode: 422,
      body: { code: 'EPIC_CONDITIONAL_ARTIFACT_PLAN_VALIDATION_ERROR', message: error.message }
    };
  }
  if (error instanceof EpicConditionalArtifactPlanApprovalBlockedError) {
    return {
      statusCode: 409,
      body: {
        code: 'EPIC_CONDITIONAL_ARTIFACT_PLAN_APPROVAL_BLOCKED',
        message: error.message,
        details: {
          planRevisionId: error.planRevisionId,
          reasons: error.reasons
        }
      }
    };
  }
  if (error instanceof EpicConditionalArtifactPlanAuthorityViolationError) {
    return {
      statusCode: 403,
      body: { code: 'EPIC_CONDITIONAL_ARTIFACT_PLAN_AUTHORITY_VIOLATION', message: error.message }
    };
  }
  if (error instanceof EpicStorySetNotFoundError) {
    return {
      statusCode: 404,
      body: {
        code: 'EPIC_STORY_SET_NOT_FOUND',
        message: error.message,
        details: { identifier: error.identifier, productId: error.productId }
      }
    };
  }
  if (error instanceof EpicStorySetValidationError) {
    return {
      statusCode: 422,
      body: { code: 'EPIC_STORY_SET_VALIDATION_ERROR', message: error.message }
    };
  }
  if (error instanceof EpicStorySetApprovalBlockedError) {
    return {
      statusCode: 409,
      body: {
        code: 'EPIC_STORY_SET_APPROVAL_BLOCKED',
        message: error.message,
        details: {
          storySetRevisionId: error.storySetRevisionId,
          reasons: error.reasons
        }
      }
    };
  }
  if (error instanceof EpicStorySetAuthorityViolationError) {
    return {
      statusCode: 403,
      body: { code: 'EPIC_STORY_SET_AUTHORITY_VIOLATION', message: error.message }
    };
  }
  if (error instanceof EpicStorySetPromotionError) {
    return {
      statusCode: 500,
      body: { code: 'EPIC_STORY_SET_PROMOTION_ERROR', message: error.message }
    };
  }
  if (error instanceof EpicIndependentReviewNotFoundError) {
    return {
      statusCode: 404,
      body: {
        code: 'EPIC_INDEPENDENT_REVIEW_NOT_FOUND',
        message: error.message,
        details: { identifier: error.identifier, productId: error.productId }
      }
    };
  }
  if (error instanceof EpicIndependentReviewValidationError) {
    return {
      statusCode: 422,
      body: { code: 'EPIC_INDEPENDENT_REVIEW_VALIDATION_ERROR', message: error.message }
    };
  }
  if (error instanceof EpicRemediationAuthorityViolationError) {
    return {
      statusCode: 403,
      body: { code: 'EPIC_REMEDIATION_AUTHORITY_VIOLATION', message: error.message }
    };
  }
  if (error instanceof EpicRemediationBoundExceededError) {
    return {
      statusCode: 409,
      body: {
        code: 'EPIC_REMEDIATION_BOUND_EXCEEDED',
        message: error.message,
        details: { maxAttempts: error.maxAttempts, attemptedCount: error.attemptedCount }
      }
    };
  }
  if (error instanceof EpicAcceptanceContractNotFoundError) {
    return {
      statusCode: 404,
      body: {
        code: 'EPIC_ACCEPTANCE_CONTRACT_NOT_FOUND',
        message: error.message,
        details: { identifier: error.identifier, productId: error.productId }
      }
    };
  }
  if (error instanceof EpicAcceptanceContractValidationError) {
    return {
      statusCode: 422,
      body: { code: 'EPIC_ACCEPTANCE_CONTRACT_VALIDATION_ERROR', message: error.message }
    };
  }
  if (error instanceof EpicCandidateApprovalBlockedError) {
    return {
      statusCode: 422,
      body: {
        code: 'EPIC_CANDIDATE_APPROVAL_BLOCKED',
        message: error.message,
        details: { candidateId: error.candidateId, reasons: error.reasons }
      }
    };
  }
  if (error instanceof EpicCandidateApprovalConflictError) {
    return {
      statusCode: 409,
      body: {
        code: 'EPIC_CANDIDATE_APPROVAL_CONFLICT',
        message: error.message,
        details: { candidateId: error.candidateId }
      }
    };
  }
  if (error instanceof EpicCandidateApprovalStaleError) {
    return {
      statusCode: 409,
      body: {
        code: 'EPIC_CANDIDATE_APPROVAL_STALE',
        message: error.message,
        details: { candidateId: error.candidateId, reasons: error.reasons }
      }
    };
  }
  if (error instanceof EpicCandidateApprovalNotFoundError) {
    return {
      statusCode: 404,
      body: {
        code: 'EPIC_CANDIDATE_APPROVAL_NOT_FOUND',
        message: error.message,
        details: { identifier: error.identifier, productId: error.productId }
      }
    };
  }
  if (error instanceof EpicPlanningSpecBlockedError) {
    return {
      statusCode: 422,
      body: {
        code: 'EPIC_PLANNING_SPEC_BLOCKED',
        message: error.message,
        details: { candidateId: error.candidateId, reasons: error.reasons }
      }
    };
  }
  if (error instanceof EpicHandoffPackageNotFoundError) {
    return {
      statusCode: 404,
      body: {
        code: 'EPIC_HANDOFF_PACKAGE_NOT_FOUND',
        message: error.message,
        details: { identifier: error.identifier, productId: error.productId }
      }
    };
  }
  if (error instanceof EpicHandoffPackageBlockedError) {
    return {
      statusCode: 422,
      body: {
        code: 'EPIC_HANDOFF_PACKAGE_BLOCKED',
        message: error.message,
        details: {
          candidateId: error.candidateId,
          blockerCodes: error.blockerCodes,
          reasons: error.reasons
        }
      }
    };
  }
  if (error instanceof UnsafeHandoffPackagePathError) {
    return {
      statusCode: 400,
      body: {
        code: 'UNSAFE_HANDOFF_PACKAGE_PATH',
        message: error.message,
        details: { path: error.path, reason: error.reason }
      }
    };
  }
  if (error instanceof HandoffPackageSensitiveDataError) {
    return {
      statusCode: 422,
      body: {
        code: 'HANDOFF_PACKAGE_SENSITIVE_DATA',
        message: error.message,
        details: { location: error.location, reason: error.reason }
      }
    };
  }
  if (error instanceof HandoffPackageMissingArtifactError) {
    return {
      statusCode: 422,
      body: {
        code: 'HANDOFF_PACKAGE_MISSING_ARTIFACT',
        message: error.message,
        details: { artifactRef: error.artifactRef, reason: error.reason }
      }
    };
  }
  if (error instanceof HandoffPackageArtifactIntegrityError) {
    return {
      statusCode: 422,
      body: {
        code: 'HANDOFF_PACKAGE_ARTIFACT_INTEGRITY_ERROR',
        message: error.message,
        details: { artifactRef: error.artifactRef, reason: error.reason }
      }
    };
  }
  if (error instanceof HandoffPackageMissingArchitectureContentError) {
    return {
      statusCode: 422,
      body: {
        code: 'HANDOFF_PACKAGE_MISSING_ARCHITECTURE_CONTENT',
        message: error.message,
        details: { candidateId: error.candidateId, reason: error.reason }
      }
    };
  }
  if (error instanceof SdlcIssueRenderBlockedError) {
    return {
      statusCode: 409,
      body: {
        code: 'SDLC_ISSUE_RENDER_BLOCKED',
        message: error.message,
        details: {
          storyId: error.storyId,
          blockerCodes: error.blockerCodes,
          reasons: error.reasons,
          blockers: error.blockers
        }
      }
    };
  }
  if (error instanceof EpicExportBlockedError) {
    return {
      statusCode: 409,
      body: {
        code: 'EPIC_EXPORT_BLOCKED',
        message: error.message,
        details: {
          candidateId: error.candidateId,
          blockers: error.blockers,
          ...(error.runId ? { runId: error.runId } : {})
        }
      }
    };
  }
  if (error instanceof EpicExportAuthorizationMismatchError) {
    return {
      statusCode: 409,
      body: {
        code: 'EPIC_EXPORT_AUTHORIZATION_MISMATCH',
        message: error.message,
        details: {
          field: error.field,
          expectedValue: error.expectedValue,
          actualValue: error.actualValue,
          ...(error.runId ? { runId: error.runId } : {})
        }
      }
    };
  }
  if (error instanceof EpicExportRunNotFoundError) {
    return {
      statusCode: 404,
      body: {
        code: 'EPIC_EXPORT_RUN_NOT_FOUND',
        message: error.message,
        details: {
          runId: error.runId,
          ...(error.candidateId ? { candidateId: error.candidateId } : {})
        }
      }
    };
  }
  if (error instanceof SdlcBatchManifestBlockedError) {
    return {
      statusCode: 422,
      body: {
        code: 'SDLC_BATCH_MANIFEST_BLOCKED',
        message: error.message,
        details: {
          candidateId: error.candidateId,
          blockers: error.blockers
        }
      }
    };
  }
  if (error instanceof SdlcBatchManifestNotFoundError) {
    return {
      statusCode: 404,
      body: {
        code: 'SDLC_BATCH_MANIFEST_NOT_FOUND',
        message: error.message,
        details: {
          manifestId: error.manifestId,
          ...(error.candidateId ? { candidateId: error.candidateId } : {})
        }
      }
    };
  }
  if (error instanceof InvalidSdlcBatchCommandInputError) {
    return {
      statusCode: 400,
      body: {
        code: 'INVALID_SDLC_BATCH_COMMAND_INPUT',
        message: error.message,
        details: {
          field: error.field
        }
      }
    };
  }
  if (error instanceof ExternalDesignAssetLocatorValidationError) {
    return {
      statusCode: 400,
      body: { code: 'EXTERNAL_DESIGN_ASSET_LOCATOR_INVALID', message: error.message }
    };
  }
  if (error instanceof ExternalDesignAssetVerificationError) {
    return {
      statusCode: 422,
      body: {
        code: 'EXTERNAL_DESIGN_ASSET_VERIFICATION_FAILED',
        message: error.message,
        details: { locatorRef: error.locatorRef, reason: error.reason }
      }
    };
  }
  if (error instanceof HandoffPackageDisclosureMismatchError) {
    return {
      statusCode: 409,
      body: {
        code: 'HANDOFF_PACKAGE_DISCLOSURE_MISMATCH',
        message: error.message,
        details: {
          expectedDigest: error.expectedDigest,
          actualDigest: error.actualDigest
        }
      }
    };
  }
  if (error instanceof VisualInspectionConsentRequiredError) {
    return {
      statusCode: 403,
      body: { code: 'VISUAL_INSPECTION_CONSENT_REQUIRED', message: error.message }
    };
  }
  if (error instanceof VisualInspectionUnsupportedProviderError) {
    return {
      statusCode: 422,
      body: { code: 'VISUAL_INSPECTION_UNSUPPORTED_PROVIDER', message: error.message }
    };
  }
  if (error instanceof VisualInspectionBoundsExceededError) {
    return {
      statusCode: 422,
      body: { code: 'VISUAL_INSPECTION_BOUNDS_EXCEEDED', message: error.message }
    };
  }
  if (error instanceof FabricatedVisualObservationError) {
    return {
      statusCode: 422,
      body: { code: 'FABRICATED_VISUAL_OBSERVATION', message: error.message }
    };
  }
  if (error instanceof InvalidGreenfieldSeedEvidenceError) {
    return {
      statusCode: 422,
      body: { code: 'INVALID_GREENFIELD_SEED_EVIDENCE', message: error.message }
    };
  }
  if (error instanceof ArchitecturePolicyNotFoundError) {
    return {
      statusCode: 404,
      body: {
        code: 'ARCHITECTURE_POLICY_NOT_FOUND',
        message: error.message,
        details: { policyId: error.policyId, productId: error.productId }
      }
    };
  }
  if (error instanceof ArchitecturePolicyRevisionNotFoundError) {
    return {
      statusCode: 404,
      body: {
        code: 'ARCHITECTURE_POLICY_REVISION_NOT_FOUND',
        message: error.message,
        details: { revisionId: error.revisionId, policyId: error.policyId }
      }
    };
  }
  if (error instanceof ArchitecturePolicyExceptionNotFoundError) {
    return {
      statusCode: 404,
      body: {
        code: 'ARCHITECTURE_POLICY_EXCEPTION_NOT_FOUND',
        message: error.message,
        details: { exceptionId: error.exceptionId, policyId: error.policyId }
      }
    };
  }
  if (error instanceof ArchitecturePolicyInvalidStateError) {
    return {
      statusCode: 409,
      body: { code: 'ARCHITECTURE_POLICY_INVALID_STATE', message: error.message }
    };
  }
  if (error instanceof ArchitecturePolicyImmutabilityError) {
    return {
      statusCode: 409,
      body: { code: 'ARCHITECTURE_POLICY_IMMUTABILITY_ERROR', message: error.message }
    };
  }
  if (error instanceof ArchitecturePolicyCompatibilityError) {
    return {
      statusCode: 422,
      body: { code: 'ARCHITECTURE_POLICY_COMPATIBILITY_ERROR', message: error.message }
    };
  }
  if (error instanceof ArchitecturePolicyConflictError) {
    return {
      statusCode: 409,
      body: { code: 'ARCHITECTURE_POLICY_CONFLICT', message: error.message }
    };
  }
  if (error instanceof StaleArchitecturePolicyExceptionError) {
    return {
      statusCode: 409,
      body: {
        code: 'STALE_ARCHITECTURE_POLICY_EXCEPTION',
        message: error.message,
        details: { exceptionId: error.exceptionId, reason: error.reason }
      }
    };
  }
  if (error instanceof MalformedRoadmapGenerationOutputError) {
    return {
      statusCode: 502,
      body: { code: 'MALFORMED_ROADMAP_GENERATION_OUTPUT', message: error.message }
    };
  }

  if (error instanceof DomainError) {
    return {
      statusCode: 400,
      body: {
        code: 'VALIDATION_ERROR',
        message: error.message
      }
    };
  }

  // Fallback for unknown / unexpected errors
  return {
    statusCode: 500,
    body: {
      code: 'INTERNAL_ERROR',
      message: 'Internal server error'
    }
  };
}
