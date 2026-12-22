import type { z } from 'zod';
import type {
  ArchiveBusinessGoalRequestSchema,
  CreateBusinessGoalRequestSchema,
  CreateFeatureDependencyEdgeRequestSchema,
  DeferFeaturePriorityRequestSchema,
  DependencyEvidenceRefDtoSchema,
  FeatureDependencyEdgeDtoSchema,
  FeatureDependencyEdgeRevisionDtoSchema,
  FeatureDependencyGraphDtoSchema,
  FeatureDependencyGraphNodeDtoSchema,
  FeaturePriorityRecordDtoSchema,
  FeaturePriorityRevisionDtoSchema,
  FeaturePriorityWithRevisionsDtoSchema,
  GetFeaturePriorityResponseSchema,
  GetPriorityProposalRunResponseSchema,
  ListBusinessGoalsResponseSchema,
  ListFeaturePrioritiesResponseSchema,
  ListFeaturePriorityRevisionsResponseSchema,
  ListPriorityConflictsResponseSchema,
  ListPriorityProposalRunsResponseSchema,
  ListProductDecisionProposalsResponseSchema,
  ListProductFounderDecisionsResponseSchema,
  OverrideFeaturePriorityOrderRequestSchema,
  OverrideFeaturePriorityOrderResponseSchema,
  PriorityConflictRecordDtoSchema,
  PriorityProposalRunDtoSchema,
  PriorityScoringDimensionsDtoSchema,
  ProductBusinessGoalDtoSchema,
  RecordProductFounderDecisionRequestSchema,
  RecordProductFounderDecisionResponseSchema,
  ResolvePriorityConflictRequestSchema,
  ReviewFeatureDependencyEdgeRequestSchema,
  ReviewFeaturePriorityRequestSchema,
  StartFeaturePrioritizationRequestSchema,
  StartFeaturePrioritizationResponseSchema,
  UpdateBusinessGoalRequestSchema
} from './prioritizationSchemas.js';

export type ProductBusinessGoalDto = z.infer<typeof ProductBusinessGoalDtoSchema>;
export type CreateBusinessGoalRequest = z.infer<typeof CreateBusinessGoalRequestSchema>;
export type UpdateBusinessGoalRequest = z.infer<typeof UpdateBusinessGoalRequestSchema>;
export type ArchiveBusinessGoalRequest = z.infer<typeof ArchiveBusinessGoalRequestSchema>;
export type ListBusinessGoalsResponse = z.infer<typeof ListBusinessGoalsResponseSchema>;

export type PriorityScoringDimensionsDto = z.infer<typeof PriorityScoringDimensionsDtoSchema>;
export type FeaturePriorityRevisionDto = z.infer<typeof FeaturePriorityRevisionDtoSchema>;
export type FeaturePriorityRecordDto = z.infer<typeof FeaturePriorityRecordDtoSchema>;
export type FeaturePriorityWithRevisionsDto = z.infer<typeof FeaturePriorityWithRevisionsDtoSchema>;
export type PriorityProposalRunDto = z.infer<typeof PriorityProposalRunDtoSchema>;

export type StartFeaturePrioritizationRequest = z.infer<
  typeof StartFeaturePrioritizationRequestSchema
>;
export type StartFeaturePrioritizationResponse = z.infer<
  typeof StartFeaturePrioritizationResponseSchema
>;
export type ListPriorityProposalRunsResponse = z.infer<
  typeof ListPriorityProposalRunsResponseSchema
>;
export type GetPriorityProposalRunResponse = z.infer<typeof GetPriorityProposalRunResponseSchema>;
export type ListFeaturePrioritiesResponse = z.infer<typeof ListFeaturePrioritiesResponseSchema>;
export type GetFeaturePriorityResponse = z.infer<typeof GetFeaturePriorityResponseSchema>;
export type ListFeaturePriorityRevisionsResponse = z.infer<
  typeof ListFeaturePriorityRevisionsResponseSchema
>;
export type ReviewFeaturePriorityRequest = z.infer<typeof ReviewFeaturePriorityRequestSchema>;
export type OverrideFeaturePriorityOrderRequest = z.infer<
  typeof OverrideFeaturePriorityOrderRequestSchema
>;
export type OverrideFeaturePriorityOrderResponse = z.infer<
  typeof OverrideFeaturePriorityOrderResponseSchema
>;
export type DeferFeaturePriorityRequest = z.infer<typeof DeferFeaturePriorityRequestSchema>;

export type DependencyEvidenceRefDto = z.infer<typeof DependencyEvidenceRefDtoSchema>;
export type FeatureDependencyEdgeRevisionDto = z.infer<
  typeof FeatureDependencyEdgeRevisionDtoSchema
>;
export type FeatureDependencyEdgeDto = z.infer<typeof FeatureDependencyEdgeDtoSchema>;
export type FeatureDependencyGraphNodeDto = z.infer<typeof FeatureDependencyGraphNodeDtoSchema>;
export type FeatureDependencyGraphDto = z.infer<typeof FeatureDependencyGraphDtoSchema>;
export type CreateFeatureDependencyEdgeRequest = z.infer<
  typeof CreateFeatureDependencyEdgeRequestSchema
>;
export type ReviewFeatureDependencyEdgeRequest = z.infer<
  typeof ReviewFeatureDependencyEdgeRequestSchema
>;

export type PriorityConflictRecordDto = z.infer<typeof PriorityConflictRecordDtoSchema>;
export type ListPriorityConflictsResponse = z.infer<typeof ListPriorityConflictsResponseSchema>;
export type ResolvePriorityConflictRequest = z.infer<typeof ResolvePriorityConflictRequestSchema>;

export type ListProductDecisionProposalsResponse = z.infer<
  typeof ListProductDecisionProposalsResponseSchema
>;
export type RecordProductFounderDecisionRequest = z.infer<
  typeof RecordProductFounderDecisionRequestSchema
>;
export type RecordProductFounderDecisionResponse = z.infer<
  typeof RecordProductFounderDecisionResponseSchema
>;
export type ListProductFounderDecisionsResponse = z.infer<
  typeof ListProductFounderDecisionsResponseSchema
>;
