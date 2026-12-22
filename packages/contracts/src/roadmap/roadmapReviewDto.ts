import type { z } from 'zod';
import type {
  CreateDirectEpicInitiativeRequestSchema,
  CreateDirectEpicInitiativeResponseSchema,
  EditRoadmapRevisionRequestSchema,
  EditRoadmapRevisionResponseSchema,
  GetInitiativeSelectionResponseSchema,
  GetRoadmapStalenessResponseSchema,
  InitiativeSelectionRecordDtoSchema,
  ListInitiativeSelectionsResponseSchema,
  ListRoadmapApprovalAuditsResponseSchema,
  PinnedInitiativeFeatureReferenceDtoSchema,
  RoadmapApprovalAuditRecordDtoSchema,
  RoadmapStalenessReasonDtoSchema,
  RoadmapStalenessReportDtoSchema,
  SelectRoadmapEpicInitiativeRequestSchema,
  SelectRoadmapEpicInitiativeResponseSchema
} from './roadmapReviewSchemas.js';

export type RoadmapStalenessReasonDto = z.infer<typeof RoadmapStalenessReasonDtoSchema>;
export type RoadmapStalenessReportDto = z.infer<typeof RoadmapStalenessReportDtoSchema>;
export type GetRoadmapStalenessResponse = z.infer<typeof GetRoadmapStalenessResponseSchema>;
export type EditRoadmapRevisionRequest = z.infer<typeof EditRoadmapRevisionRequestSchema>;
export type EditRoadmapRevisionResponse = z.infer<typeof EditRoadmapRevisionResponseSchema>;
export type RoadmapApprovalAuditRecordDto = z.infer<typeof RoadmapApprovalAuditRecordDtoSchema>;
export type ListRoadmapApprovalAuditsResponse = z.infer<
  typeof ListRoadmapApprovalAuditsResponseSchema
>;
export type PinnedInitiativeFeatureReferenceDto = z.infer<
  typeof PinnedInitiativeFeatureReferenceDtoSchema
>;
export type InitiativeSelectionRecordDto = z.infer<typeof InitiativeSelectionRecordDtoSchema>;
export type SelectRoadmapEpicInitiativeRequest = z.infer<
  typeof SelectRoadmapEpicInitiativeRequestSchema
>;
export type SelectRoadmapEpicInitiativeResponse = z.infer<
  typeof SelectRoadmapEpicInitiativeResponseSchema
>;
export type ListInitiativeSelectionsResponse = z.infer<
  typeof ListInitiativeSelectionsResponseSchema
>;
export type GetInitiativeSelectionResponse = z.infer<typeof GetInitiativeSelectionResponseSchema>;
export type CreateDirectEpicInitiativeRequest = z.infer<
  typeof CreateDirectEpicInitiativeRequestSchema
>;
export type CreateDirectEpicInitiativeResponse = z.infer<
  typeof CreateDirectEpicInitiativeResponseSchema
>;
