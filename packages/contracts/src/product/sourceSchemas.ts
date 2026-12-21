import { z } from 'zod';
import {
  ALLOWED_KNOWLEDGE_MIME_TYPES,
  SOURCE_CATEGORIES,
  SOURCE_INTAKE_METHODS,
  TEXT_KNOWLEDGE_SOURCE_TYPES,
  isValidInstant
} from '@solutions-studio/domain';
import { PlanningScopeDtoSchema } from './schemas.js';
import { SourceTypeSchema } from '../requirements/schemas.js';

const InstantDtoSchema = z.string().refine(isValidInstant, {
  message: 'Invalid RFC 3339/ISO-8601 instant string with timezone and calendar validity'
});

export const SourceCategorySchema = z.enum(SOURCE_CATEGORIES);
export const SourceIntakeMethodSchema = z.enum(SOURCE_INTAKE_METHODS);
export const KnowledgeSourceMimeTypeSchema = z.enum(ALLOWED_KNOWLEDGE_MIME_TYPES);
export const TextKnowledgeSourceTypeSchema = z.enum(TEXT_KNOWLEDGE_SOURCE_TYPES);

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

export const SourceRevisionSummaryDtoSchema = z.object({
  id: z.string().min(1),
  sourceId: z.string().min(1),
  revision: z.number().int().min(1),
  contentHash: z.string().min(1),
  capturedAt: InstantDtoSchema,
  supersedes: z.string().min(1).optional(),
  originalFilename: z.string().min(1).optional(),
  mimeType: KnowledgeSourceMimeTypeSchema.optional(),
  byteCount: z.number().int().positive().optional(),
  intakeMethod: SourceIntakeMethodSchema.optional(),
  capturedBy: z.string().min(1).optional()
});

export const SourceRevisionDetailDtoSchema = SourceRevisionSummaryDtoSchema.extend({
  rawText: z.string(),
  locatorCount: z.number().int().nonnegative()
});

export const SourceSummaryDtoSchema = z.object({
  id: z.string().min(1),
  sourceType: SourceTypeSchema,
  scope: PlanningScopeDtoSchema,
  title: z.string().min(1),
  category: SourceCategorySchema,
  description: z.string().optional(),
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
