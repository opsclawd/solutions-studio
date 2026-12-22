import { z } from 'zod';
import {
  CROSS_REPO_FLAG_KINDS,
  isValidInstant,
  MAX_EPIC_OUTCOME_LENGTH,
  MAX_EPIC_RATIONALE_LENGTH,
  MAX_EPIC_RISK_SUMMARY_LENGTH,
  MAX_EPIC_TITLE_LENGTH,
  MAX_ROADMAP_CHANGE_SUMMARY_LENGTH,
  MAX_UNASSIGNED_RATIONALE_LENGTH,
  ROADMAP_AUTHORITIES,
  ROADMAP_CONFLICT_KINDS,
  ROADMAP_CONFLICT_SEVERITIES,
  ROADMAP_EPIC_DEPENDENCY_KINDS,
  ROADMAP_EPIC_EXECUTABILITIES,
  ROADMAP_EPIC_KINDS,
  ROADMAP_FEATURE_ROLES,
  ROADMAP_GENERATION_RUN_STATUSES,
  ROADMAP_INITIATIVE_BINDINGS,
  ROADMAP_REVISION_ORIGINS,
  ROADMAP_RISK_LEVELS,
  ROADMAP_UNASSIGNED_REASON_KINDS
} from '@solutions-studio/domain';
import { ProductScopeDtoSchema } from '../product/schemas.js';
import { IdempotencyKeyDtoSchema, JobModelRuntimeDtoSchema } from '../jobs/schemas.js';
import { EvidenceReferenceDtoSchema } from '../requirements/schemas.js';

const InstantDtoSchema = z.string().refine(isValidInstant, {
  message: 'Invalid RFC 3339/ISO-8601 instant string with timezone and calendar validity'
});
const Sha256DtoSchema = z.string().regex(/^[0-9a-f]{64}$/);
const NonEmptyIdSchema = z.string().trim().min(1).max(200);

export const RoadmapAuthoritySchema = z.enum(ROADMAP_AUTHORITIES);
export const RoadmapRevisionOriginSchema = z.enum(ROADMAP_REVISION_ORIGINS);
export const RoadmapGenerationRunStatusSchema = z.enum(ROADMAP_GENERATION_RUN_STATUSES);
export const RoadmapEpicKindSchema = z.enum(ROADMAP_EPIC_KINDS);
export const RoadmapEpicExecutabilitySchema = z.enum(ROADMAP_EPIC_EXECUTABILITIES);
export const RoadmapInitiativeBindingSchema = z.enum(ROADMAP_INITIATIVE_BINDINGS);
export const RoadmapRiskLevelSchema = z.enum(ROADMAP_RISK_LEVELS);
export const RoadmapFeatureRoleSchema = z.enum(ROADMAP_FEATURE_ROLES);
export const RoadmapUnassignedReasonKindSchema = z.enum(ROADMAP_UNASSIGNED_REASON_KINDS);
export const RoadmapEpicDependencyKindSchema = z.enum(ROADMAP_EPIC_DEPENDENCY_KINDS);
export const CrossRepoFlagKindSchema = z.enum(CROSS_REPO_FLAG_KINDS);
export const RoadmapConflictKindSchema = z.enum(ROADMAP_CONFLICT_KINDS);
export const RoadmapConflictSeveritySchema = z.enum(ROADMAP_CONFLICT_SEVERITIES);

export const StartRoadmapGenerationRequestSchema = z.object({
  featureIds: z.array(NonEmptyIdSchema).min(1).max(300).optional(),
  repositoryIds: z.array(NonEmptyIdSchema).min(1).max(50).optional(),
  forceRegenerate: z.boolean().optional(),
  targetWaveCount: z.number().int().min(1).max(12).optional(),
  idempotencyKey: IdempotencyKeyDtoSchema.optional(),
  modelRuntime: JobModelRuntimeDtoSchema.optional()
});

export const StartRoadmapGenerationResponseSchema = z.object({
  jobId: NonEmptyIdSchema,
  status: z.string().min(1)
});

export const ApproveRoadmapRevisionRequestSchema = z.object({
  changeSummary: z.string().trim().min(1).max(MAX_ROADMAP_CHANGE_SUMMARY_LENGTH).optional(),
  rationale: z.string().trim().min(1).max(MAX_ROADMAP_CHANGE_SUMMARY_LENGTH).optional(),
  expectedContentDigest: Sha256DtoSchema.optional(),
  expectedGraphDigest: Sha256DtoSchema.optional()
});

export const RoadmapEpicFeatureMappingDtoSchema = z.object({
  featureId: NonEmptyIdSchema,
  featureRevisionId: NonEmptyIdSchema,
  featureContentDigest: Sha256DtoSchema,
  roleInEpic: RoadmapFeatureRoleSchema,
  rationale: z.string().trim().min(1).max(MAX_EPIC_RATIONALE_LENGTH)
});

export const RoadmapEpicDtoSchema = z.object({
  id: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema,
  initiativeBinding: RoadmapInitiativeBindingSchema,
  epicKey: z.string().trim().min(1).max(200),
  title: z.string().trim().min(1).max(MAX_EPIC_TITLE_LENGTH),
  outcome: z.string().trim().min(1).max(MAX_EPIC_OUTCOME_LENGTH),
  rationale: z.string().trim().min(1).max(MAX_EPIC_RATIONALE_LENGTH),
  epicKind: RoadmapEpicKindSchema,
  executability: RoadmapEpicExecutabilitySchema,
  targetRepositoryId: NonEmptyIdSchema.optional(),
  targetRepositorySlug: z.string().trim().min(1).max(200).optional(),
  sequenceOrder: z.number().int().min(1),
  releaseWave: z.number().int().min(1),
  riskLevel: RoadmapRiskLevelSchema,
  riskSummary: z.string().trim().min(1).max(MAX_EPIC_RISK_SUMMARY_LENGTH),
  featureMappings: z.array(RoadmapEpicFeatureMappingDtoSchema).min(1),
  sourceEvidenceRefs: z.array(EvidenceReferenceDtoSchema)
});

export const RoadmapUnassignedFeatureDtoSchema = z.object({
  featureId: NonEmptyIdSchema,
  featureRevisionId: NonEmptyIdSchema,
  featureContentDigest: Sha256DtoSchema,
  reasonKind: RoadmapUnassignedReasonKindSchema,
  rationale: z.string().trim().min(1).max(MAX_UNASSIGNED_RATIONALE_LENGTH),
  blockingConflictId: NonEmptyIdSchema.optional()
});

export const RoadmapEpicDependencyDtoSchema = z.object({
  id: NonEmptyIdSchema,
  prerequisiteEpicId: NonEmptyIdSchema,
  dependentEpicId: NonEmptyIdSchema,
  kind: RoadmapEpicDependencyKindSchema,
  isCrossRepository: z.boolean(),
  canShareExecutionBatch: z.boolean(),
  rationale: z.string().trim().min(1).max(MAX_EPIC_RATIONALE_LENGTH),
  derivedFromFeatureEdgeIds: z.array(NonEmptyIdSchema),
  derivedFromFeatureEdgeRevisionIds: z.array(NonEmptyIdSchema)
});

export const CrossRepoWorkFlagDtoSchema = z.object({
  id: NonEmptyIdSchema,
  kind: CrossRepoFlagKindSchema,
  featureId: NonEmptyIdSchema.optional(),
  epicIds: z.array(NonEmptyIdSchema),
  repositoryIds: z.array(NonEmptyIdSchema),
  summary: z.string().trim().min(1).max(1500),
  remediationGuidance: z.string().trim().min(1).max(1500)
});

export const RoadmapConflictDtoSchema = z.object({
  id: NonEmptyIdSchema,
  kind: RoadmapConflictKindSchema,
  severity: RoadmapConflictSeveritySchema,
  message: z.string().trim().min(1).max(2000),
  affectedEpicIds: z.array(NonEmptyIdSchema),
  affectedFeatureIds: z.array(NonEmptyIdSchema),
  affectedEdgeIds: z.array(NonEmptyIdSchema),
  cyclePath: z.array(NonEmptyIdSchema).optional(),
  remediationOptions: z.array(z.string().trim().min(1)).min(1),
  clarificationProposalId: NonEmptyIdSchema.optional()
});

export const RoadmapCoverageSummaryDtoSchema = z.object({
  totalInputFeatures: z.number().int().min(0),
  acceptedFeatureCount: z.number().int().min(0),
  deferredFeatureCount: z.number().int().min(0),
  assignedAcceptedFeatureCount: z.number().int().min(0),
  unassignedAcceptedFeatureCount: z.number().int().min(0),
  deferredVisibleCount: z.number().int().min(0),
  epicCount: z.number().int().min(0),
  executableEpicCount: z.number().int().min(0),
  blockedEpicCount: z.number().int().min(0),
  crossRepoDependencyCount: z.number().int().min(0),
  blockingConflictCount: z.number().int().min(0)
});

export const RoadmapRevisionDtoSchema = z.object({
  id: NonEmptyIdSchema,
  roadmapId: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  revisionNumber: z.number().int().min(1),
  supersedesRevisionId: NonEmptyIdSchema.optional(),
  revisionOrigin: RoadmapRevisionOriginSchema,
  authority: RoadmapAuthoritySchema,
  generationRunId: NonEmptyIdSchema.optional(),
  contextManifestId: NonEmptyIdSchema.optional(),
  contextManifestHash: Sha256DtoSchema.optional(),
  inputDigest: Sha256DtoSchema,
  contentDigest: Sha256DtoSchema,
  graphDigest: Sha256DtoSchema,
  pinnedPriorityRevisionMap: z.record(NonEmptyIdSchema, NonEmptyIdSchema),
  pinnedDependencyEdgeRevisionMap: z.record(NonEmptyIdSchema, NonEmptyIdSchema),
  pinnedAlignmentRevisionMap: z.record(NonEmptyIdSchema, NonEmptyIdSchema).optional(),
  epics: z.array(RoadmapEpicDtoSchema),
  unassignedFeatures: z.array(RoadmapUnassignedFeatureDtoSchema),
  epicDependencies: z.array(RoadmapEpicDependencyDtoSchema),
  crossRepoFlags: z.array(CrossRepoWorkFlagDtoSchema),
  conflicts: z.array(RoadmapConflictDtoSchema),
  coverageSummary: RoadmapCoverageSummaryDtoSchema,
  createdBy: NonEmptyIdSchema,
  createdByActorType: z.enum(['human', 'system', 'agent']),
  createdAt: InstantDtoSchema,
  changeSummary: z.string().trim().min(1).max(MAX_ROADMAP_CHANGE_SUMMARY_LENGTH).optional()
});

export const ProductRoadmapDtoSchema = z.object({
  id: NonEmptyIdSchema,
  scope: ProductScopeDtoSchema,
  productId: NonEmptyIdSchema,
  activeRevisionId: NonEmptyIdSchema,
  approvedRevisionId: NonEmptyIdSchema.optional(),
  pendingRevisionId: NonEmptyIdSchema.optional(),
  latestAiRevisionId: NonEmptyIdSchema.optional(),
  latestRevisionNumber: z.number().int().min(1),
  authority: RoadmapAuthoritySchema,
  approvedBy: NonEmptyIdSchema.optional(),
  approvedByName: z.string().trim().min(1).optional(),
  approvedAt: InstantDtoSchema.optional(),
  version: z.number().int().min(1),
  createdBy: NonEmptyIdSchema,
  createdAt: InstantDtoSchema,
  updatedBy: NonEmptyIdSchema,
  updatedAt: InstantDtoSchema
});

export const RoadmapGenerationRunDtoSchema = z.object({
  id: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  backgroundJobId: NonEmptyIdSchema.optional(),
  contextManifestId: NonEmptyIdSchema,
  contextManifestHash: Sha256DtoSchema,
  pinnedFeatureRevisionMap: z.record(NonEmptyIdSchema, NonEmptyIdSchema),
  pinnedPriorityRevisionMap: z.record(NonEmptyIdSchema, NonEmptyIdSchema),
  pinnedDependencyEdgeRevisionMap: z.record(NonEmptyIdSchema, NonEmptyIdSchema),
  pinnedAlignmentRunIds: z.array(NonEmptyIdSchema),
  pinnedAlignmentRevisionMap: z.record(NonEmptyIdSchema, NonEmptyIdSchema),
  pinnedGoalIds: z.array(NonEmptyIdSchema),
  pinnedRepositoryIds: z.array(NonEmptyIdSchema),
  pinnedExistingInitiativeIds: z.array(NonEmptyIdSchema),
  inputDigest: Sha256DtoSchema,
  status: RoadmapGenerationRunStatusSchema,
  summary: z.string().trim().min(1).max(2000),
  modelProvider: z.string().trim().min(1).optional(),
  modelId: z.string().trim().min(1).optional(),
  omissionDisclosures: z.array(z.string().trim().min(1)),
  missingEvidenceDisclosures: z.array(z.string().trim().min(1)),
  emittedProposalIds: z.array(NonEmptyIdSchema),
  producedRevisionId: NonEmptyIdSchema.optional(),
  createdBy: NonEmptyIdSchema,
  createdAt: InstantDtoSchema,
  updatedAt: InstantDtoSchema,
  completedAt: InstantDtoSchema.optional()
});

export const RoadmapEpicGraphDtoSchema = z.object({
  scope: ProductScopeDtoSchema,
  epics: z.array(RoadmapEpicDtoSchema),
  epicDependencies: z.array(RoadmapEpicDependencyDtoSchema),
  topologicalOrder: z.array(NonEmptyIdSchema),
  conflicts: z.array(RoadmapConflictDtoSchema),
  graphDigest: Sha256DtoSchema
});

export const GetProductRoadmapResponseSchema = z.object({
  roadmap: ProductRoadmapDtoSchema,
  activeRevision: RoadmapRevisionDtoSchema,
  approvedRevision: RoadmapRevisionDtoSchema.optional(),
  pendingRevision: RoadmapRevisionDtoSchema.optional()
});

export const ListRoadmapRevisionsResponseSchema = z.object({
  revisions: z.array(RoadmapRevisionDtoSchema)
});

export const GetRoadmapRevisionResponseSchema = z.object({
  revision: RoadmapRevisionDtoSchema
});

export const ListRoadmapGenerationRunsResponseSchema = z.object({
  runs: z.array(RoadmapGenerationRunDtoSchema)
});

export const GetRoadmapGenerationRunResponseSchema = z.object({
  run: RoadmapGenerationRunDtoSchema
});

export const ApproveRoadmapRevisionResponseSchema = z.object({
  roadmap: ProductRoadmapDtoSchema,
  approvedRevision: RoadmapRevisionDtoSchema,
  approvalAudit: z.object({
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
  })
});
