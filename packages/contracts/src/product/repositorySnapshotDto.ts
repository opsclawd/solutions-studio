import type { z } from 'zod';
import type {
  CapabilityCitationDtoSchema,
  CapabilityContradictionDtoSchema,
  CapabilityMapEntryDtoSchema,
  CheckRepositorySnapshotStalenessResponseDtoSchema,
  DesignEvidenceCitationDtoSchema,
  GetRepositorySnapshotResponseDtoSchema,
  ListRepositorySnapshotsResponseDtoSchema,
  ObservedCiWorkflowSummaryDtoSchema,
  ObservedComponentLibraryDtoSchema,
  RefreshRepositorySnapshotRequestDtoSchema,
  RefreshRepositorySnapshotResponseDtoSchema,
  RepositoryCapabilityMapDtoSchema,
  RepositoryContextSnapshotDtoSchema,
  RepositoryDesignEvidenceDtoSchema,
  RepositorySnapshotManifestDtoSchema,
  RepositorySnapshotStalenessDtoSchema,
  RepositorySnapshotSummaryDtoSchema,
  RepositoryWorkspaceProfileDtoSchema,
  SnapshotCollectedFileDtoSchema,
  SnapshotCollectionBoundsDtoSchema,
  SnapshotModelMetadataDtoSchema,
  SnapshotMutableTrackerMetadataDtoSchema,
  SnapshotOmissionDtoSchema,
  SnapshotTrackerItemDtoSchema,
  SnapshotTrackerSummaryDtoSchema
} from './repositorySnapshotSchemas.js';

export type SnapshotCollectedFileDto = z.infer<typeof SnapshotCollectedFileDtoSchema>;
export type SnapshotOmissionDto = z.infer<typeof SnapshotOmissionDtoSchema>;
export type SnapshotCollectionBoundsDto = z.infer<typeof SnapshotCollectionBoundsDtoSchema>;
export type SnapshotTrackerItemDto = z.infer<typeof SnapshotTrackerItemDtoSchema>;
export type SnapshotTrackerSummaryDto = z.infer<typeof SnapshotTrackerSummaryDtoSchema>;
export type SnapshotMutableTrackerMetadataDto = z.infer<
  typeof SnapshotMutableTrackerMetadataDtoSchema
>;
export type SnapshotModelMetadataDto = z.infer<typeof SnapshotModelMetadataDtoSchema>;
export type ObservedCiWorkflowSummaryDto = z.infer<typeof ObservedCiWorkflowSummaryDtoSchema>;
export type RepositoryWorkspaceProfileDto = z.infer<typeof RepositoryWorkspaceProfileDtoSchema>;
export type RepositorySnapshotManifestDto = z.infer<typeof RepositorySnapshotManifestDtoSchema>;
export type CapabilityCitationDto = z.infer<typeof CapabilityCitationDtoSchema>;
export type CapabilityMapEntryDto = z.infer<typeof CapabilityMapEntryDtoSchema>;
export type CapabilityContradictionDto = z.infer<typeof CapabilityContradictionDtoSchema>;
export type RepositoryCapabilityMapDto = z.infer<typeof RepositoryCapabilityMapDtoSchema>;
export type DesignEvidenceCitationDto = z.infer<typeof DesignEvidenceCitationDtoSchema>;
export type ObservedComponentLibraryDto = z.infer<typeof ObservedComponentLibraryDtoSchema>;
export type RepositoryDesignEvidenceDto = z.infer<typeof RepositoryDesignEvidenceDtoSchema>;
export type RepositoryContextSnapshotDto = z.infer<typeof RepositoryContextSnapshotDtoSchema>;
export type RepositorySnapshotStalenessDto = z.infer<typeof RepositorySnapshotStalenessDtoSchema>;
export type RepositorySnapshotSummaryDto = z.infer<typeof RepositorySnapshotSummaryDtoSchema>;
export type RefreshRepositorySnapshotRequestDto = z.infer<
  typeof RefreshRepositorySnapshotRequestDtoSchema
>;
export type RefreshRepositorySnapshotResponseDto = z.infer<
  typeof RefreshRepositorySnapshotResponseDtoSchema
>;
export type ListRepositorySnapshotsResponseDto = z.infer<
  typeof ListRepositorySnapshotsResponseDtoSchema
>;
export type GetRepositorySnapshotResponseDto = z.infer<
  typeof GetRepositorySnapshotResponseDtoSchema
>;
export type CheckRepositorySnapshotStalenessResponseDto = z.infer<
  typeof CheckRepositorySnapshotStalenessResponseDtoSchema
>;
