import type { z } from 'zod';
import type {
  ApproveEpicBehavioralSpecRequestDtoSchema,
  ApproveEpicBehavioralSpecResponseDtoSchema,
  ArchitecturePolicyRefDtoSchema,
  AssumptionStatusSchema,
  BaselineResolutionModeSchema,
  BehavioralSpecApprovalRecordDtoSchema,
  BehavioralSpecAssumptionDtoSchema,
  BehavioralSpecAuthorityClassificationSchema,
  BehavioralSpecBaselineResolutionDtoSchema,
  BehavioralSpecPinnedInputsDtoSchema,
  BehavioralSpecPlanningModeSchema,
  BehavioralSpecReadinessBlockerCodeSchema,
  BehavioralSpecReadinessBlockerDtoSchema,
  BehavioralSpecSectionDtoSchema,
  BehavioralSpecSectionKeySchema,
  BehavioralSpecStalenessReasonDtoSchema,
  BehavioralSpecStatusSchema,
  BehavioralSpecTargetContextDtoSchema,
  BehavioralSpecUiContextDtoSchema,
  BehaviorChangeKindSchema,
  CancelEpicCompilationRequestDtoSchema,
  ClauseAuthorityStatusSchema,
  CompileEpicBehavioralSpecRequestDtoSchema,
  CompileEpicBehavioralSpecResponseDtoSchema,
  EpicBehavioralSpecReadinessReportDtoSchema,
  EpicBehavioralSpecRevisionDtoSchema,
  EpicBehavioralSpecStalenessReportDtoSchema,
  EpicCompilationApprovalStatusSchema,
  EpicCompilationBlockerCodeSchema,
  EpicCompilationCandidateDetailResponseDtoSchema,
  EpicCompilationCandidateDtoSchema,
  EpicCompilationInputManifestDtoSchema,
  EpicCompilationLifecycleStatusSchema,
  EpicCompilationReadinessBlockerDtoSchema,
  EpicCompilationReadinessReportDtoSchema,
  EpicCompilationReadinessStatusSchema,
  EpicCompilationStageKeySchema,
  EpicCompilationStageRecordDtoSchema,
  EpicCompilationStageStatusSchema,
  EpicCompilationTargetDtoSchema,
  EpicDesignBranchConfigDtoSchema,
  EpicDesignBranchModeSchema,
  GetEpicBehavioralSpecResponseDtoSchema,
  GreenfieldSeedEvidenceRefDtoSchema,
  ListEpicCompilationCandidatesResponseDtoSchema,
  NormativeSpecClauseDtoSchema,
  PinnedDecisionRevisionRefDtoSchema,
  PinnedSourceRevisionRefDtoSchema,
  RefreshAndResumeEpicCompilationRequestDtoSchema,
  RetryEpicCompilationRequestDtoSchema,
  SpecDesignEvidenceRefDtoSchema,
  SpecObservedRepoRefDtoSchema,
  SpecUiBehavioralGapDtoSchema,
  SpecUiInteractionDtoSchema,
  StartEpicCompilationRequestDtoSchema,
  StartEpicCompilationResponseDtoSchema,
  UiBehavioralGapKindSchema,
  VerifiedGreenfieldSeedEvidenceRefDtoSchema,
  EpicArchitectureFoundationRevisionDtoSchema,
  ArchitectureFoundationReadinessReportDtoSchema,
  ArchitectureFoundationStalenessReportDtoSchema,
  GreenfieldSeedEvidenceDtoSchema,
  CompileEpicArchitectureFoundationRequestDtoSchema,
  CompileEpicArchitectureFoundationResponseDtoSchema,
  ApproveEpicArchitectureFoundationRequestDtoSchema,
  ApproveEpicArchitectureFoundationResponseDtoSchema,
  GetEpicArchitectureFoundationResponseDtoSchema,
  ArchitectureFoundationExportBundleDtoSchema,
  CompileEpicSharedSolutionDesignRequestDtoSchema,
  CompileEpicSharedSolutionDesignResponseDtoSchema,
  GetEpicSharedSolutionDesignResponseDtoSchema,
  ApproveEpicSharedSolutionDesignRequestDtoSchema,
  ApproveEpicSharedSolutionDesignResponseDtoSchema,
  TransitionSharedSolutionDesignDecisionRequestDtoSchema,
  TransitionSharedSolutionDesignDecisionResponseDtoSchema,
  ResolveSharedSolutionDesignAssumptionRequestDtoSchema,
  ResolveSharedSolutionDesignConflictRequestDtoSchema,
  ResolveSharedSolutionDesignBlockerResponseDtoSchema,
  EpicSharedSolutionDesignRevisionDtoSchema,
  DownstreamStoryConstraintBundleDtoSchema,
  SharedSolutionDesignReadinessReportDtoSchema,
  SharedSolutionDesignStalenessReportDtoSchema,
  RecordGreenfieldSeedEvidenceRequestDtoSchema,
  RecordGreenfieldSeedEvidenceResponseDtoSchema,
  VisualTransmissionConsentInputDtoSchema,
  EpicDesignBriefRevisionDtoSchema,
  GenerateDesignBriefRequestDtoSchema,
  GenerateDesignBriefResponseDtoSchema,
  GetEpicDesignBriefResponseDtoSchema,
  DesignBriefMarkdownResponseDtoSchema,
  VisualTransmissionConsentDtoSchema,
  VisualInspectionRecordDtoSchema,
  VisualAnalysisDisclosureDtoSchema,
  EpicVisualIntentContractRevisionDtoSchema,
  VisualIntentContractLiveReportDtoSchema,
  ReconcileEpicDesignRequestDtoSchema,
  AsyncOperationDtoSchema,
  AsyncDesignReconciliationJobDtoSchema,
  ReconcileEpicDesignResponseDtoSchema,
  GetEpicVisualIntentContractResponseDtoSchema,
  ApproveEpicVisualIntentContractRequestDtoSchema,
  ApproveEpicVisualIntentContractResponseDtoSchema,
  UpsertCandidateDesignObservationsRequestDtoSchema,
  UpsertCandidateDesignObservationsResponseDtoSchema,
  ConditionalArtifactKindSchema,
  ConditionalArtifactApplicabilityStatusSchema,
  EpicConditionalArtifactPlanStatusSchema,
  ConditionalArtifactEntryDtoSchema,
  CrossArtifactValidationReportDtoSchema,
  RoutedArtifactDiscoveryDtoSchema,
  EpicConditionalArtifactPlanRevisionDtoSchema,
  ConditionalArtifactPlanLiveReportDtoSchema,
  HydratedConditionalArtifactContentDtoSchema,
  CompileEpicConditionalArtifactsRequestDtoSchema,
  CompileEpicConditionalArtifactsResponseDtoSchema,
  ApplyArtifactApplicabilityOverrideRequestDtoSchema,
  ApplyArtifactApplicabilityOverrideResponseDtoSchema,
  GetEpicConditionalArtifactPlanResponseDtoSchema,
  ApproveEpicConditionalArtifactPlanRequestDtoSchema,
  ApproveEpicConditionalArtifactPlanResponseDtoSchema,
  EpicStorySetStatusSchema,
  StorySetAuthorityClassificationSchema,
  StorySetPromotionStatusSchema,
  StorySliceKindSchema,
  StorySetSlicingStrategySchema,
  StagedStoryStatusSchema,
  StorySetPinnedInputsDtoSchema,
  StoryArchitectureTraceabilityDtoSchema,
  StorySharedDesignRefsDtoSchema,
  StoryUiDesignScreenRefDtoSchema,
  StoryUiDesignRefsDtoSchema,
  EpicStorySliceSpecDtoSchema,
  UncoveredRequirementReportDtoSchema,
  SliceSplitDecisionDtoSchema,
  EpicDecompositionPlanDtoSchema,
  PromotedStorySnapshotDtoSchema,
  StagedCompiledStoryDtoSchema,
  StorySetCoverageReportDtoSchema,
  StorySetValidationIssueDtoSchema,
  StorySetValidationReportDtoSchema,
  EpicStorySetApprovalRecordDtoSchema,
  EpicStorySetRevisionDtoSchema,
  StorySetLiveReportDtoSchema,
  CompileEpicStorySetRequestDtoSchema,
  CompileEpicStorySetResponseDtoSchema,
  GetEpicStorySetResponseDtoSchema,
  ApproveEpicStorySetRequestDtoSchema,
  ApproveEpicStorySetResponseDtoSchema,
  EpicReviewStatusSchema,
  EpicReviewConvergenceStatusSchema,
  EpicReviewFindingOriginSchema,
  EpicReviewVisualEvidenceModeSchema,
  EpicReviewFindingCategorySchema,
  EpicReviewFindingSeveritySchema,
  EpicReviewFindingMaterialitySchema,
  EpicRemediationEligibilitySchema,
  EpicReviewFindingStatusSchema,
  EpicReviewEscalationStatusSchema,
  EpicReviewEscalationDispositionSchema,
  EpicReviewFindingEvidenceDtoSchema,
  EpicReviewFindingDtoSchema,
  EpicReviewAttemptDtoSchema,
  EpicRemediationOperationDtoSchema,
  EpicRemediationAttemptDtoSchema,
  EpicReviewEscalationDtoSchema,
  EpicReviewPinnedInputsDtoSchema,
  EpicIndependentReviewDtoSchema,
  IndependentReviewLiveReportDtoSchema,
  RunIndependentEpicReviewRequestDtoSchema,
  RunIndependentEpicReviewResponseDtoSchema,
  GetIndependentEpicReviewResponseDtoSchema,
  ResolveIndependentReviewEscalationRequestDtoSchema,
  ResolveIndependentReviewEscalationResponseDtoSchema,
  EpicAcceptanceContractRevisionDtoSchema,
  FinalIntegrationStorySpecDtoSchema,
  CandidateDigestManifestDtoSchema,
  AcceptanceContractLiveReportDtoSchema,
  EpicCandidateApprovalRecordDtoSchema,
  EpicCandidateApprovalEvaluationDtoSchema,
  CompileEpicAcceptanceContractRequestDtoSchema,
  CompileEpicAcceptanceContractResponseDtoSchema,
  GetEpicAcceptanceContractResponseDtoSchema,
  ApproveEpicCandidateRequestDtoSchema,
  ApproveEpicCandidateResponseDtoSchema,
  RevokeEpicCandidateApprovalRequestDtoSchema,
  RevokeEpicCandidateApprovalResponseDtoSchema,
  ListEpicCandidateApprovalsResponseDtoSchema,
  HandoffPackageKindSchema,
  ExternalDesignLocatorTargetDtoSchema,
  ExternalDesignAssetLocatorDtoSchema,
  PinExternalDesignAssetLocatorsRequestDtoSchema,
  PinExternalDesignAssetLocatorsResponseDtoSchema,
  AutoPinExternalDesignAssetLocatorsResponseDtoSchema,
  ListExternalDesignAssetLocatorsResponseDtoSchema,
  ApprovedSourceDisclosureExcerptDtoSchema,
  ApproveSourceDisclosureExcerptRequestDtoSchema,
  ApproveSourceDisclosureExcerptResponseDtoSchema,
  ListApprovedSourceDisclosureExcerptsResponseDtoSchema,
  HandoffPackageEntryDtoSchema,
  HandoffExcludedItemDtoSchema,
  ExternalDesignAssetVerificationOutcomeDtoSchema,
  HandoffDisclosurePreviewResponseDtoSchema,
  RenderEpicHandoffPackageRequestDtoSchema,
  EpicHandoffPackageDtoSchema,
  RenderEpicHandoffPackageResponseDtoSchema,
  ListEpicHandoffPackagesResponseDtoSchema,
  GetEpicHandoffPackageResponseDtoSchema,
  SdlcGitHubIssueRenderModeSchema,
  PreviewSdlcGitHubIssuesRequestDtoSchema,
  SdlcGitHubIssueBlockerDtoSchema,
  SdlcGitHubIssuePrivacyPreviewDtoSchema,
  RenderedSdlcGitHubIssueDtoSchema,
  PreviewSdlcGitHubIssuesResponseDtoSchema,
  EpicExportBlockerDtoSchema,
  EpicExportOperationModeDtoSchema,
  EpicExportRunStatusDtoSchema,
  EpicExportStoryItemStatusDtoSchema,
  EpicExportStoryItemResultDtoSchema,
  EpicExportRunDtoSchema,
  PreviewEpicExportRequestDtoSchema,
  PreviewEpicExportResponseDtoSchema,
  ExecuteEpicExportRequestDtoSchema,
  ListEpicExportRunsResponseDtoSchema,
  GetEpicExportStalenessQueryDtoSchema,
  SdlcCommandInputSourceDtoSchema,
  SdlcBatchCommandDtoSchema,
  SdlcBatchManifestBlockerDtoSchema,
  SdlcBatchManifestWarningDtoSchema,
  SdlcBatchManifestIssueEntryDtoSchema,
  SdlcBatchManifestTargetRepoDtoSchema,
  SdlcBatchManifestArchitectureLineageDtoSchema,
  SdlcBatchManifestDesignAssetRefDtoSchema,
  SdlcBatchManifestDesignLineageDtoSchema,
  SdlcBatchManifestDtoSchema,
  SdlcBatchManifestRecordDtoSchema,
  SdlcBatchManifestFreshnessDtoSchema,
  SdlcBatchManifestWithFreshnessDtoSchema,
  PreviewSdlcBatchManifestRequestDtoSchema,
  GenerateSdlcBatchManifestRequestDtoSchema,
  GetSdlcBatchManifestFreshnessQueryDtoSchema,
  PreviewSdlcBatchManifestResponseDtoSchema,
  GenerateSdlcBatchManifestResponseDtoSchema,
  ListSdlcBatchManifestsResponseDtoSchema,
  GetSdlcBatchManifestResponseDtoSchema
} from './schemas.js';

export type EpicCompilationStageKeyDto = z.infer<typeof EpicCompilationStageKeySchema>;
export type EpicCompilationLifecycleStatusDto = z.infer<
  typeof EpicCompilationLifecycleStatusSchema
>;
export type EpicCompilationStageStatusDto = z.infer<typeof EpicCompilationStageStatusSchema>;
export type EpicCompilationApprovalStatusDto = z.infer<typeof EpicCompilationApprovalStatusSchema>;
export type EpicCompilationReadinessStatusDto = z.infer<
  typeof EpicCompilationReadinessStatusSchema
>;
export type EpicCompilationBlockerCodeDto = z.infer<typeof EpicCompilationBlockerCodeSchema>;
export type EpicDesignBranchModeDto = z.infer<typeof EpicDesignBranchModeSchema>;
export type GreenfieldSeedEvidenceRefDto = z.infer<typeof GreenfieldSeedEvidenceRefDtoSchema>;
export type EpicCompilationTargetDto = z.infer<typeof EpicCompilationTargetDtoSchema>;
export type EpicDesignBranchConfigDto = z.infer<typeof EpicDesignBranchConfigDtoSchema>;
export type PinnedSourceRevisionRefDto = z.infer<typeof PinnedSourceRevisionRefDtoSchema>;
export type PinnedDecisionRevisionRefDto = z.infer<typeof PinnedDecisionRevisionRefDtoSchema>;
export type ArchitecturePolicyRefDto = z.infer<typeof ArchitecturePolicyRefDtoSchema>;
export type EpicCompilationInputManifestDto = z.infer<typeof EpicCompilationInputManifestDtoSchema>;
export type EpicCompilationStageRecordDto = z.infer<typeof EpicCompilationStageRecordDtoSchema>;
export type EpicCompilationReadinessBlockerDto = z.infer<
  typeof EpicCompilationReadinessBlockerDtoSchema
>;
export type EpicCompilationReadinessReportDto = z.infer<
  typeof EpicCompilationReadinessReportDtoSchema
>;
export type EpicCompilationCandidateDto = z.infer<typeof EpicCompilationCandidateDtoSchema>;
export type StartEpicCompilationRequestDto = z.infer<typeof StartEpicCompilationRequestDtoSchema>;
export type RefreshAndResumeEpicCompilationRequestDto = z.infer<
  typeof RefreshAndResumeEpicCompilationRequestDtoSchema
>;
export type CancelEpicCompilationRequestDto = z.infer<typeof CancelEpicCompilationRequestDtoSchema>;
export type RetryEpicCompilationRequestDto = z.infer<typeof RetryEpicCompilationRequestDtoSchema>;
export type StartEpicCompilationResponseDto = z.infer<typeof StartEpicCompilationResponseDtoSchema>;
export type ListEpicCompilationCandidatesResponseDto = z.infer<
  typeof ListEpicCompilationCandidatesResponseDtoSchema
>;
export type EpicCompilationCandidateDetailResponseDto = z.infer<
  typeof EpicCompilationCandidateDetailResponseDtoSchema
>;

export type BehavioralSpecSectionKeyDto = z.infer<typeof BehavioralSpecSectionKeySchema>;
export type BehavioralSpecStatusDto = z.infer<typeof BehavioralSpecStatusSchema>;
export type BehavioralSpecAuthorityClassificationDto = z.infer<
  typeof BehavioralSpecAuthorityClassificationSchema
>;
export type BehavioralSpecPlanningModeDto = z.infer<typeof BehavioralSpecPlanningModeSchema>;
export type BehaviorChangeKindDto = z.infer<typeof BehaviorChangeKindSchema>;
export type ClauseAuthorityStatusDto = z.infer<typeof ClauseAuthorityStatusSchema>;
export type UiBehavioralGapKindDto = z.infer<typeof UiBehavioralGapKindSchema>;
export type AssumptionStatusDto = z.infer<typeof AssumptionStatusSchema>;
export type BaselineResolutionModeDto = z.infer<typeof BaselineResolutionModeSchema>;
export type BehavioralSpecReadinessBlockerCodeDto = z.infer<
  typeof BehavioralSpecReadinessBlockerCodeSchema
>;
export type SpecObservedRepoRefDto = z.infer<typeof SpecObservedRepoRefDtoSchema>;
export type SpecDesignEvidenceRefDto = z.infer<typeof SpecDesignEvidenceRefDtoSchema>;
export type NormativeSpecClauseDto = z.infer<typeof NormativeSpecClauseDtoSchema>;
export type BehavioralSpecSectionDto = z.infer<typeof BehavioralSpecSectionDtoSchema>;
export type SpecUiInteractionDto = z.infer<typeof SpecUiInteractionDtoSchema>;
export type SpecUiBehavioralGapDto = z.infer<typeof SpecUiBehavioralGapDtoSchema>;
export type BehavioralSpecUiContextDto = z.infer<typeof BehavioralSpecUiContextDtoSchema>;
export type BehavioralSpecAssumptionDto = z.infer<typeof BehavioralSpecAssumptionDtoSchema>;
export type BehavioralSpecBaselineResolutionDto = z.infer<
  typeof BehavioralSpecBaselineResolutionDtoSchema
>;
export type BehavioralSpecTargetContextDto = z.infer<typeof BehavioralSpecTargetContextDtoSchema>;
export type BehavioralSpecPinnedInputsDto = z.infer<typeof BehavioralSpecPinnedInputsDtoSchema>;
export type BehavioralSpecApprovalRecordDto = z.infer<typeof BehavioralSpecApprovalRecordDtoSchema>;
export type EpicBehavioralSpecRevisionDto = z.infer<typeof EpicBehavioralSpecRevisionDtoSchema>;
export type BehavioralSpecReadinessBlockerDto = z.infer<
  typeof BehavioralSpecReadinessBlockerDtoSchema
>;
export type EpicBehavioralSpecReadinessReportDto = z.infer<
  typeof EpicBehavioralSpecReadinessReportDtoSchema
>;
export type BehavioralSpecStalenessReasonDto = z.infer<
  typeof BehavioralSpecStalenessReasonDtoSchema
>;
export type EpicBehavioralSpecStalenessReportDto = z.infer<
  typeof EpicBehavioralSpecStalenessReportDtoSchema
>;
export type CompileEpicBehavioralSpecRequestDto = z.infer<
  typeof CompileEpicBehavioralSpecRequestDtoSchema
>;
export type CompileEpicBehavioralSpecResponseDto = z.infer<
  typeof CompileEpicBehavioralSpecResponseDtoSchema
>;
export type ApproveEpicBehavioralSpecRequestDto = z.infer<
  typeof ApproveEpicBehavioralSpecRequestDtoSchema
>;
export type ApproveEpicBehavioralSpecResponseDto = z.infer<
  typeof ApproveEpicBehavioralSpecResponseDtoSchema
>;
export type GetEpicBehavioralSpecResponseDto = z.infer<
  typeof GetEpicBehavioralSpecResponseDtoSchema
>;
export type VerifiedGreenfieldSeedEvidenceRefDto = z.infer<
  typeof VerifiedGreenfieldSeedEvidenceRefDtoSchema
>;
export type EpicArchitectureFoundationRevisionDto = z.infer<
  typeof EpicArchitectureFoundationRevisionDtoSchema
>;
export type ArchitectureFoundationReadinessReportDto = z.infer<
  typeof ArchitectureFoundationReadinessReportDtoSchema
>;
export type ArchitectureFoundationStalenessReportDto = z.infer<
  typeof ArchitectureFoundationStalenessReportDtoSchema
>;
export type GreenfieldSeedEvidenceDto = z.infer<typeof GreenfieldSeedEvidenceDtoSchema>;
export type CompileEpicArchitectureFoundationRequestDto = z.infer<
  typeof CompileEpicArchitectureFoundationRequestDtoSchema
>;
export type CompileEpicArchitectureFoundationResponseDto = z.infer<
  typeof CompileEpicArchitectureFoundationResponseDtoSchema
>;
export type ApproveEpicArchitectureFoundationRequestDto = z.infer<
  typeof ApproveEpicArchitectureFoundationRequestDtoSchema
>;
export type ApproveEpicArchitectureFoundationResponseDto = z.infer<
  typeof ApproveEpicArchitectureFoundationResponseDtoSchema
>;
export type GetEpicArchitectureFoundationResponseDto = z.infer<
  typeof GetEpicArchitectureFoundationResponseDtoSchema
>;
export type ArchitectureFoundationExportBundleDto = z.infer<
  typeof ArchitectureFoundationExportBundleDtoSchema
>;
export type RecordGreenfieldSeedEvidenceRequestDto = z.infer<
  typeof RecordGreenfieldSeedEvidenceRequestDtoSchema
>;
export type RecordGreenfieldSeedEvidenceResponseDto = z.infer<
  typeof RecordGreenfieldSeedEvidenceResponseDtoSchema
>;
export type EpicSharedSolutionDesignRevisionDto = z.infer<
  typeof EpicSharedSolutionDesignRevisionDtoSchema
>;
export type DownstreamStoryConstraintBundleDto = z.infer<
  typeof DownstreamStoryConstraintBundleDtoSchema
>;
export type SharedSolutionDesignReadinessReportDto = z.infer<
  typeof SharedSolutionDesignReadinessReportDtoSchema
>;
export type SharedSolutionDesignStalenessReportDto = z.infer<
  typeof SharedSolutionDesignStalenessReportDtoSchema
>;
export type CompileEpicSharedSolutionDesignRequestDto = z.infer<
  typeof CompileEpicSharedSolutionDesignRequestDtoSchema
>;
export type CompileEpicSharedSolutionDesignResponseDto = z.infer<
  typeof CompileEpicSharedSolutionDesignResponseDtoSchema
>;
export type GetEpicSharedSolutionDesignResponseDto = z.infer<
  typeof GetEpicSharedSolutionDesignResponseDtoSchema
>;
export type ApproveEpicSharedSolutionDesignRequestDto = z.infer<
  typeof ApproveEpicSharedSolutionDesignRequestDtoSchema
>;
export type ApproveEpicSharedSolutionDesignResponseDto = z.infer<
  typeof ApproveEpicSharedSolutionDesignResponseDtoSchema
>;
export type TransitionSharedSolutionDesignDecisionRequestDto = z.infer<
  typeof TransitionSharedSolutionDesignDecisionRequestDtoSchema
>;
export type TransitionSharedSolutionDesignDecisionResponseDto = z.infer<
  typeof TransitionSharedSolutionDesignDecisionResponseDtoSchema
>;
export type ResolveSharedSolutionDesignAssumptionRequestDto = z.infer<
  typeof ResolveSharedSolutionDesignAssumptionRequestDtoSchema
>;
export type ResolveSharedSolutionDesignConflictRequestDto = z.infer<
  typeof ResolveSharedSolutionDesignConflictRequestDtoSchema
>;
export type ResolveSharedSolutionDesignBlockerResponseDto = z.infer<
  typeof ResolveSharedSolutionDesignBlockerResponseDtoSchema
>;
export type VisualTransmissionConsentInputDto = z.infer<
  typeof VisualTransmissionConsentInputDtoSchema
>;
export type EpicDesignBriefRevisionDto = z.infer<typeof EpicDesignBriefRevisionDtoSchema>;
export type GenerateDesignBriefRequestDto = z.infer<typeof GenerateDesignBriefRequestDtoSchema>;
export type GenerateDesignBriefResponseDto = z.infer<typeof GenerateDesignBriefResponseDtoSchema>;
export type GetEpicDesignBriefResponseDto = z.infer<typeof GetEpicDesignBriefResponseDtoSchema>;
export type DesignBriefMarkdownResponseDto = z.infer<typeof DesignBriefMarkdownResponseDtoSchema>;
export type VisualTransmissionConsentDto = z.infer<typeof VisualTransmissionConsentDtoSchema>;
export type VisualInspectionRecordDto = z.infer<typeof VisualInspectionRecordDtoSchema>;
export type VisualAnalysisDisclosureDto = z.infer<typeof VisualAnalysisDisclosureDtoSchema>;
export type EpicVisualIntentContractRevisionDto = z.infer<
  typeof EpicVisualIntentContractRevisionDtoSchema
>;
export type VisualIntentContractLiveReportDto = z.infer<
  typeof VisualIntentContractLiveReportDtoSchema
>;
export type ReconcileEpicDesignRequestDto = z.infer<typeof ReconcileEpicDesignRequestDtoSchema>;
export type AsyncOperationDto = z.infer<typeof AsyncOperationDtoSchema>;
export type AsyncDesignReconciliationJobDto = z.infer<typeof AsyncDesignReconciliationJobDtoSchema>;
export type ReconcileEpicDesignResponseDto = z.infer<typeof ReconcileEpicDesignResponseDtoSchema>;
export type GetEpicVisualIntentContractResponseDto = z.infer<
  typeof GetEpicVisualIntentContractResponseDtoSchema
>;
export type ApproveEpicVisualIntentContractRequestDto = z.infer<
  typeof ApproveEpicVisualIntentContractRequestDtoSchema
>;
export type ApproveEpicVisualIntentContractResponseDto = z.infer<
  typeof ApproveEpicVisualIntentContractResponseDtoSchema
>;
export type UpsertCandidateDesignObservationsRequestDto = z.infer<
  typeof UpsertCandidateDesignObservationsRequestDtoSchema
>;
export type UpsertCandidateDesignObservationsResponseDto = z.infer<
  typeof UpsertCandidateDesignObservationsResponseDtoSchema
>;
export type ConditionalArtifactKindDto = z.infer<typeof ConditionalArtifactKindSchema>;
export type ConditionalArtifactApplicabilityStatusDto = z.infer<
  typeof ConditionalArtifactApplicabilityStatusSchema
>;
export type EpicConditionalArtifactPlanStatusDto = z.infer<
  typeof EpicConditionalArtifactPlanStatusSchema
>;
export type ConditionalArtifactEntryDto = z.infer<typeof ConditionalArtifactEntryDtoSchema>;
export type CrossArtifactValidationReportDto = z.infer<
  typeof CrossArtifactValidationReportDtoSchema
>;
export type RoutedArtifactDiscoveryDto = z.infer<typeof RoutedArtifactDiscoveryDtoSchema>;
export type EpicConditionalArtifactPlanRevisionDto = z.infer<
  typeof EpicConditionalArtifactPlanRevisionDtoSchema
>;
export type ConditionalArtifactPlanLiveReportDto = z.infer<
  typeof ConditionalArtifactPlanLiveReportDtoSchema
>;
export type HydratedConditionalArtifactContentDto = z.infer<
  typeof HydratedConditionalArtifactContentDtoSchema
>;
export type CompileEpicConditionalArtifactsRequestDto = z.infer<
  typeof CompileEpicConditionalArtifactsRequestDtoSchema
>;
export type CompileEpicConditionalArtifactsResponseDto = z.infer<
  typeof CompileEpicConditionalArtifactsResponseDtoSchema
>;
export type ApplyArtifactApplicabilityOverrideRequestDto = z.infer<
  typeof ApplyArtifactApplicabilityOverrideRequestDtoSchema
>;
export type ApplyArtifactApplicabilityOverrideResponseDto = z.infer<
  typeof ApplyArtifactApplicabilityOverrideResponseDtoSchema
>;
export type GetEpicConditionalArtifactPlanResponseDto = z.infer<
  typeof GetEpicConditionalArtifactPlanResponseDtoSchema
>;
export type ApproveEpicConditionalArtifactPlanRequestDto = z.infer<
  typeof ApproveEpicConditionalArtifactPlanRequestDtoSchema
>;
export type ApproveEpicConditionalArtifactPlanResponseDto = z.infer<
  typeof ApproveEpicConditionalArtifactPlanResponseDtoSchema
>;
export type EpicStorySetStatusDto = z.infer<typeof EpicStorySetStatusSchema>;
export type StorySetAuthorityClassificationDto = z.infer<
  typeof StorySetAuthorityClassificationSchema
>;
export type StorySetPromotionStatusDto = z.infer<typeof StorySetPromotionStatusSchema>;
export type StorySliceKindDto = z.infer<typeof StorySliceKindSchema>;
export type StorySetSlicingStrategyDto = z.infer<typeof StorySetSlicingStrategySchema>;
export type StagedStoryStatusDto = z.infer<typeof StagedStoryStatusSchema>;
export type StorySetPinnedInputsDto = z.infer<typeof StorySetPinnedInputsDtoSchema>;
export type StoryArchitectureTraceabilityDto = z.infer<
  typeof StoryArchitectureTraceabilityDtoSchema
>;
export type StorySharedDesignRefsDto = z.infer<typeof StorySharedDesignRefsDtoSchema>;
export type StoryUiDesignScreenRefDto = z.infer<typeof StoryUiDesignScreenRefDtoSchema>;
export type StoryUiDesignRefsDto = z.infer<typeof StoryUiDesignRefsDtoSchema>;
export type EpicStorySliceSpecDto = z.infer<typeof EpicStorySliceSpecDtoSchema>;
export type UncoveredRequirementReportDto = z.infer<typeof UncoveredRequirementReportDtoSchema>;
export type SliceSplitDecisionDto = z.infer<typeof SliceSplitDecisionDtoSchema>;
export type EpicDecompositionPlanDto = z.infer<typeof EpicDecompositionPlanDtoSchema>;
export type PromotedStorySnapshotDto = z.infer<typeof PromotedStorySnapshotDtoSchema>;
export type StagedCompiledStoryDto = z.infer<typeof StagedCompiledStoryDtoSchema>;
export type StorySetCoverageReportDto = z.infer<typeof StorySetCoverageReportDtoSchema>;
export type StorySetValidationIssueDto = z.infer<typeof StorySetValidationIssueDtoSchema>;
export type StorySetValidationReportDto = z.infer<typeof StorySetValidationReportDtoSchema>;
export type EpicStorySetApprovalRecordDto = z.infer<typeof EpicStorySetApprovalRecordDtoSchema>;
export type EpicStorySetRevisionDto = z.infer<typeof EpicStorySetRevisionDtoSchema>;
export type StorySetLiveReportDto = z.infer<typeof StorySetLiveReportDtoSchema>;
export type CompileEpicStorySetRequestDto = z.infer<typeof CompileEpicStorySetRequestDtoSchema>;
export type CompileEpicStorySetResponseDto = z.infer<typeof CompileEpicStorySetResponseDtoSchema>;
export type GetEpicStorySetResponseDto = z.infer<typeof GetEpicStorySetResponseDtoSchema>;
export type ApproveEpicStorySetRequestDto = z.infer<typeof ApproveEpicStorySetRequestDtoSchema>;
export type ApproveEpicStorySetResponseDto = z.infer<typeof ApproveEpicStorySetResponseDtoSchema>;
export type EpicReviewStatusDto = z.infer<typeof EpicReviewStatusSchema>;
export type EpicReviewConvergenceStatusDto = z.infer<typeof EpicReviewConvergenceStatusSchema>;
export type EpicReviewFindingOriginDto = z.infer<typeof EpicReviewFindingOriginSchema>;
export type EpicReviewVisualEvidenceModeDto = z.infer<typeof EpicReviewVisualEvidenceModeSchema>;
export type EpicReviewFindingCategoryDto = z.infer<typeof EpicReviewFindingCategorySchema>;
export type EpicReviewFindingSeverityDto = z.infer<typeof EpicReviewFindingSeveritySchema>;
export type EpicReviewFindingMaterialityDto = z.infer<typeof EpicReviewFindingMaterialitySchema>;
export type EpicRemediationEligibilityDto = z.infer<typeof EpicRemediationEligibilitySchema>;
export type EpicReviewFindingStatusDto = z.infer<typeof EpicReviewFindingStatusSchema>;
export type EpicReviewEscalationStatusDto = z.infer<typeof EpicReviewEscalationStatusSchema>;
export type EpicReviewEscalationDispositionDto = z.infer<
  typeof EpicReviewEscalationDispositionSchema
>;
export type EpicReviewFindingEvidenceDto = z.infer<typeof EpicReviewFindingEvidenceDtoSchema>;
export type EpicReviewFindingDto = z.infer<typeof EpicReviewFindingDtoSchema>;
export type EpicReviewAttemptDto = z.infer<typeof EpicReviewAttemptDtoSchema>;
export type EpicRemediationOperationDto = z.infer<typeof EpicRemediationOperationDtoSchema>;
export type EpicRemediationAttemptDto = z.infer<typeof EpicRemediationAttemptDtoSchema>;
export type EpicReviewEscalationDto = z.infer<typeof EpicReviewEscalationDtoSchema>;
export type EpicReviewPinnedInputsDto = z.infer<typeof EpicReviewPinnedInputsDtoSchema>;
export type EpicIndependentReviewDto = z.infer<typeof EpicIndependentReviewDtoSchema>;
export type IndependentReviewLiveReportDto = z.infer<typeof IndependentReviewLiveReportDtoSchema>;
export type RunIndependentEpicReviewRequestDto = z.infer<
  typeof RunIndependentEpicReviewRequestDtoSchema
>;
export type RunIndependentEpicReviewResponseDto = z.infer<
  typeof RunIndependentEpicReviewResponseDtoSchema
>;
export type GetIndependentEpicReviewResponseDto = z.infer<
  typeof GetIndependentEpicReviewResponseDtoSchema
>;
export type ResolveIndependentReviewEscalationRequestDto = z.infer<
  typeof ResolveIndependentReviewEscalationRequestDtoSchema
>;
export type ResolveIndependentReviewEscalationResponseDto = z.infer<
  typeof ResolveIndependentReviewEscalationResponseDtoSchema
>;
export type EpicAcceptanceContractRevisionDto = z.infer<
  typeof EpicAcceptanceContractRevisionDtoSchema
>;
export type FinalIntegrationStorySpecDto = z.infer<typeof FinalIntegrationStorySpecDtoSchema>;
export type CandidateDigestManifestDto = z.infer<typeof CandidateDigestManifestDtoSchema>;
export type AcceptanceContractLiveReportDto = z.infer<typeof AcceptanceContractLiveReportDtoSchema>;
export type EpicCandidateApprovalRecordDto = z.infer<typeof EpicCandidateApprovalRecordDtoSchema>;
export type EpicCandidateApprovalEvaluationDto = z.infer<
  typeof EpicCandidateApprovalEvaluationDtoSchema
>;
export type CompileEpicAcceptanceContractRequestDto = z.infer<
  typeof CompileEpicAcceptanceContractRequestDtoSchema
>;
export type CompileEpicAcceptanceContractResponseDto = z.infer<
  typeof CompileEpicAcceptanceContractResponseDtoSchema
>;
export type GetEpicAcceptanceContractResponseDto = z.infer<
  typeof GetEpicAcceptanceContractResponseDtoSchema
>;
export type ApproveEpicCandidateRequestDto = z.infer<typeof ApproveEpicCandidateRequestDtoSchema>;
export type ApproveEpicCandidateResponseDto = z.infer<typeof ApproveEpicCandidateResponseDtoSchema>;
export type RevokeEpicCandidateApprovalRequestDto = z.infer<
  typeof RevokeEpicCandidateApprovalRequestDtoSchema
>;
export type RevokeEpicCandidateApprovalResponseDto = z.infer<
  typeof RevokeEpicCandidateApprovalResponseDtoSchema
>;
export type ListEpicCandidateApprovalsResponseDto = z.infer<
  typeof ListEpicCandidateApprovalsResponseDtoSchema
>;
export type HandoffPackageKindDto = z.infer<typeof HandoffPackageKindSchema>;
export type ExternalDesignLocatorTargetDto = z.infer<typeof ExternalDesignLocatorTargetDtoSchema>;
export type ExternalDesignAssetLocatorDto = z.infer<typeof ExternalDesignAssetLocatorDtoSchema>;
export type PinExternalDesignAssetLocatorsRequestDto = z.infer<
  typeof PinExternalDesignAssetLocatorsRequestDtoSchema
>;
export type PinExternalDesignAssetLocatorsResponseDto = z.infer<
  typeof PinExternalDesignAssetLocatorsResponseDtoSchema
>;
export type AutoPinExternalDesignAssetLocatorsResponseDto = z.infer<
  typeof AutoPinExternalDesignAssetLocatorsResponseDtoSchema
>;
export type ListExternalDesignAssetLocatorsResponseDto = z.infer<
  typeof ListExternalDesignAssetLocatorsResponseDtoSchema
>;
export type ApprovedSourceDisclosureExcerptDto = z.infer<
  typeof ApprovedSourceDisclosureExcerptDtoSchema
>;
export type ApproveSourceDisclosureExcerptRequestDto = z.infer<
  typeof ApproveSourceDisclosureExcerptRequestDtoSchema
>;
export type ApproveSourceDisclosureExcerptResponseDto = z.infer<
  typeof ApproveSourceDisclosureExcerptResponseDtoSchema
>;
export type ListApprovedSourceDisclosureExcerptsResponseDto = z.infer<
  typeof ListApprovedSourceDisclosureExcerptsResponseDtoSchema
>;
export type HandoffPackageEntryDto = z.infer<typeof HandoffPackageEntryDtoSchema>;
export type HandoffExcludedItemDto = z.infer<typeof HandoffExcludedItemDtoSchema>;
export type ExternalDesignAssetVerificationOutcomeDto = z.infer<
  typeof ExternalDesignAssetVerificationOutcomeDtoSchema
>;
export type HandoffDisclosurePreviewResponseDto = z.infer<
  typeof HandoffDisclosurePreviewResponseDtoSchema
>;
export type RenderEpicHandoffPackageRequestDto = z.infer<
  typeof RenderEpicHandoffPackageRequestDtoSchema
>;
export type EpicHandoffPackageDto = z.infer<typeof EpicHandoffPackageDtoSchema>;
export type RenderEpicHandoffPackageResponseDto = z.infer<
  typeof RenderEpicHandoffPackageResponseDtoSchema
>;
export type ListEpicHandoffPackagesResponseDto = z.infer<
  typeof ListEpicHandoffPackagesResponseDtoSchema
>;
export type GetEpicHandoffPackageResponseDto = z.infer<
  typeof GetEpicHandoffPackageResponseDtoSchema
>;
export type SdlcGitHubIssueRenderModeDto = z.infer<typeof SdlcGitHubIssueRenderModeSchema>;
export type PreviewSdlcGitHubIssuesRequestDto = z.infer<
  typeof PreviewSdlcGitHubIssuesRequestDtoSchema
>;
export type SdlcGitHubIssueBlockerDto = z.infer<typeof SdlcGitHubIssueBlockerDtoSchema>;
export type SdlcGitHubIssuePrivacyPreviewDto = z.infer<
  typeof SdlcGitHubIssuePrivacyPreviewDtoSchema
>;
export type RenderedSdlcGitHubIssueDto = z.infer<typeof RenderedSdlcGitHubIssueDtoSchema>;
export type PreviewSdlcGitHubIssuesResponseDto = z.infer<
  typeof PreviewSdlcGitHubIssuesResponseDtoSchema
>;
export type EpicExportBlockerDto = z.infer<typeof EpicExportBlockerDtoSchema>;
export type EpicExportOperationModeDto = z.infer<typeof EpicExportOperationModeDtoSchema>;
export type EpicExportRunStatusDto = z.infer<typeof EpicExportRunStatusDtoSchema>;
export type EpicExportStoryItemStatusDto = z.infer<typeof EpicExportStoryItemStatusDtoSchema>;
export type EpicExportStoryItemResultDto = z.infer<typeof EpicExportStoryItemResultDtoSchema>;
export type EpicExportRunDto = z.infer<typeof EpicExportRunDtoSchema>;
export type PreviewEpicExportRequestDto = z.input<typeof PreviewEpicExportRequestDtoSchema>;
export type PreviewEpicExportResponseDto = z.infer<typeof PreviewEpicExportResponseDtoSchema>;
export type ExecuteEpicExportRequestDto = z.input<typeof ExecuteEpicExportRequestDtoSchema>;
export type ListEpicExportRunsResponseDto = z.infer<typeof ListEpicExportRunsResponseDtoSchema>;
export type GetEpicExportStalenessQueryDto = z.input<typeof GetEpicExportStalenessQueryDtoSchema>;
export type SdlcCommandInputSourceDto = z.infer<typeof SdlcCommandInputSourceDtoSchema>;
export type SdlcBatchCommandDto = z.infer<typeof SdlcBatchCommandDtoSchema>;
export type SdlcBatchManifestBlockerDto = z.infer<typeof SdlcBatchManifestBlockerDtoSchema>;
export type SdlcBatchManifestWarningDto = z.infer<typeof SdlcBatchManifestWarningDtoSchema>;
export type SdlcBatchManifestIssueEntryDto = z.infer<typeof SdlcBatchManifestIssueEntryDtoSchema>;
export type SdlcBatchManifestTargetRepoDto = z.infer<typeof SdlcBatchManifestTargetRepoDtoSchema>;
export type SdlcBatchManifestArchitectureLineageDto = z.infer<
  typeof SdlcBatchManifestArchitectureLineageDtoSchema
>;
export type SdlcBatchManifestDesignAssetRefDto = z.infer<
  typeof SdlcBatchManifestDesignAssetRefDtoSchema
>;
export type SdlcBatchManifestDesignLineageDto = z.infer<
  typeof SdlcBatchManifestDesignLineageDtoSchema
>;
export type SdlcBatchManifestDto = z.infer<typeof SdlcBatchManifestDtoSchema>;
export type SdlcBatchManifestRecordDto = z.infer<typeof SdlcBatchManifestRecordDtoSchema>;
export type SdlcBatchManifestFreshnessDto = z.infer<typeof SdlcBatchManifestFreshnessDtoSchema>;
export type SdlcBatchManifestWithFreshnessDto = z.infer<
  typeof SdlcBatchManifestWithFreshnessDtoSchema
>;
export type PreviewSdlcBatchManifestRequestDto = z.input<
  typeof PreviewSdlcBatchManifestRequestDtoSchema
>;
export type GenerateSdlcBatchManifestRequestDto = z.input<
  typeof GenerateSdlcBatchManifestRequestDtoSchema
>;
export type GetSdlcBatchManifestFreshnessQueryDto = z.input<
  typeof GetSdlcBatchManifestFreshnessQueryDtoSchema
>;
export type PreviewSdlcBatchManifestResponseDto = z.infer<
  typeof PreviewSdlcBatchManifestResponseDtoSchema
>;
export type GenerateSdlcBatchManifestResponseDto = z.infer<
  typeof GenerateSdlcBatchManifestResponseDtoSchema
>;
export type ListSdlcBatchManifestsResponseDto = z.infer<
  typeof ListSdlcBatchManifestsResponseDtoSchema
>;
export type GetSdlcBatchManifestResponseDto = z.infer<typeof GetSdlcBatchManifestResponseDtoSchema>;
