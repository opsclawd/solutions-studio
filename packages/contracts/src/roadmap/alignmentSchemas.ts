import { z } from 'zod';
import {
  ALIGNMENT_AUTHORITIES,
  ALIGNMENT_CONFIDENCE_LEVELS,
  ALIGNMENT_DISAGREEMENT_KINDS,
  ALIGNMENT_REVISION_ORIGINS,
  ALIGNMENT_RUN_STATUSES,
  ALIGNMENT_SNAPSHOT_AVAILABILITIES,
  ALIGNMENT_STALENESS_REASONS,
  CAPABILITY_CLASSIFICATIONS,
  CONTRADICTION_SEVERITIES,
  FEATURE_ALIGNMENT_CLASSIFICATIONS,
  isValidInstant,
  MAX_ALIGNMENT_CHANGE_SUMMARY_LENGTH,
  MAX_ALIGNMENT_DELTA_LENGTH,
  MAX_ALIGNMENT_GAP_LENGTH,
  MAX_ALIGNMENT_RATIONALE_LENGTH,
  MAX_ALIGNMENT_UNCERTAINTY_LENGTH,
  MAX_TRACKER_OVERLAP_RATIONALE_LENGTH,
  SNAPSHOT_FILE_CATEGORIES,
  TRACKER_OVERLAP_DETECTION_SOURCES,
  TRACKER_OVERLAP_KINDS,
  TRACKER_OVERLAP_STATUSES
} from '@solutions-studio/domain';
import { ProductScopeDtoSchema } from '../product/schemas.js';
import { IdempotencyKeyDtoSchema, JobModelRuntimeDtoSchema } from '../jobs/schemas.js';

const InstantDtoSchema = z.string().refine(isValidInstant, {
  message: 'Invalid RFC 3339/ISO-8601 instant string with timezone and calendar validity'
});
const Sha256DtoSchema = z.string().regex(/^[a-f0-9]{64}$/);
const CommitShaDtoSchema = z.string().regex(/^[a-f0-9]{40}$/);
const NonEmptyIdSchema = z.string().trim().min(1).max(200);

export const FeatureAlignmentClassificationSchema = z.enum(FEATURE_ALIGNMENT_CLASSIFICATIONS);
export const AlignmentAuthoritySchema = z.enum(ALIGNMENT_AUTHORITIES);
export const AlignmentRevisionOriginSchema = z.enum(ALIGNMENT_REVISION_ORIGINS);
export const AlignmentRunStatusSchema = z.enum(ALIGNMENT_RUN_STATUSES);
export const AlignmentConfidenceLevelSchema = z.enum(ALIGNMENT_CONFIDENCE_LEVELS);
export const AlignmentSnapshotAvailabilitySchema = z.enum(ALIGNMENT_SNAPSHOT_AVAILABILITIES);
export const AlignmentDisagreementKindSchema = z.enum(ALIGNMENT_DISAGREEMENT_KINDS);
export const TrackerOverlapKindSchema = z.enum(TRACKER_OVERLAP_KINDS);
export const TrackerOverlapStatusSchema = z.enum(TRACKER_OVERLAP_STATUSES);
export const TrackerOverlapDetectionSourceSchema = z.enum(TRACKER_OVERLAP_DETECTION_SOURCES);
export const AlignmentStalenessReasonSchema = z.enum(ALIGNMENT_STALENESS_REASONS);
export const AlignmentActorTypeSchema = z.enum(['human', 'system', 'agent']);

export const FileAlignmentCitationDtoSchema = z.object({
  kind: z.literal('file'),
  path: z.string().trim().min(1).max(500),
  contentHash: Sha256DtoSchema,
  locator: z.string().trim().min(1).max(300),
  startLine: z.number().int().min(1).optional(),
  endLine: z.number().int().min(1).optional(),
  fileCategory: z.enum(SNAPSHOT_FILE_CATEGORIES)
});

export const CapabilityEntryAlignmentCitationDtoSchema = z.object({
  kind: z.literal('capability-entry'),
  entryId: NonEmptyIdSchema,
  name: z.string().trim().min(1).max(300),
  capabilityClassification: z.enum(CAPABILITY_CLASSIFICATIONS),
  locator: z.string().trim().min(1).max(300).optional()
});

export const TrackerAlignmentCitationDtoSchema = z.object({
  kind: z.enum(['issue', 'pull_request']),
  number: z.number().int().min(1),
  title: z.string().trim().min(1).max(500),
  state: z.string().trim().min(1).max(50),
  htmlUrl: z.string().trim().min(1).max(1000),
  trackerSnapshotHash: Sha256DtoSchema
});

export const AlignmentEvidenceCitationDtoSchema = z.discriminatedUnion('kind', [
  FileAlignmentCitationDtoSchema,
  CapabilityEntryAlignmentCitationDtoSchema,
  TrackerAlignmentCitationDtoSchema
]);

export const AlignmentDisagreementDtoSchema = z.object({
  kind: AlignmentDisagreementKindSchema,
  summary: z.string().trim().min(1).max(1000),
  claimedCitation: AlignmentEvidenceCitationDtoSchema.optional(),
  observedCitation: AlignmentEvidenceCitationDtoSchema.optional(),
  severity: z.enum(CONTRADICTION_SEVERITIES)
});

export const FeatureAlignmentRevisionDtoSchema = z.object({
  id: NonEmptyIdSchema,
  alignmentId: NonEmptyIdSchema,
  featureId: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  revisionNumber: z.number().int().min(1),
  supersedesRevisionId: NonEmptyIdSchema.optional(),
  revisionOrigin: AlignmentRevisionOriginSchema,
  authority: AlignmentAuthoritySchema,
  classification: FeatureAlignmentClassificationSchema,
  confidence: AlignmentConfidenceLevelSchema,
  rationale: z.string().trim().min(1).max(MAX_ALIGNMENT_RATIONALE_LENGTH),
  gaps: z.array(z.string().trim().min(1).max(MAX_ALIGNMENT_GAP_LENGTH)),
  suggestedDelta: z.string().trim().min(1).max(MAX_ALIGNMENT_DELTA_LENGTH).optional(),
  uncertaintyReasons: z.array(z.string().trim().min(1).max(MAX_ALIGNMENT_UNCERTAINTY_LENGTH)),
  citations: z.array(AlignmentEvidenceCitationDtoSchema),
  disagreements: z.array(AlignmentDisagreementDtoSchema),
  alignedFeatureRevisionId: NonEmptyIdSchema,
  alignedFeatureContentDigest: Sha256DtoSchema,
  repositoryId: NonEmptyIdSchema.optional(),
  repositorySnapshotId: NonEmptyIdSchema.optional(),
  pinnedCommitSha: CommitShaDtoSchema.optional(),
  pinnedIssuesSnapshotHash: Sha256DtoSchema.optional(),
  pinnedPullRequestsSnapshotHash: Sha256DtoSchema.optional(),
  snapshotAvailability: AlignmentSnapshotAvailabilitySchema,
  alignmentRunId: NonEmptyIdSchema.optional(),
  contentDigest: Sha256DtoSchema,
  createdBy: NonEmptyIdSchema,
  createdByActorType: AlignmentActorTypeSchema,
  createdAt: InstantDtoSchema,
  changeSummary: z.string().trim().min(1).max(MAX_ALIGNMENT_CHANGE_SUMMARY_LENGTH).optional()
});

export const FeatureAlignmentRecordDtoSchema = z.object({
  id: NonEmptyIdSchema,
  scope: ProductScopeDtoSchema,
  featureId: NonEmptyIdSchema,
  repositoryKey: NonEmptyIdSchema,
  repositoryId: NonEmptyIdSchema.optional(),
  activeRevisionId: NonEmptyIdSchema,
  pendingRevisionId: NonEmptyIdSchema.optional(),
  latestRevisionNumber: z.number().int().min(1),
  authority: AlignmentAuthoritySchema,
  approvedBy: NonEmptyIdSchema.optional(),
  approvedByName: z.string().trim().min(1).max(200).optional(),
  approvedAt: InstantDtoSchema.optional(),
  approvedRevisionId: NonEmptyIdSchema.optional(),
  version: z.number().int().min(1),
  createdBy: NonEmptyIdSchema,
  createdAt: InstantDtoSchema,
  updatedBy: NonEmptyIdSchema,
  updatedAt: InstantDtoSchema
});

export const FeatureAlignmentStalenessDtoSchema = z.object({
  isStale: z.boolean(),
  reasons: z.array(AlignmentStalenessReasonSchema)
});

export const FeatureAlignmentWithRevisionDtoSchema = z.object({
  alignment: FeatureAlignmentRecordDtoSchema,
  activeRevision: FeatureAlignmentRevisionDtoSchema,
  pendingRevision: FeatureAlignmentRevisionDtoSchema.optional(),
  staleness: FeatureAlignmentStalenessDtoSchema
});

export const AlignmentRunSummaryDtoSchema = z.object({
  alignedCount: z.number().int().min(0),
  pendingProposalCount: z.number().int().min(0),
  unchangedCount: z.number().int().min(0),
  overlapCount: z.number().int().min(0),
  disagreementCount: z.number().int().min(0),
  unknownCount: z.number().int().min(0)
});

export const AlignmentModelMetadataDtoSchema = z.object({
  analysisMode: z.enum(['generation', 'deterministic_fallback', 'structural_only']),
  provider: z.string().trim().min(1).max(120).optional(),
  model: z.string().trim().min(1).max(120).optional()
});

export const CapabilityAlignmentRunDtoSchema = z.object({
  id: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  backgroundJobId: NonEmptyIdSchema,
  requestedRepositoryId: NonEmptyIdSchema.optional(),
  requestedRepositorySnapshotId: NonEmptyIdSchema.optional(),
  requestedFeatureIds: z.array(NonEmptyIdSchema).optional(),
  forceRealign: z.boolean(),
  resolvedRepositoryId: NonEmptyIdSchema.optional(),
  resolvedRepositorySnapshotId: NonEmptyIdSchema.optional(),
  snapshotAvailability: AlignmentSnapshotAvailabilitySchema,
  inputDigest: Sha256DtoSchema,
  status: AlignmentRunStatusSchema,
  summary: AlignmentRunSummaryDtoSchema,
  modelMetadata: AlignmentModelMetadataDtoSchema,
  uncertaintyDisclosures: z.array(z.string().trim().min(1).max(500)),
  createdBy: NonEmptyIdSchema,
  createdAt: InstantDtoSchema,
  updatedAt: InstantDtoSchema,
  completedAt: InstantDtoSchema.optional(),
  errorMessage: z.string().trim().min(1).max(500).optional()
});

export const FeatureTrackerOverlapLinkDtoSchema = z.object({
  id: NonEmptyIdSchema,
  scope: ProductScopeDtoSchema,
  featureId: NonEmptyIdSchema,
  repositoryId: NonEmptyIdSchema,
  alignmentId: NonEmptyIdSchema,
  alignmentRunId: NonEmptyIdSchema.optional(),
  trackerKind: z.enum(['issue', 'pull_request']),
  trackerNumber: z.number().int().min(1),
  trackerTitle: z.string().trim().min(1).max(500),
  trackerState: z.string().trim().min(1).max(50),
  trackerUrl: z.string().trim().min(1).max(1000),
  trackerSnapshotHash: Sha256DtoSchema.optional(),
  relationshipKind: TrackerOverlapKindSchema,
  detectionSource: TrackerOverlapDetectionSourceSchema,
  similarityScore: z.number().min(0).max(1),
  ambiguous: z.boolean(),
  rationale: z.string().trim().min(1).max(MAX_TRACKER_OVERLAP_RATIONALE_LENGTH),
  status: TrackerOverlapStatusSchema,
  resolvedBy: NonEmptyIdSchema.optional(),
  resolvedAt: InstantDtoSchema.optional(),
  resolutionRationale: z
    .string()
    .trim()
    .min(1)
    .max(MAX_TRACKER_OVERLAP_RATIONALE_LENGTH)
    .optional(),
  version: z.number().int().min(1),
  createdAt: InstantDtoSchema,
  updatedAt: InstantDtoSchema
});

// Request / Query DTO schemas
export const StartCapabilityAlignmentRequestDtoSchema = z.object({
  repositoryId: NonEmptyIdSchema.optional(),
  repositorySnapshotId: NonEmptyIdSchema.optional(),
  featureIds: z.array(NonEmptyIdSchema).max(200).optional(),
  forceRealign: z.boolean().optional(),
  idempotencyKey: IdempotencyKeyDtoSchema.optional(),
  modelRuntime: JobModelRuntimeDtoSchema.optional()
});

export const ListFeatureAlignmentsQueryDtoSchema = z.object({
  classification: FeatureAlignmentClassificationSchema.optional(),
  repositoryId: NonEmptyIdSchema.optional(),
  featureId: NonEmptyIdSchema.optional()
});

export const GetFeatureAlignmentQueryDtoSchema = z.object({
  repositoryId: NonEmptyIdSchema.optional(),
  alignmentId: NonEmptyIdSchema.optional()
});

export const ListFeatureAlignmentRevisionsQueryDtoSchema = z.object({
  repositoryId: NonEmptyIdSchema.optional(),
  alignmentId: NonEmptyIdSchema.optional()
});

export const ReviewFeatureAlignmentRequestDtoSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('approve'),
    repositoryId: NonEmptyIdSchema.optional(),
    alignmentId: NonEmptyIdSchema.optional(),
    expectedVersion: z.number().int().min(1).optional()
  }),
  z.object({
    action: z.literal('override'),
    repositoryId: NonEmptyIdSchema.optional(),
    alignmentId: NonEmptyIdSchema.optional(),
    classification: FeatureAlignmentClassificationSchema,
    confidence: AlignmentConfidenceLevelSchema.optional(),
    rationale: z.string().trim().min(1).max(MAX_ALIGNMENT_RATIONALE_LENGTH),
    gaps: z.array(z.string().trim().min(1).max(MAX_ALIGNMENT_GAP_LENGTH)).optional(),
    suggestedDelta: z.string().trim().min(1).max(MAX_ALIGNMENT_DELTA_LENGTH).optional(),
    uncertaintyReasons: z
      .array(z.string().trim().min(1).max(MAX_ALIGNMENT_UNCERTAINTY_LENGTH))
      .optional(),
    changeSummary: z.string().trim().min(1).max(MAX_ALIGNMENT_CHANGE_SUMMARY_LENGTH).optional(),
    expectedVersion: z.number().int().min(1).optional()
  }),
  z.object({
    action: z.literal('apply-pending-revision'),
    repositoryId: NonEmptyIdSchema.optional(),
    alignmentId: NonEmptyIdSchema.optional(),
    expectedVersion: z.number().int().min(1).optional()
  }),
  z.object({
    action: z.literal('dismiss-pending-revision'),
    repositoryId: NonEmptyIdSchema.optional(),
    alignmentId: NonEmptyIdSchema.optional(),
    expectedVersion: z.number().int().min(1).optional()
  })
]);

export const ListTrackerOverlapsQueryDtoSchema = z.object({
  featureId: NonEmptyIdSchema.optional(),
  repositoryId: NonEmptyIdSchema.optional(),
  alignmentId: NonEmptyIdSchema.optional(),
  status: TrackerOverlapStatusSchema.optional(),
  ambiguous: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => (typeof v === 'boolean' ? v : v === 'true'))
    .optional()
});

export const ResolveTrackerOverlapRequestDtoSchema = z.object({
  resolution: z.enum(['confirmed-overlap', 'kept-separate', 'conflict-acknowledged', 'dismissed']),
  rationale: z.string().trim().min(1).max(MAX_TRACKER_OVERLAP_RATIONALE_LENGTH),
  expectedVersion: z.number().int().min(1).optional()
});

// Strict LLM Output Schema
export const ProposedAlignmentCitationDtoSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('file'),
    path: z.string().trim().min(1).max(500),
    locator: z.string().trim().min(1).max(300).optional(),
    startLine: z.number().int().min(1).optional(),
    endLine: z.number().int().min(1).optional()
  }),
  z.object({
    kind: z.literal('capability-entry'),
    entryId: NonEmptyIdSchema,
    locator: z.string().trim().min(1).max(300).optional()
  }),
  z.object({
    kind: z.enum(['issue', 'pull_request']),
    number: z.number().int().min(1)
  })
]);

export const ProposedAlignmentDisagreementDtoSchema = z.object({
  kind: AlignmentDisagreementKindSchema,
  summary: z.string().trim().min(1).max(1000),
  severity: z.enum(CONTRADICTION_SEVERITIES).optional()
});

export const ProposedTrackerOverlapDtoSchema = z.object({
  trackerKind: z.enum(['issue', 'pull_request']),
  trackerNumber: z.number().int().min(1),
  relationshipKind: TrackerOverlapKindSchema,
  ambiguous: z.boolean().optional(),
  rationale: z.string().trim().min(1).max(MAX_TRACKER_OVERLAP_RATIONALE_LENGTH)
});

export const ProposedFeatureAlignmentDtoSchema = z.object({
  featureId: NonEmptyIdSchema,
  classification: FeatureAlignmentClassificationSchema,
  confidence: AlignmentConfidenceLevelSchema,
  rationale: z.string().trim().min(1).max(MAX_ALIGNMENT_RATIONALE_LENGTH),
  gaps: z.array(z.string().trim().min(1).max(MAX_ALIGNMENT_GAP_LENGTH)).default([]),
  suggestedDelta: z.string().trim().min(1).max(MAX_ALIGNMENT_DELTA_LENGTH).optional(),
  uncertaintyReasons: z
    .array(z.string().trim().min(1).max(MAX_ALIGNMENT_UNCERTAINTY_LENGTH))
    .default([]),
  citations: z.array(ProposedAlignmentCitationDtoSchema).default([]),
  disagreements: z.array(ProposedAlignmentDisagreementDtoSchema).default([]),
  trackerOverlaps: z.array(ProposedTrackerOverlapDtoSchema).default([])
});

export const ProposedAlignmentBatchDtoSchema = z.object({
  alignments: z.array(ProposedFeatureAlignmentDtoSchema)
});
