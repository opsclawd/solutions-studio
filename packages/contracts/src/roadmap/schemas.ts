import { z } from 'zod';
import {
  FEATURE_AUTHORITIES,
  FEATURE_CONFIDENCE_LEVELS,
  FEATURE_EXTRACTION_RUN_STATUSES,
  FEATURE_LIFECYCLE_STATES,
  FEATURE_OVERLAP_DETECTION_SOURCES,
  FEATURE_OVERLAP_KINDS,
  FEATURE_OVERLAP_STATUSES,
  FEATURE_REVISION_ORIGINS,
  isValidInstant,
  MAX_FEATURE_CHANGE_SUMMARY_LENGTH,
  MAX_FEATURE_EXCERPT_LENGTH,
  MAX_FEATURE_GROUP_LENGTH,
  MAX_FEATURE_OUTCOME_LENGTH,
  MAX_FEATURE_PRIORITY_LABEL_LENGTH,
  MAX_FEATURE_RATIONALE_LENGTH,
  MAX_FEATURE_STABLE_KEY_LENGTH,
  MAX_FEATURE_TARGET_USER_LENGTH,
  MAX_FEATURE_TITLE_LENGTH,
  MAX_FEATURE_UNKNOWN_LENGTH
} from '@solutions-studio/domain';
import { ProductScopeDtoSchema } from '../product/schemas.js';
import { EvidenceReferenceDtoSchema } from '../requirements/schemas.js';
import { IdempotencyKeyDtoSchema, JobModelRuntimeDtoSchema } from '../jobs/schemas.js';

const InstantDtoSchema = z.string().refine(isValidInstant, {
  message: 'Invalid RFC 3339/ISO-8601 instant string with timezone and calendar validity'
});
const Sha256DtoSchema = z.string().regex(/^[a-f0-9]{64}$/);
const NonEmptyIdSchema = z.string().trim().min(1).max(200);

export const FeatureLifecycleStateSchema = z.enum(FEATURE_LIFECYCLE_STATES);
export const FeatureAuthoritySchema = z.enum(FEATURE_AUTHORITIES);
export const FeatureRevisionOriginSchema = z.enum(FEATURE_REVISION_ORIGINS);
export const FeatureConfidenceLevelSchema = z.enum(FEATURE_CONFIDENCE_LEVELS);
export const FeatureExtractionRunStatusSchema = z.enum(FEATURE_EXTRACTION_RUN_STATUSES);
export const FeatureOverlapKindSchema = z.enum(FEATURE_OVERLAP_KINDS);
export const FeatureOverlapStatusSchema = z.enum(FEATURE_OVERLAP_STATUSES);
export const FeatureOverlapDetectionSourceSchema = z.enum(FEATURE_OVERLAP_DETECTION_SOURCES);
export const FeatureActorTypeSchema = z.enum(['human', 'system', 'agent']);

export const FeatureSourcePriorityDtoSchema = z.object({
  statedLabel: z.string().trim().min(1).max(MAX_FEATURE_PRIORITY_LABEL_LENGTH),
  evidenceRef: EvidenceReferenceDtoSchema,
  sourceExcerpt: z.string().trim().min(1).max(MAX_FEATURE_EXCERPT_LENGTH)
});

export const FeatureEvidenceItemDtoSchema = z.object({
  sourceId: NonEmptyIdSchema,
  evidenceRef: EvidenceReferenceDtoSchema,
  sourceWording: z.string().trim().min(1).max(MAX_FEATURE_EXCERPT_LENGTH)
});

export const ResolvedFeatureEvidenceLinkDtoSchema = z.object({
  sourceId: NonEmptyIdSchema,
  sourceRevisionId: NonEmptyIdSchema,
  locator: z.string().trim().min(1),
  sourceWording: z.string(),
  resolved: z.boolean(),
  sourceStatus: z.enum(['ACTIVE', 'SUPERSEDED', 'ARCHIVED', 'MISSING']),
  headingPath: z.string().optional(),
  startLine: z.number().int().positive().optional(),
  endLine: z.number().int().positive().optional(),
  currentText: z.string().optional(),
  matchesPreservedWording: z.boolean()
});

export const FeatureRevisionDtoSchema = z.object({
  id: NonEmptyIdSchema,
  featureId: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  revisionNumber: z.number().int().positive(),
  supersedesRevisionId: NonEmptyIdSchema.optional(),
  revisionOrigin: FeatureRevisionOriginSchema,
  authority: FeatureAuthoritySchema,
  title: z.string().trim().min(1).max(MAX_FEATURE_TITLE_LENGTH),
  conciseOutcome: z.string().trim().min(1).max(MAX_FEATURE_OUTCOME_LENGTH),
  targetUsers: z.array(z.string().trim().min(1).max(MAX_FEATURE_TARGET_USER_LENGTH)),
  proposedGroup: z.string().trim().min(1).max(MAX_FEATURE_GROUP_LENGTH).optional(),
  sourcePriority: FeatureSourcePriorityDtoSchema.optional(),
  confidence: FeatureConfidenceLevelSchema,
  unknowns: z.array(z.string().trim().min(1).max(MAX_FEATURE_UNKNOWN_LENGTH)),
  evidence: z.array(FeatureEvidenceItemDtoSchema),
  extractionRunId: NonEmptyIdSchema.optional(),
  contextManifestId: NonEmptyIdSchema.optional(),
  contentDigest: Sha256DtoSchema,
  createdBy: NonEmptyIdSchema,
  createdByActorType: FeatureActorTypeSchema,
  createdAt: InstantDtoSchema,
  changeSummary: z.string().trim().min(1).max(MAX_FEATURE_CHANGE_SUMMARY_LENGTH).optional()
});

export const FeatureInventoryItemDtoSchema = z.object({
  id: NonEmptyIdSchema,
  scope: ProductScopeDtoSchema,
  stableKey: z.string().trim().min(1).max(MAX_FEATURE_STABLE_KEY_LENGTH),
  activeRevisionId: NonEmptyIdSchema,
  pendingRevisionId: NonEmptyIdSchema.optional(),
  latestRevisionNumber: z.number().int().positive(),
  lifecycleState: FeatureLifecycleStateSchema,
  authority: FeatureAuthoritySchema,
  approvedBy: NonEmptyIdSchema.optional(),
  approvedByName: z.string().trim().min(1).max(200).optional(),
  approvedAt: InstantDtoSchema.optional(),
  approvedRevisionId: NonEmptyIdSchema.optional(),
  archived: z.boolean(),
  archivedAt: InstantDtoSchema.optional(),
  archivedBy: NonEmptyIdSchema.optional(),
  archiveRationale: z.string().trim().min(1).max(MAX_FEATURE_RATIONALE_LENGTH).optional(),
  version: z.number().int().positive(),
  createdBy: NonEmptyIdSchema,
  createdAt: InstantDtoSchema,
  updatedBy: NonEmptyIdSchema,
  updatedAt: InstantDtoSchema
});

export const FeatureInventoryWithRevisionsDtoSchema = z.object({
  item: FeatureInventoryItemDtoSchema,
  activeRevision: FeatureRevisionDtoSchema,
  pendingRevision: FeatureRevisionDtoSchema.optional()
});

export const FeatureOverlapCandidateDtoSchema = z.object({
  id: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  sourceFeatureId: NonEmptyIdSchema,
  targetFeatureId: NonEmptyIdSchema,
  relationshipKind: FeatureOverlapKindSchema,
  status: FeatureOverlapStatusSchema,
  detectionSource: FeatureOverlapDetectionSourceSchema,
  similarityScore: z.number().min(0).max(1).optional(),
  rationale: z.string().trim().min(1).max(MAX_FEATURE_RATIONALE_LENGTH),
  evidence: z.array(FeatureEvidenceItemDtoSchema),
  extractionRunId: NonEmptyIdSchema.optional(),
  detectedAt: InstantDtoSchema,
  resolvedBy: NonEmptyIdSchema.optional(),
  resolvedAt: InstantDtoSchema.optional(),
  resolutionRationale: z.string().trim().min(1).max(MAX_FEATURE_RATIONALE_LENGTH).optional()
});

export const FeatureExtractionSummaryDtoSchema = z.object({
  createdCount: z.number().int().nonnegative(),
  updatedCount: z.number().int().nonnegative(),
  pendingProposalCount: z.number().int().nonnegative(),
  unchangedCount: z.number().int().nonnegative(),
  overlapCount: z.number().int().nonnegative(),
  conflictCount: z.number().int().nonnegative()
});

export const FeatureExtractionRunDtoSchema = z.object({
  id: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  backgroundJobId: NonEmptyIdSchema,
  contextManifestId: NonEmptyIdSchema,
  contextManifestHash: Sha256DtoSchema,
  inputDigest: Sha256DtoSchema,
  status: FeatureExtractionRunStatusSchema,
  chunkCount: z.number().int().nonnegative(),
  processedChunks: z.number().int().nonnegative(),
  omissionDisclosures: z.array(z.string()),
  incompleteEvidenceWarnings: z.array(z.string()),
  summary: FeatureExtractionSummaryDtoSchema,
  modelRuntime: JobModelRuntimeDtoSchema.optional(),
  extractorVersion: z.string().trim().min(1).max(120),
  promptVersion: z.string().trim().min(1).max(120),
  createdBy: NonEmptyIdSchema,
  createdAt: InstantDtoSchema,
  updatedAt: InstantDtoSchema,
  completedAt: InstantDtoSchema.optional(),
  errorMessage: z.string().max(1000).optional()
});

export const StartFeatureExtractionRequestDtoSchema = z.object({
  idempotencyKey: IdempotencyKeyDtoSchema.optional(),
  sourceIds: z.array(NonEmptyIdSchema).max(200).optional(),
  excludedSourceIds: z.array(NonEmptyIdSchema).max(200).optional(),
  selectedSourceRevisionIds: z.record(NonEmptyIdSchema, NonEmptyIdSchema).optional(),
  maxChunkBytes: z.number().int().min(1000).max(100_000).optional(),
  forceReextract: z.boolean().optional()
});

export const CreateFeatureRequestDtoSchema = z.object({
  title: z.string().trim().min(1).max(MAX_FEATURE_TITLE_LENGTH),
  conciseOutcome: z.string().trim().min(1).max(MAX_FEATURE_OUTCOME_LENGTH),
  targetUsers: z.array(z.string().trim().min(1).max(MAX_FEATURE_TARGET_USER_LENGTH)).default([]),
  proposedGroup: z.string().trim().min(1).max(MAX_FEATURE_GROUP_LENGTH).optional(),
  sourcePriority: FeatureSourcePriorityDtoSchema.optional(),
  confidence: FeatureConfidenceLevelSchema.default('high'),
  unknowns: z.array(z.string().trim().min(1).max(MAX_FEATURE_UNKNOWN_LENGTH)).default([]),
  evidence: z.array(FeatureEvidenceItemDtoSchema).default([]),
  stableKey: z.string().trim().min(1).max(MAX_FEATURE_STABLE_KEY_LENGTH).optional(),
  lifecycleState: z.enum(['proposed', 'accepted']).default('proposed')
});

export const EditFeatureRequestDtoSchema = z.object({
  expectedVersion: z.number().int().positive(),
  title: z.string().trim().min(1).max(MAX_FEATURE_TITLE_LENGTH).optional(),
  conciseOutcome: z.string().trim().min(1).max(MAX_FEATURE_OUTCOME_LENGTH).optional(),
  targetUsers: z.array(z.string().trim().min(1).max(MAX_FEATURE_TARGET_USER_LENGTH)).optional(),
  proposedGroup: z.string().trim().min(1).max(MAX_FEATURE_GROUP_LENGTH).nullable().optional(),
  sourcePriority: FeatureSourcePriorityDtoSchema.nullable().optional(),
  confidence: FeatureConfidenceLevelSchema.optional(),
  unknowns: z.array(z.string().trim().min(1).max(MAX_FEATURE_UNKNOWN_LENGTH)).optional(),
  evidence: z.array(FeatureEvidenceItemDtoSchema).optional(),
  changeSummary: z.string().trim().min(1).max(MAX_FEATURE_CHANGE_SUMMARY_LENGTH).optional()
});

export const TransitionFeatureLifecycleRequestDtoSchema = z.object({
  expectedVersion: z.number().int().positive(),
  action: z.enum([
    'accept',
    'defer',
    'reject',
    'reopen',
    'apply-pending-revision',
    'dismiss-pending-revision'
  ])
});

export const ArchiveFeatureRequestDtoSchema = z.object({
  expectedVersion: z.number().int().positive(),
  archived: z.boolean(),
  rationale: z.string().trim().min(1).max(MAX_FEATURE_RATIONALE_LENGTH).optional()
});

export const ResolveFeatureOverlapRequestDtoSchema = z.object({
  status: z.enum([
    'confirmed-duplicate',
    'merged',
    'kept-separate',
    'conflict-acknowledged',
    'dismissed'
  ]),
  rationale: z.string().trim().min(1).max(MAX_FEATURE_RATIONALE_LENGTH).optional(),
  primaryFeatureId: NonEmptyIdSchema.optional()
});

export const ListFeaturesQueryDtoSchema = z.object({
  lifecycleState: FeatureLifecycleStateSchema.optional(),
  includeArchived: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  proposedGroup: z.string().trim().min(1).max(MAX_FEATURE_GROUP_LENGTH).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  offset: z.coerce.number().int().min(0).optional()
});

export const ListFeatureOverlapsQueryDtoSchema = z.object({
  status: FeatureOverlapStatusSchema.optional(),
  relationshipKind: FeatureOverlapKindSchema.optional(),
  featureId: NonEmptyIdSchema.optional()
});

// Strict LLM extraction output schema
export const ExtractedFeatureEvidenceDtoSchema = z.object({
  sourceRevisionId: NonEmptyIdSchema,
  locator: z.string().trim().min(1).max(500),
  sourceWording: z.string().trim().min(1).max(MAX_FEATURE_EXCERPT_LENGTH)
});

export const ExtractedSourcePriorityDtoSchema = z.object({
  statedLabel: z.string().trim().min(1).max(MAX_FEATURE_PRIORITY_LABEL_LENGTH),
  sourceRevisionId: NonEmptyIdSchema,
  locator: z.string().trim().min(1).max(500),
  sourceExcerpt: z.string().trim().min(1).max(MAX_FEATURE_EXCERPT_LENGTH)
});

export const ExtractedFeatureCandidateDtoSchema = z.object({
  candidateKey: z.string().trim().min(1).max(MAX_FEATURE_STABLE_KEY_LENGTH).optional(),
  title: z.string().trim().min(1).max(MAX_FEATURE_TITLE_LENGTH),
  conciseOutcome: z.string().trim().min(1).max(MAX_FEATURE_OUTCOME_LENGTH),
  targetUsers: z.array(z.string().trim().min(1).max(MAX_FEATURE_TARGET_USER_LENGTH)).default([]),
  proposedGroup: z.string().trim().min(1).max(MAX_FEATURE_GROUP_LENGTH).nullish(),
  sourcePriority: ExtractedSourcePriorityDtoSchema.nullish(),
  confidence: FeatureConfidenceLevelSchema,
  unknowns: z.array(z.string().trim().min(1).max(MAX_FEATURE_UNKNOWN_LENGTH)).default([]),
  evidence: z.array(ExtractedFeatureEvidenceDtoSchema).min(1)
});

export const ExtractedOverlapDtoSchema = z.object({
  sourceCandidateIndex: z.number().int().nonnegative(),
  targetCandidateIndex: z.number().int().nonnegative().optional(),
  targetExistingFeatureId: NonEmptyIdSchema.optional(),
  relationshipKind: FeatureOverlapKindSchema,
  similarityScore: z.number().min(0).max(1).optional(),
  rationale: z.string().trim().min(1).max(MAX_FEATURE_RATIONALE_LENGTH)
});

export const ExtractedFeatureBatchDtoSchema = z.object({
  features: z.array(ExtractedFeatureCandidateDtoSchema),
  overlaps: z.array(ExtractedOverlapDtoSchema).default([]),
  warnings: z.array(z.string().trim().min(1).max(500)).default([])
});
