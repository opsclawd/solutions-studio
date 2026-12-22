import { z } from 'zod';
import {
  INITIATIVE_SELECTION_ORIGIN_KINDS,
  isValidInstant,
  MAX_ROADMAP_CHANGE_SUMMARY_LENGTH,
  ROADMAP_STALENESS_REASON_KINDS
} from '@solutions-studio/domain';
import { InitiativeDtoSchema } from '../product/schemas.js';
import {
  RoadmapEpicDependencyDtoSchema,
  RoadmapEpicDtoSchema,
  RoadmapFeatureRoleSchema,
  RoadmapRevisionDtoSchema,
  RoadmapUnassignedFeatureDtoSchema,
  ProductRoadmapDtoSchema
} from './roadmapGenerationSchemas.js';

const InstantDtoSchema = z.string().refine(isValidInstant, {
  message: 'Invalid RFC 3339/ISO-8601 instant string with timezone and calendar validity'
});
const Sha256DtoSchema = z.string().regex(/^[0-9a-f]{64}$/);
const NonEmptyIdSchema = z.string().trim().min(1).max(200);

export const RoadmapStalenessReasonKindSchema = z.enum(ROADMAP_STALENESS_REASON_KINDS);
export const InitiativeSelectionOriginKindSchema = z.enum(INITIATIVE_SELECTION_ORIGIN_KINDS);

export const RoadmapStalenessReasonDtoSchema = z.object({
  kind: RoadmapStalenessReasonKindSchema,
  entityId: NonEmptyIdSchema,
  message: z.string().trim().min(1),
  expectedRevisionId: z.string().trim().min(1).optional(),
  actualRevisionId: z.string().trim().min(1).optional()
});

export const RoadmapStalenessReportDtoSchema = z.object({
  roadmapId: NonEmptyIdSchema,
  revisionId: NonEmptyIdSchema,
  revisionNumber: z.number().int().min(1),
  isStale: z.boolean(),
  reasons: z.array(RoadmapStalenessReasonDtoSchema),
  evaluatedAt: InstantDtoSchema
});

export const GetRoadmapStalenessResponseSchema = z.object({
  staleness: RoadmapStalenessReportDtoSchema
});

export const EditRoadmapRevisionRequestSchema = z.object({
  epics: z.array(RoadmapEpicDtoSchema),
  unassignedFeatures: z.array(RoadmapUnassignedFeatureDtoSchema),
  epicDependencies: z.array(RoadmapEpicDependencyDtoSchema).default([]),
  changeSummary: z.string().trim().min(1).max(MAX_ROADMAP_CHANGE_SUMMARY_LENGTH).optional(),
  expectedVersion: z.number().int().min(1).optional()
});

export const EditRoadmapRevisionResponseSchema = z.object({
  roadmap: ProductRoadmapDtoSchema,
  revision: RoadmapRevisionDtoSchema,
  staleness: RoadmapStalenessReportDtoSchema
});

export const RoadmapApprovalAuditRecordDtoSchema = z.object({
  id: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  roadmapId: NonEmptyIdSchema,
  sourceRevisionId: NonEmptyIdSchema,
  approvedRevisionId: NonEmptyIdSchema,
  revisionNumber: z.number().int().min(1),
  inputDigest: Sha256DtoSchema,
  contentDigest: Sha256DtoSchema,
  graphDigest: Sha256DtoSchema,
  approvedBy: NonEmptyIdSchema,
  approvedByName: z.string().trim().min(1).optional(),
  actorType: z.enum(['human', 'system', 'agent']),
  approvedAt: InstantDtoSchema,
  rationale: z.string().trim().min(1).max(MAX_ROADMAP_CHANGE_SUMMARY_LENGTH).optional(),
  stalenessCheckedAt: InstantDtoSchema,
  blockingConflictCount: z.number().int().min(0),
  executableEpicCount: z.number().int().min(0),
  deferredFeatureCount: z.number().int().min(0)
});

export const ListRoadmapApprovalAuditsResponseSchema = z.object({
  approvals: z.array(RoadmapApprovalAuditRecordDtoSchema)
});

export const PinnedInitiativeFeatureReferenceDtoSchema = z.object({
  featureId: NonEmptyIdSchema,
  featureRevisionId: NonEmptyIdSchema,
  featureContentDigest: Sha256DtoSchema,
  roleInEpic: RoadmapFeatureRoleSchema,
  priorityRevisionId: NonEmptyIdSchema.optional(),
  alignmentRevisionId: NonEmptyIdSchema.optional()
});

export const InitiativeSelectionRecordDtoSchema = z.object({
  id: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema,
  originKind: InitiativeSelectionOriginKindSchema,
  targetRepositoryId: NonEmptyIdSchema,
  targetRepositorySlug: z.string().trim().min(1).max(200),
  roadmapId: NonEmptyIdSchema.optional(),
  roadmapRevisionId: NonEmptyIdSchema.optional(),
  roadmapRevisionNumber: z.number().int().min(1).optional(),
  roadmapContentDigest: Sha256DtoSchema.optional(),
  roadmapGraphDigest: Sha256DtoSchema.optional(),
  roadmapApprovalAuditId: NonEmptyIdSchema.optional(),
  roadmapEpicId: NonEmptyIdSchema.optional(),
  roadmapEpicKey: z.string().trim().min(1).max(200).optional(),
  roadmapEpicTitle: z.string().trim().min(1).max(200).optional(),
  roadmapEpicOutcome: z.string().trim().min(1).max(2000).optional(),
  founderIntentSummary: z.string().trim().min(1).max(4000).optional(),
  pinnedFeatureRefs: z.array(PinnedInitiativeFeatureReferenceDtoSchema),
  selectedBy: NonEmptyIdSchema,
  selectedByName: z.string().trim().min(1).optional(),
  selectedByActorType: z.enum(['human', 'system', 'agent']),
  selectedAt: InstantDtoSchema,
  rationale: z.string().trim().min(1).max(MAX_ROADMAP_CHANGE_SUMMARY_LENGTH).optional()
});

export const SelectRoadmapEpicInitiativeRequestSchema = z.object({
  mode: z.enum(['create', 'reuse']).default('create'),
  existingInitiativeId: NonEmptyIdSchema.optional(),
  name: z.string().trim().min(1).max(160).optional(),
  slug: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  expectedContentDigest: Sha256DtoSchema.optional(),
  rationale: z.string().trim().min(1).max(MAX_ROADMAP_CHANGE_SUMMARY_LENGTH).optional()
});

export const SelectRoadmapEpicInitiativeResponseSchema = z.object({
  initiative: InitiativeDtoSchema,
  selection: InitiativeSelectionRecordDtoSchema,
  reusedExistingInitiative: z.boolean()
});

export const ListInitiativeSelectionsResponseSchema = z.object({
  selections: z.array(InitiativeSelectionRecordDtoSchema)
});

export const GetInitiativeSelectionResponseSchema = z.object({
  selection: InitiativeSelectionRecordDtoSchema.nullable(),
  history: z.array(InitiativeSelectionRecordDtoSchema)
});

export const CreateDirectEpicInitiativeRequestSchema = z.object({
  name: z.string().trim().min(1).max(160),
  slug: z.string().trim().min(1).max(120),
  founderIntentSummary: z.string().trim().min(1).max(4000),
  targetRepositoryId: NonEmptyIdSchema,
  description: z.string().trim().max(2000).optional(),
  featureIds: z.array(NonEmptyIdSchema).max(100).optional(),
  createIntentSource: z.boolean().default(true)
});

export const CreateDirectEpicInitiativeResponseSchema = z.object({
  initiative: InitiativeDtoSchema,
  selection: InitiativeSelectionRecordDtoSchema,
  intentSourceId: NonEmptyIdSchema.optional()
});
