import type { z } from 'zod';
import type {
  AppendDesignArtifactRevisionJsonRequestDtoSchema,
  ApproveDesignVisualIntentRequestDtoSchema,
  ArchiveDesignArtifactRequestDtoSchema,
  DesignAlignmentConflictDtoSchema,
  DesignArtifactRevisionDtoSchema,
  DesignArtifactSummaryDtoSchema,
  DesignContextBundleDtoSchema,
  DesignContextIncludedTextEvidenceDtoSchema,
  DesignContextOmittedAssetDtoSchema,
  DesignContextReferencedBinaryAssetDtoSchema,
  DesignContextStalenessDetailDtoSchema,
  DesignContextStalenessReportDtoSchema,
  DesignIntakeLimitsDtoSchema,
  DesignPackageAssetEntryDtoSchema,
  DesignScreenMetadataDtoSchema,
  GetDesignArtifactResponseDtoSchema,
  GetDesignContextQuerySchema,
  ImportDesignArtifactJsonRequestDtoSchema,
  ImportDesignArtifactResponseDtoSchema,
  JsonImportFileInputDtoSchema,
  ListDesignArtifactsResponseDtoSchema,
  SelectActiveDesignRevisionRequestDtoSchema
} from './designArtifactSchemas.js';

export type DesignIntakeLimitsDto = z.infer<typeof DesignIntakeLimitsDtoSchema>;
export type DesignPackageAssetEntryDto = z.infer<typeof DesignPackageAssetEntryDtoSchema>;
export type DesignScreenMetadataDto = z.infer<typeof DesignScreenMetadataDtoSchema>;
export type JsonImportFileInputDto = z.infer<typeof JsonImportFileInputDtoSchema>;
export type ImportDesignArtifactJsonRequestDto = z.infer<
  typeof ImportDesignArtifactJsonRequestDtoSchema
>;
export type AppendDesignArtifactRevisionJsonRequestDto = z.infer<
  typeof AppendDesignArtifactRevisionJsonRequestDtoSchema
>;
export type SelectActiveDesignRevisionRequestDto = z.infer<
  typeof SelectActiveDesignRevisionRequestDtoSchema
>;
export type ApproveDesignVisualIntentRequestDto = z.infer<
  typeof ApproveDesignVisualIntentRequestDtoSchema
>;
export type ArchiveDesignArtifactRequestDto = z.infer<typeof ArchiveDesignArtifactRequestDtoSchema>;
export type DesignArtifactSummaryDto = z.infer<typeof DesignArtifactSummaryDtoSchema>;
export type DesignArtifactRevisionDto = z.infer<typeof DesignArtifactRevisionDtoSchema>;
export type ImportDesignArtifactResponseDto = z.infer<typeof ImportDesignArtifactResponseDtoSchema>;
export type ListDesignArtifactsResponseDto = z.infer<typeof ListDesignArtifactsResponseDtoSchema>;
export type GetDesignArtifactResponseDto = z.infer<typeof GetDesignArtifactResponseDtoSchema>;
export type DesignAlignmentConflictDto = z.infer<typeof DesignAlignmentConflictDtoSchema>;
export type DesignContextIncludedTextEvidenceDto = z.infer<
  typeof DesignContextIncludedTextEvidenceDtoSchema
>;
export type DesignContextReferencedBinaryAssetDto = z.infer<
  typeof DesignContextReferencedBinaryAssetDtoSchema
>;
export type DesignContextOmittedAssetDto = z.infer<typeof DesignContextOmittedAssetDtoSchema>;
export type DesignContextStalenessDetailDto = z.infer<typeof DesignContextStalenessDetailDtoSchema>;
export type DesignContextStalenessReportDto = z.infer<typeof DesignContextStalenessReportDtoSchema>;
export type GetDesignContextQueryDto = z.infer<typeof GetDesignContextQuerySchema>;
export type DesignContextBundleDto = z.infer<typeof DesignContextBundleDtoSchema>;
