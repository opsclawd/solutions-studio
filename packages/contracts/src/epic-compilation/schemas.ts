import { z } from 'zod';
import {
  BacklogExportMappingDtoSchema,
  BaselineExportStalenessReportDtoSchema,
  ExportStalenessClassificationDtoSchema,
  StalenessCauseDtoSchema
} from '../backlog/schemas.js';
import { InitiativeScopeDtoSchema } from '../product/schemas.js';
import {
  ARCHITECTURE_FOUNDATION_AUTHORITY_CLASSIFICATIONS,
  ARCHITECTURE_FOUNDATION_MODELING_PROFILES,
  ARCHITECTURE_FOUNDATION_PLANNING_MODES,
  ARCHITECTURE_FOUNDATION_STATUSES,
  ASSUMPTION_STATUSES,
  BASELINE_RESOLUTION_MODES,
  BEHAVIOR_CHANGE_KINDS,
  BEHAVIORAL_SPEC_AUTHORITY_CLASSIFICATIONS,
  BEHAVIORAL_SPEC_PLANNING_MODES,
  BEHAVIORAL_SPEC_READINESS_BLOCKER_CODES,
  BEHAVIORAL_SPEC_SECTION_KEYS,
  BEHAVIORAL_SPEC_STATUSES,
  CLAUSE_AUTHORITY_STATUSES,
  DESIGN_ASSET_ROLES,
  ENGINEERING_DECISION_STATES,
  EPIC_ARCHITECTURE_ORIGINS,
  EPIC_COMPILATION_APPROVAL_STATUSES,
  EPIC_COMPILATION_BLOCKER_CODES,
  EPIC_COMPILATION_LIFECYCLE_STATUSES,
  EPIC_COMPILATION_READINESS_STATUSES,
  EPIC_COMPILATION_STAGE_KEYS,
  EPIC_COMPILATION_STAGE_STATUSES,
  EPIC_DESIGN_BRANCH_MODES,
  FOUNDATION_DOMAIN_MODELING_STYLES,
  FOUNDATION_LAYER_KINDS,
  GREENFIELD_TARGET_STATUSES,
  INITIATIVE_SELECTION_ORIGIN_KINDS,
  INTEGRATION_CONTRACT_COMPATIBILITY_STATUSES,
  INTEGRATION_CONTRACT_KINDS,
  isValidInstant,
  REGISTERED_TARGET_STATUSES,
  SHARED_SOLUTION_DESIGN_AUTHORITY_CLASSIFICATIONS,
  SHARED_SOLUTION_DESIGN_STATUSES,
  SNAPSHOT_FILE_CATEGORIES,
  SOLUTION_DESIGN_ASSUMPTION_STATUSES,
  SOLUTION_DESIGN_CONFLICT_RESOLUTION_STATUSES,
  SOLUTION_DESIGN_CONFLICT_TYPES,
  SOLUTION_DESIGN_DECISION_CLASSES,
  SOLUTION_DESIGN_DECISION_STATUSES,
  UI_BEHAVIORAL_GAP_KINDS,
  UI_DESIGN_DIVERGENCE_CATEGORIES,
  UI_DESIGN_DIVERGENCE_RESOLUTION_STATUSES,
  VISUAL_INTENT_STATUSES,
  EPIC_DESIGN_BRIEF_STATUSES,
  DESIGN_BRIEF_KNOWN_STATE_KINDS,
  EPIC_VISUAL_INTENT_CONTRACT_STATUSES,
  VISUAL_INTENT_AUTHORITY_CLASSIFICATIONS,
  VISUAL_INTENT_APPLICABILITY_VALUES,
  VISUAL_EVIDENCE_MODES,
  VISUAL_PROVIDER_MODES,
  VISUAL_ASSET_OMISSION_REASONS,
  VISUAL_STATE_COVERAGE_STATUSES,
  EPIC_STORY_SET_STATUSES,
  STORY_SET_AUTHORITY_CLASSIFICATIONS,
  STORY_SET_PROMOTION_STATUSES,
  STORY_SLICE_KINDS,
  STORY_SET_SLICING_STRATEGIES,
  STAGED_STORY_STATUSES,
  EPIC_REVIEW_STATUSES,
  EPIC_REVIEW_CONVERGENCE_STATUSES,
  EPIC_REVIEW_FINDING_ORIGINS,
  EPIC_REVIEW_VISUAL_EVIDENCE_MODES,
  EPIC_REVIEW_FINDING_CATEGORIES,
  EPIC_REVIEW_FINDING_SEVERITIES,
  EPIC_REVIEW_FINDING_MATERIALITIES,
  EPIC_REMEDIATION_ELIGIBILITIES,
  EPIC_REVIEW_FINDING_STATUSES,
  EPIC_REVIEW_ESCALATION_STATUSES,
  EPIC_REVIEW_ESCALATION_DISPOSITIONS,
  MAX_EPIC_REMEDIATION_ATTEMPTS_HARD_CAP,
  EPIC_ACCEPTANCE_CONTRACT_STATUSES,
  EPIC_ACCEPTANCE_OUTCOME_CATEGORIES,
  FINAL_INTEGRATION_GENERATION_MODES,
  EPIC_CANDIDATE_APPROVAL_RECORD_STATUSES,
  EPIC_CANDIDATE_APPROVAL_DISPOSITIONS
} from '@solutions-studio/domain';
import {
  BackgroundJobAttemptDtoSchema,
  BackgroundJobDtoSchema,
  ConfirmedDesignObservationDtoSchema,
  IdempotencyKeyDtoSchema,
  JobResultReferenceDtoSchema
} from '../jobs/schemas.js';
import { ConfirmedDesignObservationInputDtoSchema } from '../discovery/schemas.js';
import {
  EvidenceReferenceDtoSchema,
  StoryDtoSchema,
  StoryPrerequisiteLinkDtoSchema
} from '../requirements/schemas.js';
import { DesignVisualInspectionDisclosureDtoSchema } from '../product/designArtifactSchemas.js';
import { DesignEvidenceCitationDtoSchema } from '../product/repositorySnapshotSchemas.js';
import { ApprovalActorDtoSchema, ApprovalRevocationDtoSchema } from '../governance/schemas.js';

const InstantDtoSchema = z.string().refine(isValidInstant, {
  message: 'Invalid RFC 3339/ISO-8601 instant string with timezone and calendar validity'
});
const Sha1DtoSchema = z.string().regex(/^[0-9a-f]{40}$/);
const Sha256DtoSchema = z.string().regex(/^[0-9a-f]{64}$/);
const NonEmptyIdSchema = z.string().trim().min(1).max(200);
const SlugDtoSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9][a-z0-9._-]{0,119}$/);

export const EpicCompilationStageKeySchema = z.enum(EPIC_COMPILATION_STAGE_KEYS);
export const EpicCompilationLifecycleStatusSchema = z.enum(EPIC_COMPILATION_LIFECYCLE_STATUSES);
export const EpicCompilationStageStatusSchema = z.enum(EPIC_COMPILATION_STAGE_STATUSES);
export const EpicCompilationApprovalStatusSchema = z.enum(EPIC_COMPILATION_APPROVAL_STATUSES);
export const EpicCompilationReadinessStatusSchema = z.enum(EPIC_COMPILATION_READINESS_STATUSES);
export const EpicCompilationBlockerCodeSchema = z.enum(EPIC_COMPILATION_BLOCKER_CODES);
export const EpicDesignBranchModeSchema = z.enum(EPIC_DESIGN_BRANCH_MODES);

export const GreenfieldSeedEvidenceRefDtoSchema = z.object({
  seedEvidenceId: NonEmptyIdSchema,
  seedEvidenceDigest: Sha256DtoSchema,
  repositoryId: NonEmptyIdSchema,
  repositorySnapshotId: NonEmptyIdSchema,
  commitSha: Sha1DtoSchema,
  manifestDigest: Sha256DtoSchema,
  attestedBy: NonEmptyIdSchema,
  attestedAt: InstantDtoSchema,
  verificationSummary: z.string().trim().min(1).max(400)
});

export const VerifiedGreenfieldSeedEvidenceRefDtoSchema = GreenfieldSeedEvidenceRefDtoSchema;

export const EpicCompilationTargetDtoSchema = z
  .discriminatedUnion('mode', [
    z.object({
      mode: z.literal('registered-execution'),
      targetStatus: z.enum(REGISTERED_TARGET_STATUSES),
      architectureOrigin: z.enum(EPIC_ARCHITECTURE_ORIGINS).optional(),
      repositoryId: NonEmptyIdSchema,
      repositorySlug: z.string().trim().min(1).max(200),
      branch: z.string().trim().min(1).max(200).optional(),
      commitSha: Sha1DtoSchema.optional(),
      repositorySnapshotId: NonEmptyIdSchema.optional(),
      repositorySnapshotManifestDigest: Sha256DtoSchema.optional(),
      verifiedSeedEvidenceRef: VerifiedGreenfieldSeedEvidenceRefDtoSchema.optional(),
      blockingReason: z.string().max(500).optional()
    }),
    z.object({
      mode: z.literal('greenfield-planning-only'),
      targetStatus: z.enum(GREENFIELD_TARGET_STATUSES),
      prospectiveRepositorySlug: SlugDtoSchema,
      repositoryId: NonEmptyIdSchema.optional(),
      seedEvidenceRef: GreenfieldSeedEvidenceRefDtoSchema.optional()
    })
  ])
  .superRefine((val, ctx) => {
    if (val.mode !== 'registered-execution') {
      return;
    }
    if (val.architectureOrigin === 'greenfield-seeded' && !val.verifiedSeedEvidenceRef) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "registered-execution target with architectureOrigin 'greenfield-seeded' requires verifiedSeedEvidenceRef"
      });
    }
    if (
      val.architectureOrigin !== 'greenfield-seeded' &&
      val.verifiedSeedEvidenceRef !== undefined
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "registered-execution target without architectureOrigin 'greenfield-seeded' must not carry verifiedSeedEvidenceRef"
      });
    }
    if (
      val.targetStatus === 'pinned-verified' &&
      val.architectureOrigin === 'greenfield-seeded' &&
      val.verifiedSeedEvidenceRef
    ) {
      if (
        val.verifiedSeedEvidenceRef.repositoryId !== val.repositoryId ||
        val.verifiedSeedEvidenceRef.repositorySnapshotId !== val.repositorySnapshotId ||
        val.verifiedSeedEvidenceRef.commitSha !== val.commitSha ||
        val.verifiedSeedEvidenceRef.manifestDigest !== val.repositorySnapshotManifestDigest
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            'verifiedSeedEvidenceRef must match pinned-verified target repositoryId, repositorySnapshotId, commitSha, and repositorySnapshotManifestDigest'
        });
      }
    }
  });

export const EpicDesignBranchConfigDtoSchema = z.object({
  mode: EpicDesignBranchModeSchema,
  required: z.boolean(),
  applicabilityRationale: z.string().trim().min(1).max(500).optional(),
  productDesignSystemRevisionId: NonEmptyIdSchema.optional(),
  productDesignSystemDigest: Sha256DtoSchema.optional(),
  initiativeDesignPackageRevisionId: NonEmptyIdSchema.optional(),
  initiativeDesignPackageDigest: Sha256DtoSchema.optional(),
  visualIntentStatus: z.enum(VISUAL_INTENT_STATUSES).optional(),
  designBriefRef: z.string().trim().min(1).max(200).optional(),
  designBriefRevisionId: NonEmptyIdSchema.optional(),
  designBriefDigest: Sha256DtoSchema.optional(),
  confirmedDesignObservationsDigest: Sha256DtoSchema.optional(),
  waitingSince: InstantDtoSchema.optional()
});

export const PinnedSourceRevisionRefDtoSchema = z.object({
  sourceId: NonEmptyIdSchema,
  revisionId: NonEmptyIdSchema,
  contentHash: Sha256DtoSchema
});

export const PinnedDecisionRevisionRefDtoSchema = z.object({
  kind: z.enum(['founder-decision', 'engineering-decision', 'policy-constraint']),
  id: NonEmptyIdSchema,
  revision: z.number().int().positive().optional(),
  digest: Sha256DtoSchema
});

export const ArchitecturePolicyExceptionRefDtoSchema = z.object({
  exceptionId: NonEmptyIdSchema,
  exceptionDigest: Sha256DtoSchema
});

export const ArchitecturePolicyRefDtoSchema = z
  .object({
    policyId: NonEmptyIdSchema.optional(),
    policyRevisionId: NonEmptyIdSchema,
    revisionNumber: z.number().int().positive().optional(),
    policyDigest: Sha256DtoSchema,
    effectivePolicyDigest: Sha256DtoSchema.optional(),
    profileKind: z
      .enum([
        'clean-architecture-pragmatic-ddd-modular-monolith',
        'lightweight-layered',
        'preserve-existing',
        'custom'
      ])
      .optional(),
    approvedExceptionRefs: z.array(ArchitecturePolicyExceptionRefDtoSchema).optional()
  })
  .refine(
    (v) =>
      v.approvedExceptionRefs === undefined ||
      v.approvedExceptionRefs.length === 0 ||
      v.effectivePolicyDigest !== undefined,
    {
      message: 'effectivePolicyDigest is required when approvedExceptionRefs is non-empty',
      path: ['effectivePolicyDigest']
    }
  );

export const EpicCompilationInputManifestDtoSchema = z.object({
  productId: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema,
  originKind: z.enum(INITIATIVE_SELECTION_ORIGIN_KINDS),
  selectionId: NonEmptyIdSchema.optional(),
  roadmapId: NonEmptyIdSchema.optional(),
  roadmapRevisionId: NonEmptyIdSchema.optional(),
  roadmapEpicId: NonEmptyIdSchema.optional(),
  sessionId: NonEmptyIdSchema.optional(),
  target: EpicCompilationTargetDtoSchema,
  approvedBaselineId: NonEmptyIdSchema.optional(),
  approvedBaselineDigest: Sha256DtoSchema.optional(),
  contextManifestId: NonEmptyIdSchema.optional(),
  contextManifestHash: Sha256DtoSchema.optional(),
  pinnedSourceRevisions: z.array(PinnedSourceRevisionRefDtoSchema),
  pinnedDecisionRevisions: z.array(PinnedDecisionRevisionRefDtoSchema),
  designBranch: EpicDesignBranchConfigDtoSchema,
  architecturePolicyRef: ArchitecturePolicyRefDtoSchema.optional(),
  pauseForBootstrapEvidence: z.boolean().optional(),
  inputDigest: Sha256DtoSchema,
  stageInputDigests: z.record(EpicCompilationStageKeySchema, Sha256DtoSchema)
});

export const EpicCompilationStageRecordDtoSchema = z.object({
  stageKey: EpicCompilationStageKeySchema,
  stageOrder: z.number().int().nonnegative(),
  status: EpicCompilationStageStatusSchema,
  stageInputDigest: Sha256DtoSchema,
  outputDigest: Sha256DtoSchema.optional(),
  attemptId: NonEmptyIdSchema.optional(),
  resultRefs: z.array(JobResultReferenceDtoSchema),
  summary: z.string().max(500),
  updatedAt: InstantDtoSchema,
  invalidationReason: z.string().max(500).optional()
});

export const EpicCompilationReadinessBlockerDtoSchema = z.object({
  code: EpicCompilationBlockerCodeSchema,
  message: z.string().min(1).max(500),
  refId: NonEmptyIdSchema.optional()
});

export const EpicCompilationReadinessReportDtoSchema = z.object({
  status: EpicCompilationReadinessStatusSchema,
  isExecutionReady: z.boolean(),
  isPlanningOnly: z.boolean(),
  isPlanningDownloadable: z.boolean(),
  canApproveForExecution: z.boolean(),
  blockers: z.array(EpicCompilationReadinessBlockerDtoSchema),
  evaluatedAt: InstantDtoSchema
});

export const EpicCompilationCandidateDtoSchema = z.object({
  id: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema,
  candidateVersion: z.number().int().positive(),
  supersedesCandidateId: NonEmptyIdSchema.optional(),
  jobId: NonEmptyIdSchema,
  originKind: z.enum(INITIATIVE_SELECTION_ORIGIN_KINDS),
  selectionId: NonEmptyIdSchema.optional(),
  lifecycleStatus: EpicCompilationLifecycleStatusSchema,
  inputManifest: EpicCompilationInputManifestDtoSchema,
  stages: z.array(EpicCompilationStageRecordDtoSchema),
  readiness: EpicCompilationReadinessReportDtoSchema,
  approvalStatus: EpicCompilationApprovalStatusSchema,
  approvalRef: z.string().max(200).optional(),
  approvalStaleReason: z.string().max(500).optional(),
  candidateDigest: Sha256DtoSchema.optional(),
  activeAttemptId: NonEmptyIdSchema.optional(),
  createdBy: NonEmptyIdSchema,
  createdAt: InstantDtoSchema,
  updatedAt: InstantDtoSchema,
  version: z.number().int().positive()
});

export const VisualTransmissionConsentInputDtoSchema = z.object({
  consentedAssetHashes: z.array(Sha256DtoSchema).min(1),
  providerName: z.string().trim().min(1).max(120),
  disclosureSummary: z.string().trim().min(1).max(1000)
});

export const StartEpicCompilationRequestDtoSchema = z.object({
  idempotencyKey: IdempotencyKeyDtoSchema.optional(),
  selectionId: NonEmptyIdSchema.optional(),
  targetMode: z.enum(['registered-execution', 'greenfield-planning-only']).optional(),
  repositoryId: NonEmptyIdSchema.optional(),
  prospectiveRepositorySlug: SlugDtoSchema.optional(),
  pauseForBootstrapEvidence: z.boolean().optional(),
  approvedBaselineId: NonEmptyIdSchema.optional(),
  sessionId: NonEmptyIdSchema.optional(),
  designBranchMode: EpicDesignBranchModeSchema.optional(),
  requireDesignArtifacts: z.boolean().optional(),
  designApplicabilityRationale: z.string().trim().min(1).max(500).optional(),
  productDesignSystemRevisionId: NonEmptyIdSchema.optional(),
  initiativeDesignPackageRevisionId: NonEmptyIdSchema.optional(),
  designBriefRef: z.string().trim().min(1).max(200).optional(),
  designBriefRevisionId: NonEmptyIdSchema.optional(),
  confirmedDesignObservations: z.array(ConfirmedDesignObservationInputDtoSchema).optional(),
  architecturePolicyRef: ArchitecturePolicyRefDtoSchema.optional()
});

export const RefreshAndResumeEpicCompilationRequestDtoSchema = z.object({
  rationale: z.string().trim().min(1).max(500),
  repositoryId: NonEmptyIdSchema.optional(),
  seedVerificationSummary: z.string().trim().min(1).max(400).optional(),
  transitionGreenfieldToRegistered: z.boolean().optional(),
  pauseForBootstrapEvidence: z.boolean().optional(),
  approvedBaselineId: NonEmptyIdSchema.optional(),
  designBranchMode: EpicDesignBranchModeSchema.optional(),
  requireDesignArtifacts: z.boolean().optional(),
  designApplicabilityRationale: z.string().trim().min(1).max(500).optional(),
  productDesignSystemRevisionId: NonEmptyIdSchema.optional(),
  initiativeDesignPackageRevisionId: NonEmptyIdSchema.optional(),
  designBriefRef: z.string().trim().min(1).max(200).optional(),
  designBriefRevisionId: NonEmptyIdSchema.optional(),
  confirmedDesignObservations: z.array(ConfirmedDesignObservationInputDtoSchema).optional(),
  architecturePolicyRef: ArchitecturePolicyRefDtoSchema.optional(),
  decisionRef: z.string().trim().min(1).max(200).optional()
});

export const CancelEpicCompilationRequestDtoSchema = z.object({
  reason: z.string().trim().min(1).max(500).optional()
});

export const RetryEpicCompilationRequestDtoSchema = z.object({
  rationale: z.string().trim().min(1).max(500),
  decisionRef: z.string().trim().min(1).max(200).optional()
});

export const StartEpicCompilationResponseDtoSchema = z.object({
  candidate: EpicCompilationCandidateDtoSchema,
  job: BackgroundJobDtoSchema,
  reusedExisting: z.boolean()
});

export const ListEpicCompilationCandidatesResponseDtoSchema = z.object({
  candidates: z.array(EpicCompilationCandidateDtoSchema)
});

export const BehavioralSpecSectionKeySchema = z.enum(BEHAVIORAL_SPEC_SECTION_KEYS);
export const BehavioralSpecStatusSchema = z.enum(BEHAVIORAL_SPEC_STATUSES);
export const BehavioralSpecAuthorityClassificationSchema = z.enum(
  BEHAVIORAL_SPEC_AUTHORITY_CLASSIFICATIONS
);
export const BehavioralSpecPlanningModeSchema = z.enum(BEHAVIORAL_SPEC_PLANNING_MODES);
export const BehaviorChangeKindSchema = z.enum(BEHAVIOR_CHANGE_KINDS);
export const ClauseAuthorityStatusSchema = z.enum(CLAUSE_AUTHORITY_STATUSES);
export const UiBehavioralGapKindSchema = z.enum(UI_BEHAVIORAL_GAP_KINDS);
export const AssumptionStatusSchema = z.enum(ASSUMPTION_STATUSES);
export const BaselineResolutionModeSchema = z.enum(BASELINE_RESOLUTION_MODES);
export const BehavioralSpecReadinessBlockerCodeSchema = z.enum(
  BEHAVIORAL_SPEC_READINESS_BLOCKER_CODES
);

export const SpecObservedRepoRefDtoSchema = z.object({
  snapshotId: NonEmptyIdSchema,
  commitSha: Sha1DtoSchema,
  filePath: z.string().trim().min(1).max(500),
  contentHash: Sha256DtoSchema.optional(),
  locator: z.string().trim().min(1).max(300).optional()
});

export const SpecDesignEvidenceRefDtoSchema = z.object({
  designArtifactId: NonEmptyIdSchema,
  designRevisionId: NonEmptyIdSchema,
  revisionNumber: z.number().int().positive(),
  manifestDigest: Sha256DtoSchema,
  screenId: z.string().trim().min(1).max(128).optional(),
  regionRef: z.string().trim().min(1).max(128).optional(),
  assetPath: z.string().trim().min(1).max(500).optional(),
  visualIntentStatus: z.enum(VISUAL_INTENT_STATUSES)
});

export const NormativeSpecClauseDtoSchema = z.object({
  clauseId: NonEmptyIdSchema,
  sectionKey: BehavioralSpecSectionKeySchema,
  statement: z.string().trim().min(1).max(4000),
  behaviorChangeKind: BehaviorChangeKindSchema,
  authorityStatus: ClauseAuthorityStatusSchema,
  observedBehaviorSummary: z.string().trim().min(1).max(4000).optional(),
  requirementRevisionIds: z.array(NonEmptyIdSchema),
  policyConstraintRevisionIds: z.array(NonEmptyIdSchema),
  sourceRefs: z.array(EvidenceReferenceDtoSchema),
  observedRepoRefs: z.array(SpecObservedRepoRefDtoSchema),
  designRefs: z.array(SpecDesignEvidenceRefDtoSchema),
  actors: z.array(z.string().trim().min(1).max(200)).optional(),
  failureAndRecoveryPaths: z.array(z.string().trim().min(1).max(500)).optional(),
  isExplicitExclusion: z.boolean().optional()
});

export const BehavioralSpecSectionDtoSchema = z.object({
  sectionKey: BehavioralSpecSectionKeySchema,
  title: z.string().trim().min(1).max(200),
  applicability: z.enum(['applicable', 'not-applicable']),
  notApplicableRationale: z.string().trim().min(1).max(1000).optional(),
  summary: z.string().max(4000),
  clauses: z.array(NormativeSpecClauseDtoSchema)
});

export const SpecUiInteractionDtoSchema = z.object({
  interactionId: NonEmptyIdSchema,
  screenId: z.string().trim().min(1).max(128),
  regionRef: z.string().trim().min(1).max(128).optional(),
  trigger: z.string().trim().min(1).max(500),
  expectedBehavior: z.string().trim().min(1).max(1000),
  stateRequirements: z.array(z.string().trim().min(1).max(200)),
  authorityStatus: z.enum(['canonical-approved', 'proposed-design-observation']),
  confirmedObservationId: NonEmptyIdSchema.optional(),
  requirementRevisionIds: z.array(NonEmptyIdSchema)
});

export const SpecUiBehavioralGapDtoSchema = z.object({
  gapId: NonEmptyIdSchema,
  kind: UiBehavioralGapKindSchema,
  screenId: z.string().trim().min(1).max(128).optional(),
  description: z.string().trim().min(1).max(1000),
  linkedFindingId: NonEmptyIdSchema.optional()
});

export const BehavioralSpecUiContextDtoSchema = z.object({
  uiApplicability: z.enum(['applicable', 'not-applicable']),
  notApplicableRationale: z.string().trim().min(1).max(1000).optional(),
  designReferences: z.array(SpecDesignEvidenceRefDtoSchema),
  knownInteractions: z.array(SpecUiInteractionDtoSchema),
  unresolvedBehavioralGaps: z.array(SpecUiBehavioralGapDtoSchema),
  visualInspectionDisclosure: DesignVisualInspectionDisclosureDtoSchema.optional()
});

export const BehavioralSpecAssumptionDtoSchema = z.object({
  assumptionId: NonEmptyIdSchema,
  statement: z.string().trim().min(1).max(2000),
  status: AssumptionStatusSchema,
  founderDecisionId: NonEmptyIdSchema.optional(),
  acceptedBy: NonEmptyIdSchema.optional(),
  acceptedAt: InstantDtoSchema.optional(),
  rationale: z.string().trim().min(1).max(1000).optional()
});

export const BehavioralSpecBaselineResolutionDtoSchema = z.object({
  mode: BaselineResolutionModeSchema,
  pinnedBaselineId: NonEmptyIdSchema.optional(),
  pinnedBaselineDigest: Sha256DtoSchema.optional(),
  predecessorBaselineId: NonEmptyIdSchema.optional(),
  rationale: z.string().trim().min(1).max(1000)
});

export const BehavioralSpecTargetContextDtoSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('greenfield-planning-only'),
    prospectiveRepositorySlug: SlugDtoSchema,
    repositoryId: NonEmptyIdSchema.optional(),
    hasObservedImplementation: z.boolean(),
    repositorySnapshotId: NonEmptyIdSchema.optional(),
    commitSha: Sha1DtoSchema.optional(),
    repositorySnapshotManifestDigest: Sha256DtoSchema.optional(),
    seedAttestedBy: NonEmptyIdSchema.optional(),
    seedAttestedAt: InstantDtoSchema.optional(),
    statedLimitations: z.array(z.string().trim().min(1).max(1000)).min(1)
  }),
  z.object({
    mode: z.literal('brownfield-delta'),
    repositoryId: NonEmptyIdSchema,
    repositorySlug: z.string().trim().min(1).max(200),
    repositorySnapshotId: NonEmptyIdSchema,
    commitSha: Sha1DtoSchema,
    repositorySnapshotManifestDigest: Sha256DtoSchema,
    hasObservedImplementation: z.literal(true),
    observedCapabilityRefs: z.array(z.string().trim().min(1).max(200))
  })
]);

export const BehavioralSpecPinnedInputsDtoSchema = z.object({
  baselineId: NonEmptyIdSchema.optional(),
  baselineDigest: Sha256DtoSchema.optional(),
  pinnedRequirementRevisionIds: z.array(NonEmptyIdSchema),
  pinnedPolicyConstraintRevisionIds: z.array(NonEmptyIdSchema),
  pinnedSourceRevisions: z.array(PinnedSourceRevisionRefDtoSchema),
  pinnedDecisionRevisions: z.array(PinnedDecisionRevisionRefDtoSchema),
  contextManifestId: NonEmptyIdSchema.optional(),
  contextManifestDigest: Sha256DtoSchema.optional(),
  repositorySnapshotId: NonEmptyIdSchema.optional(),
  commitSha: Sha1DtoSchema.optional(),
  repositorySnapshotManifestDigest: Sha256DtoSchema.optional(),
  designRevisionIds: z.array(NonEmptyIdSchema),
  confirmedDesignObservations: z.array(ConfirmedDesignObservationDtoSchema)
});

export const BehavioralSpecApprovalRecordDtoSchema = z.object({
  approvedBy: NonEmptyIdSchema,
  approvedByName: z.string().trim().min(1).max(200),
  actorType: z.literal('human'),
  approvedAt: InstantDtoSchema,
  rationale: z.string().trim().min(1).max(1000),
  exactSpecRevisionId: NonEmptyIdSchema,
  exactSpecContentDigest: Sha256DtoSchema,
  exactBaselineId: NonEmptyIdSchema,
  exactBaselineDigest: Sha256DtoSchema
});

export const EpicBehavioralSpecRevisionDtoSchema = z.object({
  id: NonEmptyIdSchema,
  specId: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema,
  candidateId: NonEmptyIdSchema,
  revisionNumber: z.number().int().positive(),
  supersedesRevisionId: NonEmptyIdSchema.optional(),
  status: BehavioralSpecStatusSchema,
  authorityClassification: BehavioralSpecAuthorityClassificationSchema,
  planningMode: BehavioralSpecPlanningModeSchema,
  targetContext: BehavioralSpecTargetContextDtoSchema,
  sections: z.array(BehavioralSpecSectionDtoSchema),
  uiContext: BehavioralSpecUiContextDtoSchema,
  assumptions: z.array(BehavioralSpecAssumptionDtoSchema),
  linkedFindingIds: z.array(NonEmptyIdSchema),
  linkedProposalIds: z.array(NonEmptyIdSchema),
  baselineResolution: BehavioralSpecBaselineResolutionDtoSchema,
  pinnedInputs: BehavioralSpecPinnedInputsDtoSchema,
  specInputDigest: Sha256DtoSchema,
  specContentDigest: Sha256DtoSchema,
  approvalRecord: BehavioralSpecApprovalRecordDtoSchema.optional(),
  createdBy: NonEmptyIdSchema,
  createdAt: InstantDtoSchema,
  updatedAt: InstantDtoSchema
});

export const BehavioralSpecReadinessBlockerDtoSchema = z.object({
  code: BehavioralSpecReadinessBlockerCodeSchema,
  message: z.string().min(1).max(1000),
  refId: NonEmptyIdSchema.optional()
});

export const EpicBehavioralSpecReadinessReportDtoSchema = z.object({
  isReadyForApproval: z.boolean(),
  blockers: z.array(BehavioralSpecReadinessBlockerDtoSchema)
});

export const BehavioralSpecStalenessReasonDtoSchema = z.object({
  code: z.enum([
    'BASELINE_CHANGED',
    'REQUIREMENT_REVISIONS_CHANGED',
    'POLICY_CONSTRAINTS_CHANGED',
    'SOURCE_REVISIONS_CHANGED',
    'REPOSITORY_SNAPSHOT_CHANGED',
    'DESIGN_REVISIONS_CHANGED',
    'CONFIRMED_DESIGN_OBSERVATIONS_CHANGED',
    'DECISION_REVISIONS_CHANGED'
  ]),
  message: z.string().min(1).max(1000),
  refId: NonEmptyIdSchema.optional()
});

export const EpicBehavioralSpecStalenessReportDtoSchema = z.object({
  isStale: z.boolean(),
  reasons: z.array(BehavioralSpecStalenessReasonDtoSchema)
});

export const CompileEpicBehavioralSpecRequestDtoSchema = z.object({
  forceRecompile: z.boolean().optional(),
  confirmedDesignObservations: z.array(ConfirmedDesignObservationInputDtoSchema).optional()
});

export const CompileEpicBehavioralSpecResponseDtoSchema = z.object({
  specRevision: EpicBehavioralSpecRevisionDtoSchema,
  readiness: EpicBehavioralSpecReadinessReportDtoSchema,
  staleness: EpicBehavioralSpecStalenessReportDtoSchema,
  reusedExisting: z.boolean(),
  newFindingsCount: z.number().int().nonnegative(),
  newProposalsCount: z.number().int().nonnegative()
});

export const ApproveEpicBehavioralSpecRequestDtoSchema = z.object({
  rationale: z.string().trim().min(1).max(1000)
});

export const ApproveEpicBehavioralSpecResponseDtoSchema = z.object({
  specRevision: EpicBehavioralSpecRevisionDtoSchema,
  readiness: EpicBehavioralSpecReadinessReportDtoSchema,
  staleness: EpicBehavioralSpecStalenessReportDtoSchema,
  frozenBaselineId: NonEmptyIdSchema,
  frozenBaselineDigest: Sha256DtoSchema,
  candidate: EpicCompilationCandidateDtoSchema.optional()
});

export const GetEpicBehavioralSpecResponseDtoSchema = z.object({
  latestRevision: EpicBehavioralSpecRevisionDtoSchema.optional(),
  revisions: z.array(EpicBehavioralSpecRevisionDtoSchema),
  readiness: EpicBehavioralSpecReadinessReportDtoSchema.optional(),
  staleness: EpicBehavioralSpecStalenessReportDtoSchema.optional()
});

export const ArchitectureFoundationStatusSchema = z.enum(ARCHITECTURE_FOUNDATION_STATUSES);
export const ArchitectureFoundationAuthorityClassificationSchema = z.enum(
  ARCHITECTURE_FOUNDATION_AUTHORITY_CLASSIFICATIONS
);
export const ArchitectureFoundationPlanningModeSchema = z.enum(
  ARCHITECTURE_FOUNDATION_PLANNING_MODES
);
export const ArchitectureFoundationModelingProfileSchema = z.enum(
  ARCHITECTURE_FOUNDATION_MODELING_PROFILES
);
export const FoundationDomainModelingStyleSchema = z.enum(FOUNDATION_DOMAIN_MODELING_STYLES);
export const FoundationLayerKindSchema = z.enum(FOUNDATION_LAYER_KINDS);

export const EpicArchitectureFoundationApprovalRecordDtoSchema = z.object({
  approvedBy: NonEmptyIdSchema,
  actorType: z.literal('human'),
  approvedAt: InstantDtoSchema,
  rationale: z.string().trim().min(1).max(2000),
  pinnedFoundationContentDigest: Sha256DtoSchema
});

export const FoundationPinnedTargetContextDtoSchema = z.object({
  targetMode: z.enum(['registered-execution', 'greenfield-planning-only']),
  targetStatus: z.enum([...REGISTERED_TARGET_STATUSES, ...GREENFIELD_TARGET_STATUSES]),
  architectureOrigin: z.enum(['greenfield', ...EPIC_ARCHITECTURE_ORIGINS]),
  repoEvidenceState: z.enum(['declared-unseeded-empty', 'verified-snapshot']),
  prospectiveRepositorySlug: SlugDtoSchema.optional(),
  repositoryId: NonEmptyIdSchema.optional(),
  repositorySlug: z.string().trim().min(1).max(200).optional(),
  repositorySnapshotId: NonEmptyIdSchema.optional(),
  commitSha: Sha1DtoSchema.optional(),
  repositorySnapshotManifestDigest: Sha256DtoSchema.optional(),
  seedEvidenceId: NonEmptyIdSchema.optional(),
  seedEvidenceDigest: Sha256DtoSchema.optional()
});

export const FoundationPinnedInputsDtoSchema = z.object({
  policyId: NonEmptyIdSchema,
  policyRevisionId: NonEmptyIdSchema,
  policyRevisionNumber: z.number().int().positive(),
  policyDigest: Sha256DtoSchema,
  effectivePolicyDigest: Sha256DtoSchema,
  policyProfileKind: z.enum([
    'clean-architecture-pragmatic-ddd-modular-monolith',
    'lightweight-layered',
    'preserve-existing',
    'custom'
  ]),
  appliedExceptionRefs: z.array(ArchitecturePolicyExceptionRefDtoSchema),
  approvedBaselineId: NonEmptyIdSchema,
  approvedBaselineDigest: Sha256DtoSchema,
  behavioralSpecRevisionId: NonEmptyIdSchema.optional(),
  behavioralSpecContentDigest: Sha256DtoSchema.optional(),
  contextManifestId: NonEmptyIdSchema.optional(),
  contextManifestHash: Sha256DtoSchema.optional(),
  pinnedSourceRevisions: z.array(PinnedSourceRevisionRefDtoSchema),
  pinnedDecisionRevisions: z.array(PinnedDecisionRevisionRefDtoSchema),
  targetContext: FoundationPinnedTargetContextDtoSchema
});

export const FoundationTechnologyChoiceDtoSchema = z.object({
  choiceKey: NonEmptyIdSchema,
  category: z.enum(['language', 'framework', 'storage', 'tooling', 'testing', 'boundary-check']),
  selection: z.string().min(1).max(500),
  materiality: z.enum(['material', 'advisory']),
  alignedWithPolicy: z.boolean(),
  requiresFounderApproval: z.boolean(),
  rationale: z.string().min(1).max(2000),
  policyRuleKeys: z.array(NonEmptyIdSchema)
});

export const UbiquitousLanguageEntryDtoSchema = z.object({
  term: z.string().min(1).max(200),
  definition: z.string().min(1).max(2000),
  contextKey: NonEmptyIdSchema,
  requirementRevisionIds: z.array(NonEmptyIdSchema)
});

export const BoundedContextSpecDtoSchema = z.object({
  contextKey: NonEmptyIdSchema,
  name: z.string().min(1).max(200),
  responsibility: z.string().min(1).max(2000),
  ownership: z.string().min(1).max(500),
  requirementRevisionIds: z.array(NonEmptyIdSchema)
});

export const ContextInteractionContractDtoSchema = z.object({
  contractKey: NonEmptyIdSchema,
  fromContextKey: NonEmptyIdSchema,
  toContextKey: NonEmptyIdSchema,
  mechanism: z.string().min(1).max(300),
  contractSummary: z.string().min(1).max(2000),
  allowedByPolicyRuleKeys: z.array(NonEmptyIdSchema),
  forbiddenCouplings: z.array(z.string().min(1).max(500))
});

export const DomainEntitySpecDtoSchema = z.object({
  name: z.string().min(1).max(200),
  contextKey: NonEmptyIdSchema,
  responsibility: z.string().min(1).max(2000),
  keyAttributes: z.array(z.string().min(1).max(200)),
  requirementRevisionIds: z.array(NonEmptyIdSchema)
});

export const DomainValueObjectSpecDtoSchema = z.object({
  name: z.string().min(1).max(200),
  contextKey: NonEmptyIdSchema,
  purpose: z.string().min(1).max(1000),
  validationRule: z.string().min(1).max(1000)
});

export const DomainAggregateSpecDtoSchema = z.object({
  name: z.string().min(1).max(200),
  contextKey: NonEmptyIdSchema,
  rootEntity: z.string().min(1).max(200),
  memberNames: z.array(z.string().min(1).max(200)),
  transactionBoundary: z.string().min(1).max(1000)
});

export const DomainInvariantSpecDtoSchema = z.object({
  invariantId: NonEmptyIdSchema,
  contextKey: NonEmptyIdSchema,
  statement: z.string().min(1).max(2000),
  enforcementPoint: z.string().min(1).max(500),
  testableCondition: z.string().min(1).max(2000),
  requirementRevisionIds: z.array(NonEmptyIdSchema)
});

export const OwnershipAndTransactionBoundarySpecDtoSchema = z.object({
  boundaryKey: NonEmptyIdSchema,
  contextKey: NonEmptyIdSchema,
  owner: z.string().min(1).max(300),
  transactionScope: z.string().min(1).max(1000),
  consistencyRule: z.string().min(1).max(1000)
});

export const DomainModelSpecDtoSchema = z.object({
  modelingStyle: FoundationDomainModelingStyleSchema,
  entities: z.array(DomainEntitySpecDtoSchema),
  valueObjects: z.array(DomainValueObjectSpecDtoSchema),
  aggregates: z.array(DomainAggregateSpecDtoSchema),
  invariants: z.array(DomainInvariantSpecDtoSchema),
  ownershipAndTransactionBoundaries: z.array(OwnershipAndTransactionBoundarySpecDtoSchema)
});

export const LayerResponsibilitySpecDtoSchema = z.object({
  layer: FoundationLayerKindSchema,
  responsibilities: z.array(z.string().min(1).max(500)),
  allowedDependencies: z.array(FoundationLayerKindSchema),
  forbiddenDependencies: z.array(FoundationLayerKindSchema)
});

export const ApplicationPortSpecDtoSchema = z.object({
  portName: z.string().min(1).max(200),
  direction: z.enum(['inbound', 'outbound']),
  contextKey: NonEmptyIdSchema,
  purpose: z.string().min(1).max(1000)
});

export const CompositionRootSpecDtoSchema = z.object({
  rootName: z.string().min(1).max(200),
  responsibility: z.string().min(1).max(1000),
  wiredAdapters: z.array(z.string().min(1).max(300))
});

export const DependencyRestrictionSpecDtoSchema = z.object({
  restrictionKey: NonEmptyIdSchema,
  rule: z.string().min(1).max(1000),
  policyRuleKeys: z.array(NonEmptyIdSchema),
  deterministicCheckable: z.boolean()
});

export const LayerArchitectureSpecDtoSchema = z.object({
  layers: z.array(LayerResponsibilitySpecDtoSchema),
  applicationPorts: z.array(ApplicationPortSpecDtoSchema),
  compositionRoots: z.array(CompositionRootSpecDtoSchema),
  packageModuleDirection: z.object({
    allowedDirections: z.array(z.string().min(1).max(500)),
    forbiddenDirections: z.array(z.string().min(1).max(500))
  }),
  dependencyRestrictions: z.array(DependencyRestrictionSpecDtoSchema)
});

export const TestStrategySpecDtoSchema = z.object({
  unit: z.array(z.string().min(1).max(500)),
  contract: z.array(z.string().min(1).max(500)),
  integration: z.array(z.string().min(1).max(500)),
  boundaryCheck: z.array(z.string().min(1).max(500)),
  adversarialAndRegression: z.array(z.string().min(1).max(500))
});

export const AdrDraftSpecDtoSchema = z.object({
  adrKey: NonEmptyIdSchema,
  title: z.string().min(1).max(300),
  status: z.enum(['proposed', 'accepted', 'superseded']),
  context: z.string().min(1).max(4000),
  decision: z.string().min(1).max(4000),
  consequences: z.array(z.string().min(1).max(1000)),
  materiality: z.enum(['material', 'advisory']),
  policyRuleKeys: z.array(NonEmptyIdSchema),
  requirementRevisionIds: z.array(NonEmptyIdSchema),
  requiresFounderApproval: z.boolean()
});

export const ObservedRepoFileRefDtoSchema = z.object({
  snapshotId: NonEmptyIdSchema,
  commitSha: Sha1DtoSchema,
  filePath: z.string().min(1).max(500),
  contentHash: z.string().min(1).max(128).optional()
});

export const BrownfieldDeltaSpecDtoSchema = z.object({
  observedSnapshotRef: z.object({
    repositoryId: NonEmptyIdSchema,
    repositorySlug: z.string().min(1).max(200),
    snapshotId: NonEmptyIdSchema,
    commitSha: Sha1DtoSchema,
    manifestDigest: Sha256DtoSchema,
    completeness: z.enum(['complete', 'partial'])
  }),
  observedArchitectureSummary: z.string().min(1).max(4000),
  observedConventions: z.array(
    z.object({
      conventionKey: NonEmptyIdSchema,
      authorityClassification: z.literal('observed-repository-convention'),
      summary: z.string().min(1).max(2000),
      observedRepoRefs: z.array(ObservedRepoFileRefDtoSchema)
    })
  ),
  observedRepoRefs: z.array(ObservedRepoFileRefDtoSchema),
  deltaChanges: z.array(z.string().min(1).max(2000)),
  policyConflicts: z.array(
    z.object({
      conflictKey: NonEmptyIdSchema,
      policyRuleKey: NonEmptyIdSchema,
      description: z.string().min(1).max(2000),
      materiality: z.enum(['material', 'advisory']),
      resolutionStatus: z.enum(['open', 'resolved-by-exception', 'resolved-by-decision']),
      linkedDecisionOrExceptionId: NonEmptyIdSchema.optional()
    })
  ),
  unknownEvidenceFlags: z.array(
    z.object({
      flagKey: NonEmptyIdSchema,
      reason: z.string().min(1).max(1000),
      snapshotCompleteness: z.string().min(1).max(100),
      missingDetails: z.array(z.string().min(1).max(500))
    })
  )
});

export const BootstrapSpecificationDtoSchema = z.object({
  applicable: z.boolean(),
  notApplicableRationale: z.string().min(1).max(1000).optional(),
  onboardingGuideReference: z.string().min(1).max(500),
  planningOnlyDisclaimer: z.string().min(1).max(1000),
  recommendedTooling: z
    .object({
      primaryLanguage: z.string().min(1).max(100),
      packageManagerOrBuildTool: z.string().min(1).max(200),
      boundaryChecker: z.string().min(1).max(200),
      linter: z.string().min(1).max(200),
      typechecker: z.string().min(1).max(200),
      testRunner: z.string().min(1).max(200),
      recommendedCommands: z.object({
        build: z.string().min(1).max(300),
        lint: z.string().min(1).max(300),
        typecheck: z.string().min(1).max(300),
        test: z.string().min(1).max(300),
        boundaryCheck: z.string().min(1).max(300)
      }),
      selectionRationale: z.string().min(1).max(1000)
    })
    .optional(),
  checklistItems: z.array(
    z.object({
      stepId: NonEmptyIdSchema,
      order: z.number().int().positive(),
      title: z.string().min(1).max(300),
      instructions: z.string().min(1).max(2000),
      onboardingGuideSection: z.string().min(1).max(300),
      verificationExpectation: z.string().min(1).max(1000),
      executionOwner: z.literal('operator-manual-outside-studio'),
      executableInSdlcGraph: z.literal(false)
    })
  ),
  evidenceLimitations: z.string().min(1).max(2000)
});

export const FoundationWorkPlanDtoSchema = z.object({
  operatorPreAdmissionGate: z.object({
    checklistStepIds: z.array(NonEmptyIdSchema),
    executableInSdlcGraph: z.literal(false),
    note: z.string().min(1).max(1000)
  }),
  executableFoundationStories: z.array(
    z.object({
      storyKey: NonEmptyIdSchema,
      title: z.string().min(1).max(300),
      intent: z.string().min(1).max(2000),
      boundedContextKey: NonEmptyIdSchema,
      layerScope: z.array(FoundationLayerKindSchema),
      prerequisites: z.array(NonEmptyIdSchema),
      requiredPolicyRuleKeys: z.array(NonEmptyIdSchema),
      requiredInvariantIds: z.array(NonEmptyIdSchema),
      acceptanceCriteriaSeeds: z.array(z.string().min(1).max(1000)),
      postSeedOnly: z.literal(true)
    })
  )
});

export const EpicArchitectureFoundationRevisionDtoSchema = z
  .object({
    id: NonEmptyIdSchema,
    foundationId: NonEmptyIdSchema,
    productId: NonEmptyIdSchema,
    initiativeId: NonEmptyIdSchema,
    candidateId: NonEmptyIdSchema,
    revisionNumber: z.number().int().positive(),
    supersedesRevisionId: NonEmptyIdSchema.optional(),
    supersededByRevisionId: NonEmptyIdSchema.optional(),
    status: ArchitectureFoundationStatusSchema,
    authorityClassification: ArchitectureFoundationAuthorityClassificationSchema,
    planningMode: ArchitectureFoundationPlanningModeSchema,
    modelingProfile: ArchitectureFoundationModelingProfileSchema,
    pinnedInputs: FoundationPinnedInputsDtoSchema,
    rationaleSummary: z.string().min(1).max(4000),
    modelingSizingRationale: z.string().min(1).max(4000),
    technologyChoices: z.array(FoundationTechnologyChoiceDtoSchema),
    ubiquitousLanguage: z.array(UbiquitousLanguageEntryDtoSchema),
    boundedContexts: z.array(BoundedContextSpecDtoSchema),
    interactionContracts: z.array(ContextInteractionContractDtoSchema),
    domainModel: DomainModelSpecDtoSchema,
    layerArchitecture: LayerArchitectureSpecDtoSchema,
    testStrategy: TestStrategySpecDtoSchema,
    adrDrafts: z.array(AdrDraftSpecDtoSchema),
    brownfieldDelta: BrownfieldDeltaSpecDtoSchema.optional(),
    bootstrapSpecification: BootstrapSpecificationDtoSchema,
    foundationWorkPlan: FoundationWorkPlanDtoSchema,
    staleReasons: z.array(z.string().min(1).max(1000)).optional(),
    approvalRecord: EpicArchitectureFoundationApprovalRecordDtoSchema.optional(),
    foundationInputDigest: Sha256DtoSchema,
    domainModelDigest: Sha256DtoSchema,
    adrBundleDigest: Sha256DtoSchema,
    bootstrapSpecDigest: Sha256DtoSchema,
    foundationContentDigest: Sha256DtoSchema,
    createdBy: NonEmptyIdSchema,
    createdAt: InstantDtoSchema
  })
  .superRefine((val, ctx) => {
    if (val.status === 'APPROVED') {
      if (!val.approvalRecord || val.authorityClassification !== 'founder-approved-foundation') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "APPROVED foundation requires human approvalRecord and 'founder-approved-foundation' authorityClassification"
        });
      }
    } else if (
      val.status === 'DRAFT' ||
      val.status === 'PENDING_DECISIONS' ||
      val.status === 'READY_FOR_APPROVAL'
    ) {
      if (val.approvalRecord !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `status '${val.status}' must not carry approvalRecord`
        });
      }
    }
  });

export const ArchitectureFoundationStalenessReportDtoSchema = z.object({
  isStale: z.boolean(),
  reasons: z.array(
    z.object({
      code: z.enum([
        'POLICY_REVISION_CHANGED',
        'POLICY_EXCEPTIONS_CHANGED',
        'BASELINE_CHANGED',
        'BEHAVIORAL_SPEC_CHANGED',
        'REPOSITORY_SNAPSHOT_CHANGED',
        'SEED_EVIDENCE_CHANGED',
        'DECISION_REVISIONS_CHANGED'
      ]),
      message: z.string().min(1).max(1000),
      refId: NonEmptyIdSchema.optional()
    })
  )
});

export const ArchitectureFoundationReadinessReportDtoSchema = z.object({
  isReadyForApproval: z.boolean(),
  blockers: z.array(z.string().min(1).max(1000))
});

export const GreenfieldSeedGateOutcomeDtoSchema = z.object({
  command: z.string().trim().min(1).max(500),
  passed: z.boolean(),
  executedAt: InstantDtoSchema,
  summary: z.string().trim().min(1).max(1000)
});

export const BranchProtectionAttestationModeSchema = z.enum([
  'configured',
  'private-repo-free-tier-unavailable'
]);

export const GreenfieldSeedEvidenceDtoSchema = z.object({
  id: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema,
  candidateId: NonEmptyIdSchema,
  observedFacts: z.object({
    repositoryId: NonEmptyIdSchema,
    repositorySlug: z.string().min(1).max(200),
    repositorySnapshotId: NonEmptyIdSchema,
    commitSha: Sha1DtoSchema,
    manifestDigest: Sha256DtoSchema,
    observedFiles: z.array(z.string().min(1).max(500)),
    observedLockfilePresent: z.boolean(),
    observedTestFilePresent: z.boolean(),
    observedBoundaryConfigPresent: z.boolean()
  }),
  gateRunEvidence: z.object({
    build: GreenfieldSeedGateOutcomeDtoSchema,
    lint: GreenfieldSeedGateOutcomeDtoSchema,
    typecheck: GreenfieldSeedGateOutcomeDtoSchema,
    test: GreenfieldSeedGateOutcomeDtoSchema.extend({
      executedTestCount: z.number().int().nonnegative()
    }),
    boundaryCheck: GreenfieldSeedGateOutcomeDtoSchema,
    boundaryViolationSmokeTest: z.object({
      deliberateViolationCommand: z.string().trim().min(1).max(500),
      deliberateViolationFailedAsExpected: z.boolean(),
      restoredSeedPassed: z.boolean(),
      summary: z.string().trim().min(1).max(1000)
    })
  }),
  operatorAttestation: z.object({
    attestedBy: NonEmptyIdSchema,
    actorType: z.literal('human'),
    attestedAt: InstantDtoSchema,
    ciWorkflowConfigured: z.boolean(),
    ciRequiredCheckName: z.string().min(1).max(200),
    branchProtectionConfigured: z.boolean(),
    branchProtectionAttestationMode: BranchProtectionAttestationModeSchema.optional(),
    requiredSdlcLabelsPresent: z.boolean(),
    cleanWorkingTreeVerified: z.boolean(),
    repositoryRegisteredInSdlc: z.boolean(),
    notes: z.string().max(1000).optional()
  }),
  evidenceLimitations: z.string().min(1).max(2000),
  seedEvidenceDigest: Sha256DtoSchema,
  recordedAt: InstantDtoSchema
});

export const CompileEpicArchitectureFoundationRequestDtoSchema = z.object({
  forceRecompile: z.boolean().optional()
});

export const CompileEpicArchitectureFoundationResponseDtoSchema = z.object({
  foundationRevision: EpicArchitectureFoundationRevisionDtoSchema,
  readiness: ArchitectureFoundationReadinessReportDtoSchema,
  staleness: ArchitectureFoundationStalenessReportDtoSchema,
  reusedExisting: z.boolean(),
  newFindingsCount: z.number().int().nonnegative(),
  newProposalsCount: z.number().int().nonnegative()
});

export const ApproveEpicArchitectureFoundationRequestDtoSchema = z.object({
  rationale: z.string().trim().min(1).max(2000)
});

export const ApproveEpicArchitectureFoundationResponseDtoSchema = z.object({
  foundationRevision: EpicArchitectureFoundationRevisionDtoSchema,
  readiness: ArchitectureFoundationReadinessReportDtoSchema,
  staleness: ArchitectureFoundationStalenessReportDtoSchema,
  candidate: EpicCompilationCandidateDtoSchema.optional()
});

export const GetEpicArchitectureFoundationResponseDtoSchema = z.object({
  latestRevision: EpicArchitectureFoundationRevisionDtoSchema.optional(),
  revisions: z.array(EpicArchitectureFoundationRevisionDtoSchema),
  readiness: ArchitectureFoundationReadinessReportDtoSchema.optional(),
  staleness: ArchitectureFoundationStalenessReportDtoSchema.optional(),
  latestSeedEvidence: GreenfieldSeedEvidenceDtoSchema.optional()
});

export const ArchitectureFoundationExportBundleDtoSchema = z.object({
  isPlanningOnly: z.boolean(),
  watermark: z.string().min(1),
  files: z.array(
    z.object({
      path: z.string().min(1),
      content: z.string()
    })
  )
});

export const RecordGreenfieldSeedEvidenceRequestDtoSchema = z.object({
  repositoryId: NonEmptyIdSchema,
  gateRunEvidence: GreenfieldSeedEvidenceDtoSchema.shape.gateRunEvidence,
  ciWorkflowConfigured: z.boolean(),
  ciRequiredCheckName: z.string().trim().min(1).max(200),
  branchProtectionConfigured: z.boolean(),
  branchProtectionAttestationMode: BranchProtectionAttestationModeSchema.optional(),
  requiredSdlcLabelsPresent: z.boolean(),
  cleanWorkingTreeVerified: z.boolean(),
  repositoryRegisteredInSdlc: z.boolean(),
  notes: z.string().trim().max(1000).optional(),
  evidenceLimitations: z.string().trim().min(1).max(2000).optional()
});

export const RecordGreenfieldSeedEvidenceResponseDtoSchema = z.object({
  seedEvidence: GreenfieldSeedEvidenceDtoSchema,
  candidate: EpicCompilationCandidateDtoSchema
});

export const SharedSolutionDesignStatusSchema = z.enum(SHARED_SOLUTION_DESIGN_STATUSES);
export const SharedSolutionDesignAuthorityClassificationSchema = z.enum(
  SHARED_SOLUTION_DESIGN_AUTHORITY_CLASSIFICATIONS
);
export const IntegrationContractKindSchema = z.enum(INTEGRATION_CONTRACT_KINDS);
export const IntegrationContractCompatibilityStatusSchema = z.enum(
  INTEGRATION_CONTRACT_COMPATIBILITY_STATUSES
);
export const UiDesignDivergenceCategorySchema = z.enum(UI_DESIGN_DIVERGENCE_CATEGORIES);
export const UiDesignDivergenceResolutionStatusSchema = z.enum(
  UI_DESIGN_DIVERGENCE_RESOLUTION_STATUSES
);
export const SolutionDesignDecisionClassSchema = z.enum(SOLUTION_DESIGN_DECISION_CLASSES);
export const SolutionDesignDecisionStatusSchema = z.enum(SOLUTION_DESIGN_DECISION_STATUSES);
export const SolutionDesignAssumptionStatusSchema = z.enum(SOLUTION_DESIGN_ASSUMPTION_STATUSES);
export const SolutionDesignConflictTypeSchema = z.enum(SOLUTION_DESIGN_CONFLICT_TYPES);
export const SolutionDesignConflictResolutionStatusSchema = z.enum(
  SOLUTION_DESIGN_CONFLICT_RESOLUTION_STATUSES
);

export const ProvenanceResolutionRefDtoSchema = z.object({
  kind: z.enum(['engineering-decision', 'policy-exception', 'founder-decision']),
  id: NonEmptyIdSchema,
  digest: Sha256DtoSchema.optional()
});

export const ObservedRepoCitationDtoSchema = z.object({
  path: z.string().min(1).max(500),
  contentHash: Sha256DtoSchema,
  locator: z.string().min(1).max(300),
  fileCategory: z.enum(SNAPSHOT_FILE_CATEGORIES),
  authorityClassification: z.literal('observed-repository-convention')
});

export const DesignAlternativeOptionDtoSchema = z.object({
  option: z.string().min(1).max(500),
  pros: z.array(z.string().min(1).max(500)),
  cons: z.array(z.string().min(1).max(500))
});

export const SharedSolutionDesignPinnedInputsDtoSchema = z.object({
  approvedBaselineId: NonEmptyIdSchema,
  approvedBaselineDigest: Sha256DtoSchema,
  behavioralSpecRevisionId: NonEmptyIdSchema.optional(),
  behavioralSpecContentDigest: Sha256DtoSchema.optional(),
  policyId: NonEmptyIdSchema,
  policyRevisionId: NonEmptyIdSchema,
  policyRevisionNumber: z.number().int().positive(),
  policyDigest: Sha256DtoSchema,
  effectivePolicyDigest: Sha256DtoSchema,
  policyProfileKind: z.enum([
    'clean-architecture-pragmatic-ddd-modular-monolith',
    'lightweight-layered',
    'preserve-existing',
    'custom'
  ]),
  appliedExceptionRefs: z.array(
    z.object({
      exceptionId: NonEmptyIdSchema,
      exceptionDigest: Sha256DtoSchema
    })
  ),
  architectureFoundationRevisionId: NonEmptyIdSchema,
  architectureFoundationContentDigest: Sha256DtoSchema,
  architectureFoundationPlanningMode: z.enum(ARCHITECTURE_FOUNDATION_PLANNING_MODES),
  architectureFoundationModelingProfile: z.enum(ARCHITECTURE_FOUNDATION_MODELING_PROFILES),
  pinnedEngineeringDecisions: z.array(
    z.object({
      decisionId: NonEmptyIdSchema,
      state: z.enum(ENGINEERING_DECISION_STATES),
      digest: Sha256DtoSchema,
      acceptedBy: NonEmptyIdSchema.optional(),
      acceptedAt: InstantDtoSchema.optional()
    })
  ),
  pinnedPolicyConstraints: z.array(
    z.object({
      revisionId: NonEmptyIdSchema,
      digest: Sha256DtoSchema
    })
  ),
  pinnedSourceRevisions: z.array(
    z.object({
      sourceId: NonEmptyIdSchema,
      revisionId: NonEmptyIdSchema,
      contentHash: Sha256DtoSchema
    })
  ),
  targetContext: z.discriminatedUnion('kind', [
    z.object({
      kind: z.literal('repository-snapshot'),
      repositoryId: NonEmptyIdSchema,
      snapshotId: NonEmptyIdSchema,
      commitSha: Sha1DtoSchema,
      manifestDigest: Sha256DtoSchema
    }),
    z.object({
      kind: z.literal('declared-unseeded-empty'),
      prospectiveRepositorySlug: SlugDtoSchema
    })
  ]),
  pinnedDesignArtifacts: z.object({
    productDesignSystemRevisionId: NonEmptyIdSchema.optional(),
    productDesignSystemDigest: Sha256DtoSchema.optional(),
    initiativeDesignPackageRevisionId: NonEmptyIdSchema.optional(),
    initiativeDesignPackageDigest: Sha256DtoSchema.optional()
  }),
  contextManifestId: NonEmptyIdSchema.optional(),
  contextManifestHash: Sha256DtoSchema.optional()
});

export const SharedBoundaryConstraintDtoSchema = z.object({
  boundaryKey: NonEmptyIdSchema,
  name: z.string().min(1).max(300),
  responsibility: z.string().min(1).max(2000),
  boundedContextName: z.string().min(1).max(200).optional(),
  dependencyDirectionRules: z.array(z.string().min(1).max(500)),
  allowedCrossContextContracts: z.array(z.string().min(1).max(500)),
  portsAndCompositionRoots: z.array(z.string().min(1).max(500)),
  applicableInvariants: z.array(z.string().min(1).max(500)),
  policyRuleKeys: z.array(z.string().min(1).max(200)),
  observedRepoRefs: z.array(ObservedRepoCitationDtoSchema),
  rationale: z.string().min(1).max(2000)
});

export const SharedIntegrationContractDtoSchema = z
  .object({
    contractKey: NonEmptyIdSchema,
    kind: IntegrationContractKindSchema,
    producerBoundary: z.string().min(1).max(300),
    consumerBoundaries: z.array(z.string().min(1).max(300)),
    contractSummary: z.string().min(1).max(2000),
    versioningAndCompatibilityRule: z.string().min(1).max(1000),
    compatibilityStatus: IntegrationContractCompatibilityStatusSchema,
    migrationPlanSummary: z.string().min(1).max(2000).optional(),
    acceptedExceptionOrDecisionRef: ProvenanceResolutionRefDtoSchema.optional(),
    alternativesConsidered: z.array(DesignAlternativeOptionDtoSchema),
    rationale: z.string().min(1).max(2000),
    observedRepoRefs: z.array(ObservedRepoCitationDtoSchema),
    requirementRevisionIds: z.array(NonEmptyIdSchema)
  })
  .superRefine((val, ctx) => {
    if (val.compatibilityStatus === 'breaking-change-requires-migration') {
      if (!val.migrationPlanSummary?.trim() || !val.acceptedExceptionOrDecisionRef) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            'breaking-change-requires-migration requires both migrationPlanSummary and acceptedExceptionOrDecisionRef'
        });
      }
    }
  });

export const MigrationCompatibilityConstraintDtoSchema = z.object({
  constraintKey: NonEmptyIdSchema,
  category: z.string().min(1).max(200),
  statement: z.string().min(1).max(2000),
  rationale: z.string().min(1).max(2000),
  alternativesConsidered: z.array(DesignAlternativeOptionDtoSchema),
  reversible: z.boolean(),
  policyRuleKeys: z.array(z.string().min(1).max(200)),
  observedRepoRefs: z.array(ObservedRepoCitationDtoSchema)
});

export const SecurityAuthorityConstraintDtoSchema = z.object({
  constraintKey: NonEmptyIdSchema,
  statement: z.string().min(1).max(2000),
  enforcementLayer: z.string().min(1).max(200),
  policyConstraintRevisionIds: z.array(NonEmptyIdSchema),
  policyRuleKeys: z.array(z.string().min(1).max(200)),
  rationale: z.string().min(1).max(2000)
});

export const UiDesignDivergenceDtoSchema = z
  .object({
    divergenceKey: NonEmptyIdSchema,
    category: UiDesignDivergenceCategorySchema,
    materiality: z.enum(['material', 'advisory']),
    summary: z.string().min(1).max(2000),
    observedRepoRefs: z.array(ObservedRepoCitationDtoSchema),
    externalDesignRevisionId: NonEmptyIdSchema.optional(),
    resolutionStatus: UiDesignDivergenceResolutionStatusSchema,
    resolvedByRef: ProvenanceResolutionRefDtoSchema.optional(),
    linkedFindingOrDecisionId: NonEmptyIdSchema.optional()
  })
  .superRefine((val, ctx) => {
    if (val.resolutionStatus === 'resolved-by-decision' && !val.resolvedByRef) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'resolved-by-decision UI divergence requires resolvedByRef'
      });
    }
  });

export const UiDesignConstraintsSpecDtoSchema = z
  .object({
    applicable: z.boolean(),
    notApplicableRationale: z.string().min(1).max(1000).optional(),
    implementationOwner: z.literal('target-repository'),
    observedTokensAndThemes: z.array(DesignEvidenceCitationDtoSchema),
    observedComponentLibraries: z.array(
      z.object({
        name: z.string().min(1).max(200),
        version: z.string().min(1).max(100).optional(),
        sourceCitation: DesignEvidenceCitationDtoSchema
      })
    ),
    observedRoutes: z.array(DesignEvidenceCitationDtoSchema),
    observedAccessibilityAndTestSignals: z.array(DesignEvidenceCitationDtoSchema),
    surfacedDesignContradictions: z.array(z.string().min(1).max(1000)),
    externalReferenceArtifacts: z.array(
      z.object({
        designArtifactRevisionId: NonEmptyIdSchema,
        role: z.enum(DESIGN_ASSET_ROLES),
        digest: Sha256DtoSchema,
        referenceOnly: z.literal(true),
        summary: z.string().min(1).max(1000)
      })
    ),
    divergences: z.array(UiDesignDivergenceDtoSchema)
  })
  .superRefine((val, ctx) => {
    if (!val.applicable && !val.notApplicableRationale?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'notApplicableRationale is required when uiDesignConstraints.applicable is false'
      });
    }
  });

export const SolutionDesignDecisionItemDtoSchema = z.object({
  decisionKey: NonEmptyIdSchema,
  title: z.string().min(1).max(300),
  decisionClass: SolutionDesignDecisionClassSchema,
  proposedChoice: z.string().min(1).max(2000),
  alternativesConsidered: z.array(DesignAlternativeOptionDtoSchema),
  rationale: z.string().min(1).max(2000),
  costOrReversibilityNote: z.string().min(1).max(1000),
  requiresFounderDecision: z.boolean(),
  status: SolutionDesignDecisionStatusSchema,
  linkedEngineeringDecisionId: NonEmptyIdSchema.optional(),
  linkedFindingId: NonEmptyIdSchema.optional(),
  linkedProposalId: NonEmptyIdSchema.optional(),
  provenanceKind: z.enum(['engineering-decision', 'founder-business-decision', 'policy-constraint'])
});

export const SolutionDesignAssumptionDtoSchema = z
  .object({
    assumptionKey: NonEmptyIdSchema,
    statement: z.string().min(1).max(2000),
    groundedInEvidence: z.boolean(),
    materiality: z.enum(['material', 'advisory']),
    status: SolutionDesignAssumptionStatusSchema,
    resolvedByRef: z
      .object({
        kind: z.enum(['founder-decision', 'engineering-decision']),
        id: NonEmptyIdSchema,
        digest: Sha256DtoSchema.optional()
      })
      .optional(),
    rationale: z.string().min(1).max(2000)
  })
  .superRefine((val, ctx) => {
    if (val.status !== 'unverified' && !val.resolvedByRef) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Non-unverified assumption requires resolvedByRef'
      });
    }
  });

export const SolutionDesignArchitectureConflictDtoSchema = z
  .object({
    conflictKey: NonEmptyIdSchema,
    conflictType: SolutionDesignConflictTypeSchema,
    description: z.string().min(1).max(2000),
    materiality: z.enum(['material', 'advisory']),
    resolutionStatus: SolutionDesignConflictResolutionStatusSchema,
    resolvedByRef: ProvenanceResolutionRefDtoSchema.optional(),
    linkedRefId: NonEmptyIdSchema.optional()
  })
  .superRefine((val, ctx) => {
    if (val.resolutionStatus !== 'open' && !val.resolvedByRef) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Resolved architecture conflict requires resolvedByRef'
      });
    }
  });

export const UntrustedRepoEvidenceCitationDtoSchema = z.object({
  path: z.string().min(1).max(500),
  contentHash: Sha256DtoSchema,
  fileCategory: z.enum(SNAPSHOT_FILE_CATEGORIES),
  authorityClassification: z.literal('untrusted-repository-evidence'),
  executableInstruction: z.literal(false),
  summary: z.string().min(1).max(1000)
});

export const DownstreamStoryConstraintBundleDtoSchema = z.object({
  bundleVersion: z.literal(1),
  pinnedRevisions: z.object({
    approvedBaselineId: NonEmptyIdSchema,
    approvedBaselineDigest: Sha256DtoSchema,
    policyId: NonEmptyIdSchema,
    policyRevisionId: NonEmptyIdSchema,
    policyRevisionNumber: z.number().int().positive(),
    policyDigest: Sha256DtoSchema,
    effectivePolicyDigest: Sha256DtoSchema,
    policyProfileKind: SharedSolutionDesignPinnedInputsDtoSchema.shape.policyProfileKind,
    appliedExceptionRefs: SharedSolutionDesignPinnedInputsDtoSchema.shape.appliedExceptionRefs,
    architectureFoundationRevisionId: NonEmptyIdSchema,
    architectureFoundationContentDigest: Sha256DtoSchema,
    planningMode: z.enum(ARCHITECTURE_FOUNDATION_PLANNING_MODES),
    modelingProfile: z.enum(ARCHITECTURE_FOUNDATION_MODELING_PROFILES),
    sharedSolutionDesignRevisionId: NonEmptyIdSchema,
    sharedSolutionDesignContentDigest: Sha256DtoSchema,
    acceptedEngineeringDecisions: z.array(
      z.object({
        decisionId: NonEmptyIdSchema,
        statement: z.string().min(1),
        rationale: z.string().min(1),
        digest: Sha256DtoSchema,
        acceptedBy: NonEmptyIdSchema.optional(),
        acceptedAt: InstantDtoSchema.optional()
      })
    ),
    pinnedPolicyConstraints:
      SharedSolutionDesignPinnedInputsDtoSchema.shape.pinnedPolicyConstraints,
    pinnedDesignArtifacts: SharedSolutionDesignPinnedInputsDtoSchema.shape.pinnedDesignArtifacts,
    pinnedRepositorySnapshot: z
      .object({
        repositoryId: NonEmptyIdSchema,
        snapshotId: NonEmptyIdSchema,
        commitSha: Sha1DtoSchema,
        manifestDigest: Sha256DtoSchema
      })
      .optional()
  }),
  normativeArchitectureRules: z.array(
    z.object({
      ruleKey: NonEmptyIdSchema,
      category: z.string().min(1),
      statement: z.string().min(1),
      enforcementLayer: z.string().min(1),
      policyRuleKeys: z.array(z.string().min(1))
    })
  ),
  boundaryAndDependencyRules: z.array(
    z.object({
      boundaryKey: NonEmptyIdSchema,
      name: z.string().min(1),
      responsibility: z.string().min(1),
      dependencyDirectionRules: z.array(z.string().min(1)),
      applicableInvariants: z.array(z.string().min(1)),
      boundedContextName: z.string().min(1).optional(),
      allowedCrossContextContracts: z.array(z.string().min(1)),
      portsAndCompositionRoots: z.array(z.string().min(1))
    })
  ),
  sharedContractRefs: z.array(
    z.object({
      contractKey: NonEmptyIdSchema,
      kind: IntegrationContractKindSchema,
      producerBoundary: z.string().min(1),
      consumerBoundaries: z.array(z.string().min(1)),
      contractSummary: z.string().min(1),
      versioningAndCompatibilityRule: z.string().min(1),
      compatibilityStatus: IntegrationContractCompatibilityStatusSchema,
      acceptedExceptionOrDecisionRef: ProvenanceResolutionRefDtoSchema.optional()
    })
  ),
  securityAndMigrationObligations: z.array(
    z.object({
      obligationKey: NonEmptyIdSchema,
      kind: z.enum(['security', 'migration']),
      statement: z.string().min(1),
      enforcementLayer: z.string().min(1),
      reversible: z.boolean().optional()
    })
  ),
  uiReuseConstraints: z.object({
    applicable: z.boolean(),
    notApplicableRationale: z.string().min(1).optional(),
    implementationOwner: z.literal('target-repository'),
    referenceOnlyExternalHtmlCss: z.literal(true),
    requiredTokenAndThemeRefs: z.array(DesignEvidenceCitationDtoSchema),
    requiredComponentLibraryRefs: z.array(
      z.object({
        name: z.string().min(1),
        sourceCitation: DesignEvidenceCitationDtoSchema
      })
    ),
    observedRouteRefs: z.array(DesignEvidenceCitationDtoSchema),
    accessibilityAndTestSignals: z.array(DesignEvidenceCitationDtoSchema),
    unresolvedDivergenceKeys: z.array(NonEmptyIdSchema)
  }),
  verificationObligations: z.array(
    z.object({
      obligationKey: NonEmptyIdSchema,
      category: z.enum([
        'boundary-direction',
        'domain-invariant',
        'contract-compatibility',
        'security-authority',
        'ui-accessibility-reuse'
      ]),
      targetBoundaryOrContract: z.string().min(1),
      verificationExpectation: z.string().min(1),
      excludesOperatorSeedTasks: z.literal(true)
    })
  ),
  deferredToSdlc: z.array(z.string().min(1))
});

export const EpicSharedSolutionDesignRevisionDtoSchema = z.object({
  id: NonEmptyIdSchema,
  designId: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema,
  candidateId: NonEmptyIdSchema,
  revisionNumber: z.number().int().positive(),
  supersedesRevisionId: NonEmptyIdSchema.optional(),
  supersededByRevisionId: NonEmptyIdSchema.optional(),
  status: SharedSolutionDesignStatusSchema,
  authorityClassification: SharedSolutionDesignAuthorityClassificationSchema,
  pinnedInputs: SharedSolutionDesignPinnedInputsDtoSchema,
  rationaleSummary: z.string().min(1),
  sharedBoundaries: z.array(SharedBoundaryConstraintDtoSchema),
  integrationContracts: z.array(SharedIntegrationContractDtoSchema),
  migrationConstraints: z.array(MigrationCompatibilityConstraintDtoSchema),
  securityConstraints: z.array(SecurityAuthorityConstraintDtoSchema),
  uiDesignConstraints: UiDesignConstraintsSpecDtoSchema,
  designDecisions: z.array(SolutionDesignDecisionItemDtoSchema),
  assumptions: z.array(SolutionDesignAssumptionDtoSchema),
  architectureConflicts: z.array(SolutionDesignArchitectureConflictDtoSchema),
  untrustedEvidenceCitations: z.array(UntrustedRepoEvidenceCitationDtoSchema),
  deferredToSdlc: z.array(z.string().min(1)),
  downstreamConstraintBundle: DownstreamStoryConstraintBundleDtoSchema,
  inputDigest: Sha256DtoSchema,
  contractsDigest: Sha256DtoSchema,
  uiConstraintsDigest: Sha256DtoSchema,
  downstreamConstraintBundleDigest: Sha256DtoSchema,
  contentDigest: Sha256DtoSchema,
  approvalRecord: z
    .object({
      approvedBy: NonEmptyIdSchema,
      actorType: z.literal('human'),
      approvedAt: InstantDtoSchema,
      rationale: z.string().min(1),
      pinnedContentDigest: Sha256DtoSchema
    })
    .optional(),
  createdAt: InstantDtoSchema,
  createdBy: NonEmptyIdSchema
});

export const SharedSolutionDesignReadinessReportDtoSchema = z.object({
  isReadyForApproval: z.boolean(),
  blockers: z.array(z.string()),
  blockingDecisionCount: z.number().int().nonnegative(),
  openConflictCount: z.number().int().nonnegative(),
  incompatibleContractCount: z.number().int().nonnegative(),
  unverifiedAssumptionCount: z.number().int().nonnegative(),
  openUiDivergenceCount: z.number().int().nonnegative()
});

export const SharedSolutionDesignStalenessReportDtoSchema = z.object({
  isStale: z.boolean(),
  reasons: z.array(
    z.enum([
      'BASELINE_CHANGED',
      'BEHAVIORAL_SPEC_CHANGED',
      'ARCHITECTURE_POLICY_CHANGED',
      'ARCHITECTURE_FOUNDATION_CHANGED',
      'REPOSITORY_SNAPSHOT_CHANGED',
      'ENGINEERING_DECISIONS_CHANGED',
      'POLICY_CONSTRAINTS_CHANGED',
      'DESIGN_ARTIFACTS_CHANGED'
    ])
  )
});

export const CompileEpicSharedSolutionDesignRequestDtoSchema = z.object({
  forceRecompile: z.boolean().optional()
});

export const CompileEpicSharedSolutionDesignResponseDtoSchema = z.object({
  designRevision: EpicSharedSolutionDesignRevisionDtoSchema,
  readiness: SharedSolutionDesignReadinessReportDtoSchema,
  staleness: SharedSolutionDesignStalenessReportDtoSchema,
  reusedExisting: z.boolean(),
  newFindingsCount: z.number().int().nonnegative(),
  newProposalsCount: z.number().int().nonnegative()
});

export const GetEpicSharedSolutionDesignResponseDtoSchema = z.object({
  latestRevision: EpicSharedSolutionDesignRevisionDtoSchema.optional(),
  revisions: z.array(EpicSharedSolutionDesignRevisionDtoSchema),
  readiness: SharedSolutionDesignReadinessReportDtoSchema.optional(),
  staleness: SharedSolutionDesignStalenessReportDtoSchema.optional()
});

export const ApproveEpicSharedSolutionDesignRequestDtoSchema = z.object({
  rationale: z.string().trim().min(1).max(2000)
});

export const ApproveEpicSharedSolutionDesignResponseDtoSchema = z.object({
  designRevision: EpicSharedSolutionDesignRevisionDtoSchema,
  readiness: SharedSolutionDesignReadinessReportDtoSchema,
  staleness: SharedSolutionDesignStalenessReportDtoSchema,
  candidate: EpicCompilationCandidateDtoSchema.optional()
});

export const TransitionSharedSolutionDesignDecisionRequestDtoSchema = z.object({
  targetState: z.enum(['ACCEPTED', 'REJECTED']),
  rationale: z.string().trim().min(1).max(2000)
});

export const TransitionSharedSolutionDesignDecisionResponseDtoSchema = z.object({
  designRevision: EpicSharedSolutionDesignRevisionDtoSchema,
  readiness: SharedSolutionDesignReadinessReportDtoSchema,
  staleness: SharedSolutionDesignStalenessReportDtoSchema,
  engineeringDecisionId: NonEmptyIdSchema
});

export const ResolveSharedSolutionDesignAssumptionRequestDtoSchema = z.object({
  action: z.enum(['verify', 'accept', 'dismiss']),
  rationale: z.string().trim().min(1).max(2000)
});

export const ResolveSharedSolutionDesignConflictRequestDtoSchema = z.object({
  action: z.enum(['verify', 'accept', 'dismiss']),
  rationale: z.string().trim().min(1).max(2000)
});

export const ResolveSharedSolutionDesignBlockerResponseDtoSchema = z.object({
  designRevision: EpicSharedSolutionDesignRevisionDtoSchema,
  readiness: SharedSolutionDesignReadinessReportDtoSchema,
  staleness: SharedSolutionDesignStalenessReportDtoSchema,
  engineeringDecisionId: NonEmptyIdSchema
});

// ---------------------------------------------------------------------------
// Design Brief & Visual Intent Contract (#161)
// ---------------------------------------------------------------------------

export const EpicDesignBriefStatusSchema = z.enum(EPIC_DESIGN_BRIEF_STATUSES);
export const DesignBriefKnownStateKindSchema = z.enum(DESIGN_BRIEF_KNOWN_STATE_KINDS);

export const EpicDesignBriefRevisionDtoSchema = z.object({
  id: NonEmptyIdSchema,
  briefId: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema,
  candidateId: NonEmptyIdSchema,
  scope: z.object({
    kind: z.literal('initiative'),
    productId: NonEmptyIdSchema,
    initiativeId: NonEmptyIdSchema
  }),
  revisionNumber: z.number().int().positive(),
  supersedesRevisionId: NonEmptyIdSchema.optional(),
  status: EpicDesignBriefStatusSchema,
  title: z.string().min(1),
  summary: z.string().min(1),
  pinnedInputs: z.object({
    approvedBaselineId: NonEmptyIdSchema,
    approvedBaselineDigest: Sha256DtoSchema,
    behavioralSpecRevisionId: NonEmptyIdSchema.optional(),
    behavioralSpecDigest: Sha256DtoSchema.optional(),
    architecturePolicyRef: ArchitecturePolicyRefDtoSchema.optional(),
    architectureFoundationRevisionId: NonEmptyIdSchema.optional(),
    sharedSolutionDesignRevisionId: NonEmptyIdSchema.optional(),
    repositorySnapshot: z
      .object({
        repositoryId: NonEmptyIdSchema,
        snapshotId: NonEmptyIdSchema,
        commitSha: z.string().min(1)
      })
      .optional(),
    productDesignSystem: z
      .object({
        artifactId: NonEmptyIdSchema,
        revisionId: NonEmptyIdSchema,
        revisionNumber: z.number().int().positive(),
        manifestDigest: Sha256DtoSchema
      })
      .optional(),
    pinnedSourceRevisions: z.array(PinnedSourceRevisionRefDtoSchema),
    contextManifestId: NonEmptyIdSchema.optional(),
    contextManifestHash: Sha256DtoSchema.optional()
  }),
  actors: z.array(
    z.object({
      actorKey: z.string().min(1),
      label: z.string().min(1),
      permissionsSummary: z.string().min(1),
      sourceRequirementIds: z.array(z.string())
    })
  ),
  journeys: z.array(
    z.object({
      journeyKey: z.string().min(1),
      title: z.string().min(1),
      actors: z.array(z.string()),
      steps: z.array(z.string()),
      sourceRequirementIds: z.array(z.string())
    })
  ),
  screensAndRoutes: z.array(
    z.object({
      screenKey: z.string().min(1),
      label: z.string().min(1),
      route: z.string().min(1),
      purpose: z.string().min(1),
      primaryActors: z.array(z.string()),
      linkedRequirementIds: z.array(z.string())
    })
  ),
  knownStates: z.array(
    z.object({
      screenKey: z.string().min(1),
      stateKind: DesignBriefKnownStateKindSchema,
      stateLabel: z.string().min(1),
      behaviorSummary: z.string().min(1),
      recoveryOrCta: z.string().optional()
    })
  ),
  interactions: z.array(
    z.object({
      interactionKey: z.string().min(1),
      screenKey: z.string().min(1),
      trigger: z.string().min(1),
      expectedOutcome: z.string().min(1),
      isDestructive: z.boolean(),
      authorizationRule: z.string().optional()
    })
  ),
  responsiveExpectations: z.array(
    z.object({
      breakpoint: z.string().min(1),
      viewportRange: z.string().min(1),
      layoutExpectation: z.string().min(1)
    })
  ),
  accessibilityExpectations: z.array(
    z.object({
      standard: z.string().min(1),
      requirement: z.string().min(1),
      verificationHint: z.string().min(1)
    })
  ),
  productDesignSystemConstraints: z.array(
    z.object({
      constraintKey: z.string().min(1),
      source: z.enum(['product-design-system', 'architecture-policy']),
      rule: z.string().min(1),
      tokensOrComponents: z.array(z.string())
    })
  ),
  repositoryUiConventions: z.array(
    z.object({
      conventionKey: z.string().min(1),
      authority: z.literal('observed-repository-convention'),
      observation: z.string().min(1),
      evidencePaths: z.array(z.string())
    })
  ),
  businessAndPolicyBoundaries: z.array(
    z.object({
      boundaryKey: z.string().min(1),
      category: z.enum(['business-logic', 'policy', 'reference-artifact-boundary']),
      statement: z.string().min(1),
      sourceRefs: z.array(z.string())
    })
  ),
  assumptions: z.array(
    z.object({
      assumptionKey: z.string().min(1),
      statement: z.string().min(1),
      impactIfWrong: z.string().min(1)
    })
  ),
  unresolvedDecisions: z.array(
    z.object({
      decisionKey: z.string().min(1),
      title: z.string().min(1),
      question: z.string().min(1),
      blocking: z.boolean()
    })
  ),
  disclosurePreview: z.object({
    includedSections: z.array(z.string()),
    includedRevisions: z.array(z.string()),
    omittedItems: z.array(z.string()),
    containsCredentials: z.literal(false),
    safeForExternalManualTransfer: z.literal(true),
    transferNotice: z.string().min(1)
  }),
  briefMarkdown: z.string().min(1),
  inputDigest: Sha256DtoSchema,
  briefContentDigest: Sha256DtoSchema,
  createdAt: InstantDtoSchema,
  createdBy: NonEmptyIdSchema
});

export const GenerateDesignBriefRequestDtoSchema = z.object({
  forceRegenerate: z.boolean().optional(),
  enterWaitingForDesign: z.boolean().optional()
});

export const GenerateDesignBriefResponseDtoSchema = z.object({
  designBrief: EpicDesignBriefRevisionDtoSchema,
  reusedExisting: z.boolean(),
  candidate: EpicCompilationCandidateDtoSchema.optional()
});

export const GetEpicDesignBriefResponseDtoSchema = z.object({
  latestRevision: EpicDesignBriefRevisionDtoSchema.optional(),
  revisions: z.array(EpicDesignBriefRevisionDtoSchema)
});

export const DesignBriefMarkdownResponseDtoSchema = z.object({
  revisionId: NonEmptyIdSchema,
  briefId: NonEmptyIdSchema,
  revisionNumber: z.number().int().positive(),
  briefContentDigest: Sha256DtoSchema,
  fileName: z.string().min(1),
  markdown: z.string().min(1),
  disclosurePreview: EpicDesignBriefRevisionDtoSchema.shape.disclosurePreview
});

export const VisualTransmissionConsentDtoSchema = z.object({
  consentId: NonEmptyIdSchema,
  actorType: z.literal('human'),
  actorId: NonEmptyIdSchema,
  designRevisionId: NonEmptyIdSchema,
  consentedAssetHashes: z.array(Sha256DtoSchema).min(1),
  providerName: z.string().min(1),
  disclosureSummary: z.string().min(1),
  consentedAt: InstantDtoSchema
});

export const VisualInspectedAssetRefDtoSchema = z.object({
  assetId: NonEmptyIdSchema,
  relativePath: z.string().min(1),
  contentHash: Sha256DtoSchema,
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
  byteCount: z.number().int().positive()
});

export const VisualOmittedAssetRefDtoSchema = z.object({
  assetId: NonEmptyIdSchema,
  relativePath: z.string().min(1),
  reason: z.enum(VISUAL_ASSET_OMISSION_REASONS)
});

export const VisualInspectionRecordDtoSchema = z.object({
  id: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema,
  candidateId: NonEmptyIdSchema,
  designRevisionId: NonEmptyIdSchema,
  providerName: z.string().min(1),
  providerMode: z.enum(VISUAL_PROVIDER_MODES),
  consent: VisualTransmissionConsentDtoSchema,
  inspectedAssets: z.array(VisualInspectedAssetRefDtoSchema),
  omittedAssets: z.array(VisualOmittedAssetRefDtoSchema),
  observations: z.array(
    z.object({
      observationKey: z.string().min(1),
      screenId: z.string().optional(),
      assetRelativePath: z.string().min(1),
      assetContentHash: Sha256DtoSchema,
      observedElements: z.array(z.string()),
      potentialIssues: z.array(z.string())
    })
  ),
  summary: z.string().min(1),
  createdAt: InstantDtoSchema,
  createdBy: NonEmptyIdSchema
});

export const VisualAnalysisDisclosureDtoSchema = z
  .object({
    visualEvidenceMode: z.enum(VISUAL_EVIDENCE_MODES),
    providerName: z.string().min(1),
    providerSupportsImageInput: z.boolean(),
    providerMode: z.enum(VISUAL_PROVIDER_MODES).optional(),
    consentRecordRef: NonEmptyIdSchema.optional(),
    inspectedAssets: z.array(VisualInspectedAssetRefDtoSchema),
    omittedAssets: z.array(VisualOmittedAssetRefDtoSchema),
    confirmedObservationIds: z.array(z.string()),
    limitationsNotice: z.string().min(1)
  })
  .superRefine((val, ctx) => {
    if (!val.providerSupportsImageInput) {
      if (val.inspectedAssets.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'inspectedAssets must be empty when providerSupportsImageInput is false',
          path: ['inspectedAssets']
        });
      }
      if (
        val.visualEvidenceMode === 'provider-visual-inspection' ||
        val.visualEvidenceMode === 'hybrid-provider-and-confirmed-observations'
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `visualEvidenceMode '${val.visualEvidenceMode}' is forbidden when providerSupportsImageInput is false`,
          path: ['visualEvidenceMode']
        });
      }
    }
    if (val.inspectedAssets.length > 0) {
      if (!val.consentRecordRef) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'consentRecordRef is required when inspectedAssets is non-empty',
          path: ['consentRecordRef']
        });
      }
      if (!val.providerMode) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'providerMode is required when inspectedAssets is non-empty',
          path: ['providerMode']
        });
      }
    }
    if (val.visualEvidenceMode === 'provider-visual-inspection') {
      if (!val.providerSupportsImageInput || val.inspectedAssets.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            'provider-visual-inspection requires providerSupportsImageInput=true and non-empty inspectedAssets',
          path: ['visualEvidenceMode']
        });
      }
    } else if (val.visualEvidenceMode === 'founder-confirmed-observations') {
      if (val.confirmedObservationIds.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'founder-confirmed-observations requires non-empty confirmedObservationIds',
          path: ['confirmedObservationIds']
        });
      }
    } else if (val.visualEvidenceMode === 'hybrid-provider-and-confirmed-observations') {
      if (
        !val.providerSupportsImageInput ||
        val.inspectedAssets.length === 0 ||
        !val.consentRecordRef ||
        !val.providerMode ||
        val.confirmedObservationIds.length === 0
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            'hybrid-provider-and-confirmed-observations requires capable provider, inspectedAssets, consentRecordRef, providerMode, and confirmedObservationIds',
          path: ['visualEvidenceMode']
        });
      }
    } else if (
      val.visualEvidenceMode === 'metadata-and-text-only' &&
      val.inspectedAssets.length > 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'metadata-and-text-only requires empty inspectedAssets',
        path: ['inspectedAssets']
      });
    }
  });

export const EpicVisualIntentContractRevisionDtoSchema = z.object({
  id: NonEmptyIdSchema,
  contractId: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema,
  candidateId: NonEmptyIdSchema,
  scope: z.object({
    kind: z.literal('initiative'),
    productId: NonEmptyIdSchema,
    initiativeId: NonEmptyIdSchema
  }),
  revisionNumber: z.number().int().positive(),
  supersedesRevisionId: NonEmptyIdSchema.optional(),
  status: z.enum(EPIC_VISUAL_INTENT_CONTRACT_STATUSES),
  authorityClassification: z.enum(VISUAL_INTENT_AUTHORITY_CLASSIFICATIONS),
  applicability: z.enum(VISUAL_INTENT_APPLICABILITY_VALUES),
  applicabilityRationale: z.string().optional(),
  pinnedInputs: z.object({
    approvedBaselineId: NonEmptyIdSchema,
    approvedBaselineDigest: Sha256DtoSchema,
    behavioralSpecRevisionId: NonEmptyIdSchema.optional(),
    behavioralSpecDigest: Sha256DtoSchema.optional(),
    architecturePolicyRef: ArchitecturePolicyRefDtoSchema.optional(),
    architectureFoundationRevisionId: NonEmptyIdSchema.optional(),
    sharedSolutionDesignRevisionId: NonEmptyIdSchema.optional(),
    repositorySnapshot: z
      .object({
        repositoryId: NonEmptyIdSchema,
        snapshotId: NonEmptyIdSchema,
        commitSha: z.string().min(1)
      })
      .optional(),
    productDesignSystem: z
      .object({
        artifactId: NonEmptyIdSchema,
        revisionId: NonEmptyIdSchema,
        revisionNumber: z.number().int().positive(),
        manifestDigest: Sha256DtoSchema
      })
      .optional(),
    initiativeDesignPackage: z
      .object({
        artifactId: NonEmptyIdSchema,
        revisionId: NonEmptyIdSchema,
        revisionNumber: z.number().int().positive(),
        manifestDigest: Sha256DtoSchema
      })
      .optional(),
    designBriefRevisionId: NonEmptyIdSchema.optional(),
    designBriefDigest: Sha256DtoSchema.optional(),
    contextManifestId: NonEmptyIdSchema.optional(),
    contextManifestHash: Sha256DtoSchema.optional(),
    confirmedDesignObservationsDigest: Sha256DtoSchema,
    visualInspectionRecordIds: z.array(NonEmptyIdSchema)
  }),
  visualAnalysisDisclosure: VisualAnalysisDisclosureDtoSchema,
  screens: z.array(
    z.object({
      screenId: z.string().min(1),
      label: z.string().min(1),
      route: z.string().min(1),
      viewports: z.array(z.string()),
      states: z.array(
        z.object({
          stateKind: DesignBriefKnownStateKindSchema,
          stateLabel: z.string().min(1),
          coverageStatus: z.enum(VISUAL_STATE_COVERAGE_STATUSES),
          notes: z.string().optional()
        })
      ),
      layoutExpectations: z.array(z.string()),
      interactionExpectations: z.array(z.string()),
      accessibilityExpectations: z.array(z.string()),
      sourceReferences: z.array(
        z.object({
          locator: z.string().min(1),
          assetRelativePath: z.string().min(1),
          contentHash: Sha256DtoSchema,
          evidenceKind: z.enum([
            'screen-metadata',
            'provider-visual-inspection',
            'founder-confirmed-observation',
            'design-rules'
          ])
        })
      ),
      linkedRequirementRevisionIds: z.array(NonEmptyIdSchema),
      applicableStoryKeys: z.array(z.string()),
      objectiveVerificationCriteria: z.array(z.string())
    })
  ),
  componentAndTokenRules: z.object({
    rules: z.array(
      z.object({
        ruleKey: z.string().min(1),
        source: z.enum([
          'product-design-system',
          'initiative-design-package',
          'observed-repository-convention'
        ]),
        normative: z.boolean(),
        rule: z.string().min(1),
        tokensOrComponents: z.array(z.string())
      })
    ),
    referenceHtmlCssPolicy: z.literal('reference-only-never-auto-implement')
  }),
  referenceOnlyAssets: z.array(
    z.object({
      assetId: NonEmptyIdSchema,
      relativePath: z.string().min(1),
      assetRole: z.enum(['reference-html', 'reference-css']),
      contentHash: Sha256DtoSchema,
      inertOnly: z.literal(true),
      autoImplementForbidden: z.literal(true)
    })
  ),
  deviationsAndUnknowns: z.array(
    z.object({
      deviationKey: z.string().min(1),
      category: z.enum(['deviation', 'unknown']),
      description: z.string().min(1),
      resolutionStatus: z.enum(['unresolved', 'resolved-by-decision', 'accepted-unknown']),
      decisionId: NonEmptyIdSchema.optional(),
      rationale: z.string().optional()
    })
  ),
  reconciliationSummary: z.object({
    linkedFindingIds: z.array(NonEmptyIdSchema),
    linkedProposalIds: z.array(NonEmptyIdSchema),
    derivedCandidates: z.array(
      z.object({
        requirementId: z.string().min(1),
        evidenceBasis: z.enum(['design-observed-element', 'design-inferred-behavior']),
        locator: z.string().min(1)
      })
    ),
    resolvedSharedDesignDivergenceKeys: z.array(z.string()),
    unverifiedVisualClaims: z.array(z.string())
  }),
  inputDigest: Sha256DtoSchema,
  screensDigest: Sha256DtoSchema,
  contractContentDigest: Sha256DtoSchema,
  downstreamBundleDigest: Sha256DtoSchema,
  approvalRecord: z
    .object({
      actorId: NonEmptyIdSchema,
      actorType: z.literal('human'),
      exactRevisionId: NonEmptyIdSchema,
      exactContractContentDigest: Sha256DtoSchema,
      rationale: z.string().min(1),
      scopeBoundaryAck: z.literal('visual-intent-only-not-business-logic'),
      approvedAt: InstantDtoSchema
    })
    .optional(),
  createdAt: InstantDtoSchema,
  createdBy: NonEmptyIdSchema
});

export const VisualIntentContractLiveReportDtoSchema = z.object({
  exists: z.boolean(),
  isApproved: z.boolean(),
  isStale: z.boolean(),
  staleReasons: z.array(z.string()),
  openFindingsCount: z.number().int().nonnegative(),
  unverifiedVisualClaimsCount: z.number().int().nonnegative(),
  readinessBlockerMessages: z.array(z.string())
});

export const ReconcileEpicDesignRequestDtoSchema = z.object({
  forceReconcile: z.boolean().optional(),
  async: z.boolean().optional(),
  visualTransmissionConsent: VisualTransmissionConsentInputDtoSchema.optional()
});

export const AsyncOperationDtoSchema = z.object({
  operationId: z.string().min(1),
  productId: z.string().min(1),
  kind: z.string().min(1),
  status: z.enum(['running', 'succeeded', 'failed']),
  startedAt: z.string().min(1),
  finishedAt: z.string().min(1).optional(),
  error: z.string().optional(),
  result: z.unknown().optional()
});

export const AsyncDesignReconciliationJobDtoSchema = z.object({
  jobId: z.string().min(1),
  candidateId: z.string().min(1),
  status: z.enum(['running', 'succeeded', 'failed']),
  startedAt: z.string().min(1),
  finishedAt: z.string().min(1).optional(),
  error: z.string().optional()
});

export const ReconcileEpicDesignResponseDtoSchema = z.object({
  contractRevision: EpicVisualIntentContractRevisionDtoSchema,
  liveReport: VisualIntentContractLiveReportDtoSchema,
  reusedExisting: z.boolean(),
  newFindingsCount: z.number().int().nonnegative(),
  newProposalsCount: z.number().int().nonnegative(),
  visualInspectionRecord: VisualInspectionRecordDtoSchema.optional()
});

export const GetEpicVisualIntentContractResponseDtoSchema = z.object({
  latestRevision: EpicVisualIntentContractRevisionDtoSchema.optional(),
  revisions: z.array(EpicVisualIntentContractRevisionDtoSchema),
  liveReport: VisualIntentContractLiveReportDtoSchema.optional()
});

export const ApproveEpicVisualIntentContractRequestDtoSchema = z.object({
  rationale: z.string().trim().min(1).max(2000),
  scopeBoundaryAck: z.literal('visual-intent-only-not-business-logic')
});

export const ApproveEpicVisualIntentContractResponseDtoSchema = z.object({
  contractRevision: EpicVisualIntentContractRevisionDtoSchema,
  liveReport: VisualIntentContractLiveReportDtoSchema,
  candidate: EpicCompilationCandidateDtoSchema.optional()
});

export const UpsertCandidateDesignObservationsRequestDtoSchema = z.object({
  observations: z.array(ConfirmedDesignObservationInputDtoSchema)
});

export const UpsertCandidateDesignObservationsResponseDtoSchema = z.object({
  observations: z.array(ConfirmedDesignObservationDtoSchema),
  confirmedDesignObservationsDigest: Sha256DtoSchema
});

export const ConditionalArtifactKindSchema = z.enum([
  'process-diagram',
  'state-diagram',
  'prototype',
  'sql-schema',
  'openapi'
]);

export const ConditionalArtifactApplicabilityStatusSchema = z.enum([
  'applicable',
  'skipped',
  'satisfied-by-external-design'
]);

export const EpicConditionalArtifactPlanStatusSchema = z.enum([
  'DRAFT',
  'PENDING_DECISIONS',
  'READY_FOR_APPROVAL',
  'APPROVED',
  'STALE',
  'SUPERSEDED'
]);

export const ConditionalArtifactPlanAuthorityClassificationSchema = z.enum([
  'proposed-artifact-plan',
  'founder-approved-artifact-plan',
  'superseded-artifact-plan'
]);

export const ConditionalArtifactProposalSourceSchema = z.enum([
  'deterministic-rule',
  'probabilistic-proposal',
  'founder-override'
]);

export const ConditionalArtifactValidatorTypeSchema = z.enum([
  'mermaid',
  'babel-tsx',
  'pglite-sql',
  'openapi-structural'
]);

export const ConditionalArtifactValidationStatusSchema = z.enum([
  'valid',
  'invalid',
  'repair-exhausted'
]);

export const ConditionalArtifactPinnedInputsDtoSchema = z.object({
  approvedBaselineId: NonEmptyIdSchema,
  approvedBaselineDigest: Sha256DtoSchema,
  pinnedDecisionRefs: z.array(PinnedDecisionRevisionRefDtoSchema),
  behavioralSpecRevisionId: NonEmptyIdSchema.optional(),
  behavioralSpecDigest: Sha256DtoSchema.optional(),
  sharedSolutionDesignRevisionId: NonEmptyIdSchema.optional(),
  sharedSolutionDesignDigest: Sha256DtoSchema.optional(),
  visualIntentContractRevisionId: NonEmptyIdSchema.optional(),
  visualIntentContractDigest: Sha256DtoSchema.optional(),
  designBranchMode: EpicDesignBranchModeSchema,
  designRequired: z.boolean(),
  repositorySnapshotId: NonEmptyIdSchema.optional(),
  repositoryCommitSha: z.string().optional()
});

export const ConditionalArtifactFounderOverrideDtoSchema = z.object({
  decision: z.enum(['include', 'skip']),
  rationale: z.string().min(1),
  actorId: NonEmptyIdSchema,
  overriddenAt: InstantDtoSchema
});

export const ExternalDesignSatisfactionRefDtoSchema = z.object({
  visualIntentContractRevisionId: NonEmptyIdSchema,
  contractContentDigest: Sha256DtoSchema,
  contractStatus: z.enum(['READY_FOR_APPROVAL', 'APPROVED']),
  productDesignSystemRevisionId: NonEmptyIdSchema.optional(),
  initiativeDesignPackageRevisionId: NonEmptyIdSchema.optional(),
  coveredScreenIds: z.array(NonEmptyIdSchema).min(1),
  coveredAssetHashes: z.array(Sha256DtoSchema),
  evidenceKind: z.literal('external-visual-intent-contract')
});

export const GeneratedConditionalArtifactRefDtoSchema = z
  .object({
    projectionId: NonEmptyIdSchema.optional(),
    contentHash: z.string().min(1).optional(),
    validatorType: ConditionalArtifactValidatorTypeSchema,
    validationStatus: ConditionalArtifactValidationStatusSchema,
    repairsNeeded: z.number().int().nonnegative(),
    attemptCount: z.number().int().nonnegative(),
    declaredBaselineId: NonEmptyIdSchema.optional(),
    declaredRequirementRevisionIds: z.array(NonEmptyIdSchema).optional(),
    declaredEngineeringDecisionIds: z.array(NonEmptyIdSchema).optional(),
    declaredPolicyConstraintRevisionIds: z.array(NonEmptyIdSchema).optional(),
    validationErrors: z.array(z.string())
  })
  .superRefine((val, ctx) => {
    if (val.validationStatus === 'valid') {
      if (
        !val.projectionId ||
        !val.contentHash ||
        !val.declaredBaselineId ||
        !val.declaredRequirementRevisionIds
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            'Valid generatedArtifact requires projectionId, contentHash, declaredBaselineId, and declaredRequirementRevisionIds'
        });
      }
    } else if (val.validationErrors.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Non-valid generatedArtifact requires non-empty validationErrors'
      });
    }
  });

export const ConditionalArtifactEntryDtoSchema = z
  .object({
    artifactKind: ConditionalArtifactKindSchema,
    applicability: ConditionalArtifactApplicabilityStatusSchema,
    proposalSource: ConditionalArtifactProposalSourceSchema,
    rationale: z.string().min(1),
    evidenceSignals: z.array(z.string()),
    founderOverride: ConditionalArtifactFounderOverrideDtoSchema.optional(),
    externalDesignSatisfaction: ExternalDesignSatisfactionRefDtoSchema.optional(),
    generatedArtifact: GeneratedConditionalArtifactRefDtoSchema.optional()
  })
  .superRefine((entry, ctx) => {
    if (entry.applicability === 'satisfied-by-external-design') {
      if (entry.artifactKind !== 'prototype') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Only 'prototype' may have applicability 'satisfied-by-external-design'"
        });
      }
      if (!entry.externalDesignSatisfaction || entry.generatedArtifact) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "Entry with 'satisfied-by-external-design' requires externalDesignSatisfaction and forbids generatedArtifact"
        });
      }
    } else if (entry.applicability === 'skipped') {
      if (entry.externalDesignSatisfaction || entry.generatedArtifact) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Skipped entry forbids generatedArtifact and externalDesignSatisfaction'
        });
      }
    } else if (entry.externalDesignSatisfaction) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Applicable entry forbids externalDesignSatisfaction'
      });
    }
  });

export const CrossArtifactValidationReportDtoSchema = z.object({
  schemaApiCrossValidation: z.object({
    status: z.enum(['passed', 'failed', 'not-applicable']),
    sqlProjectionId: NonEmptyIdSchema.optional(),
    openApiProjectionId: NonEmptyIdSchema.optional(),
    findingSummaries: z.array(z.string())
  }),
  sharedDesignContractAlignment: z.object({
    status: z.enum(['passed', 'failed', 'not-applicable']),
    checkedContractIds: z.array(z.string()),
    conflictSummaries: z.array(z.string())
  }),
  externalDesignReferenceValidation: z.object({
    status: z.enum(['passed', 'failed', 'not-applicable']),
    missingScreenRefs: z.array(z.string()),
    invalidAssetRefs: z.array(z.string()),
    unresolvedConflictSummaries: z.array(z.string())
  }),
  prototypeSecurityCheck: z.object({
    status: z.enum(['passed', 'failed', 'not-applicable']),
    violationSummaries: z.array(z.string())
  }),
  gherkinScenarioValidation: z.object({
    status: z.enum(['passed', 'failed', 'not-applicable']),
    errorSummaries: z.array(z.string())
  })
});

export const RoutedArtifactDiscoveryDtoSchema = z.object({
  discoveryKey: NonEmptyIdSchema,
  findingId: NonEmptyIdSchema,
  proposalId: NonEmptyIdSchema.optional(),
  sourceArtifactKind: z.enum([
    'process-diagram',
    'state-diagram',
    'prototype',
    'sql-schema',
    'openapi',
    'cross-artifact',
    'external-design'
  ]),
  category: z.enum([
    'schema-api-conflict',
    'shared-design-contract-conflict',
    'design-behavior-gap',
    'missing-product-behavior',
    'validation-failure'
  ]),
  materiality: z.enum(['material', 'non-material']),
  summary: z.string().min(1),
  routedAt: InstantDtoSchema
});

export const EpicConditionalArtifactPlanRevisionDtoSchema = z.object({
  id: NonEmptyIdSchema,
  planId: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema,
  candidateId: NonEmptyIdSchema,
  revisionNumber: z.number().int().min(1),
  supersedesRevisionId: NonEmptyIdSchema.optional(),
  status: EpicConditionalArtifactPlanStatusSchema,
  authorityClassification: ConditionalArtifactPlanAuthorityClassificationSchema,
  pinnedInputs: ConditionalArtifactPinnedInputsDtoSchema,
  entries: z.array(ConditionalArtifactEntryDtoSchema),
  crossArtifactValidation: CrossArtifactValidationReportDtoSchema,
  routedDiscoveries: z.array(RoutedArtifactDiscoveryDtoSchema),
  inputDigest: Sha256DtoSchema,
  planContentDigest: Sha256DtoSchema,
  artifactsDigest: Sha256DtoSchema,
  downstreamBundleDigest: Sha256DtoSchema,
  createdAt: InstantDtoSchema,
  createdBy: NonEmptyIdSchema,
  approvedAt: InstantDtoSchema.optional(),
  approvedBy: NonEmptyIdSchema.optional()
});

export const ConditionalArtifactPlanLiveReportDtoSchema = z.object({
  exists: z.boolean(),
  isApproved: z.boolean(),
  isStale: z.boolean(),
  staleReasons: z.array(z.string()),
  validationFailureCount: z.number().int().nonnegative(),
  conflictCount: z.number().int().nonnegative(),
  unresolvedDiscoveryCount: z.number().int().nonnegative(),
  externalDesignInvalidCount: z.number().int().nonnegative(),
  readinessBlockerMessages: z.array(z.string())
});

export const HydratedConditionalArtifactContentDtoSchema = z.object({
  artifactKind: ConditionalArtifactKindSchema,
  projectionId: NonEmptyIdSchema,
  content: z.string(),
  contentHash: z.string(),
  createdAt: InstantDtoSchema
});

export const CompileEpicConditionalArtifactsRequestDtoSchema = z.object({
  forceRecompile: z.boolean().optional()
});

export const CompileEpicConditionalArtifactsResponseDtoSchema = z.object({
  planRevision: EpicConditionalArtifactPlanRevisionDtoSchema,
  liveReport: ConditionalArtifactPlanLiveReportDtoSchema,
  reusedExisting: z.boolean(),
  newDiscoveriesCount: z.number().int().nonnegative(),
  hydratedArtifacts: z.array(HydratedConditionalArtifactContentDtoSchema)
});

export const ApplyArtifactApplicabilityOverrideRequestDtoSchema = z.object({
  artifactKind: ConditionalArtifactKindSchema,
  decision: z.enum(['include', 'skip']),
  rationale: z.string().trim().min(1).max(2000)
});

export const ApplyArtifactApplicabilityOverrideResponseDtoSchema = z.object({
  planRevision: EpicConditionalArtifactPlanRevisionDtoSchema,
  liveReport: ConditionalArtifactPlanLiveReportDtoSchema,
  hydratedArtifacts: z.array(HydratedConditionalArtifactContentDtoSchema)
});

export const GetEpicConditionalArtifactPlanResponseDtoSchema = z.object({
  latestRevision: EpicConditionalArtifactPlanRevisionDtoSchema.optional(),
  revisions: z.array(EpicConditionalArtifactPlanRevisionDtoSchema),
  liveReport: ConditionalArtifactPlanLiveReportDtoSchema.optional(),
  hydratedArtifacts: z.array(HydratedConditionalArtifactContentDtoSchema)
});

export const ApproveEpicConditionalArtifactPlanRequestDtoSchema = z.object({
  rationale: z.string().trim().min(1).max(2000).optional()
});

export const ApproveEpicConditionalArtifactPlanResponseDtoSchema = z.object({
  planRevision: EpicConditionalArtifactPlanRevisionDtoSchema,
  liveReport: ConditionalArtifactPlanLiveReportDtoSchema,
  candidate: EpicCompilationCandidateDtoSchema.optional()
});

// ── Whole-Epic Decomposition & Story-Set Compilation (#143) ───────────

export const EpicStorySetStatusSchema = z.enum(EPIC_STORY_SET_STATUSES);
export const StorySetAuthorityClassificationSchema = z.enum(STORY_SET_AUTHORITY_CLASSIFICATIONS);
export const StorySetPromotionStatusSchema = z.enum(STORY_SET_PROMOTION_STATUSES);
export const StorySliceKindSchema = z.enum(STORY_SLICE_KINDS);
export const StorySetSlicingStrategySchema = z.enum(STORY_SET_SLICING_STRATEGIES);
export const StagedStoryStatusSchema = z.enum(STAGED_STORY_STATUSES);

export const StorySetPinnedInputsDtoSchema = z.object({
  approvedBaselineId: NonEmptyIdSchema,
  approvedBaselineDigest: Sha256DtoSchema,
  inScopeRequirementRevisionIds: z.array(NonEmptyIdSchema).min(1),
  pinnedDecisionRefs: z.array(PinnedDecisionRevisionRefDtoSchema),
  behavioralSpecRevisionId: NonEmptyIdSchema.optional(),
  behavioralSpecDigest: Sha256DtoSchema.optional(),
  architecturePolicyRevisionId: NonEmptyIdSchema.optional(),
  architecturePolicyDigest: Sha256DtoSchema.optional(),
  effectivePolicyDigest: Sha256DtoSchema.optional(),
  approvedExceptionRefs: z.array(ArchitecturePolicyExceptionRefDtoSchema),
  architectureFoundationRevisionId: NonEmptyIdSchema.optional(),
  architectureFoundationDigest: Sha256DtoSchema.optional(),
  sharedSolutionDesignRevisionId: NonEmptyIdSchema.optional(),
  sharedSolutionDesignDigest: Sha256DtoSchema.optional(),
  visualIntentContractRevisionId: NonEmptyIdSchema.optional(),
  visualIntentContractDigest: Sha256DtoSchema.optional(),
  conditionalArtifactPlanRevisionId: NonEmptyIdSchema.optional(),
  conditionalArtifactPlanDigest: Sha256DtoSchema.optional(),
  designBranchMode: EpicDesignBranchModeSchema,
  designRequired: z.boolean(),
  repositorySnapshotId: NonEmptyIdSchema.optional(),
  repositoryCommitSha: z.string().trim().min(1).optional()
});

export const StoryArchitectureTraceabilityDtoSchema = z.object({
  policyRevisionId: NonEmptyIdSchema,
  policyDigest: Sha256DtoSchema,
  architectureFoundationRevisionId: NonEmptyIdSchema.optional(),
  architectureFoundationContentDigest: Sha256DtoSchema.optional(),
  executableFoundationStoryKey: NonEmptyIdSchema.optional(),
  boundedContextKey: NonEmptyIdSchema.optional(),
  layerScope: z.array(z.enum(FOUNDATION_LAYER_KINDS)),
  requiredPolicyRuleKeys: z.array(NonEmptyIdSchema),
  requiredInvariantIds: z.array(NonEmptyIdSchema),
  allowedInteractionContractKeys: z.array(NonEmptyIdSchema),
  adrKeys: z.array(NonEmptyIdSchema),
  appliedExceptionRefs: z.array(ArchitecturePolicyExceptionRefDtoSchema)
});

export const StorySharedDesignRefsDtoSchema = z.object({
  sharedSolutionDesignRevisionId: NonEmptyIdSchema.optional(),
  sharedSolutionDesignDigest: Sha256DtoSchema.optional(),
  contractKeys: z.array(NonEmptyIdSchema),
  dataModelKeys: z.array(NonEmptyIdSchema),
  integrationBoundaryKeys: z.array(NonEmptyIdSchema),
  adrKeys: z.array(NonEmptyIdSchema)
});

export const StoryUiDesignScreenRefDtoSchema = z.object({
  screenId: NonEmptyIdSchema,
  coveredStates: z.array(NonEmptyIdSchema),
  assetHashes: z.array(Sha256DtoSchema),
  slicingNote: z.string().trim().min(1).optional()
});

export const StoryUiDesignRefsDtoSchema = z.object({
  visualIntentContractRevisionId: NonEmptyIdSchema,
  visualIntentContractDigest: Sha256DtoSchema,
  designAuthorityDisclaimer: z.literal('visual-intent-only-not-business-authority'),
  screenRefs: z.array(StoryUiDesignScreenRefDtoSchema),
  sharedComponentTokenRuleKeys: z.array(NonEmptyIdSchema)
});

export const EpicStorySliceSpecDtoSchema = z.object({
  sliceKey: NonEmptyIdSchema,
  storyId: NonEmptyIdSchema,
  title: z.string().trim().min(1),
  sliceKind: StorySliceKindSchema,
  objective: z.string().trim().min(1),
  inScope: z.array(z.string().trim().min(1)),
  outOfScope: z.array(z.string().trim().min(1)),
  requirementRevisionIds: z.array(NonEmptyIdSchema).min(1),
  prerequisiteSliceKeys: z.array(NonEmptyIdSchema),
  prerequisiteStoryIds: z.array(NonEmptyIdSchema),
  prerequisiteLinks: z.array(StoryPrerequisiteLinkDtoSchema).optional(),
  independentVerificationSummary: z.string().trim().min(1),
  architectureTraceability: StoryArchitectureTraceabilityDtoSchema.optional(),
  sharedDesignRefs: StorySharedDesignRefsDtoSchema.optional(),
  uiDesignRefs: StoryUiDesignRefsDtoSchema.optional(),
  postSeedOnly: z.boolean().optional()
});

export const UncoveredRequirementReportDtoSchema = z.object({
  requirementRevisionId: NonEmptyIdSchema,
  reason: z.string().trim().min(1),
  blocking: z.boolean()
});

export const SliceSplitDecisionDtoSchema = z.object({
  originalSliceKey: NonEmptyIdSchema,
  resultingSliceKeys: z.array(NonEmptyIdSchema),
  rationale: z.string().trim().min(1)
});

export const EpicDecompositionPlanDtoSchema = z.object({
  strategy: StorySetSlicingStrategySchema,
  slicingRationale: z.string().trim().min(1),
  slices: z.array(EpicStorySliceSpecDtoSchema),
  uncoveredRequirements: z.array(UncoveredRequirementReportDtoSchema),
  excludedOperatorSeedTaskIds: z.array(NonEmptyIdSchema),
  splitDecisions: z.array(SliceSplitDecisionDtoSchema),
  executionOrder: z.array(NonEmptyIdSchema).optional()
});

export const PromotedStorySnapshotDtoSchema = z.object({
  storyId: NonEmptyIdSchema,
  version: z.number().int().positive(),
  normativeContentHash: Sha256DtoSchema
});

export const StagedCompiledStoryDtoSchema = z.object({
  sliceKey: NonEmptyIdSchema,
  storyId: NonEmptyIdSchema,
  projectionId: NonEmptyIdSchema,
  sliceInputDigest: Sha256DtoSchema,
  status: StagedStoryStatusSchema,
  story: StoryDtoSchema.optional(),
  contentHash: Sha256DtoSchema.optional(),
  normativeContentHash: Sha256DtoSchema.optional(),
  provider: z.string().trim().min(1).optional(),
  model: z.string().trim().min(1).optional(),
  attemptCount: z.number().int().nonnegative(),
  repairsNeeded: z.number().int().nonnegative(),
  declaredBaselineId: NonEmptyIdSchema.optional(),
  declaredRequirementRevisionIds: z.array(NonEmptyIdSchema),
  declaredPolicyConstraintRevisionIds: z.array(NonEmptyIdSchema),
  declaredEngineeringDecisionIds: z.array(NonEmptyIdSchema),
  validationErrors: z.array(z.string()),
  verifiedAt: InstantDtoSchema.optional()
});

export const StorySetCoverageReportDtoSchema = z.object({
  inScopeRequirementRevisionIds: z.array(NonEmptyIdSchema),
  assignedRequirementRevisionIds: z.array(NonEmptyIdSchema),
  uncoveredRequirementRevisionIds: z.array(NonEmptyIdSchema),
  silentScopeExpansionIds: z.array(NonEmptyIdSchema),
  overlappingRequirementIds: z.array(NonEmptyIdSchema),
  coveredUiScreens: z.array(NonEmptyIdSchema),
  uncoveredUiScreens: z.array(NonEmptyIdSchema),
  uncoveredUiStates: z.array(NonEmptyIdSchema),
  coveragePercentage: z.number().min(0).max(100),
  isComplete: z.boolean()
});

export const StorySetValidationIssueDtoSchema = z.object({
  code: NonEmptyIdSchema,
  severity: z.enum(['error', 'warning']),
  message: z.string().trim().min(1),
  sliceKey: NonEmptyIdSchema.optional(),
  storyId: NonEmptyIdSchema.optional(),
  refId: NonEmptyIdSchema.optional()
});

export const StorySetValidationReportDtoSchema = z.object({
  isValid: z.boolean(),
  issues: z.array(StorySetValidationIssueDtoSchema),
  validatedAt: InstantDtoSchema
});

export const EpicStorySetApprovalRecordDtoSchema = z.object({
  actorId: NonEmptyIdSchema,
  actorType: z.literal('human'),
  actorRole: z.string().trim().min(1).optional(),
  approvedAt: InstantDtoSchema,
  rationale: z.string().trim().min(1).optional()
});

export const EpicStorySetRevisionDtoSchema = z.object({
  id: NonEmptyIdSchema,
  storySetId: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema,
  candidateId: NonEmptyIdSchema,
  revisionNumber: z.number().int().positive(),
  supersedesRevisionId: NonEmptyIdSchema.optional(),
  supersededByRevisionId: NonEmptyIdSchema.optional(),
  status: EpicStorySetStatusSchema,
  authorityClassification: StorySetAuthorityClassificationSchema,
  promotionStatus: StorySetPromotionStatusSchema,
  promotedStoryIds: z.array(NonEmptyIdSchema),
  promotedStorySnapshots: z.array(PromotedStorySnapshotDtoSchema).optional(),
  executionOrder: z.array(NonEmptyIdSchema).optional(),
  pinnedInputs: StorySetPinnedInputsDtoSchema,
  storySetInputDigest: Sha256DtoSchema,
  decompositionPlan: EpicDecompositionPlanDtoSchema,
  decompositionPlanDigest: Sha256DtoSchema,
  stagedStories: z.array(StagedCompiledStoryDtoSchema),
  stagedStoriesDigest: Sha256DtoSchema,
  coverageReport: StorySetCoverageReportDtoSchema,
  validationReport: StorySetValidationReportDtoSchema,
  storySetContentDigest: Sha256DtoSchema,
  staleReasons: z.array(z.string()),
  approvalRecord: EpicStorySetApprovalRecordDtoSchema.optional(),
  createdAt: InstantDtoSchema,
  updatedAt: InstantDtoSchema
});

export const StorySetLiveReportDtoSchema = z.object({
  exists: z.boolean(),
  isApproved: z.boolean(),
  isStale: z.boolean(),
  staleReasons: z.array(z.string()),
  isPartialOrInvalid: z.boolean(),
  uncoveredCount: z.number().int().nonnegative(),
  hasOverlapOrOversized: z.boolean(),
  blockerMessages: z.array(z.string())
});

export const CompileEpicStorySetRequestDtoSchema = z.object({
  forceRecompile: z.boolean().optional()
});

export const CompileEpicStorySetResponseDtoSchema = z.object({
  storySetRevision: EpicStorySetRevisionDtoSchema,
  liveReport: StorySetLiveReportDtoSchema,
  reusedExisting: z.boolean()
});

export const GetEpicStorySetResponseDtoSchema = z.object({
  latestRevision: EpicStorySetRevisionDtoSchema.optional(),
  revisions: z.array(EpicStorySetRevisionDtoSchema),
  liveReport: StorySetLiveReportDtoSchema.optional()
});

export const ApproveEpicStorySetRequestDtoSchema = z.object({
  expectedStorySetContentDigest: Sha256DtoSchema,
  rationale: z.string().trim().min(1).max(2000).optional()
});

export const ApproveEpicStorySetResponseDtoSchema = z.object({
  storySetRevision: EpicStorySetRevisionDtoSchema,
  liveReport: StorySetLiveReportDtoSchema,
  promotedStoryIds: z.array(NonEmptyIdSchema),
  candidate: EpicCompilationCandidateDtoSchema.optional()
});

export const EpicCompilationCandidateDetailResponseDtoSchema = z.object({
  candidate: EpicCompilationCandidateDtoSchema,
  job: BackgroundJobDtoSchema,
  attempts: z.array(BackgroundJobAttemptDtoSchema),
  invalidatedStages: z.array(EpicCompilationStageKeySchema).optional(),
  latestBehavioralSpec: EpicBehavioralSpecRevisionDtoSchema.optional(),
  behavioralSpecReadiness: EpicBehavioralSpecReadinessReportDtoSchema.optional(),
  behavioralSpecStaleness: EpicBehavioralSpecStalenessReportDtoSchema.optional(),
  latestArchitectureFoundation: EpicArchitectureFoundationRevisionDtoSchema.optional(),
  architectureFoundationReadiness: ArchitectureFoundationReadinessReportDtoSchema.optional(),
  architectureFoundationStaleness: ArchitectureFoundationStalenessReportDtoSchema.optional(),
  latestSeedEvidence: GreenfieldSeedEvidenceDtoSchema.optional(),
  latestSharedSolutionDesign: EpicSharedSolutionDesignRevisionDtoSchema.optional(),
  sharedSolutionDesignReadiness: SharedSolutionDesignReadinessReportDtoSchema.optional(),
  sharedSolutionDesignStaleness: SharedSolutionDesignStalenessReportDtoSchema.optional(),
  latestDesignBrief: EpicDesignBriefRevisionDtoSchema.optional(),
  latestVisualIntentContract: EpicVisualIntentContractRevisionDtoSchema.optional(),
  visualIntentContractLiveReport: VisualIntentContractLiveReportDtoSchema.optional(),
  latestConditionalArtifactPlan: EpicConditionalArtifactPlanRevisionDtoSchema.optional(),
  conditionalArtifactPlanLiveReport: ConditionalArtifactPlanLiveReportDtoSchema.optional(),
  latestStorySet: EpicStorySetRevisionDtoSchema.optional(),
  storySetLiveReport: StorySetLiveReportDtoSchema.optional(),
  latestIndependentReview: z.lazy(() => EpicIndependentReviewDtoSchema).optional(),
  independentReviewLiveReport: z.lazy(() => IndependentReviewLiveReportDtoSchema).optional(),
  latestAcceptanceContract: z.lazy(() => EpicAcceptanceContractRevisionDtoSchema).optional(),
  acceptanceContractLiveReport: z.lazy(() => AcceptanceContractLiveReportDtoSchema).optional(),
  candidateDigestManifest: z.lazy(() => CandidateDigestManifestDtoSchema).optional(),
  approvalEvaluation: z.lazy(() => EpicCandidateApprovalEvaluationDtoSchema).optional(),
  approvalHistory: z.array(z.lazy(() => EpicCandidateApprovalRecordDtoSchema)).optional()
});

export const EpicReviewStatusSchema = z.enum(EPIC_REVIEW_STATUSES);
export const EpicReviewConvergenceStatusSchema = z.enum(EPIC_REVIEW_CONVERGENCE_STATUSES);
export const EpicReviewFindingOriginSchema = z.enum(EPIC_REVIEW_FINDING_ORIGINS);
export const EpicReviewVisualEvidenceModeSchema = z.enum(EPIC_REVIEW_VISUAL_EVIDENCE_MODES);
export const EpicReviewFindingCategorySchema = z.enum(EPIC_REVIEW_FINDING_CATEGORIES);
export const EpicReviewFindingSeveritySchema = z.enum(EPIC_REVIEW_FINDING_SEVERITIES);
export const EpicReviewFindingMaterialitySchema = z.enum(EPIC_REVIEW_FINDING_MATERIALITIES);
export const EpicRemediationEligibilitySchema = z.enum(EPIC_REMEDIATION_ELIGIBILITIES);
export const EpicReviewFindingStatusSchema = z.enum(EPIC_REVIEW_FINDING_STATUSES);
export const EpicReviewEscalationStatusSchema = z.enum(EPIC_REVIEW_ESCALATION_STATUSES);
export const EpicReviewEscalationDispositionSchema = z.enum(EPIC_REVIEW_ESCALATION_DISPOSITIONS);

export const EpicReviewFindingEvidenceDtoSchema = z.object({
  artifactKind: NonEmptyIdSchema,
  artifactId: NonEmptyIdSchema,
  fieldPath: NonEmptyIdSchema.optional(),
  excerpt: z.string(),
  visualInspectionRecordId: NonEmptyIdSchema.optional(),
  confirmedObservationId: NonEmptyIdSchema.optional(),
  designAssetContentHash: NonEmptyIdSchema.optional()
});

export const EpicReviewFindingDtoSchema = z.object({
  id: NonEmptyIdSchema,
  fingerprint: Sha256DtoSchema,
  category: EpicReviewFindingCategorySchema,
  origin: EpicReviewFindingOriginSchema,
  visualEvidenceMode: EpicReviewVisualEvidenceModeSchema,
  ruleCode: NonEmptyIdSchema,
  severity: EpicReviewFindingSeveritySchema,
  materiality: EpicReviewFindingMaterialitySchema,
  remediationEligibility: EpicRemediationEligibilitySchema,
  status: EpicReviewFindingStatusSchema,
  title: z.string().trim().min(1),
  description: z.string().trim().min(1),
  evidence: z.array(EpicReviewFindingEvidenceDtoSchema),
  targetStoryIds: z.array(NonEmptyIdSchema),
  targetSliceKeys: z.array(NonEmptyIdSchema),
  targetRequirementRevisionIds: z.array(NonEmptyIdSchema),
  targetScreenIds: z.array(NonEmptyIdSchema),
  targetPolicyRuleKeys: z.array(NonEmptyIdSchema),
  recommendedAction: z.string().trim().min(1),
  firstDetectedAttemptNumber: z.number().int().positive(),
  lastDetectedAttemptNumber: z.number().int().positive(),
  occurrenceCount: z.number().int().positive()
});

export const EpicReviewAttemptDtoSchema = z.object({
  id: NonEmptyIdSchema,
  attemptNumber: z.number().int().positive(),
  storySetRevisionId: NonEmptyIdSchema,
  storySetContentDigest: Sha256DtoSchema,
  freshInvocationMarker: NonEmptyIdSchema,
  generatorVerdictExcluded: z.literal(true),
  provider: z.string().trim().min(1).optional(),
  model: z.string().trim().min(1).optional(),
  deterministicFindingCount: z.number().int().nonnegative(),
  semanticFindingCount: z.number().int().nonnegative(),
  openBlockingCount: z.number().int().nonnegative(),
  findingFingerprints: z.array(Sha256DtoSchema),
  executedAt: InstantDtoSchema
});

export const EpicRemediationOperationDtoSchema = z.object({
  operationKind: z.enum([
    'add-foundation-prerequisite',
    'populate-design-ref',
    'add-boundary-ac',
    'strip-scope-creep',
    'repair-story-ac',
    'other-in-scope-repair'
  ]),
  targetSliceKey: NonEmptyIdSchema,
  targetStoryId: NonEmptyIdSchema,
  description: z.string().trim().min(1),
  findingFingerprints: z.array(Sha256DtoSchema)
});

export const EpicRemediationAttemptDtoSchema = z.object({
  id: NonEmptyIdSchema,
  attemptNumber: z.number().int().positive(),
  sourceStorySetRevisionId: NonEmptyIdSchema,
  targetStorySetRevisionId: NonEmptyIdSchema,
  targetedFindingFingerprints: z.array(Sha256DtoSchema),
  operations: z.array(EpicRemediationOperationDtoSchema),
  authorityGuardPassed: z.literal(true),
  provider: z.string().trim().min(1).optional(),
  model: z.string().trim().min(1).optional(),
  executedAt: InstantDtoSchema
});

export const EpicReviewEscalationDtoSchema = z.object({
  id: NonEmptyIdSchema,
  reason: z.enum([
    'material-conflict',
    'nonconvergent-repeated-findings',
    'remediation-exhausted',
    'founder-decision-required'
  ]),
  summary: z.string().trim().min(1),
  linkedFindingIds: z.array(NonEmptyIdSchema),
  linkedFindingFingerprints: z.array(Sha256DtoSchema),
  waivableByFounderDecision: z.boolean(),
  status: EpicReviewEscalationStatusSchema,
  disposition: EpicReviewEscalationDispositionSchema.optional(),
  resolvedBy: NonEmptyIdSchema.optional(),
  resolvedAt: InstantDtoSchema.optional(),
  resolutionRationale: z.string().trim().min(1).optional()
});

export const EpicReviewPinnedInputsDtoSchema = z.object({
  approvedBaselineId: NonEmptyIdSchema,
  approvedBaselineDigest: Sha256DtoSchema,
  inScopeRequirementRevisionIds: z.array(NonEmptyIdSchema),
  behavioralSpecRevisionId: NonEmptyIdSchema.optional(),
  behavioralSpecDigest: Sha256DtoSchema.optional(),
  architecturePolicyRevisionId: NonEmptyIdSchema.optional(),
  architecturePolicyDigest: Sha256DtoSchema.optional(),
  effectivePolicyDigest: Sha256DtoSchema.optional(),
  architectureFoundationRevisionId: NonEmptyIdSchema.optional(),
  architectureFoundationDigest: Sha256DtoSchema.optional(),
  sharedSolutionDesignRevisionId: NonEmptyIdSchema.optional(),
  sharedSolutionDesignDigest: Sha256DtoSchema.optional(),
  visualIntentContractRevisionId: NonEmptyIdSchema.optional(),
  visualIntentContractDigest: Sha256DtoSchema.optional(),
  conditionalArtifactPlanRevisionId: NonEmptyIdSchema.optional(),
  conditionalArtifactPlanDigest: Sha256DtoSchema.optional(),
  designBranchMode: EpicDesignBranchModeSchema,
  designRequired: z.boolean(),
  repositorySnapshotId: NonEmptyIdSchema.optional(),
  repositoryCommitSha: NonEmptyIdSchema.optional()
});

export const EpicIndependentReviewDtoSchema = z.object({
  id: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema,
  candidateId: NonEmptyIdSchema,
  scope: z.object({
    productId: NonEmptyIdSchema,
    initiativeId: NonEmptyIdSchema
  }),
  reviewNumber: z.number().int().positive(),
  supersedesReviewId: NonEmptyIdSchema.optional(),
  idempotencyKey: NonEmptyIdSchema.optional(),
  storySetId: NonEmptyIdSchema,
  initialStorySetRevisionId: NonEmptyIdSchema,
  initialStorySetContentDigest: Sha256DtoSchema,
  initialReviewInputDigest: Sha256DtoSchema,
  finalStorySetRevisionId: NonEmptyIdSchema,
  finalStorySetContentDigest: Sha256DtoSchema,
  finalReviewInputDigest: Sha256DtoSchema,
  remediatedStorySetRevisionIds: z.array(NonEmptyIdSchema),
  pinnedInputs: EpicReviewPinnedInputsDtoSchema,
  pinnedVisualInspectionRecordIds: z.array(NonEmptyIdSchema),
  pinnedConfirmedObservationIds: z.array(NonEmptyIdSchema),
  maxRemediationAttempts: z.number().int().min(0).max(MAX_EPIC_REMEDIATION_ATTEMPTS_HARD_CAP),
  status: EpicReviewStatusSchema,
  convergenceStatus: EpicReviewConvergenceStatusSchema,
  reviewAttempts: z.array(EpicReviewAttemptDtoSchema),
  findings: z.array(EpicReviewFindingDtoSchema),
  remediationAttempts: z.array(EpicRemediationAttemptDtoSchema),
  escalations: z.array(EpicReviewEscalationDtoSchema),
  reviewContentDigest: Sha256DtoSchema,
  createdBy: NonEmptyIdSchema,
  createdAt: InstantDtoSchema,
  updatedAt: InstantDtoSchema
});

export const IndependentReviewLiveReportDtoSchema = z.object({
  exists: z.boolean(),
  isPassed: z.boolean(),
  isStale: z.boolean(),
  staleReasons: z.array(z.string()),
  openBlockingFindingsCount: z.number().int().nonnegative(),
  openEscalationsCount: z.number().int().nonnegative(),
  awaitingRerunEscalationsCount: z.number().int().nonnegative(),
  isRemediationExhausted: z.boolean(),
  blockerMessages: z.array(z.string())
});

export const RunIndependentEpicReviewRequestDtoSchema = z.object({
  forceRerun: z.boolean().optional(),
  maxRemediationAttempts: z
    .number()
    .int()
    .min(0)
    .max(MAX_EPIC_REMEDIATION_ATTEMPTS_HARD_CAP)
    .optional(),
  idempotencyKey: NonEmptyIdSchema.optional()
});

export const RunIndependentEpicReviewResponseDtoSchema = z.object({
  review: EpicIndependentReviewDtoSchema,
  liveReport: IndependentReviewLiveReportDtoSchema,
  reusedExisting: z.boolean(),
  latestStorySet: EpicStorySetRevisionDtoSchema.optional()
});

export const GetIndependentEpicReviewResponseDtoSchema = z.object({
  latestReview: EpicIndependentReviewDtoSchema.optional(),
  reviews: z.array(EpicIndependentReviewDtoSchema),
  liveReport: IndependentReviewLiveReportDtoSchema.optional()
});

export const ResolveIndependentReviewEscalationRequestDtoSchema = z.object({
  disposition: EpicReviewEscalationDispositionSchema,
  rationale: z.string().trim().min(1).max(2000)
});

export const ResolveIndependentReviewEscalationResponseDtoSchema = z.object({
  review: EpicIndependentReviewDtoSchema,
  liveReport: IndependentReviewLiveReportDtoSchema,
  candidate: EpicCompilationCandidateDtoSchema.optional()
});

// ============================================================================
// Epic Acceptance Contract, Final Integration Story & Founder Approval (#146)
// ============================================================================

export const EpicAcceptanceContractStatusSchema = z.enum(EPIC_ACCEPTANCE_CONTRACT_STATUSES);
export const EpicAcceptanceOutcomeCategorySchema = z.enum(EPIC_ACCEPTANCE_OUTCOME_CATEGORIES);
export const FinalIntegrationGenerationModeSchema = z.enum(FINAL_INTEGRATION_GENERATION_MODES);
export const EpicCandidateApprovalRecordStatusSchema = z.enum(
  EPIC_CANDIDATE_APPROVAL_RECORD_STATUSES
);
export const EpicCandidateApprovalDispositionSchema = z.enum(EPIC_CANDIDATE_APPROVAL_DISPOSITIONS);

export const EpicAcceptanceContractPinnedInputsDtoSchema = z.object({
  approvedBaselineId: NonEmptyIdSchema,
  approvedBaselineDigest: Sha256DtoSchema,
  inScopeRequirementRevisionIds: z.array(NonEmptyIdSchema),
  pinnedSourceRevisionIds: z.array(NonEmptyIdSchema),
  pinnedDecisionRefs: z.array(PinnedDecisionRevisionRefDtoSchema),
  contextManifestId: NonEmptyIdSchema.optional(),
  contextManifestHash: Sha256DtoSchema.optional(),
  compilationTarget: EpicCompilationTargetDtoSchema,
  behavioralSpecRevisionId: NonEmptyIdSchema.optional(),
  behavioralSpecDigest: Sha256DtoSchema.optional(),
  architecturePolicyRevisionId: NonEmptyIdSchema.optional(),
  architecturePolicyDigest: Sha256DtoSchema.optional(),
  effectivePolicyDigest: Sha256DtoSchema.optional(),
  approvedExceptionRefs: z.array(ArchitecturePolicyExceptionRefDtoSchema),
  architectureFoundationRevisionId: NonEmptyIdSchema.optional(),
  architectureFoundationDigest: Sha256DtoSchema.optional(),
  sharedSolutionDesignRevisionId: NonEmptyIdSchema.optional(),
  sharedSolutionDesignDigest: Sha256DtoSchema.optional(),
  designBranchMode: EpicDesignBranchModeSchema,
  designRequired: z.boolean(),
  visualIntentContractRevisionId: NonEmptyIdSchema.optional(),
  visualIntentContractDigest: Sha256DtoSchema.optional(),
  productDesignSystemRevisionId: NonEmptyIdSchema.optional(),
  productDesignSystemDigest: Sha256DtoSchema.optional(),
  initiativeDesignPackageRevisionId: NonEmptyIdSchema.optional(),
  initiativeDesignPackageDigest: Sha256DtoSchema.optional(),
  approvedVisualAssetHashes: z.array(Sha256DtoSchema),
  conditionalArtifactPlanRevisionId: NonEmptyIdSchema.optional(),
  conditionalArtifactPlanDigest: Sha256DtoSchema.optional(),
  validatedArtifactHashes: z.array(Sha256DtoSchema),
  storySetId: NonEmptyIdSchema,
  storySetRevisionId: NonEmptyIdSchema,
  storySetContentDigest: Sha256DtoSchema,
  orderedImplementationStoryIds: z.array(NonEmptyIdSchema),
  orderedImplementationStoryHashes: z.array(
    z.object({
      storyId: NonEmptyIdSchema,
      normativeContentHash: Sha256DtoSchema
    })
  ),
  independentReviewId: NonEmptyIdSchema,
  independentReviewDigest: Sha256DtoSchema
});

export const EpicMeasurableOutcomeDtoSchema = z.object({
  outcomeId: NonEmptyIdSchema,
  category: EpicAcceptanceOutcomeCategorySchema,
  title: z.string().trim().min(1),
  statement: z.string().trim().min(1),
  measurableTarget: z.string().trim().min(1),
  verificationMethod: z.string().trim().min(1),
  requirementRevisionIds: z.array(NonEmptyIdSchema),
  coveringStoryIds: z.array(NonEmptyIdSchema)
});

export const EpicEndToEndJourneyCheckDtoSchema = z.object({
  journeyId: NonEmptyIdSchema,
  title: z.string().trim().min(1),
  description: z.string().trim().min(1),
  participatingStoryIds: z.array(NonEmptyIdSchema),
  terminalStoryIds: z.array(NonEmptyIdSchema),
  requirementRevisionIds: z.array(NonEmptyIdSchema),
  expectedEndToEndOutcome: z.string().trim().min(1),
  verificationMethod: z.string().trim().min(1)
});

export const EpicSharedContractCheckDtoSchema = z.object({
  contractKey: NonEmptyIdSchema,
  producerStoryIds: z.array(NonEmptyIdSchema),
  consumerStoryIds: z.array(NonEmptyIdSchema),
  verificationStatement: z.string().trim().min(1),
  sharedSolutionDesignRevisionId: NonEmptyIdSchema.optional(),
  sharedSolutionDesignDigest: Sha256DtoSchema.optional()
});

export const EpicFailureRegressionCheckDtoSchema = z.object({
  checkId: NonEmptyIdSchema,
  category: z.enum(['authorization', 'validation', 'error-handling', 'concurrency', 'regression']),
  trigger: z.string().trim().min(1),
  expectedBehavior: z.string().trim().min(1),
  requirementRevisionIds: z.array(NonEmptyIdSchema),
  verificationMethod: z.string().trim().min(1)
});

export const EpicSeedEvidenceBindingDtoSchema = z.object({
  seedEvidenceId: NonEmptyIdSchema,
  commitSha: z.string().trim().min(7),
  repositorySnapshotId: NonEmptyIdSchema,
  observedRepositoryFacts: z.array(z.string()),
  operatorAttestations: z.array(z.string()),
  claimsActualGateExecution: z.literal(false)
});

export const EpicArchitectureVerificationContractDtoSchema = z.object({
  applicable: z.boolean(),
  policyRevisionId: NonEmptyIdSchema.optional(),
  policyDigest: Sha256DtoSchema.optional(),
  effectivePolicyDigest: Sha256DtoSchema.optional(),
  architectureFoundationRevisionId: NonEmptyIdSchema.optional(),
  architectureFoundationDigest: Sha256DtoSchema.optional(),
  adrKeys: z.array(NonEmptyIdSchema),
  approvedExceptionRefs: z.array(ArchitecturePolicyExceptionRefDtoSchema),
  domainInvariants: z.array(z.string()),
  boundaryChecks: z.array(z.string()),
  seedEvidenceBinding: EpicSeedEvidenceBindingDtoSchema.optional(),
  verificationProtocol: z.string().trim().min(1)
});

export const EpicVisualViewportStateTargetDtoSchema = z.object({
  screenId: NonEmptyIdSchema,
  route: z.string().trim().min(1),
  viewport: z.string().trim().min(1),
  states: z.array(NonEmptyIdSchema),
  assetHashes: z.array(Sha256DtoSchema)
});

export const EpicVisualStoryScreenMappingDtoSchema = z.object({
  storyId: NonEmptyIdSchema,
  screenIds: z.array(NonEmptyIdSchema),
  coveredStates: z.array(NonEmptyIdSchema)
});

export const EpicVisualVerificationContractDtoSchema = z.discriminatedUnion('applicable', [
  z.object({
    applicable: z.literal(false),
    rationale: z.string().trim().min(1)
  }),
  z.object({
    applicable: z.literal(true),
    visualIntentContractRevisionId: NonEmptyIdSchema,
    visualIntentContractDigest: Sha256DtoSchema,
    productDesignSystemRevisionId: NonEmptyIdSchema.optional(),
    productDesignSystemDigest: Sha256DtoSchema.optional(),
    initiativeDesignPackageRevisionId: NonEmptyIdSchema.optional(),
    initiativeDesignPackageDigest: Sha256DtoSchema.optional(),
    approvedAssetHashes: z.array(Sha256DtoSchema),
    screenViewportStateTargets: z.array(EpicVisualViewportStateTargetDtoSchema),
    storyScreenMappings: z.array(EpicVisualStoryScreenMappingDtoSchema),
    screenshotComparisonProtocol: z.string().trim().min(1),
    claimsHumanVisualSignOff: z.literal(false)
  })
]);

export const FinalIntegrationStorySpecDtoSchema = z.object({
  story: StoryDtoSchema,
  terminalPrerequisiteStoryIds: z.array(NonEmptyIdSchema),
  prerequisiteLinks: z.array(StoryPrerequisiteLinkDtoSchema),
  combinedExecutionOrder: z.array(NonEmptyIdSchema),
  normativeContentHash: Sha256DtoSchema,
  generationMode: FinalIntegrationGenerationModeSchema
});

export const EpicAcceptanceContractRevisionDtoSchema = z.object({
  id: NonEmptyIdSchema,
  contractId: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema,
  candidateId: NonEmptyIdSchema,
  scope: z.object({
    kind: z.literal('initiative'),
    productId: NonEmptyIdSchema,
    initiativeId: NonEmptyIdSchema
  }),
  revisionNumber: z.number().int().positive(),
  supersedesRevisionId: NonEmptyIdSchema.optional(),
  idempotencyKey: NonEmptyIdSchema.optional(),
  status: EpicAcceptanceContractStatusSchema,
  pinnedInputs: EpicAcceptanceContractPinnedInputsDtoSchema,
  measurableOutcomes: z.array(EpicMeasurableOutcomeDtoSchema),
  endToEndJourneys: z.array(EpicEndToEndJourneyCheckDtoSchema),
  sharedContractVerifications: z.array(EpicSharedContractCheckDtoSchema),
  failureAndRegressionChecks: z.array(EpicFailureRegressionCheckDtoSchema),
  architectureVerification: EpicArchitectureVerificationContractDtoSchema,
  visualVerification: EpicVisualVerificationContractDtoSchema,
  finalIntegrationStory: FinalIntegrationStorySpecDtoSchema,
  acceptanceContractDigest: Sha256DtoSchema,
  createdAt: InstantDtoSchema,
  createdBy: NonEmptyIdSchema
});

export const CandidateDigestManifestDtoSchema = z.object({
  schemaVersion: z.literal(1),
  scope: z.object({
    productId: NonEmptyIdSchema,
    initiativeId: NonEmptyIdSchema,
    candidateId: NonEmptyIdSchema,
    candidateVersion: z.number().int().positive()
  }),
  baseline: z.object({
    approvedBaselineId: NonEmptyIdSchema,
    approvedBaselineDigest: Sha256DtoSchema,
    inScopeRequirementRevisionIds: z.array(NonEmptyIdSchema)
  }),
  inputSnapshots: z.object({
    inputDigest: Sha256DtoSchema,
    contextManifestId: NonEmptyIdSchema.optional(),
    contextManifestHash: Sha256DtoSchema.optional(),
    pinnedSourceRevisions: z.array(PinnedSourceRevisionRefDtoSchema),
    pinnedDecisionRevisions: z.array(PinnedDecisionRevisionRefDtoSchema),
    target: EpicCompilationTargetDtoSchema
  }),
  architecture: z.object({
    policyRevisionId: NonEmptyIdSchema.optional(),
    policyDigest: Sha256DtoSchema.optional(),
    effectivePolicyDigest: Sha256DtoSchema.optional(),
    approvedExceptionRefs: z.array(ArchitecturePolicyExceptionRefDtoSchema),
    foundationRevisionId: NonEmptyIdSchema.optional(),
    foundationDigest: Sha256DtoSchema.optional(),
    adrKeys: z.array(NonEmptyIdSchema),
    seedEvidence: z
      .object({
        seedEvidenceId: NonEmptyIdSchema,
        commitSha: z.string().trim().min(7),
        repositorySnapshotId: NonEmptyIdSchema,
        verificationSummary: z.string()
      })
      .optional()
  }),
  design: z.object({
    behavioralSpecRevisionId: NonEmptyIdSchema.optional(),
    behavioralSpecDigest: Sha256DtoSchema.optional(),
    sharedSolutionDesignRevisionId: NonEmptyIdSchema.optional(),
    sharedSolutionDesignDigest: Sha256DtoSchema.optional(),
    designBranchMode: EpicDesignBranchModeSchema,
    designRequired: z.boolean(),
    visualIntentContractRevisionId: NonEmptyIdSchema.optional(),
    visualIntentContractDigest: Sha256DtoSchema.optional(),
    productDesignSystemRevisionId: NonEmptyIdSchema.optional(),
    productDesignSystemDigest: Sha256DtoSchema.optional(),
    productDesignSystemArtifactId: NonEmptyIdSchema.optional(),
    initiativeDesignPackageRevisionId: NonEmptyIdSchema.optional(),
    initiativeDesignPackageDigest: Sha256DtoSchema.optional(),
    initiativeDesignPackageArtifactId: NonEmptyIdSchema.optional(),
    approvedAssetHashes: z.array(Sha256DtoSchema),
    storyDesignMappings: z.array(EpicVisualStoryScreenMappingDtoSchema)
  }),
  artifacts: z.object({
    conditionalArtifactPlanRevisionId: NonEmptyIdSchema.optional(),
    conditionalArtifactPlanDigest: Sha256DtoSchema.optional(),
    validatedArtifactHashes: z.array(Sha256DtoSchema)
  }),
  storySet: z.object({
    storySetId: NonEmptyIdSchema,
    storySetRevisionId: NonEmptyIdSchema,
    storySetContentDigest: Sha256DtoSchema,
    orderedImplementationStories: z.array(
      z.object({
        storyId: NonEmptyIdSchema,
        normativeContentHash: Sha256DtoSchema
      })
    )
  }),
  independentReview: z.object({
    reviewId: NonEmptyIdSchema,
    reviewContentDigest: Sha256DtoSchema,
    finalStorySetRevisionId: NonEmptyIdSchema,
    status: NonEmptyIdSchema
  }),
  acceptanceContract: z.object({
    contractRevisionId: NonEmptyIdSchema,
    acceptanceContractDigest: Sha256DtoSchema,
    finalIntegrationStoryId: NonEmptyIdSchema,
    finalIntegrationStoryNormativeHash: Sha256DtoSchema,
    combinedExecutionOrder: z.array(NonEmptyIdSchema)
  })
});

export const AcceptanceContractLiveReportDtoSchema = z.object({
  exists: z.boolean(),
  isValid: z.boolean(),
  isStale: z.boolean(),
  staleReasons: z.array(z.string()),
  validationErrors: z.array(z.string()),
  missingTerminalDeps: z.boolean(),
  finalIntegrationStoryInvalid: z.boolean(),
  uncoveredVisualRequirementsCount: z.number().int().nonnegative()
});

export const SeedEvidenceConfirmationDtoSchema = z.object({
  seedEvidenceId: NonEmptyIdSchema,
  commitSha: z.string().trim().min(7),
  confirmedAt: InstantDtoSchema,
  attestationNote: z.string().trim().min(1)
});

export const EpicCandidateApprovalRecordDtoSchema = z.object({
  id: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema,
  candidateId: NonEmptyIdSchema,
  candidateVersion: z.number().int().positive(),
  candidateDigest: Sha256DtoSchema,
  digestManifest: CandidateDigestManifestDtoSchema,
  acceptanceContractRevisionId: NonEmptyIdSchema,
  acceptanceContractDigest: Sha256DtoSchema,
  seedEvidenceConfirmation: SeedEvidenceConfirmationDtoSchema.optional(),
  actor: ApprovalActorDtoSchema,
  decidedAt: InstantDtoSchema,
  rationale: z.string().trim().min(1),
  status: EpicCandidateApprovalRecordStatusSchema,
  supersedesApprovalId: NonEmptyIdSchema.optional(),
  revocation: ApprovalRevocationDtoSchema.optional()
});

export const EpicCandidateApprovalEvaluationDtoSchema = z.object({
  disposition: EpicCandidateApprovalDispositionSchema,
  isApprovedForExecution: z.boolean(),
  staleReasons: z.array(z.string()),
  activeApproval: EpicCandidateApprovalRecordDtoSchema.optional(),
  latestApproval: EpicCandidateApprovalRecordDtoSchema.optional(),
  evaluatedAt: InstantDtoSchema
});

export const CompileEpicAcceptanceContractRequestDtoSchema = z.object({
  forceRecompile: z.boolean().optional(),
  idempotencyKey: NonEmptyIdSchema.optional()
});

export const CompileEpicAcceptanceContractResponseDtoSchema = z.object({
  acceptanceContract: EpicAcceptanceContractRevisionDtoSchema,
  liveReport: AcceptanceContractLiveReportDtoSchema,
  readiness: EpicCompilationReadinessReportDtoSchema,
  candidateDigest: Sha256DtoSchema,
  digestManifest: CandidateDigestManifestDtoSchema,
  reusedExisting: z.boolean(),
  candidate: EpicCompilationCandidateDtoSchema.optional()
});

export const GetEpicAcceptanceContractResponseDtoSchema = z.object({
  latestAcceptanceContract: EpicAcceptanceContractRevisionDtoSchema.optional(),
  revisions: z.array(EpicAcceptanceContractRevisionDtoSchema),
  liveReport: AcceptanceContractLiveReportDtoSchema.optional(),
  readiness: EpicCompilationReadinessReportDtoSchema,
  candidateDigest: Sha256DtoSchema.optional(),
  digestManifest: CandidateDigestManifestDtoSchema.optional(),
  approvalEvaluation: EpicCandidateApprovalEvaluationDtoSchema,
  approvalHistory: z.array(EpicCandidateApprovalRecordDtoSchema)
});

export const ApproveEpicCandidateRequestDtoSchema = z.object({
  expectedCandidateVersion: z.number().int().positive(),
  expectedCandidateDigest: Sha256DtoSchema,
  expectedAcceptanceContractRevisionId: NonEmptyIdSchema,
  expectedAcceptanceContractDigest: Sha256DtoSchema,
  rationale: z.string().trim().min(1).max(2000),
  confirmSeedEvidenceAttestation: z.boolean().optional(),
  seedAttestationNote: z.string().trim().max(1000).optional()
});

export const ApproveEpicCandidateResponseDtoSchema = z.object({
  approval: EpicCandidateApprovalRecordDtoSchema,
  approvalEvaluation: EpicCandidateApprovalEvaluationDtoSchema,
  readiness: EpicCompilationReadinessReportDtoSchema,
  candidate: EpicCompilationCandidateDtoSchema
});

export const RevokeEpicCandidateApprovalRequestDtoSchema = z.object({
  rationale: z.string().trim().min(1).max(2000)
});

export const RevokeEpicCandidateApprovalResponseDtoSchema = z.object({
  approval: EpicCandidateApprovalRecordDtoSchema,
  approvalEvaluation: EpicCandidateApprovalEvaluationDtoSchema,
  candidate: EpicCompilationCandidateDtoSchema
});

export const ListEpicCandidateApprovalsResponseDtoSchema = z.object({
  approvalEvaluation: EpicCandidateApprovalEvaluationDtoSchema,
  approvals: z.array(EpicCandidateApprovalRecordDtoSchema)
});

// ---------------------------------------------------------------------------
// Issue #147: Versioned Self-Contained Epic Handoff Package
// ---------------------------------------------------------------------------

export const HandoffPackageKindSchema = z.enum([
  'executable-handoff-package',
  'planning-only-specification'
]);

export const HandoffDisclosureClassificationSchema = z.enum([
  'normative-public',
  'approved-design-asset',
  'approved-source-excerpt',
  'planning-only'
]);

export const HandoffEntryCategorySchema = z.enum([
  'manifest',
  'readme',
  'specification',
  'architecture',
  'shared-design',
  'conditional-artifact',
  'design-contract',
  'design-asset',
  'story',
  'provenance'
]);

export const ExternalDesignLocatorTargetDtoSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('git-commit-path'),
    provider: z.literal('github'),
    repositorySlug: z.string().trim().min(3).max(200),
    commitSha: z.string().regex(/^[0-9a-fA-F]{40}$/),
    path: z.string().trim().min(1).max(240)
  }),
  z.object({
    kind: z.literal('immutable-artifact-uri'),
    provider: z.literal('immutable-http'),
    uri: z.string().trim().min(8).max(1000)
  })
]);

export const ExternalDesignAssetLocatorDtoSchema = z.object({
  id: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema,
  candidateId: NonEmptyIdSchema,
  designArtifactId: NonEmptyIdSchema,
  designRevisionId: NonEmptyIdSchema,
  assetRelativePath: z.string().trim().min(1).max(240),
  expectedContentHash: Sha256DtoSchema,
  target: ExternalDesignLocatorTargetDtoSchema,
  pinnedBy: ApprovalActorDtoSchema,
  pinnedAt: InstantDtoSchema
});

export const PinExternalDesignAssetLocatorInputDtoSchema = z.object({
  designArtifactId: NonEmptyIdSchema,
  designRevisionId: NonEmptyIdSchema,
  assetRelativePath: z.string().trim().min(1).max(240),
  expectedContentHash: Sha256DtoSchema,
  target: ExternalDesignLocatorTargetDtoSchema
});

export const PinExternalDesignAssetLocatorsRequestDtoSchema = z.object({
  locators: z.array(PinExternalDesignAssetLocatorInputDtoSchema).min(1).max(100)
});

export const PinExternalDesignAssetLocatorsResponseDtoSchema = z.object({
  locators: z.array(ExternalDesignAssetLocatorDtoSchema)
});

export const AutoPinExternalDesignAssetLocatorsResponseDtoSchema = z.object({
  locators: z.array(ExternalDesignAssetLocatorDtoSchema),
  matchedCount: z.number().int().nonnegative(),
  unmatchedAssets: z.array(z.string().trim().min(1)),
  repositorySlug: z.string().trim().min(1).max(200),
  commitSha: Sha1DtoSchema
});

export const ListExternalDesignAssetLocatorsResponseDtoSchema = z.object({
  locators: z.array(ExternalDesignAssetLocatorDtoSchema)
});

export const ApprovedSourceDisclosureExcerptDtoSchema = z.object({
  id: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema,
  candidateId: NonEmptyIdSchema,
  sourceId: NonEmptyIdSchema,
  sourceRevisionId: NonEmptyIdSchema,
  locator: z.string().trim().min(1).max(500),
  excerptText: z.string().trim().min(1).max(20000),
  excerptHash: Sha256DtoSchema,
  rationale: z.string().trim().min(1).max(2000),
  approvedBy: ApprovalActorDtoSchema,
  approvedAt: InstantDtoSchema
});

export const ApproveSourceDisclosureExcerptRequestDtoSchema = z.object({
  sourceId: NonEmptyIdSchema,
  sourceRevisionId: NonEmptyIdSchema,
  locator: z.string().trim().min(1).max(500),
  excerptText: z.string().trim().min(1).max(20000),
  rationale: z.string().trim().min(1).max(2000)
});

export const ApproveSourceDisclosureExcerptResponseDtoSchema = z.object({
  excerpt: ApprovedSourceDisclosureExcerptDtoSchema
});

export const ListApprovedSourceDisclosureExcerptsResponseDtoSchema = z.object({
  excerpts: z.array(ApprovedSourceDisclosureExcerptDtoSchema)
});

export const HandoffPackageEntryDtoSchema = z.object({
  path: z.string().min(1),
  category: HandoffEntryCategorySchema,
  mimeType: z.string().min(1),
  byteCount: z.number().int().nonnegative(),
  sha256: Sha256DtoSchema,
  disclosureClassification: HandoffDisclosureClassificationSchema
});

export const HandoffExcludedItemDtoSchema = z.object({
  itemRef: z.string().min(1),
  category: z.enum(['raw-source', 'design-asset', 'conditional-artifact', 'secret-finding']),
  reason: z.string().min(1)
});

export const SecretScanFindingDtoSchema = z.object({
  location: z.string().min(1),
  patternKey: z.string().min(1),
  message: z.string().min(1)
});

export const ExternalDesignAssetVerificationOutcomeDtoSchema = z.object({
  assetRelativePath: z.string().min(1),
  designArtifactId: NonEmptyIdSchema,
  designRevisionId: NonEmptyIdSchema,
  expectedContentHash: Sha256DtoSchema,
  status: z.enum([
    'missing_locator',
    'verified',
    'not_found',
    'inaccessible',
    'unauthorized_location',
    'hash_mismatch',
    'unsafe_content',
    'size_exceeded'
  ]),
  locatorRef: z.string().optional(),
  target: ExternalDesignLocatorTargetDtoSchema.optional(),
  observedContentHash: Sha256DtoSchema.optional(),
  observedByteCount: z.number().int().nonnegative().optional(),
  message: z.string().min(1)
});

export const HandoffPackageBlockerDtoSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  refId: z.string().optional()
});

export const HandoffDisclosurePreviewResponseDtoSchema = z.object({
  productId: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema,
  candidateId: NonEmptyIdSchema,
  candidateVersion: z.number().int().positive(),
  candidateDigest: Sha256DtoSchema,
  packageKind: HandoffPackageKindSchema,
  isExportReady: z.boolean(),
  isPlanningDownloadable: z.boolean(),
  disclosurePreviewDigest: Sha256DtoSchema,
  includedEntries: z.array(HandoffPackageEntryDtoSchema),
  excludedItems: z.array(HandoffExcludedItemDtoSchema),
  secretFindings: z.array(SecretScanFindingDtoSchema),
  externalDesignVerifications: z.array(ExternalDesignAssetVerificationOutcomeDtoSchema),
  blockers: z.array(HandoffPackageBlockerDtoSchema)
});

export const RenderEpicHandoffPackageRequestDtoSchema = z.object({
  expectedDisclosurePreviewDigest: Sha256DtoSchema.optional()
});

export const EpicHandoffPackageManifestDtoSchema = z
  .object({
    schemaVersion: z.literal('epic-handoff-package/v1'),
    packageKind: HandoffPackageKindSchema,
    isExportReady: z.boolean(),
    executableBatchManifestEligible: z.boolean(),
    watermark: z.string().optional(),
    productId: NonEmptyIdSchema,
    initiativeId: NonEmptyIdSchema,
    candidateId: NonEmptyIdSchema,
    candidateVersion: z.number().int().positive(),
    candidateDigest: Sha256DtoSchema,
    entries: z.array(HandoffPackageEntryDtoSchema)
  })
  .passthrough();

export const EpicHandoffPackageDtoSchema = z.object({
  id: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema,
  candidateId: NonEmptyIdSchema,
  candidateVersion: z.number().int().positive(),
  packageVersion: z.number().int().positive(),
  packageKind: HandoffPackageKindSchema,
  isExportReady: z.boolean(),
  packageDigest: Sha256DtoSchema,
  archiveObjectKey: z.string().min(1),
  archiveSha256: Sha256DtoSchema,
  archiveByteCount: z.number().int().nonnegative(),
  disclosurePreviewDigest: Sha256DtoSchema,
  manifest: EpicHandoffPackageManifestDtoSchema,
  renderedAt: InstantDtoSchema,
  renderedBy: NonEmptyIdSchema
});

export const RenderEpicHandoffPackageResponseDtoSchema = z.object({
  handoffPackage: EpicHandoffPackageDtoSchema,
  reusedExisting: z.boolean()
});

export const ListEpicHandoffPackagesResponseDtoSchema = z.object({
  packages: z.array(EpicHandoffPackageDtoSchema)
});

export const GetEpicHandoffPackageResponseDtoSchema = z.object({
  handoffPackage: EpicHandoffPackageDtoSchema
});

export const SdlcGitHubIssueRenderModeSchema = z.enum(['executable', 'preview']);

export const PreviewSdlcGitHubIssuesRequestDtoSchema = z.object({
  mode: SdlcGitHubIssueRenderModeSchema.optional(),
  targetContainer: z.string().trim().min(1).optional(),
  prerequisiteIssueNumberMap: z.record(z.string().min(1), z.string().min(1)).optional(),
  trackingIssueNumber: z.number().int().positive().optional()
});

export const SdlcGitHubIssueBlockerDtoSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  refId: z.string().optional()
});

export const SdlcGitHubIssuePrivacyPreviewDtoSchema = z.object({
  includedSections: z.array(z.string()),
  approvedSourceExcerptIds: z.array(z.string()),
  sourceProvenanceIds: z.array(z.string()),
  verifiedExternalDesignRefs: z.array(z.string()),
  excludedRawPrivateSourcesCount: z.number().int().nonnegative(),
  secretFindings: z.array(SecretScanFindingDtoSchema)
});

export const RenderedSdlcGitHubIssueDtoSchema = z.object({
  rendererVersion: z.literal('sdlc-github-issue/v1'),
  storyId: NonEmptyIdSchema,
  title: z.string().min(1),
  body: z.string().min(1),
  renderedContentHash: Sha256DtoSchema,
  targetContainer: z.string().min(1),
  mappedDependencyIssueNumbers: z.array(z.number().int().positive()),
  unmappedPrerequisiteStoryIds: z.array(z.string()),
  hasVisualCriteria: z.boolean(),
  isRenderableForExport: z.boolean(),
  blockers: z.array(SdlcGitHubIssueBlockerDtoSchema),
  privacyPreview: SdlcGitHubIssuePrivacyPreviewDtoSchema
});

export const PreviewSdlcGitHubIssuesResponseDtoSchema = z.object({
  rendererVersion: z.literal('sdlc-github-issue/v1'),
  productId: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema,
  candidateId: NonEmptyIdSchema,
  candidateVersion: z.number().int().positive(),
  candidateDigest: Sha256DtoSchema,
  targetContainer: z.string().min(1),
  isRenderableForExport: z.boolean(),
  disclosurePreviewDigest: Sha256DtoSchema,
  issues: z.array(RenderedSdlcGitHubIssueDtoSchema),
  blockers: z.array(SdlcGitHubIssueBlockerDtoSchema)
});

export const EpicExportBlockerDtoSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  entityId: z.string().optional()
});

export const EpicExportOperationModeDtoSchema = z.enum(['initial-or-resume', 'authorized-update']);

export const EpicExportRunStatusDtoSchema = z.enum(['blocked', 'completed', 'partial', 'failed']);

export const EpicExportStoryItemStatusDtoSchema = z.enum([
  'created',
  'updated',
  'reconciled',
  'unchanged',
  'skipped-stale',
  'skipped-conflicted',
  'blocked-unmapped-prereq',
  'failed'
]);

export const EpicExportStoryItemResultDtoSchema = z.object({
  storyId: NonEmptyIdSchema,
  isFinalIntegrationStory: z.boolean(),
  status: EpicExportStoryItemStatusDtoSchema,
  stalenessClassification: ExportStalenessClassificationDtoSchema,
  externalWorkItemId: z.string().min(1).optional(),
  externalUrl: z.string().url().optional(),
  exportVersion: z.number().int().positive().optional(),
  exportMarker: z.string().min(1),
  renderedContentHash: Sha256DtoSchema.optional(),
  retryable: z.boolean(),
  reason: z.string().optional(),
  causes: z.array(StalenessCauseDtoSchema).optional()
});

export const EpicExportRunDtoSchema = z.object({
  id: NonEmptyIdSchema,
  scope: InitiativeScopeDtoSchema,
  candidateId: NonEmptyIdSchema,
  candidateVersion: z.number().int().positive(),
  candidateDigest: z.string(),
  handoffPackageDigest: z.string(),
  disclosurePreviewDigest: z.string(),
  conflictPreviewDigest: z.string().optional(),
  operationMode: EpicExportOperationModeDtoSchema,
  status: EpicExportRunStatusDtoSchema,
  targetRepositoryId: NonEmptyIdSchema.optional(),
  targetContainer: z.string().min(1),
  targetCommitSha: z.string().optional(),
  seedEvidenceId: NonEmptyIdSchema.optional(),
  seedEvidenceDigest: z.string().optional(),
  authorizedBy: NonEmptyIdSchema,
  authorizedAt: InstantDtoSchema,
  updateRationale: z.string().optional(),
  acknowledgeExternalConflicts: z.boolean(),
  allRequiredMappingsVerified: z.boolean(),
  blockers: z.array(EpicExportBlockerDtoSchema),
  items: z.array(EpicExportStoryItemResultDtoSchema),
  createdCount: z.number().int().nonnegative(),
  updatedCount: z.number().int().nonnegative(),
  reconciledCount: z.number().int().nonnegative(),
  unchangedCount: z.number().int().nonnegative(),
  skippedCount: z.number().int().nonnegative(),
  blockedCount: z.number().int().nonnegative(),
  failedCount: z.number().int().nonnegative()
});

export const PreviewEpicExportRequestDtoSchema = z.object({
  targetContainer: z.string().trim().min(1).optional(),
  trackingIssueNumber: z.number().int().positive().optional()
});

export const PreviewEpicExportResponseDtoSchema = z.object({
  productId: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema,
  candidateId: NonEmptyIdSchema,
  candidateVersion: z.number().int().positive(),
  candidateDigest: Sha256DtoSchema,
  handoffPackageDigest: Sha256DtoSchema.optional(),
  disclosurePreviewDigest: Sha256DtoSchema,
  conflictPreviewDigest: Sha256DtoSchema,
  targetRepositoryId: NonEmptyIdSchema.optional(),
  targetContainer: z.string().min(1),
  targetCommitSha: z.string().optional(),
  seedEvidenceId: NonEmptyIdSchema.optional(),
  seedEvidenceDigest: z.string().optional(),
  isReadyToExport: z.boolean(),
  blockers: z.array(EpicExportBlockerDtoSchema),
  issues: z.array(RenderedSdlcGitHubIssueDtoSchema),
  stalenessReport: BaselineExportStalenessReportDtoSchema.optional(),
  existingMappings: z.array(BacklogExportMappingDtoSchema)
});

export const ExecuteEpicExportRequestDtoSchema = z.object({
  targetContainer: z.string().trim().min(1).optional(),
  expectedCandidateDigest: Sha256DtoSchema,
  expectedDisclosurePreviewDigest: Sha256DtoSchema,
  operationMode: EpicExportOperationModeDtoSchema.optional().default('initial-or-resume'),
  updateRationale: z.string().optional(),
  expectedConflictPreviewDigest: Sha256DtoSchema.optional(),
  acknowledgeExternalConflicts: z.boolean().optional().default(false),
  trackingIssueNumber: z.number().int().positive().optional()
});

export const ListEpicExportRunsResponseDtoSchema = z.object({
  runs: z.array(EpicExportRunDtoSchema)
});

export const GetEpicExportStalenessQueryDtoSchema = z.object({
  inspectRemote: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => v === true || v === 'true')
});

export const SdlcCommandInputSourceDtoSchema = z.enum(['verified-repository', 'operator-override']);

export const SdlcBatchCommandDtoSchema = z.object({
  cliSpecVersion: z.literal('ai-sdlc-releases-start/v1'),
  repoId: z.string().min(1),
  repoIdSource: SdlcCommandInputSourceDtoSchema,
  sourceBranch: z.string().min(1),
  sourceBranchSource: SdlcCommandInputSourceDtoSchema,
  issueNumbers: z.array(z.number().int().positive()).min(1),
  command: z.string().min(1),
  operatorExecutionNotice: z.string().min(1)
});

export const SdlcBatchManifestBlockerDtoSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  entityId: z.string().optional()
});

export const SdlcBatchManifestWarningDtoSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  entityId: z.string().optional()
});

export const SdlcBatchManifestIssueEntryDtoSchema = z.object({
  order: z.number().int().positive(),
  storyId: NonEmptyIdSchema,
  title: z.string().min(1),
  issueNumber: z.number().int().positive(),
  externalUrl: z.string().url().optional(),
  exportVersion: z.number().int().positive(),
  renderedContentHash: z.string().min(1),
  directPrerequisiteStoryIds: z.array(NonEmptyIdSchema),
  directPrerequisiteIssueNumbers: z.array(z.number().int().positive()),
  isFinalIntegrationStory: z.boolean()
});

export const SdlcBatchManifestTargetRepoDtoSchema = z.object({
  repositoryId: NonEmptyIdSchema,
  owner: z.string().min(1),
  repo: z.string().min(1),
  repositorySlug: z.string().min(1),
  verifiedBranch: z.string().min(1).optional(),
  commitSha: z.string().min(1),
  repositorySnapshotId: NonEmptyIdSchema,
  repositorySnapshotManifestDigest: Sha256DtoSchema,
  architectureOrigin: z.string().min(1)
});

export const SdlcBatchManifestArchitectureLineageDtoSchema = z.object({
  policyRevisionId: NonEmptyIdSchema,
  effectivePolicyDigest: Sha256DtoSchema,
  appliedPolicyExceptionRefs: z.array(
    z.object({
      exceptionId: NonEmptyIdSchema,
      exceptionDigest: Sha256DtoSchema
    })
  ),
  architectureFoundationRevisionId: NonEmptyIdSchema,
  architectureFoundationContentDigest: Sha256DtoSchema,
  seedEvidenceId: NonEmptyIdSchema.optional(),
  seedEvidenceDigest: Sha256DtoSchema.optional(),
  seedCommitSha: z.string().min(1).optional()
});

export const SdlcBatchManifestDesignAssetRefDtoSchema = z.object({
  designArtifactId: NonEmptyIdSchema,
  designRevisionId: NonEmptyIdSchema,
  assetRelativePath: z.string().min(1),
  contentHash: Sha256DtoSchema,
  locatorRef: z.string().min(1)
});

export const SdlcBatchManifestDesignLineageDtoSchema = z.object({
  designRequired: z.boolean(),
  visualIntentContractRevisionId: NonEmptyIdSchema.optional(),
  visualIntentContractDigest: Sha256DtoSchema.optional(),
  productDesignSystemRevisionId: NonEmptyIdSchema.optional(),
  productDesignSystemDigest: Sha256DtoSchema.optional(),
  initiativeDesignPackageRevisionId: NonEmptyIdSchema.optional(),
  initiativeDesignPackageDigest: Sha256DtoSchema.optional(),
  externalDesignAssetRefs: z.array(SdlcBatchManifestDesignAssetRefDtoSchema)
});

export const SdlcBatchManifestDtoSchema = z.object({
  schemaVersion: z.literal('sdlc-batch-manifest/v1'),
  candidateId: NonEmptyIdSchema,
  candidateVersion: z.number().int().positive(),
  candidateDigest: Sha256DtoSchema,
  handoffPackageDigest: Sha256DtoSchema,
  baselineRef: z.object({
    approvedBaselineId: NonEmptyIdSchema,
    approvedBaselineDigest: Sha256DtoSchema
  }),
  targetRepo: SdlcBatchManifestTargetRepoDtoSchema,
  architectureLineage: SdlcBatchManifestArchitectureLineageDtoSchema,
  designLineage: SdlcBatchManifestDesignLineageDtoSchema,
  orderedIssueNumbers: z.array(z.number().int().positive()).min(1),
  issues: z.array(SdlcBatchManifestIssueEntryDtoSchema).min(1),
  directDependencyMap: z.record(z.string().min(1), z.array(z.number().int().positive())),
  finalIntegrationIssue: z.object({
    storyId: NonEmptyIdSchema,
    issueNumber: z.number().int().positive(),
    externalUrl: z.string().url().optional()
  }),
  command: SdlcBatchCommandDtoSchema
});

export const SdlcBatchManifestRecordDtoSchema = z.object({
  id: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema,
  candidateId: NonEmptyIdSchema,
  candidateVersion: z.number().int().positive(),
  manifestVersion: z.number().int().positive(),
  manifestDigest: Sha256DtoSchema,
  handoffPackageId: NonEmptyIdSchema.optional(),
  handoffPackageVersion: z.number().int().positive().optional(),
  latestExportRunId: NonEmptyIdSchema.optional(),
  excludedTrackingIssueNumber: z.number().int().positive().optional(),
  excludedHumanGateOrTrackerIssueNumbers: z.array(z.number().int().positive()).optional(),
  manifest: SdlcBatchManifestDtoSchema,
  createdAt: InstantDtoSchema,
  createdBy: NonEmptyIdSchema
});

export const SdlcBatchManifestFreshnessDtoSchema = z.object({
  status: z.enum(['current', 'stale', 'superseded']),
  warnings: z.array(SdlcBatchManifestWarningDtoSchema)
});

export const SdlcBatchManifestWithFreshnessDtoSchema = z.object({
  record: SdlcBatchManifestRecordDtoSchema,
  freshness: SdlcBatchManifestFreshnessDtoSchema
});

export const PreviewSdlcBatchManifestRequestDtoSchema = z.object({
  repoId: z.string().min(1).optional(),
  sourceBranch: z.string().min(1).optional(),
  inspectRemote: z.boolean().optional().default(true),
  trackingIssueNumber: z.number().int().positive().optional(),
  humanGateOrTrackerIssueNumbers: z.array(z.number().int().positive()).optional()
});

export const GenerateSdlcBatchManifestRequestDtoSchema = z.object({
  repoId: z.string().min(1).optional(),
  sourceBranch: z.string().min(1).optional(),
  inspectRemote: z.boolean().optional().default(true),
  trackingIssueNumber: z.number().int().positive().optional(),
  humanGateOrTrackerIssueNumbers: z.array(z.number().int().positive()).optional()
});

export const GetSdlcBatchManifestFreshnessQueryDtoSchema = z.object({
  inspectRemote: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => (v === undefined ? true : v === true || v === 'true')),
  trackingIssueNumber: z.coerce.number().int().positive().optional()
});

export const PreviewSdlcBatchManifestResponseDtoSchema = z.object({
  productId: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema,
  candidateId: NonEmptyIdSchema,
  candidateVersion: z.number().int().positive(),
  candidateDigest: Sha256DtoSchema,
  handoffPackageDigest: Sha256DtoSchema.optional(),
  isReadyForBatchExecution: z.boolean(),
  blockers: z.array(SdlcBatchManifestBlockerDtoSchema),
  warnings: z.array(SdlcBatchManifestWarningDtoSchema),
  manifest: SdlcBatchManifestDtoSchema.optional(),
  manifestDigest: Sha256DtoSchema.optional(),
  batchCommand: SdlcBatchCommandDtoSchema.optional()
});

export const GenerateSdlcBatchManifestResponseDtoSchema = z.object({
  record: SdlcBatchManifestRecordDtoSchema,
  reusedExisting: z.boolean(),
  freshness: SdlcBatchManifestFreshnessDtoSchema
});

export const ListSdlcBatchManifestsResponseDtoSchema = z.object({
  manifests: z.array(SdlcBatchManifestWithFreshnessDtoSchema)
});

export const GetSdlcBatchManifestResponseDtoSchema = z.object({
  record: SdlcBatchManifestRecordDtoSchema,
  freshness: SdlcBatchManifestFreshnessDtoSchema
});
