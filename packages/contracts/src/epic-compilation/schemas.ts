import { z } from 'zod';
import {
  ASSUMPTION_STATUSES,
  BASELINE_RESOLUTION_MODES,
  BEHAVIOR_CHANGE_KINDS,
  BEHAVIORAL_SPEC_AUTHORITY_CLASSIFICATIONS,
  BEHAVIORAL_SPEC_PLANNING_MODES,
  BEHAVIORAL_SPEC_READINESS_BLOCKER_CODES,
  BEHAVIORAL_SPEC_SECTION_KEYS,
  BEHAVIORAL_SPEC_STATUSES,
  CLAUSE_AUTHORITY_STATUSES,
  EPIC_COMPILATION_APPROVAL_STATUSES,
  EPIC_COMPILATION_BLOCKER_CODES,
  EPIC_COMPILATION_LIFECYCLE_STATUSES,
  EPIC_COMPILATION_READINESS_STATUSES,
  EPIC_COMPILATION_STAGE_KEYS,
  EPIC_COMPILATION_STAGE_STATUSES,
  EPIC_DESIGN_BRANCH_MODES,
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
  repositoryId: NonEmptyIdSchema,
  repositorySnapshotId: NonEmptyIdSchema,
  commitSha: Sha1DtoSchema,
  manifestDigest: Sha256DtoSchema,
  attestedBy: NonEmptyIdSchema,
  attestedAt: InstantDtoSchema,
  verificationSummary: z.string().trim().min(1).max(400)
});

export const EpicCompilationTargetDtoSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('registered-execution'),
    targetStatus: z.enum(REGISTERED_TARGET_STATUSES),
    repositoryId: NonEmptyIdSchema,
    repositorySlug: z.string().trim().min(1).max(200),
    branch: z.string().trim().min(1).max(200).optional(),
    commitSha: Sha1DtoSchema.optional(),
    repositorySnapshotId: NonEmptyIdSchema.optional(),
    repositorySnapshotManifestDigest: Sha256DtoSchema.optional(),
    blockingReason: z.string().max(500).optional()
  }),
  z.object({
    mode: z.literal('greenfield-planning-only'),
    targetStatus: z.enum(GREENFIELD_TARGET_STATUSES),
    prospectiveRepositorySlug: SlugDtoSchema,
    repositoryId: NonEmptyIdSchema.optional(),
    seedEvidenceRef: GreenfieldSeedEvidenceRefDtoSchema.optional()
  })
]);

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

export const EpicCompilationCandidateDetailResponseDtoSchema = z.object({
  candidate: EpicCompilationCandidateDtoSchema,
  job: BackgroundJobDtoSchema,
  attempts: z.array(BackgroundJobAttemptDtoSchema),
  invalidatedStages: z.array(EpicCompilationStageKeySchema).optional(),
  latestBehavioralSpec: EpicBehavioralSpecRevisionDtoSchema.optional(),
  behavioralSpecReadiness: EpicBehavioralSpecReadinessReportDtoSchema.optional(),
  behavioralSpecStaleness: EpicBehavioralSpecStalenessReportDtoSchema.optional()
});
