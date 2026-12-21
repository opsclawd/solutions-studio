import { z } from 'zod';
import {
  DISCOVERY_SESSION_STATUSES,
  isValidInstant,
  MAX_BEHAVIORAL_NOTE_LENGTH,
  MAX_DISCOVERY_INTENT_SUMMARY_LENGTH,
  MAX_DISCOVERY_TITLE_LENGTH,
  MAX_OBSERVED_ELEMENT_LENGTH
} from '@solutions-studio/domain';
import { PlanningScopeDtoSchema } from '../product/schemas.js';
import {
  BackgroundJobAttemptDtoSchema,
  BackgroundJobDtoSchema,
  ConfirmedDesignObservationDtoSchema,
  IdempotencyKeyDtoSchema,
  JobResultReferenceDtoSchema
} from '../jobs/schemas.js';
import {
  CandidateFindingDtoSchema,
  RequirementRevisionDtoSchema
} from '../requirements/schemas.js';

const InstantDtoSchema = z.string().refine(isValidInstant, {
  message: 'Invalid RFC 3339/ISO-8601 instant string with timezone and calendar validity'
});

const Sha256DtoSchema = z.string().regex(/^[a-f0-9]{64}$/);
const NonEmptyIdSchema = z.string().trim().min(1).max(200);

export const DiscoverySessionStatusSchema = z.enum(DISCOVERY_SESSION_STATUSES);

export { ConfirmedDesignObservationDtoSchema };

export const ConfirmedDesignObservationInputDtoSchema = z.object({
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
  behavioralNote: z.string().trim().min(1).max(MAX_BEHAVIORAL_NOTE_LENGTH).optional()
});

export const WaitingDecisionSummaryDtoSchema = z.object({
  jobId: NonEmptyIdSchema,
  reason: z.string().max(500),
  decisionRefs: z.array(JobResultReferenceDtoSchema),
  pausedAt: InstantDtoSchema
});

export const DiscoverySessionDtoSchema = z.object({
  id: NonEmptyIdSchema,
  scope: PlanningScopeDtoSchema,
  title: z.string().trim().min(1).max(MAX_DISCOVERY_TITLE_LENGTH),
  featureIntentSummary: z.string().trim().min(1).max(MAX_DISCOVERY_INTENT_SUMMARY_LENGTH),
  featureIntentDigest: Sha256DtoSchema,
  featureIntentSourceId: NonEmptyIdSchema.optional(),
  featureIntentSourceRevisionId: NonEmptyIdSchema.optional(),
  contextManifestId: NonEmptyIdSchema.optional(),
  contextManifestHash: Sha256DtoSchema.optional(),
  status: DiscoverySessionStatusSchema,
  latestJobId: NonEmptyIdSchema.optional(),
  jobIds: z.array(NonEmptyIdSchema),
  resultRefs: z.array(JobResultReferenceDtoSchema),
  waitingDecisionSummary: WaitingDecisionSummaryDtoSchema.optional(),
  createdBy: NonEmptyIdSchema,
  createdAt: InstantDtoSchema,
  updatedAt: InstantDtoSchema,
  version: z.number().int().positive()
});

export const StartDiscoverySessionRequestDtoSchema = z
  .object({
    initiativeId: NonEmptyIdSchema.optional(),
    title: z.string().trim().min(1).max(MAX_DISCOVERY_TITLE_LENGTH),
    featureIntent: z.string().trim().min(1).optional(),
    featureIntentSummary: z
      .string()
      .trim()
      .min(1)
      .max(MAX_DISCOVERY_INTENT_SUMMARY_LENGTH)
      .optional(),
    featureIntentSourceId: NonEmptyIdSchema.optional(),
    contextManifestId: NonEmptyIdSchema.optional(),
    repositoryId: NonEmptyIdSchema.optional(),
    repositorySnapshotId: NonEmptyIdSchema.optional(),
    requiredSourceIds: z.array(NonEmptyIdSchema).optional(),
    excludedSourceIds: z.array(NonEmptyIdSchema).optional(),
    selectedSourceRevisionIds: z.record(NonEmptyIdSchema, NonEmptyIdSchema).optional(),
    productDesignSystemRevisionId: NonEmptyIdSchema.optional(),
    initiativeDesignPackageRevisionId: NonEmptyIdSchema.optional(),
    requireDesignArtifacts: z.boolean().optional(),
    requireRepositorySnapshot: z.boolean().optional(),
    confirmedDesignObservations: z.array(ConfirmedDesignObservationInputDtoSchema).optional(),
    idempotencyKey: IdempotencyKeyDtoSchema.optional()
  })
  .refine((data) => Boolean(data.featureIntent?.trim() || data.featureIntentSummary?.trim()), {
    message: 'Either featureIntent or featureIntentSummary must be provided',
    path: ['featureIntent']
  });

export const CompileDiscoverySessionRequestDtoSchema = z.object({
  featureIntent: z.string().trim().min(1).optional(),
  featureIntentSummary: z
    .string()
    .trim()
    .min(1)
    .max(MAX_DISCOVERY_INTENT_SUMMARY_LENGTH)
    .optional(),
  contextManifestId: NonEmptyIdSchema.optional(),
  repositoryId: NonEmptyIdSchema.optional(),
  repositorySnapshotId: NonEmptyIdSchema.optional(),
  requiredSourceIds: z.array(NonEmptyIdSchema).optional(),
  excludedSourceIds: z.array(NonEmptyIdSchema).optional(),
  selectedSourceRevisionIds: z.record(NonEmptyIdSchema, NonEmptyIdSchema).optional(),
  productDesignSystemRevisionId: NonEmptyIdSchema.optional(),
  initiativeDesignPackageRevisionId: NonEmptyIdSchema.optional(),
  requireDesignArtifacts: z.boolean().optional(),
  requireRepositorySnapshot: z.boolean().optional(),
  confirmedDesignObservations: z.array(ConfirmedDesignObservationInputDtoSchema).optional(),
  idempotencyKey: IdempotencyKeyDtoSchema.optional()
});

export const CompileDiscoverySessionResponseDtoSchema = z.object({
  session: DiscoverySessionDtoSchema,
  job: BackgroundJobDtoSchema,
  idempotentReplay: z.boolean()
});

export const StartDiscoverySessionResponseDtoSchema = z.object({
  session: DiscoverySessionDtoSchema,
  job: BackgroundJobDtoSchema,
  idempotentReplay: z.boolean()
});

export const ListDiscoverySessionsResponseDtoSchema = z.object({
  sessions: z.array(DiscoverySessionDtoSchema)
});

export const DiscoverySessionDetailResponseDtoSchema = z.object({
  session: DiscoverySessionDtoSchema,
  latestJob: BackgroundJobDtoSchema.optional(),
  attempts: z.array(BackgroundJobAttemptDtoSchema),
  compiledRequirements: z.array(RequirementRevisionDtoSchema).optional(),
  compiledFindings: z.array(CandidateFindingDtoSchema).optional(),
  supersededFindings: z.array(CandidateFindingDtoSchema).optional()
});

export const AnalyzeDiscoverySessionRequestDtoSchema = z.object({
  runIndependentPass: z.boolean().optional()
});

export const AnalyzeDiscoverySessionResponseDtoSchema = z.object({
  sessionId: NonEmptyIdSchema,
  scope: PlanningScopeDtoSchema,
  inputDigest: Sha256DtoSchema,
  findings: z.array(CandidateFindingDtoSchema),
  supersededFindings: z.array(CandidateFindingDtoSchema),
  createdCount: z.number().int().nonnegative(),
  reusedCount: z.number().int().nonnegative(),
  supersededCount: z.number().int().nonnegative(),
  respectedResolvedCount: z.number().int().nonnegative(),
  blockerCount: z.number().int().nonnegative(),
  advisoryCount: z.number().int().nonnegative()
});
