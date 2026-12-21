import { z } from 'zod';
import {
  DISCOVERY_SESSION_STATUSES,
  isValidInstant,
  MAX_DISCOVERY_INTENT_SUMMARY_LENGTH,
  MAX_DISCOVERY_TITLE_LENGTH
} from '@solutions-studio/domain';
import { PlanningScopeDtoSchema } from '../product/schemas.js';
import {
  BackgroundJobAttemptDtoSchema,
  BackgroundJobDtoSchema,
  IdempotencyKeyDtoSchema,
  JobResultReferenceDtoSchema
} from '../jobs/schemas.js';

const InstantDtoSchema = z.string().refine(isValidInstant, {
  message: 'Invalid RFC 3339/ISO-8601 instant string with timezone and calendar validity'
});

const Sha256DtoSchema = z.string().regex(/^[a-f0-9]{64}$/);
const NonEmptyIdSchema = z.string().trim().min(1).max(200);

export const DiscoverySessionStatusSchema = z.enum(DISCOVERY_SESSION_STATUSES);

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

export const StartDiscoverySessionRequestDtoSchema = z.object({
  initiativeId: NonEmptyIdSchema.optional(),
  title: z.string().trim().min(1).max(MAX_DISCOVERY_TITLE_LENGTH),
  featureIntentSummary: z.string().trim().min(1).max(MAX_DISCOVERY_INTENT_SUMMARY_LENGTH),
  contextManifestId: NonEmptyIdSchema.optional(),
  idempotencyKey: IdempotencyKeyDtoSchema.optional()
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
  attempts: z.array(BackgroundJobAttemptDtoSchema)
});
