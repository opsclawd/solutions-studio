import type { z } from 'zod';
import type {
  SourceCategorySchema,
  SourceIntakeMethodSchema,
  SourceLifecycleStateSchema,
  SourceRevisionStatusSchema,
  SourceSelectionModeSchema,
  KnowledgeSourceMimeTypeSchema,
  TextKnowledgeSourceTypeSchema,
  SourceIntakeLimitsDtoSchema,
  CreateSourceRequestDtoSchema,
  AppendSourceRevisionRequestDtoSchema,
  UpdateSourceMetadataRequestDtoSchema,
  SourceLocatorEntryDtoSchema,
  SourceRevisionSummaryDtoSchema,
  SourceRevisionDetailDtoSchema,
  SourceSummaryDtoSchema,
  ListSourcesResponseDtoSchema,
  CreateSourceResponseDtoSchema,
  SourceDetailResponseDtoSchema,
  AppendSourceRevisionResponseDtoSchema,
  SetActiveSourceRevisionRequestDtoSchema,
  SetActiveSourceRevisionResponseDtoSchema,
  ArchiveSourceRequestDtoSchema,
  ArchiveSourceResponseDtoSchema,
  SourceLineDiffLineDtoSchema,
  SourceLineDiffHunkDtoSchema,
  SourceDiffLocatorSummaryDtoSchema,
  SourceLocatorChangeDtoSchema,
  SourceRevisionDiffResponseDtoSchema,
  SourceRevisionLocatorsResponseDtoSchema,
  ResolveSourceLocatorResponseDtoSchema,
  SourceImpactBaselineDtoSchema,
  SourceImpactRequirementRevisionDtoSchema,
  SourceImpactResponseDtoSchema,
  BaselineSourceStalenessResponseDtoSchema,
  SourceSelectionEntryDtoSchema,
  ResolveSourceSelectionRequestDtoSchema,
  ResolvedSourceSelectionDtoSchema,
  ResolveSourceSelectionResponseDtoSchema
} from './sourceSchemas.js';

export type SourceCategoryDto = z.infer<typeof SourceCategorySchema>;
export type SourceIntakeMethodDto = z.infer<typeof SourceIntakeMethodSchema>;
export type SourceLifecycleStateDto = z.infer<typeof SourceLifecycleStateSchema>;
export type SourceRevisionStatusDto = z.infer<typeof SourceRevisionStatusSchema>;
export type SourceSelectionModeDto = z.infer<typeof SourceSelectionModeSchema>;
export type KnowledgeSourceMimeTypeDto = z.infer<typeof KnowledgeSourceMimeTypeSchema>;
export type TextKnowledgeSourceTypeDto = z.infer<typeof TextKnowledgeSourceTypeSchema>;
export type SourceIntakeLimitsDto = z.infer<typeof SourceIntakeLimitsDtoSchema>;
export type CreateSourceRequestDto = z.infer<typeof CreateSourceRequestDtoSchema>;
export type AppendSourceRevisionRequestDto = z.infer<typeof AppendSourceRevisionRequestDtoSchema>;
export type UpdateSourceMetadataRequestDto = z.infer<typeof UpdateSourceMetadataRequestDtoSchema>;
export type SourceLocatorEntryDto = z.infer<typeof SourceLocatorEntryDtoSchema>;
export type SourceRevisionSummaryDto = z.infer<typeof SourceRevisionSummaryDtoSchema>;
export type SourceRevisionDetailDto = z.infer<typeof SourceRevisionDetailDtoSchema>;
export type SourceSummaryDto = z.infer<typeof SourceSummaryDtoSchema>;
export type ListSourcesResponseDto = z.infer<typeof ListSourcesResponseDtoSchema>;
export type CreateSourceResponseDto = z.infer<typeof CreateSourceResponseDtoSchema>;
export type SourceDetailResponseDto = z.infer<typeof SourceDetailResponseDtoSchema>;
export type AppendSourceRevisionResponseDto = z.infer<typeof AppendSourceRevisionResponseDtoSchema>;
export type SetActiveSourceRevisionRequestDto = z.infer<
  typeof SetActiveSourceRevisionRequestDtoSchema
>;
export type SetActiveSourceRevisionResponseDto = z.infer<
  typeof SetActiveSourceRevisionResponseDtoSchema
>;
export type ArchiveSourceRequestDto = z.infer<typeof ArchiveSourceRequestDtoSchema>;
export type ArchiveSourceResponseDto = z.infer<typeof ArchiveSourceResponseDtoSchema>;
export type SourceLineDiffLineDto = z.infer<typeof SourceLineDiffLineDtoSchema>;
export type SourceLineDiffHunkDto = z.infer<typeof SourceLineDiffHunkDtoSchema>;
export type SourceDiffLocatorSummaryDto = z.infer<typeof SourceDiffLocatorSummaryDtoSchema>;
export type SourceLocatorChangeDto = z.infer<typeof SourceLocatorChangeDtoSchema>;
export type SourceRevisionDiffResponseDto = z.infer<typeof SourceRevisionDiffResponseDtoSchema>;
export type SourceRevisionLocatorsResponseDto = z.infer<
  typeof SourceRevisionLocatorsResponseDtoSchema
>;
export type ResolveSourceLocatorResponseDto = z.infer<typeof ResolveSourceLocatorResponseDtoSchema>;
export type SourceImpactBaselineDto = z.infer<typeof SourceImpactBaselineDtoSchema>;
export type SourceImpactRequirementRevisionDto = z.infer<
  typeof SourceImpactRequirementRevisionDtoSchema
>;
export type SourceImpactResponseDto = z.infer<typeof SourceImpactResponseDtoSchema>;
export type BaselineSourceStalenessResponseDto = z.infer<
  typeof BaselineSourceStalenessResponseDtoSchema
>;
export type SourceSelectionEntryDto = z.infer<typeof SourceSelectionEntryDtoSchema>;
export type ResolveSourceSelectionRequestDto = z.infer<
  typeof ResolveSourceSelectionRequestDtoSchema
>;
export type ResolvedSourceSelectionDto = z.infer<typeof ResolvedSourceSelectionDtoSchema>;
export type ResolveSourceSelectionResponseDto = z.infer<
  typeof ResolveSourceSelectionResponseDtoSchema
>;
