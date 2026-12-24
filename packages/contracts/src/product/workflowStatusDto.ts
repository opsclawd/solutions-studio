import type { z } from 'zod';
import type {
  FounderWorkflowStageSchema,
  FounderWorkflowStatusResponseDtoSchema,
  TargetEvidenceClassificationSchema,
  WorkflowActiveJobSummaryDtoSchema,
  WorkflowBlockerDtoSchema,
  WorkflowDesignSummaryDtoSchema,
  WorkflowDiscoveryRoadmapSummaryDtoSchema,
  WorkflowEpicDeliverySummaryDtoSchema,
  WorkflowJobRecoveryModeSchema,
  WorkflowNextActionDtoSchema,
  WorkflowPolicySummaryDtoSchema,
  WorkflowStaleSignalDtoSchema,
  WorkflowTargetEvidenceSummaryDtoSchema
} from './workflowStatusSchemas.js';

export type FounderWorkflowStageDto = z.infer<typeof FounderWorkflowStageSchema>;
export type TargetEvidenceClassificationDto = z.infer<typeof TargetEvidenceClassificationSchema>;
export type WorkflowJobRecoveryModeDto = z.infer<typeof WorkflowJobRecoveryModeSchema>;
export type WorkflowActiveJobSummaryDto = z.infer<typeof WorkflowActiveJobSummaryDtoSchema>;
export type WorkflowStaleSignalDto = z.infer<typeof WorkflowStaleSignalDtoSchema>;
export type WorkflowBlockerDto = z.infer<typeof WorkflowBlockerDtoSchema>;
export type WorkflowNextActionDto = z.infer<typeof WorkflowNextActionDtoSchema>;
export type WorkflowPolicySummaryDto = z.infer<typeof WorkflowPolicySummaryDtoSchema>;
export type WorkflowDesignSummaryDto = z.infer<typeof WorkflowDesignSummaryDtoSchema>;
export type WorkflowTargetEvidenceSummaryDto = z.infer<
  typeof WorkflowTargetEvidenceSummaryDtoSchema
>;
export type WorkflowDiscoveryRoadmapSummaryDto = z.infer<
  typeof WorkflowDiscoveryRoadmapSummaryDtoSchema
>;
export type WorkflowEpicDeliverySummaryDto = z.infer<typeof WorkflowEpicDeliverySummaryDtoSchema>;
export type FounderWorkflowStatusResponseDto = z.infer<
  typeof FounderWorkflowStatusResponseDtoSchema
>;
