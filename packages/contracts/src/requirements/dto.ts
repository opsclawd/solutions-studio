import type { z } from 'zod';
import type {
  EvidenceLocatorDtoSchema,
  EvidenceReferenceDtoSchema,
  SourceDtoSchema,
  RequirementDtoSchema,
  SourceRevisionDtoSchema,
  RequirementRevisionDtoSchema,
  BaselinePinnedDesignRevisionDtoSchema,
  RequirementsBaselineDtoSchema,
  ListRequirementsBaselinesResponseDtoSchema,
  CandidateFindingDtoSchema,
  FindingSeveritySchema,
  FindingAnalysisSourceSchema,
  CrossSourceAnalysisFindingDtoSchema,
  CrossSourceAnalysisResponseDtoSchema,
  InstantDtoSchema,
  SourceTypeSchema,
  RequirementCategorySchema,
  RequirementOriginSchema,
  CandidateRequirementOriginSchema,
  RequirementEvidenceBasisSchema,
  CandidateEvidenceRefDtoSchema,
  CandidateRequirementDtoSchema,
  CandidateFindingResponseDtoSchema,
  CompiledRequirementsResponseDtoSchema,
  RequirementReconciliationActionSchema,
  RequirementReconciliationRecordDtoSchema,
  FindingReconciliationRecordDtoSchema,
  ReconciliationRecordDtoSchema,
  CreateRequirementsBaselineRequestDtoSchema,
  ProjectionMetadataDtoSchema,
  ProjectionRecordDtoSchema,
  AcceptRequirementRequestDtoSchema,
  RejectRequirementRequestDtoSchema,
  ResolveRequirementRequestDtoSchema,
  ReviseRequirementRequestDtoSchema,
  DispositionFindingRequestDtoSchema,
  ReopenFindingRequestDtoSchema,
  GenerateProjectionRequestDtoSchema,
  EvidenceExcerptDtoSchema,
  SourceStalenessCauseSchema,
  StaleSourceInputDtoSchema,
  SourceEvidenceStalenessReportDtoSchema,
  RequirementsReviewStateDtoSchema,
  RevisionLineageEntryDtoSchema,
  DiscoveryDiscoveredBySchema,
  RecordRequirementDiscoveryRequestDtoSchema,
  RecordFindingDiscoveryRequestDtoSchema,
  PolicyConstraintStateSchema,
  PolicyConstraintRevisionDtoSchema,
  CreatePolicyConstraintRevisionRequestDtoSchema,
  EngineeringDecisionStateSchema,
  EngineeringDecisionDtoSchema,
  CreateEngineeringDecisionRequestDtoSchema,
  TransitionEngineeringDecisionRequestDtoSchema,
  AuthorityBundleDtoSchema,
  StoryNarrativeDtoSchema,
  GherkinStepKeywordSchema,
  GherkinStepDtoSchema,
  GherkinScenarioDtoSchema,
  StoryPrerequisiteKindSchema,
  StoryPrerequisiteLinkDtoSchema,
  NormativeStoryRuleDtoSchema,
  NormativeStoryNfrDtoSchema,
  StorySharedContractRefDtoSchema,
  BehavioralAcceptanceCriterionDtoSchema,
  NegativeAcceptanceCaseDtoSchema,
  StoryArchitectureAcceptanceCriteriaDtoSchema,
  StoryVisualAssetRefDtoSchema,
  StoryVisualScreenTargetDtoSchema,
  StoryVisualVerificationCheckDtoSchema,
  StoryVisualAcceptanceCriteriaDtoSchema,
  StoryRichSpecificationDtoSchema,
  StoryDtoSchema,
  UpdateStoryRequestDtoSchema,
  StoryRevisionSnapshotDtoSchema,
  GenerateStoryRequestDtoSchema,
  ListStoriesResponseDtoSchema,
  StoryReadinessRuleIdSchema,
  StoryReadinessFailureDtoSchema,
  StoryReadinessPolicyDtoSchema,
  StoryReadinessReportDtoSchema,
  ListStoryReadinessReportsResponseDtoSchema,
  RequirementCoverageEntryDtoSchema,
  BaselineRequirementCoverageDtoSchema,
  StoryDependencyGraphNodeDtoSchema,
  StoryDependencyGraphEdgeDtoSchema,
  StoryDependencyGraphValidationResultDtoSchema,
  StoryDependencyGraphDtoSchema,
  UpdateStoryDependenciesRequestDtoSchema,
  EngineeringHandoffSummaryDtoSchema,
  EngineeringHandoffBundleDtoSchema
} from './schemas.js';

export type InstantDto = z.infer<typeof InstantDtoSchema>;
export type PolicyConstraintStateDto = z.infer<typeof PolicyConstraintStateSchema>;
export type PolicyConstraintRevisionDto = z.infer<typeof PolicyConstraintRevisionDtoSchema>;
export type CreatePolicyConstraintRevisionRequestDto = z.infer<
  typeof CreatePolicyConstraintRevisionRequestDtoSchema
>;
export type EngineeringDecisionStateDto = z.infer<typeof EngineeringDecisionStateSchema>;
export type EngineeringDecisionDto = z.infer<typeof EngineeringDecisionDtoSchema>;
export type CreateEngineeringDecisionRequestDto = z.infer<
  typeof CreateEngineeringDecisionRequestDtoSchema
>;
export type TransitionEngineeringDecisionRequestDto = z.infer<
  typeof TransitionEngineeringDecisionRequestDtoSchema
>;
export type AuthorityBundleDto = z.infer<typeof AuthorityBundleDtoSchema>;
export type SourceTypeDto = z.infer<typeof SourceTypeSchema>;
export type RequirementCategoryDto = z.infer<typeof RequirementCategorySchema>;
export type RequirementOriginDto = z.infer<typeof RequirementOriginSchema>;
export type CandidateRequirementOriginDto = z.infer<typeof CandidateRequirementOriginSchema>;
export type RequirementEvidenceBasisDto = z.infer<typeof RequirementEvidenceBasisSchema>;
export type BaselinePinnedDesignRevisionDto = z.infer<typeof BaselinePinnedDesignRevisionDtoSchema>;

export type EvidenceLocatorDto = z.infer<typeof EvidenceLocatorDtoSchema>;
export type EvidenceReferenceDto = z.infer<typeof EvidenceReferenceDtoSchema>;
export type CandidateEvidenceRefDto = z.infer<typeof CandidateEvidenceRefDtoSchema>;
export type SourceDto = z.infer<typeof SourceDtoSchema>;
export type RequirementDto = z.infer<typeof RequirementDtoSchema>;
export type SourceRevisionDto = z.infer<typeof SourceRevisionDtoSchema>;
export type RequirementRevisionDto = z.infer<typeof RequirementRevisionDtoSchema>;
export type RequirementsBaselineDto = z.infer<typeof RequirementsBaselineDtoSchema>;
export type ListRequirementsBaselinesResponseDto = z.infer<
  typeof ListRequirementsBaselinesResponseDtoSchema
>;
export type FindingSeverityDto = z.infer<typeof FindingSeveritySchema>;
export type FindingAnalysisSourceDto = z.infer<typeof FindingAnalysisSourceSchema>;
export type CandidateFindingDto = z.infer<typeof CandidateFindingDtoSchema>;
export type CrossSourceAnalysisFindingDto = z.infer<typeof CrossSourceAnalysisFindingDtoSchema>;
export type CrossSourceAnalysisResponseDto = z.infer<typeof CrossSourceAnalysisResponseDtoSchema>;
export type CandidateRequirementDto = z.infer<typeof CandidateRequirementDtoSchema>;
export type CandidateFindingResponseDto = z.infer<typeof CandidateFindingResponseDtoSchema>;
export type CompiledRequirementsResponseDto = z.infer<typeof CompiledRequirementsResponseDtoSchema>;
export type RequirementReconciliationActionDto = z.infer<
  typeof RequirementReconciliationActionSchema
>;
export type RequirementReconciliationRecordDto = z.infer<
  typeof RequirementReconciliationRecordDtoSchema
>;
export type FindingReconciliationRecordDto = z.infer<typeof FindingReconciliationRecordDtoSchema>;
export type ReconciliationRecordDto = z.infer<typeof ReconciliationRecordDtoSchema>;
export type CreateRequirementsBaselineRequestDto = z.infer<
  typeof CreateRequirementsBaselineRequestDtoSchema
>;
export type ProjectionMetadataDto = z.infer<typeof ProjectionMetadataDtoSchema>;
export type ProjectionRecordDto = z.infer<typeof ProjectionRecordDtoSchema>;

export type AcceptRequirementRequestDto = z.infer<typeof AcceptRequirementRequestDtoSchema>;
export type RejectRequirementRequestDto = z.infer<typeof RejectRequirementRequestDtoSchema>;
export type ResolveRequirementRequestDto = z.infer<typeof ResolveRequirementRequestDtoSchema>;
export type ReviseRequirementRequestDto = z.infer<typeof ReviseRequirementRequestDtoSchema>;
export type DispositionFindingRequestDto = z.infer<typeof DispositionFindingRequestDtoSchema>;
export type ReopenFindingRequestDto = z.infer<typeof ReopenFindingRequestDtoSchema>;
export type GenerateProjectionRequestDto = z.infer<typeof GenerateProjectionRequestDtoSchema>;
export type EvidenceExcerptDto = z.infer<typeof EvidenceExcerptDtoSchema>;
export type SourceStalenessCauseDto = z.infer<typeof SourceStalenessCauseSchema>;
export type StaleSourceInputDto = z.infer<typeof StaleSourceInputDtoSchema>;
export type SourceEvidenceStalenessReportDto = z.infer<
  typeof SourceEvidenceStalenessReportDtoSchema
>;
export type RevisionLineageEntryDto = z.infer<typeof RevisionLineageEntryDtoSchema>;
export type RequirementsReviewStateDto = z.infer<typeof RequirementsReviewStateDtoSchema>;

export type DiscoveryDiscoveredByDto = z.infer<typeof DiscoveryDiscoveredBySchema>;
export type RecordRequirementDiscoveryRequestDto = z.infer<
  typeof RecordRequirementDiscoveryRequestDtoSchema
>;
export type RecordFindingDiscoveryRequestDto = z.infer<
  typeof RecordFindingDiscoveryRequestDtoSchema
>;

export type StoryNarrativeDto = z.infer<typeof StoryNarrativeDtoSchema>;
export type GherkinStepKeywordDto = z.infer<typeof GherkinStepKeywordSchema>;
export type GherkinStepDto = z.infer<typeof GherkinStepDtoSchema>;
export type GherkinScenarioDto = z.infer<typeof GherkinScenarioDtoSchema>;
export type StoryPrerequisiteKindDto = z.infer<typeof StoryPrerequisiteKindSchema>;
export type StoryPrerequisiteLinkDto = z.infer<typeof StoryPrerequisiteLinkDtoSchema>;
export type NormativeStoryRuleDto = z.infer<typeof NormativeStoryRuleDtoSchema>;
export type NormativeStoryNfrDto = z.infer<typeof NormativeStoryNfrDtoSchema>;
export type StorySharedContractRefDto = z.infer<typeof StorySharedContractRefDtoSchema>;
export type BehavioralAcceptanceCriterionDto = z.infer<
  typeof BehavioralAcceptanceCriterionDtoSchema
>;
export type NegativeAcceptanceCaseDto = z.infer<typeof NegativeAcceptanceCaseDtoSchema>;
export type StoryArchitectureAcceptanceCriteriaDto = z.infer<
  typeof StoryArchitectureAcceptanceCriteriaDtoSchema
>;
export type StoryVisualAssetRefDto = z.infer<typeof StoryVisualAssetRefDtoSchema>;
export type StoryVisualScreenTargetDto = z.infer<typeof StoryVisualScreenTargetDtoSchema>;
export type StoryVisualVerificationCheckDto = z.infer<typeof StoryVisualVerificationCheckDtoSchema>;
export type StoryVisualAcceptanceCriteriaDto = z.infer<
  typeof StoryVisualAcceptanceCriteriaDtoSchema
>;
export type StoryRichSpecificationDto = z.infer<typeof StoryRichSpecificationDtoSchema>;
export type StoryDto = z.infer<typeof StoryDtoSchema>;
export type UpdateStoryRequestDto = z.infer<typeof UpdateStoryRequestDtoSchema>;
export type StoryRevisionSnapshotDto = z.infer<typeof StoryRevisionSnapshotDtoSchema>;
export type GenerateStoryRequestDto = z.infer<typeof GenerateStoryRequestDtoSchema>;
export type ListStoriesResponseDto = z.infer<typeof ListStoriesResponseDtoSchema>;

export type StoryReadinessRuleIdDto = z.infer<typeof StoryReadinessRuleIdSchema>;
export type StoryReadinessFailureDto = z.infer<typeof StoryReadinessFailureDtoSchema>;
export type StoryReadinessPolicyDto = z.infer<typeof StoryReadinessPolicyDtoSchema>;
export type StoryReadinessReportDto = z.infer<typeof StoryReadinessReportDtoSchema>;
export type ListStoryReadinessReportsResponseDto = z.infer<
  typeof ListStoryReadinessReportsResponseDtoSchema
>;
export type RequirementCoverageEntryDto = z.infer<typeof RequirementCoverageEntryDtoSchema>;
export type BaselineRequirementCoverageDto = z.infer<typeof BaselineRequirementCoverageDtoSchema>;

export type StoryDependencyGraphNodeDto = z.infer<typeof StoryDependencyGraphNodeDtoSchema>;
export type StoryDependencyGraphEdgeDto = z.infer<typeof StoryDependencyGraphEdgeDtoSchema>;
export type StoryDependencyGraphValidationResultDto = z.infer<
  typeof StoryDependencyGraphValidationResultDtoSchema
>;
export type StoryDependencyGraphDto = z.infer<typeof StoryDependencyGraphDtoSchema>;
export type UpdateStoryDependenciesRequestDto = z.infer<
  typeof UpdateStoryDependenciesRequestDtoSchema
>;
export type EngineeringHandoffSummaryDto = z.infer<typeof EngineeringHandoffSummaryDtoSchema>;
export type EngineeringHandoffBundleDto = z.infer<typeof EngineeringHandoffBundleDtoSchema>;
