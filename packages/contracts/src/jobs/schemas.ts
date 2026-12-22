import { z } from 'zod';
import {
  isValidInstant,
  JOB_ATTEMPT_OUTCOMES,
  JOB_FAILURE_CATEGORIES,
  JOB_KINDS,
  JOB_RESULT_REFERENCE_KINDS,
  JOB_STAGE_CHECKPOINT_STATUSES,
  JOB_STATUSES,
  MAX_BEHAVIORAL_NOTE_LENGTH,
  MAX_JOB_ATTEMPTS_HARD_CAP,
  MAX_JOB_FAILURE_MESSAGE_LENGTH,
  MAX_JOB_PARAMETERS_SUMMARY_LENGTH,
  MAX_JOB_SUMMARY_LENGTH,
  MAX_OBSERVED_ELEMENT_LENGTH
} from '@solutions-studio/domain';
import { PlanningScopeDtoSchema } from '../product/schemas.js';

const InstantDtoSchema = z.string().refine(isValidInstant, {
  message: 'Invalid RFC 3339/ISO-8601 instant string with timezone and calendar validity'
});

const Sha256DtoSchema = z.string().regex(/^[a-f0-9]{64}$/);
const NonEmptyIdSchema = z.string().trim().min(1).max(200);

export const IdempotencyKeyDtoSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9._:-]{1,128}$/, {
    message: 'idempotencyKey must be 1..128 characters using only [A-Za-z0-9._:-]'
  });

export const JobKindSchema = z.enum(JOB_KINDS);
export const JobStatusSchema = z.enum(JOB_STATUSES);
export const JobFailureCategorySchema = z.enum(JOB_FAILURE_CATEGORIES);
export const JobResultReferenceKindSchema = z.enum(JOB_RESULT_REFERENCE_KINDS);
export const JobStageCheckpointStatusSchema = z.enum(JOB_STAGE_CHECKPOINT_STATUSES);
export const JobAttemptOutcomeSchema = z.enum(JOB_ATTEMPT_OUTCOMES);

export const JobModelRuntimeDtoSchema = z.object({
  providerId: z.string().trim().min(1).max(120).optional(),
  modelId: z.string().trim().min(1).max(120).optional()
});

export const ConfirmedDesignObservationDtoSchema = z.object({
  observationId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9._-]{1,64}$/),
  designArtifactId: NonEmptyIdSchema,
  designRevisionId: NonEmptyIdSchema,
  screenId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9._:-]{1,128}$/),
  regionRef: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9._:-]{1,128}$/)
    .optional(),
  observedElement: z.string().trim().min(1).max(MAX_OBSERVED_ELEMENT_LENGTH),
  behavioralNote: z.string().trim().min(1).max(MAX_BEHAVIORAL_NOTE_LENGTH).optional(),
  confirmedBy: NonEmptyIdSchema,
  confirmedAt: InstantDtoSchema
});

export const JobCompilationConfigDtoSchema = z.object({
  featureIntentSourceId: NonEmptyIdSchema.optional(),
  featureIntentSourceRevisionId: NonEmptyIdSchema.optional(),
  repositoryId: NonEmptyIdSchema.optional(),
  repositorySnapshotId: NonEmptyIdSchema.optional(),
  requiredSourceIds: z.array(NonEmptyIdSchema).optional(),
  excludedSourceIds: z.array(NonEmptyIdSchema).optional(),
  selectedSourceRevisionIds: z.record(NonEmptyIdSchema, NonEmptyIdSchema).optional(),
  productDesignSystemRevisionId: NonEmptyIdSchema.optional(),
  initiativeDesignPackageRevisionId: NonEmptyIdSchema.optional(),
  requireDesignArtifacts: z.boolean().optional(),
  requireRepositorySnapshot: z.boolean().optional(),
  confirmedDesignObservations: z.array(ConfirmedDesignObservationDtoSchema).optional()
});

export const JobRoadmapConfigDtoSchema = z.discriminatedUnion('operation', [
  z.object({
    operation: z.literal('feature-inventory-extraction'),
    sourceIds: z.array(NonEmptyIdSchema).optional(),
    excludedSourceIds: z.array(NonEmptyIdSchema).optional(),
    selectedSourceRevisionIds: z.record(NonEmptyIdSchema, NonEmptyIdSchema).optional(),
    maxChunkBytes: z.number().int().min(1000).max(100_000).optional(),
    forceReextract: z.boolean().optional()
  }),
  z.object({
    operation: z.literal('capability-backlog-alignment'),
    repositoryId: NonEmptyIdSchema.optional(),
    repositorySnapshotId: NonEmptyIdSchema.optional(),
    featureIds: z.array(NonEmptyIdSchema).max(200).optional(),
    forceRealign: z.boolean().optional()
  }),
  z.object({
    operation: z.literal('feature-priority-and-dependency-proposal'),
    goalIds: z.array(NonEmptyIdSchema).max(100).optional(),
    featureIds: z.array(NonEmptyIdSchema).max(200).optional(),
    forceRepropose: z.boolean().optional()
  }),
  z.object({
    operation: z.literal('roadmap-generation'),
    featureIds: z.array(NonEmptyIdSchema).max(300).optional(),
    repositoryIds: z.array(NonEmptyIdSchema).max(50).optional(),
    forceRegenerate: z.boolean().optional(),
    targetWaveCount: z.number().int().min(1).max(12).optional()
  })
]);

export const JobEpicCompilationConfigDtoSchema = z.object({
  candidateId: NonEmptyIdSchema.optional(),
  targetMode: z.enum(['registered-execution', 'greenfield-planning-only']).optional(),
  designBranchMode: z.enum(['no-design', 'design-first', 'design-brief-return']).optional(),
  approvedBaselineId: NonEmptyIdSchema.optional(),
  stageInputDigests: z.record(NonEmptyIdSchema, Sha256DtoSchema).optional()
});

export const JobInputManifestDtoSchema = z.object({
  operationType: JobKindSchema,
  scope: PlanningScopeDtoSchema,
  sessionId: NonEmptyIdSchema.optional(),
  contextManifestId: NonEmptyIdSchema.optional(),
  contextManifestHash: Sha256DtoSchema.optional(),
  inputDigest: Sha256DtoSchema,
  parametersSummary: z.string().max(MAX_JOB_PARAMETERS_SUMMARY_LENGTH),
  modelRuntime: JobModelRuntimeDtoSchema.optional(),
  compilationConfig: JobCompilationConfigDtoSchema.optional(),
  roadmapConfig: JobRoadmapConfigDtoSchema.optional(),
  epicCompilationConfig: JobEpicCompilationConfigDtoSchema.optional()
});

export const JobResultReferenceDtoSchema = z.object({
  kind: JobResultReferenceKindSchema,
  id: NonEmptyIdSchema,
  digest: Sha256DtoSchema.optional(),
  revision: z.number().int().positive().optional(),
  label: z.string().trim().max(200).optional()
});

export const JobStageCheckpointDtoSchema = z.object({
  stageKey: z.string().trim().min(1).max(120),
  stageOrder: z.number().int().nonnegative(),
  status: JobStageCheckpointStatusSchema,
  attemptId: NonEmptyIdSchema,
  committedAt: InstantDtoSchema,
  outputDigest: Sha256DtoSchema,
  resultRefs: z.array(JobResultReferenceDtoSchema),
  summary: z.string().max(MAX_JOB_SUMMARY_LENGTH)
});

export const JobProgressDtoSchema = z.object({
  currentStageKey: z.string().trim().min(1).max(120),
  currentStageLabel: z.string().trim().min(1).max(200),
  completedStages: z.number().int().nonnegative(),
  totalStages: z.number().int().positive(),
  percent: z.number().int().min(0).max(100),
  message: z.string().max(MAX_JOB_SUMMARY_LENGTH),
  updatedAt: InstantDtoSchema
});

export const TypedJobFailureDtoSchema = z.object({
  category: JobFailureCategorySchema,
  code: z.string().trim().min(1).max(120),
  message: z.string().max(MAX_JOB_FAILURE_MESSAGE_LENGTH),
  retryable: z.boolean(),
  stageKey: z.string().trim().min(1).max(120).optional(),
  attemptId: NonEmptyIdSchema.optional(),
  retryAfterSeconds: z.number().int().nonnegative().optional(),
  occurredAt: InstantDtoSchema
});

export const BackgroundJobAttemptDtoSchema = z.object({
  attemptId: NonEmptyIdSchema,
  jobId: NonEmptyIdSchema,
  attemptNumber: z.number().int().positive(),
  workerId: z.string().trim().min(1).max(200),
  startedAt: InstantDtoSchema,
  endedAt: InstantDtoSchema.optional(),
  outcome: JobAttemptOutcomeSchema,
  failure: TypedJobFailureDtoSchema.optional()
});

export const BackgroundJobDtoSchema = z.object({
  id: NonEmptyIdSchema,
  kind: JobKindSchema,
  scope: PlanningScopeDtoSchema,
  sessionId: NonEmptyIdSchema.optional(),
  status: JobStatusSchema,
  idempotencyKey: IdempotencyKeyDtoSchema.optional(),
  inputManifest: JobInputManifestDtoSchema,
  attemptCount: z.number().int().nonnegative(),
  maxAttempts: z.number().int().min(1).max(MAX_JOB_ATTEMPTS_HARD_CAP),
  currentAttemptId: NonEmptyIdSchema.optional(),
  claimedByWorkerId: z.string().trim().min(1).max(200).optional(),
  leaseExpiresAt: InstantDtoSchema.optional(),
  nextEligibleAt: InstantDtoSchema.optional(),
  cancelRequestedAt: InstantDtoSchema.optional(),
  cancelRequestedBy: NonEmptyIdSchema.optional(),
  cancelReason: z.string().max(MAX_JOB_SUMMARY_LENGTH).optional(),
  checkpoints: z.array(JobStageCheckpointDtoSchema),
  progress: JobProgressDtoSchema,
  resultRefs: z.array(JobResultReferenceDtoSchema),
  waitingReason: z.string().max(MAX_JOB_SUMMARY_LENGTH).optional(),
  failure: TypedJobFailureDtoSchema.optional(),
  createdBy: NonEmptyIdSchema,
  createdAt: InstantDtoSchema,
  updatedAt: InstantDtoSchema,
  startedAt: InstantDtoSchema.optional(),
  completedAt: InstantDtoSchema.optional(),
  version: z.number().int().positive()
});

export const ListBackgroundJobsResponseDtoSchema = z.object({
  jobs: z.array(BackgroundJobDtoSchema)
});

export const BackgroundJobDetailResponseDtoSchema = z.object({
  job: BackgroundJobDtoSchema,
  attempts: z.array(BackgroundJobAttemptDtoSchema)
});

export const CancelBackgroundJobRequestDtoSchema = z.object({
  reason: z.string().trim().min(1).max(MAX_JOB_SUMMARY_LENGTH).optional()
});

export const ResumeBackgroundJobRequestDtoSchema = z.object({
  rationale: z.string().trim().min(1).max(MAX_JOB_SUMMARY_LENGTH),
  decisionRef: z.string().trim().min(1).max(200).optional()
});
