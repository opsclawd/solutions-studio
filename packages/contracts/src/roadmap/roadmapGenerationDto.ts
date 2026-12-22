import type { z } from 'zod';
import type {
  ApproveRoadmapRevisionRequestSchema,
  ApproveRoadmapRevisionResponseSchema,
  CrossRepoWorkFlagDtoSchema,
  GetProductRoadmapResponseSchema,
  GetRoadmapGenerationRunResponseSchema,
  GetRoadmapRevisionResponseSchema,
  ListRoadmapGenerationRunsResponseSchema,
  ListRoadmapRevisionsResponseSchema,
  ProductRoadmapDtoSchema,
  RoadmapConflictDtoSchema,
  RoadmapCoverageSummaryDtoSchema,
  RoadmapEpicDependencyDtoSchema,
  RoadmapEpicDtoSchema,
  RoadmapEpicFeatureMappingDtoSchema,
  RoadmapEpicGraphDtoSchema,
  RoadmapGenerationRunDtoSchema,
  RoadmapRevisionDtoSchema,
  RoadmapUnassignedFeatureDtoSchema,
  StartRoadmapGenerationRequestSchema,
  StartRoadmapGenerationResponseSchema
} from './roadmapGenerationSchemas.js';

export type StartRoadmapGenerationRequest = z.infer<typeof StartRoadmapGenerationRequestSchema>;
export type StartRoadmapGenerationResponse = z.infer<typeof StartRoadmapGenerationResponseSchema>;
export type ApproveRoadmapRevisionRequest = z.infer<typeof ApproveRoadmapRevisionRequestSchema>;
export type ApproveRoadmapRevisionResponse = z.infer<typeof ApproveRoadmapRevisionResponseSchema>;
export type RoadmapEpicFeatureMappingDto = z.infer<typeof RoadmapEpicFeatureMappingDtoSchema>;
export type RoadmapEpicDto = z.infer<typeof RoadmapEpicDtoSchema>;
export type RoadmapUnassignedFeatureDto = z.infer<typeof RoadmapUnassignedFeatureDtoSchema>;
export type RoadmapEpicDependencyDto = z.infer<typeof RoadmapEpicDependencyDtoSchema>;
export type CrossRepoWorkFlagDto = z.infer<typeof CrossRepoWorkFlagDtoSchema>;
export type RoadmapConflictDto = z.infer<typeof RoadmapConflictDtoSchema>;
export type RoadmapCoverageSummaryDto = z.infer<typeof RoadmapCoverageSummaryDtoSchema>;
export type RoadmapRevisionDto = z.infer<typeof RoadmapRevisionDtoSchema>;
export type ProductRoadmapDto = z.infer<typeof ProductRoadmapDtoSchema>;
export type RoadmapGenerationRunDto = z.infer<typeof RoadmapGenerationRunDtoSchema>;
export type RoadmapEpicGraphDto = z.infer<typeof RoadmapEpicGraphDtoSchema>;
export type GetProductRoadmapResponse = z.infer<typeof GetProductRoadmapResponseSchema>;
export type ListRoadmapRevisionsResponse = z.infer<typeof ListRoadmapRevisionsResponseSchema>;
export type GetRoadmapRevisionResponse = z.infer<typeof GetRoadmapRevisionResponseSchema>;
export type ListRoadmapGenerationRunsResponse = z.infer<
  typeof ListRoadmapGenerationRunsResponseSchema
>;
export type GetRoadmapGenerationRunResponse = z.infer<typeof GetRoadmapGenerationRunResponseSchema>;
