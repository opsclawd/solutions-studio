import { z } from 'zod';
import {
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
  VISUAL_INTENT_STATUSES
} from '@solutions-studio/domain';
import {
  BackgroundJobAttemptDtoSchema,
  BackgroundJobDtoSchema,
  IdempotencyKeyDtoSchema,
  JobResultReferenceDtoSchema
} from '../jobs/schemas.js';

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

export const ArchitecturePolicyRefDtoSchema = z.object({
  policyRevisionId: NonEmptyIdSchema,
  policyDigest: Sha256DtoSchema
});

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

export const EpicCompilationCandidateDetailResponseDtoSchema = z.object({
  candidate: EpicCompilationCandidateDtoSchema,
  job: BackgroundJobDtoSchema,
  attempts: z.array(BackgroundJobAttemptDtoSchema),
  invalidatedStages: z.array(EpicCompilationStageKeySchema).optional()
});
