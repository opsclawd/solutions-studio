import type { z } from 'zod';
import type {
  SourceCategorySchema,
  SourceIntakeMethodSchema,
  KnowledgeSourceMimeTypeSchema,
  TextKnowledgeSourceTypeSchema,
  SourceIntakeLimitsDtoSchema,
  CreateSourceRequestDtoSchema,
  AppendSourceRevisionRequestDtoSchema,
  UpdateSourceMetadataRequestDtoSchema,
  SourceRevisionSummaryDtoSchema,
  SourceRevisionDetailDtoSchema,
  SourceSummaryDtoSchema,
  ListSourcesResponseDtoSchema,
  CreateSourceResponseDtoSchema,
  SourceDetailResponseDtoSchema,
  AppendSourceRevisionResponseDtoSchema
} from './sourceSchemas.js';

export type SourceCategoryDto = z.infer<typeof SourceCategorySchema>;
export type SourceIntakeMethodDto = z.infer<typeof SourceIntakeMethodSchema>;
export type KnowledgeSourceMimeTypeDto = z.infer<typeof KnowledgeSourceMimeTypeSchema>;
export type TextKnowledgeSourceTypeDto = z.infer<typeof TextKnowledgeSourceTypeSchema>;
export type SourceIntakeLimitsDto = z.infer<typeof SourceIntakeLimitsDtoSchema>;
export type CreateSourceRequestDto = z.infer<typeof CreateSourceRequestDtoSchema>;
export type AppendSourceRevisionRequestDto = z.infer<typeof AppendSourceRevisionRequestDtoSchema>;
export type UpdateSourceMetadataRequestDto = z.infer<typeof UpdateSourceMetadataRequestDtoSchema>;
export type SourceRevisionSummaryDto = z.infer<typeof SourceRevisionSummaryDtoSchema>;
export type SourceRevisionDetailDto = z.infer<typeof SourceRevisionDetailDtoSchema>;
export type SourceSummaryDto = z.infer<typeof SourceSummaryDtoSchema>;
export type ListSourcesResponseDto = z.infer<typeof ListSourcesResponseDtoSchema>;
export type CreateSourceResponseDto = z.infer<typeof CreateSourceResponseDtoSchema>;
export type SourceDetailResponseDto = z.infer<typeof SourceDetailResponseDtoSchema>;
export type AppendSourceRevisionResponseDto = z.infer<typeof AppendSourceRevisionResponseDtoSchema>;
