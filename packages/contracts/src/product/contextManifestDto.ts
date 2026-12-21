import type { z } from 'zod';
import type {
  AssembleContextRequestDtoSchema,
  AssembleContextResponseDtoSchema,
  ContextAssemblyBoundsDtoSchema,
  ContextDesignArtifactPinDtoSchema,
  ContextDesignBinaryAssetRefDtoSchema,
  ContextDesignPinDtoSchema,
  ContextDesignScreenRefDtoSchema,
  ContextDesignTextAssetRefDtoSchema,
  ContextExclusionEntryDtoSchema,
  ContextExclusionReasonSchema,
  ContextManifestDtoSchema,
  ContextManifestStalenessDtoSchema,
  ContextManifestSummaryDtoSchema,
  ContextModelRuntimeMetadataDtoSchema,
  ContextOperationTypeSchema,
  ContextRelevanceModeSchema,
  ContextRepoFileEntryDtoSchema,
  ContextRepositorySnapshotPinDtoSchema,
  ContextSourceEntryDtoSchema,
  ContextTruncationEntryDtoSchema,
  GetContextManifestResponseDtoSchema,
  ListContextManifestsResponseDtoSchema,
  ResolvedContextEvidenceDtoSchema
} from './contextManifestSchemas.js';

export type ContextOperationTypeDto = z.infer<typeof ContextOperationTypeSchema>;
export type ContextRelevanceModeDto = z.infer<typeof ContextRelevanceModeSchema>;
export type ContextExclusionReasonDto = z.infer<typeof ContextExclusionReasonSchema>;
export type ContextAssemblyBoundsDto = z.infer<typeof ContextAssemblyBoundsDtoSchema>;
export type AssembleContextRequestDto = z.infer<typeof AssembleContextRequestDtoSchema>;
export type ContextModelRuntimeMetadataDto = z.infer<typeof ContextModelRuntimeMetadataDtoSchema>;
export type ContextSourceEntryDto = z.infer<typeof ContextSourceEntryDtoSchema>;
export type ContextRepoFileEntryDto = z.infer<typeof ContextRepoFileEntryDtoSchema>;
export type ContextRepositorySnapshotPinDto = z.infer<typeof ContextRepositorySnapshotPinDtoSchema>;
export type ContextDesignScreenRefDto = z.infer<typeof ContextDesignScreenRefDtoSchema>;
export type ContextDesignTextAssetRefDto = z.infer<typeof ContextDesignTextAssetRefDtoSchema>;
export type ContextDesignBinaryAssetRefDto = z.infer<typeof ContextDesignBinaryAssetRefDtoSchema>;
export type ContextDesignArtifactPinDto = z.infer<typeof ContextDesignArtifactPinDtoSchema>;
export type ContextDesignPinDto = z.infer<typeof ContextDesignPinDtoSchema>;
export type ContextExclusionEntryDto = z.infer<typeof ContextExclusionEntryDtoSchema>;
export type ContextTruncationEntryDto = z.infer<typeof ContextTruncationEntryDtoSchema>;
export type ContextManifestDto = z.infer<typeof ContextManifestDtoSchema>;
export type ContextManifestStalenessDto = z.infer<typeof ContextManifestStalenessDtoSchema>;
export type ResolvedContextEvidenceDto = z.infer<typeof ResolvedContextEvidenceDtoSchema>;
export type ContextManifestSummaryDto = z.infer<typeof ContextManifestSummaryDtoSchema>;
export type AssembleContextResponseDto = z.infer<typeof AssembleContextResponseDtoSchema>;
export type ListContextManifestsResponseDto = z.infer<typeof ListContextManifestsResponseDtoSchema>;
export type GetContextManifestResponseDto = z.infer<typeof GetContextManifestResponseDtoSchema>;
