import type { z } from 'zod';
import type {
  AnalyzeDiscoverySessionRequestDtoSchema,
  AnalyzeDiscoverySessionResponseDtoSchema,
  BulkApproveDecisionsRequestDtoSchema,
  BulkApproveDecisionsResponseDtoSchema,
  BulkDecisionPreviewItemDtoSchema,
  BulkDecisionPreviewRequestDtoSchema,
  BulkDecisionPreviewResponseDtoSchema,
  BulkDecisionSelectionItemDtoSchema,
  ClarificationProposalDtoSchema,
  ClarificationProposalGenerationItemDtoSchema,
  ClarificationProposalGenerationResponseDtoSchema,
  CompileDiscoverySessionRequestDtoSchema,
  CompileDiscoverySessionResponseDtoSchema,
  ConfirmedDesignObservationInputDtoSchema,
  DecisionQueueReadinessSummaryDtoSchema,
  DesignProposalReferenceDtoSchema,
  DiscoverySessionDetailResponseDtoSchema,
  DiscoverySessionDtoSchema,
  DiscoverySessionStatusSchema,
  EstablishedFactDtoSchema,
  FounderDecisionActionDtoSchema,
  FounderDecisionRecordDtoSchema,
  GenerateClarificationProposalsRequestDtoSchema,
  GenerateClarificationProposalsResponseDtoSchema,
  GetClarificationProposalResponseDtoSchema,
  ListClarificationProposalsResponseDtoSchema,
  ListDiscoverySessionsResponseDtoSchema,
  ListFounderDecisionsResponseDtoSchema,
  NonDecisionRemediationPathDtoSchema,
  ProposalAlternativeDtoSchema,
  ProposalGenerationProvenanceDtoSchema,
  RecordFounderDecisionRequestDtoSchema,
  RecordFounderDecisionResponseDtoSchema,
  StartDiscoverySessionRequestDtoSchema,
  StartDiscoverySessionResponseDtoSchema,
  WaitingDecisionSummaryDtoSchema,
  ReverseFounderDecisionRequestDtoSchema,
  ReverseFounderDecisionResponseDtoSchema,
  StaleBaselineMarkerDtoSchema,
  StaleProjectionMarkerDtoSchema,
  StaleContextManifestMarkerDtoSchema,
  StaleDesignReferenceMarkerDtoSchema,
  PreservedExportStalenessMarkerDtoSchema,
  DiscoveryStalenessReportDtoSchema,
  ChangedRequirementEntryDtoSchema,
  ChangedRequirementsSummaryDtoSchema,
  DiscoveryReconciliationRunDtoSchema,
  ReconcileDiscoverySessionRequestDtoSchema,
  ReconcileDiscoverySessionResponseDtoSchema,
  FreezeSuccessorBaselineRequestDtoSchema,
  FreezeSuccessorBaselineResponseDtoSchema,
  DiscoveryReadinessBlockerDtoSchema,
  DiscoveryReadinessAdvisoryDtoSchema,
  AcceptedAssumptionSummaryDtoSchema,
  DesignSourceSummaryDtoSchema,
  DesignReviewSummaryDtoSchema,
  DiscoveryInputReferencesDtoSchema,
  ActiveFounderDecisionRefDtoSchema,
  LatestFrozenBaselineRefDtoSchema,
  DiscoveryApprovalReferencesDtoSchema,
  DiscoveryReadinessReportDtoSchema,
  FreezeDiscoveryBaselineRequestDtoSchema,
  FreezeDiscoveryBaselineResponseDtoSchema,
  ReopenDiscoveryScopeRequestDtoSchema,
  ReopenDiscoveryScopeResponseDtoSchema
} from './schemas.js';

export type ConfirmedDesignObservationInputDto = z.infer<
  typeof ConfirmedDesignObservationInputDtoSchema
>;
export type DiscoverySessionStatusDto = z.infer<typeof DiscoverySessionStatusSchema>;
export type WaitingDecisionSummaryDto = z.infer<typeof WaitingDecisionSummaryDtoSchema>;
export type DiscoverySessionDto = z.infer<typeof DiscoverySessionDtoSchema>;
export type StartDiscoverySessionRequestDto = z.infer<typeof StartDiscoverySessionRequestDtoSchema>;
export type StartDiscoverySessionResponseDto = z.infer<
  typeof StartDiscoverySessionResponseDtoSchema
>;
export type CompileDiscoverySessionRequestDto = z.infer<
  typeof CompileDiscoverySessionRequestDtoSchema
>;
export type CompileDiscoverySessionResponseDto = z.infer<
  typeof CompileDiscoverySessionResponseDtoSchema
>;
export type ListDiscoverySessionsResponseDto = z.infer<
  typeof ListDiscoverySessionsResponseDtoSchema
>;
export type DiscoverySessionDetailResponseDto = z.infer<
  typeof DiscoverySessionDetailResponseDtoSchema
>;
export type AnalyzeDiscoverySessionRequestDto = z.infer<
  typeof AnalyzeDiscoverySessionRequestDtoSchema
>;
export type AnalyzeDiscoverySessionResponseDto = z.infer<
  typeof AnalyzeDiscoverySessionResponseDtoSchema
>;
export type ReverseFounderDecisionRequestDto = z.infer<
  typeof ReverseFounderDecisionRequestDtoSchema
>;
export type ReverseFounderDecisionResponseDto = z.infer<
  typeof ReverseFounderDecisionResponseDtoSchema
>;
export type StaleBaselineMarkerDto = z.infer<typeof StaleBaselineMarkerDtoSchema>;
export type StaleProjectionMarkerDto = z.infer<typeof StaleProjectionMarkerDtoSchema>;
export type StaleContextManifestMarkerDto = z.infer<typeof StaleContextManifestMarkerDtoSchema>;
export type StaleDesignReferenceMarkerDto = z.infer<typeof StaleDesignReferenceMarkerDtoSchema>;
export type PreservedExportStalenessMarkerDto = z.infer<
  typeof PreservedExportStalenessMarkerDtoSchema
>;
export type DiscoveryStalenessReportDto = z.infer<typeof DiscoveryStalenessReportDtoSchema>;
export type ChangedRequirementEntryDto = z.infer<typeof ChangedRequirementEntryDtoSchema>;
export type ChangedRequirementsSummaryDto = z.infer<typeof ChangedRequirementsSummaryDtoSchema>;
export type DiscoveryReconciliationRunDto = z.infer<typeof DiscoveryReconciliationRunDtoSchema>;
export type ReconcileDiscoverySessionRequestDto = z.infer<
  typeof ReconcileDiscoverySessionRequestDtoSchema
>;
export type ReconcileDiscoverySessionResponseDto = z.infer<
  typeof ReconcileDiscoverySessionResponseDtoSchema
>;
export type FreezeSuccessorBaselineRequestDto = z.infer<
  typeof FreezeSuccessorBaselineRequestDtoSchema
>;
export type FreezeSuccessorBaselineResponseDto = z.infer<
  typeof FreezeSuccessorBaselineResponseDtoSchema
>;
export type DesignProposalReferenceDto = z.infer<typeof DesignProposalReferenceDtoSchema>;
export type EstablishedFactDto = z.infer<typeof EstablishedFactDtoSchema>;
export type ProposalAlternativeDto = z.infer<typeof ProposalAlternativeDtoSchema>;
export type ProposalGenerationProvenanceDto = z.infer<typeof ProposalGenerationProvenanceDtoSchema>;
export type ClarificationProposalDto = z.infer<typeof ClarificationProposalDtoSchema>;
export type NonDecisionRemediationPathDto = z.infer<typeof NonDecisionRemediationPathDtoSchema>;
export type ClarificationProposalGenerationItemDto = z.infer<
  typeof ClarificationProposalGenerationItemDtoSchema
>;
export type ClarificationProposalGenerationResponseDto = z.infer<
  typeof ClarificationProposalGenerationResponseDtoSchema
>;
export type GenerateClarificationProposalsRequestDto = z.infer<
  typeof GenerateClarificationProposalsRequestDtoSchema
>;
export type GenerateClarificationProposalsResponseDto = z.infer<
  typeof GenerateClarificationProposalsResponseDtoSchema
>;
export type ListClarificationProposalsResponseDto = z.infer<
  typeof ListClarificationProposalsResponseDtoSchema
>;
export type GetClarificationProposalResponseDto = z.infer<
  typeof GetClarificationProposalResponseDtoSchema
>;
export type FounderDecisionActionDto = z.infer<typeof FounderDecisionActionDtoSchema>;
export type FounderDecisionRecordDto = z.infer<typeof FounderDecisionRecordDtoSchema>;
export type DecisionQueueReadinessSummaryDto = z.infer<
  typeof DecisionQueueReadinessSummaryDtoSchema
>;
export type RecordFounderDecisionRequestDto = z.infer<typeof RecordFounderDecisionRequestDtoSchema>;
export type RecordFounderDecisionResponseDto = z.infer<
  typeof RecordFounderDecisionResponseDtoSchema
>;
export type BulkDecisionSelectionItemDto = z.infer<typeof BulkDecisionSelectionItemDtoSchema>;
export type BulkDecisionPreviewRequestDto = z.infer<typeof BulkDecisionPreviewRequestDtoSchema>;
export type BulkDecisionPreviewItemDto = z.infer<typeof BulkDecisionPreviewItemDtoSchema>;
export type BulkDecisionPreviewResponseDto = z.infer<typeof BulkDecisionPreviewResponseDtoSchema>;
export type BulkApproveDecisionsRequestDto = z.infer<typeof BulkApproveDecisionsRequestDtoSchema>;
export type BulkApproveDecisionsResponseDto = z.infer<typeof BulkApproveDecisionsResponseDtoSchema>;
export type ListFounderDecisionsResponseDto = z.infer<typeof ListFounderDecisionsResponseDtoSchema>;
export type DiscoveryReadinessBlockerDto = z.infer<typeof DiscoveryReadinessBlockerDtoSchema>;
export type DiscoveryReadinessAdvisoryDto = z.infer<typeof DiscoveryReadinessAdvisoryDtoSchema>;
export type AcceptedAssumptionSummaryDto = z.infer<typeof AcceptedAssumptionSummaryDtoSchema>;
export type DesignSourceSummaryDto = z.infer<typeof DesignSourceSummaryDtoSchema>;
export type DesignReviewSummaryDto = z.infer<typeof DesignReviewSummaryDtoSchema>;
export type DiscoveryInputReferencesDto = z.infer<typeof DiscoveryInputReferencesDtoSchema>;
export type ActiveFounderDecisionRefDto = z.infer<typeof ActiveFounderDecisionRefDtoSchema>;
export type LatestFrozenBaselineRefDto = z.infer<typeof LatestFrozenBaselineRefDtoSchema>;
export type DiscoveryApprovalReferencesDto = z.infer<typeof DiscoveryApprovalReferencesDtoSchema>;
export type DiscoveryReadinessReportDto = z.infer<typeof DiscoveryReadinessReportDtoSchema>;
export type FreezeDiscoveryBaselineRequestDto = z.infer<
  typeof FreezeDiscoveryBaselineRequestDtoSchema
>;
export type FreezeDiscoveryBaselineResponseDto = z.infer<
  typeof FreezeDiscoveryBaselineResponseDtoSchema
>;
export type ReopenDiscoveryScopeRequestDto = z.infer<typeof ReopenDiscoveryScopeRequestDtoSchema>;
export type ReopenDiscoveryScopeResponseDto = z.infer<typeof ReopenDiscoveryScopeResponseDtoSchema>;
