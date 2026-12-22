import type { z } from 'zod';
import type {
  ArchiveFeatureRequestDtoSchema,
  CreateFeatureRequestDtoSchema,
  EditFeatureRequestDtoSchema,
  ExtractedFeatureBatchDtoSchema,
  ExtractedFeatureCandidateDtoSchema,
  ExtractedFeatureEvidenceDtoSchema,
  ExtractedOverlapDtoSchema,
  ExtractedSourcePriorityDtoSchema,
  FeatureAuthoritySchema,
  FeatureConfidenceLevelSchema,
  FeatureEvidenceItemDtoSchema,
  FeatureExtractionRunDtoSchema,
  FeatureExtractionRunStatusSchema,
  FeatureExtractionSummaryDtoSchema,
  FeatureInventoryItemDtoSchema,
  FeatureInventoryWithRevisionsDtoSchema,
  FeatureLifecycleStateSchema,
  FeatureOverlapCandidateDtoSchema,
  FeatureOverlapDetectionSourceSchema,
  FeatureOverlapKindSchema,
  FeatureOverlapStatusSchema,
  FeatureRevisionDtoSchema,
  FeatureRevisionOriginSchema,
  FeatureSourcePriorityDtoSchema,
  ListFeatureOverlapsQueryDtoSchema,
  ListFeaturesQueryDtoSchema,
  ResolvedFeatureEvidenceLinkDtoSchema,
  ResolveFeatureOverlapRequestDtoSchema,
  StartFeatureExtractionRequestDtoSchema,
  TransitionFeatureLifecycleRequestDtoSchema
} from './schemas.js';

export type FeatureLifecycleStateDto = z.infer<typeof FeatureLifecycleStateSchema>;
export type FeatureAuthorityDto = z.infer<typeof FeatureAuthoritySchema>;
export type FeatureRevisionOriginDto = z.infer<typeof FeatureRevisionOriginSchema>;
export type FeatureConfidenceLevelDto = z.infer<typeof FeatureConfidenceLevelSchema>;
export type FeatureExtractionRunStatusDto = z.infer<typeof FeatureExtractionRunStatusSchema>;
export type FeatureOverlapKindDto = z.infer<typeof FeatureOverlapKindSchema>;
export type FeatureOverlapStatusDto = z.infer<typeof FeatureOverlapStatusSchema>;
export type FeatureOverlapDetectionSourceDto = z.infer<typeof FeatureOverlapDetectionSourceSchema>;

export type FeatureSourcePriorityDto = z.infer<typeof FeatureSourcePriorityDtoSchema>;
export type FeatureEvidenceItemDto = z.infer<typeof FeatureEvidenceItemDtoSchema>;
export type ResolvedFeatureEvidenceLinkDto = z.infer<typeof ResolvedFeatureEvidenceLinkDtoSchema>;
export type FeatureRevisionDto = z.infer<typeof FeatureRevisionDtoSchema>;
export type FeatureInventoryItemDto = z.infer<typeof FeatureInventoryItemDtoSchema>;
export type FeatureInventoryWithRevisionsDto = z.infer<
  typeof FeatureInventoryWithRevisionsDtoSchema
>;
export type FeatureOverlapCandidateDto = z.infer<typeof FeatureOverlapCandidateDtoSchema>;
export type FeatureExtractionSummaryDto = z.infer<typeof FeatureExtractionSummaryDtoSchema>;
export type FeatureExtractionRunDto = z.infer<typeof FeatureExtractionRunDtoSchema>;

export type StartFeatureExtractionRequestDto = z.infer<
  typeof StartFeatureExtractionRequestDtoSchema
>;
export type CreateFeatureRequestDto = z.infer<typeof CreateFeatureRequestDtoSchema>;
export type EditFeatureRequestDto = z.infer<typeof EditFeatureRequestDtoSchema>;
export type TransitionFeatureLifecycleRequestDto = z.infer<
  typeof TransitionFeatureLifecycleRequestDtoSchema
>;
export type ArchiveFeatureRequestDto = z.infer<typeof ArchiveFeatureRequestDtoSchema>;
export type ResolveFeatureOverlapRequestDto = z.infer<typeof ResolveFeatureOverlapRequestDtoSchema>;
export type ListFeaturesQueryDto = z.infer<typeof ListFeaturesQueryDtoSchema>;
export type ListFeatureOverlapsQueryDto = z.infer<typeof ListFeatureOverlapsQueryDtoSchema>;

export type ExtractedFeatureEvidenceDto = z.infer<typeof ExtractedFeatureEvidenceDtoSchema>;
export type ExtractedSourcePriorityDto = z.infer<typeof ExtractedSourcePriorityDtoSchema>;
export type ExtractedFeatureCandidateDto = z.infer<typeof ExtractedFeatureCandidateDtoSchema>;
export type ExtractedOverlapDto = z.infer<typeof ExtractedOverlapDtoSchema>;
export type ExtractedFeatureBatchDto = z.infer<typeof ExtractedFeatureBatchDtoSchema>;
