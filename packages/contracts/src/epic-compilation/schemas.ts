import { z } from 'zod';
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
  isValidInstant,
  REGISTERED_TARGET_STATUSES,
  UI_BEHAVIORAL_GAP_KINDS,
  VISUAL_INTENT_STATUSES
} from '@solutions-studio/domain';
import {
  BackgroundJobAttemptDtoSchema,
  BackgroundJobDtoSchema,
  ConfirmedDesignObservationDtoSchema,
  IdempotencyKeyDtoSchema,
  JobResultReferenceDtoSchema
} from '../jobs/schemas.js';
import { ConfirmedDesignObservationInputDtoSchema } from '../discovery/schemas.js';
import { EvidenceReferenceDtoSchema } from '../requirements/schemas.js';
import { DesignVisualInspectionDisclosureDtoSchema } from '../product/designArtifactSchemas.js';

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
  productDesignSystemRevisionId: NonEmptyIdSchema.optional(),
  productDesignSystemDigest: Sha256DtoSchema.optional(),
  initiativeDesignPackageRevisionId: NonEmptyIdSchema.optional(),
  initiativeDesignPackageDigest: Sha256DtoSchema.optional(),
  visualIntentStatus: z.enum(VISUAL_INTENT_STATUSES).optional(),
  designBriefRef: z.string().trim().min(1).max(200).optional(),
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
  productDesignSystemRevisionId: NonEmptyIdSchema.optional(),
  initiativeDesignPackageRevisionId: NonEmptyIdSchema.optional(),
  designBriefRef: z.string().trim().min(1).max(200).optional(),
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
  productDesignSystemRevisionId: NonEmptyIdSchema.optional(),
  initiativeDesignPackageRevisionId: NonEmptyIdSchema.optional(),
  designBriefRef: z.string().trim().min(1).max(200).optional(),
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
  latestSeedEvidence: GreenfieldSeedEvidenceDtoSchema.optional()
});
