import { z } from 'zod';
import {
  ALLOWED_KNOWLEDGE_MIME_TYPES,
  SOURCE_CATEGORIES,
  SOURCE_INTAKE_METHODS,
  SOURCE_LIFECYCLE_STATES,
  SOURCE_REVISION_STATUSES,
  TEXT_KNOWLEDGE_SOURCE_TYPES,
  isValidInstant
} from '@solutions-studio/domain';
import { PlanningScopeDtoSchema } from './schemas.js';
import {
  SourceEvidenceStalenessReportDtoSchema,
  SourceTypeSchema
} from '../requirements/schemas.js';

const InstantDtoSchema = z.string().refine(isValidInstant, {
  message: 'Invalid RFC 3339/ISO-8601 instant string with timezone and calendar validity'
});

export const SourceCategorySchema = z.enum(SOURCE_CATEGORIES);
export const SourceIntakeMethodSchema = z.enum(SOURCE_INTAKE_METHODS);
export const SourceLifecycleStateSchema = z.enum(SOURCE_LIFECYCLE_STATES);
export const SourceRevisionStatusSchema = z.enum(SOURCE_REVISION_STATUSES);
export const KnowledgeSourceMimeTypeSchema = z.enum(ALLOWED_KNOWLEDGE_MIME_TYPES);
export const TextKnowledgeSourceTypeSchema = z.enum(TEXT_KNOWLEDGE_SOURCE_TYPES);
export const SourceSelectionModeSchema = z.enum(['current', 'historical']);

export const SourceIntakeLimitsDtoSchema = z.object({
  maxSourceBytes: z.number().int().positive(),
  maxSourcesPerProduct: z.number().int().positive(),
  maxRevisionsPerSource: z.number().int().positive()
});

export const CreateSourceRequestDtoSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    category: SourceCategorySchema,
    description: z.string().max(2000).optional(),
    initiativeId: z.string().trim().min(1).optional(),
    intakeMethod: SourceIntakeMethodSchema.optional(),
    originalFilename: z.string().optional(),
    mimeType: z.string().optional(),
    content: z.string()
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.intakeMethod === 'upload' &&
      (data.originalFilename === undefined || data.originalFilename.trim().length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "originalFilename is required when intakeMethod is 'upload'",
        path: ['originalFilename']
      });
    }
  });

export const AppendSourceRevisionRequestDtoSchema = z
  .object({
    intakeMethod: SourceIntakeMethodSchema.optional(),
    originalFilename: z.string().optional(),
    mimeType: z.string().optional(),
    content: z.string(),
    supersedesRevisionId: z.string().min(1).optional()
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.intakeMethod === 'upload' &&
      (data.originalFilename === undefined || data.originalFilename.trim().length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "originalFilename is required when intakeMethod is 'upload'",
        path: ['originalFilename']
      });
    }
  });

export const UpdateSourceMetadataRequestDtoSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    category: SourceCategorySchema.optional(),
    description: z.string().max(2000).optional()
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.title === undefined && data.category === undefined && data.description === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'At least one metadata field (title, category, or description) must be provided'
      });
    }
  });

export const SourceLocatorEntryDtoSchema = z.object({
  locator: z.string().min(1),
  headingPath: z.string(),
  blockLabel: z.string(),
  blockLabelSource: z.enum(['explicit-section', 'sequential-ordinal']),
  text: z.string(),
  startLine: z.number().int().positive(),
  endLine: z.number().int().positive()
});

export const SourceRevisionSummaryDtoSchema = z.object({
  id: z.string().min(1),
  sourceId: z.string().min(1),
  revision: z.number().int().min(1),
  contentHash: z.string().min(1),
  capturedAt: InstantDtoSchema,
  supersedes: z.string().min(1).optional(),
  supersededBy: z.string().min(1).optional(),
  status: SourceRevisionStatusSchema.optional(),
  originalFilename: z.string().min(1).optional(),
  mimeType: KnowledgeSourceMimeTypeSchema.optional(),
  byteCount: z.number().int().positive().optional(),
  intakeMethod: SourceIntakeMethodSchema.optional(),
  capturedBy: z.string().min(1).optional()
});

export const SourceRevisionDetailDtoSchema = SourceRevisionSummaryDtoSchema.extend({
  rawText: z.string(),
  locatorCount: z.number().int().nonnegative(),
  locators: z.array(SourceLocatorEntryDtoSchema).optional()
});

export const SourceSummaryDtoSchema = z.object({
  id: z.string().min(1),
  sourceType: SourceTypeSchema,
  scope: PlanningScopeDtoSchema,
  title: z.string().min(1),
  category: SourceCategorySchema,
  description: z.string().optional(),
  lifecycleState: SourceLifecycleStateSchema.optional(),
  activeRevisionId: z.string().min(1).optional(),
  archivedAt: InstantDtoSchema.optional(),
  archivedBy: z.string().min(1).optional(),
  archiveRationale: z.string().optional(),
  createdAt: InstantDtoSchema.optional(),
  createdBy: z.string().min(1).optional(),
  updatedAt: InstantDtoSchema.optional(),
  updatedBy: z.string().min(1).optional(),
  revisionCount: z.number().int().nonnegative(),
  latestRevision: SourceRevisionSummaryDtoSchema.optional()
});

export const ListSourcesResponseDtoSchema = z.object({
  sources: z.array(SourceSummaryDtoSchema),
  limits: SourceIntakeLimitsDtoSchema
});

export const CreateSourceResponseDtoSchema = z.object({
  source: SourceSummaryDtoSchema,
  revision: SourceRevisionSummaryDtoSchema,
  rawText: z.string(),
  locatorCount: z.number().int().nonnegative()
});

export const SourceDetailResponseDtoSchema = z.object({
  source: SourceSummaryDtoSchema,
  revisions: z.array(SourceRevisionSummaryDtoSchema),
  activeRevision: SourceRevisionDetailDtoSchema
});

export const AppendSourceRevisionResponseDtoSchema = z.object({
  source: SourceSummaryDtoSchema,
  revision: SourceRevisionSummaryDtoSchema,
  rawText: z.string(),
  locatorCount: z.number().int().nonnegative(),
  deduplicated: z.boolean()
});

export const SetActiveSourceRevisionRequestDtoSchema = z
  .object({
    revisionId: z.string().min(1)
  })
  .strict();

export const SetActiveSourceRevisionResponseDtoSchema = z.object({
  source: SourceSummaryDtoSchema,
  activeRevision: SourceRevisionDetailDtoSchema
});

export const ArchiveSourceRequestDtoSchema = z
  .object({
    rationale: z.string().trim().min(1).max(2000)
  })
  .strict();

export const ArchiveSourceResponseDtoSchema = z.object({
  source: SourceSummaryDtoSchema
});

export const SourceLineDiffLineDtoSchema = z.object({
  kind: z.enum(['context', 'added', 'removed']),
  text: z.string(),
  oldLineNumber: z.number().int().positive().optional(),
  newLineNumber: z.number().int().positive().optional()
});

export const SourceLineDiffHunkDtoSchema = z.object({
  oldStart: z.number().int().nonnegative(),
  oldCount: z.number().int().nonnegative(),
  newStart: z.number().int().nonnegative(),
  newCount: z.number().int().nonnegative(),
  lines: z.array(SourceLineDiffLineDtoSchema)
});

export const SourceDiffLocatorSummaryDtoSchema = z.object({
  locator: z.string().min(1),
  headingPath: z.string(),
  blockLabel: z.string(),
  text: z.string(),
  startLine: z.number().int().positive(),
  endLine: z.number().int().positive()
});

export const SourceLocatorChangeDtoSchema = z.object({
  locator: z.string().min(1),
  previousHeadingPath: z.string(),
  currentHeadingPath: z.string(),
  previousStartLine: z.number().int().positive(),
  previousEndLine: z.number().int().positive(),
  currentStartLine: z.number().int().positive(),
  currentEndLine: z.number().int().positive(),
  previousText: z.string(),
  currentText: z.string()
});

export const SourceRevisionDiffResponseDtoSchema = z.object({
  sourceId: z.string().min(1),
  fromRevisionId: z.string().min(1),
  fromRevisionNumber: z.number().int().min(1),
  fromContentHash: z.string().min(1),
  toRevisionId: z.string().min(1),
  toRevisionNumber: z.number().int().min(1),
  toContentHash: z.string().min(1),
  identicalContent: z.boolean(),
  addedLineCount: z.number().int().nonnegative(),
  removedLineCount: z.number().int().nonnegative(),
  hunks: z.array(SourceLineDiffHunkDtoSchema),
  addedLocators: z.array(SourceDiffLocatorSummaryDtoSchema),
  removedLocators: z.array(SourceDiffLocatorSummaryDtoSchema),
  changedLocators: z.array(SourceLocatorChangeDtoSchema),
  unchangedLocatorCount: z.number().int().nonnegative()
});

export const SourceRevisionLocatorsResponseDtoSchema = z.object({
  sourceId: z.string().min(1),
  revisionId: z.string().min(1),
  revision: z.number().int().min(1),
  contentHash: z.string().min(1),
  status: SourceRevisionStatusSchema,
  locators: z.array(SourceLocatorEntryDtoSchema)
});

export const ResolveSourceLocatorResponseDtoSchema = z.object({
  sourceId: z.string().min(1),
  revisionId: z.string().min(1),
  revision: z.number().int().min(1),
  contentHash: z.string().min(1),
  status: SourceRevisionStatusSchema,
  locator: SourceLocatorEntryDtoSchema
});

export const SourceImpactBaselineDtoSchema = z.object({
  baselineId: z.string().min(1),
  initiativeId: z.string().min(1),
  createdAt: InstantDtoSchema,
  isStale: z.boolean(),
  referencedRevisionIds: z.array(z.string().min(1))
});

export const SourceImpactRequirementRevisionDtoSchema = z.object({
  requirementRevisionId: z.string().min(1),
  requirementId: z.string().min(1),
  initiativeId: z.string().min(1),
  reviewState: z.string().min(1),
  referencedRevisionId: z.string().min(1),
  isStale: z.boolean()
});

export const SourceImpactResponseDtoSchema = z.object({
  source: SourceSummaryDtoSchema,
  affectedBaselines: z.array(SourceImpactBaselineDtoSchema),
  affectedRequirementRevisions: z.array(SourceImpactRequirementRevisionDtoSchema),
  staleness: SourceEvidenceStalenessReportDtoSchema
});

export const BaselineSourceStalenessResponseDtoSchema = z.object({
  baselineId: z.string().min(1),
  productId: z.string().min(1),
  initiativeId: z.string().min(1),
  staleness: SourceEvidenceStalenessReportDtoSchema
});

export const SourceSelectionEntryDtoSchema = z
  .object({
    sourceId: z.string().min(1).optional(),
    sourceRevisionId: z.string().min(1).optional()
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!data.sourceId && !data.sourceRevisionId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Either sourceId or sourceRevisionId must be provided'
      });
    }
  });

export const ResolveSourceSelectionRequestDtoSchema = z
  .object({
    initiativeId: z.string().min(1).optional(),
    selectionMode: SourceSelectionModeSchema.optional(),
    selections: z.array(SourceSelectionEntryDtoSchema).min(1)
  })
  .strict();

export const ResolvedSourceSelectionDtoSchema = z.object({
  sourceId: z.string().min(1),
  sourceTitle: z.string().optional(),
  sourceType: SourceTypeSchema,
  sourceCategory: SourceCategorySchema.optional(),
  sourceLifecycleState: SourceLifecycleStateSchema,
  revisionId: z.string().min(1),
  revisionNumber: z.number().int().min(1),
  contentHash: z.string().min(1),
  revisionStatus: SourceRevisionStatusSchema,
  isCurrentAuthority: z.boolean(),
  activeRevisionId: z.string().min(1).optional(),
  supersedes: z.string().min(1).optional()
});

export const ResolveSourceSelectionResponseDtoSchema = z.object({
  selectionMode: SourceSelectionModeSchema,
  resolvedSelections: z.array(ResolvedSourceSelectionDtoSchema),
  staleness: SourceEvidenceStalenessReportDtoSchema
});
