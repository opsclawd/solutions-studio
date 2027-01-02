import type {
  ApproveEpicArchitectureFoundationRequestDto,
  ApproveEpicArchitectureFoundationResponseDto,
  ApproveEpicBehavioralSpecRequestDto,
  ApproveEpicBehavioralSpecResponseDto,
  ApproveEpicSharedSolutionDesignRequestDto,
  ApproveEpicSharedSolutionDesignResponseDto,
  ArchitectureFoundationExportBundleDto,
  CancelEpicCompilationRequestDto,
  CompileEpicArchitectureFoundationRequestDto,
  CompileEpicArchitectureFoundationResponseDto,
  CompileEpicBehavioralSpecRequestDto,
  CompileEpicBehavioralSpecResponseDto,
  CompileEpicSharedSolutionDesignRequestDto,
  CompileEpicSharedSolutionDesignResponseDto,
  EpicCompilationCandidateDetailResponseDto,
  GetEpicArchitectureFoundationResponseDto,
  GetEpicBehavioralSpecResponseDto,
  GetEpicSharedSolutionDesignResponseDto,
  ListEpicCompilationCandidatesResponseDto,
  RecordGreenfieldSeedEvidenceRequestDto,
  RecordGreenfieldSeedEvidenceResponseDto,
  RefreshAndResumeEpicCompilationRequestDto,
  RetryEpicCompilationRequestDto,
  StartEpicCompilationRequestDto,
  StartEpicCompilationResponseDto,
  TransitionSharedSolutionDesignDecisionRequestDto,
  TransitionSharedSolutionDesignDecisionResponseDto,
  ResolveSharedSolutionDesignAssumptionRequestDto,
  ResolveSharedSolutionDesignConflictRequestDto,
  ResolveSharedSolutionDesignBlockerResponseDto,
  GenerateDesignBriefRequestDto,
  GenerateDesignBriefResponseDto,
  GetEpicDesignBriefResponseDto,
  DesignBriefMarkdownResponseDto,
  ReconcileEpicDesignRequestDto,
  AsyncDesignReconciliationJobDto,
  ReconcileEpicDesignResponseDto,
  GetEpicVisualIntentContractResponseDto,
  ApproveEpicVisualIntentContractRequestDto,
  ApproveEpicVisualIntentContractResponseDto,
  UpsertCandidateDesignObservationsRequestDto,
  UpsertCandidateDesignObservationsResponseDto,
  CompileEpicConditionalArtifactsRequestDto,
  CompileEpicConditionalArtifactsResponseDto,
  GetEpicConditionalArtifactPlanResponseDto,
  ApplyArtifactApplicabilityOverrideRequestDto,
  ApplyArtifactApplicabilityOverrideResponseDto,
  ApproveEpicConditionalArtifactPlanRequestDto,
  ApproveEpicConditionalArtifactPlanResponseDto,
  CompileEpicStorySetRequestDto,
  CompileEpicStorySetResponseDto,
  GetEpicStorySetResponseDto,
  ApproveEpicStorySetRequestDto,
  ApproveEpicStorySetResponseDto,
  RunIndependentEpicReviewRequestDto,
  RunIndependentEpicReviewResponseDto,
  GetIndependentEpicReviewResponseDto,
  ResolveIndependentReviewEscalationRequestDto,
  ResolveIndependentReviewEscalationResponseDto,
  CompileEpicAcceptanceContractRequestDto,
  CompileEpicAcceptanceContractResponseDto,
  GetEpicAcceptanceContractResponseDto,
  ApproveEpicCandidateRequestDto,
  ApproveEpicCandidateResponseDto,
  AutoPinExternalDesignAssetLocatorsResponseDto,
  RevokeEpicCandidateApprovalRequestDto,
  RevokeEpicCandidateApprovalResponseDto,
  ListEpicCandidateApprovalsResponseDto,
  HandoffDisclosurePreviewResponseDto,
  RenderEpicHandoffPackageRequestDto,
  RenderEpicHandoffPackageResponseDto,
  ListEpicHandoffPackagesResponseDto,
  GetEpicHandoffPackageResponseDto,
  PinExternalDesignAssetLocatorsRequestDto,
  PinExternalDesignAssetLocatorsResponseDto,
  ListExternalDesignAssetLocatorsResponseDto,
  ApproveSourceDisclosureExcerptRequestDto,
  ApproveSourceDisclosureExcerptResponseDto,
  ListApprovedSourceDisclosureExcerptsResponseDto,
  PreviewSdlcGitHubIssuesRequestDto,
  PreviewSdlcGitHubIssuesResponseDto,
  PreviewEpicExportRequestDto,
  PreviewEpicExportResponseDto,
  ExecuteEpicExportRequestDto,
  EpicExportRunDto,
  ListEpicExportRunsResponseDto,
  BaselineExportStalenessReportDto,
  PreviewSdlcBatchManifestRequestDto,
  PreviewSdlcBatchManifestResponseDto,
  GenerateSdlcBatchManifestRequestDto,
  GenerateSdlcBatchManifestResponseDto,
  ListSdlcBatchManifestsResponseDto,
  GetSdlcBatchManifestResponseDto
} from '@solutions-studio/contracts';
import { apiClient, apiFetchBlob, apiFetchText } from '../../review/api/client';
import { runAsyncOperationRequest } from '../../shared/asyncOperations';

export interface AsyncRequestOptions {
  readonly onTick?: (elapsedSeconds: number) => void;
  readonly signal?: AbortSignal;
}

export async function startEpicCompilation(
  productId: string,
  initiativeId: string,
  input: StartEpicCompilationRequestDto
): Promise<StartEpicCompilationResponseDto> {
  return apiClient<StartEpicCompilationResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/start`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function listEpicCompilationCandidates(
  productId: string,
  initiativeId: string
): Promise<ListEpicCompilationCandidatesResponseDto> {
  return apiClient<ListEpicCompilationCandidatesResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function getEpicCompilationCandidateDetail(
  productId: string,
  initiativeId: string,
  candidateId: string
): Promise<EpicCompilationCandidateDetailResponseDto> {
  return apiClient<EpicCompilationCandidateDetailResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function refreshAndResumeEpicCompilation(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: RefreshAndResumeEpicCompilationRequestDto
): Promise<{ readonly candidate: EpicCompilationCandidateDetailResponseDto['candidate'] }> {
  return apiClient(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/refresh-resume`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function cancelEpicCompilation(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: CancelEpicCompilationRequestDto = {}
): Promise<{ readonly candidate: EpicCompilationCandidateDetailResponseDto['candidate'] }> {
  return apiClient(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/cancel`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function retryEpicCompilation(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: RetryEpicCompilationRequestDto
): Promise<{ readonly candidate: EpicCompilationCandidateDetailResponseDto['candidate'] }> {
  return apiClient(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/retry`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function getEpicBehavioralSpec(
  productId: string,
  initiativeId: string,
  candidateId: string
): Promise<GetEpicBehavioralSpecResponseDto> {
  return apiClient<GetEpicBehavioralSpecResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/behavioral-spec`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function compileEpicBehavioralSpec(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: CompileEpicBehavioralSpecRequestDto = {},
  asyncOptions?: AsyncRequestOptions
): Promise<CompileEpicBehavioralSpecResponseDto> {
  return runAsyncOperationRequest<CompileEpicBehavioralSpecResponseDto>({
    path: `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/behavioral-spec/compile`,
    body: input,
    productId,
    ...(asyncOptions?.onTick ? { onTick: asyncOptions.onTick } : {}),
    ...(asyncOptions?.signal ? { signal: asyncOptions.signal } : {})
  });
}

export async function approveEpicBehavioralSpec(
  productId: string,
  initiativeId: string,
  candidateId: string,
  revisionId: string,
  input: ApproveEpicBehavioralSpecRequestDto
): Promise<ApproveEpicBehavioralSpecResponseDto> {
  return apiClient<ApproveEpicBehavioralSpecResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/behavioral-spec/revisions/${encodeURIComponent(revisionId)}/approve`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function getEpicArchitectureFoundation(
  productId: string,
  initiativeId: string,
  candidateId: string
): Promise<GetEpicArchitectureFoundationResponseDto> {
  return apiClient<GetEpicArchitectureFoundationResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/architecture-foundation`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function compileEpicArchitectureFoundation(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: CompileEpicArchitectureFoundationRequestDto = {}
): Promise<CompileEpicArchitectureFoundationResponseDto> {
  return apiClient<CompileEpicArchitectureFoundationResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/architecture-foundation/compile`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function exportEpicArchitectureFoundationMarkdown(
  productId: string,
  initiativeId: string,
  candidateId: string,
  revisionId: string
): Promise<ArchitectureFoundationExportBundleDto> {
  return apiClient<ArchitectureFoundationExportBundleDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/architecture-foundation/revisions/${encodeURIComponent(revisionId)}/export`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function approveEpicArchitectureFoundation(
  productId: string,
  initiativeId: string,
  candidateId: string,
  revisionId: string,
  input: ApproveEpicArchitectureFoundationRequestDto
): Promise<ApproveEpicArchitectureFoundationResponseDto> {
  return apiClient<ApproveEpicArchitectureFoundationResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/architecture-foundation/revisions/${encodeURIComponent(revisionId)}/approve`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function recordGreenfieldSeedEvidence(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: RecordGreenfieldSeedEvidenceRequestDto
): Promise<RecordGreenfieldSeedEvidenceResponseDto> {
  return apiClient<RecordGreenfieldSeedEvidenceResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/seed-evidence`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function getEpicSharedSolutionDesign(
  productId: string,
  initiativeId: string,
  candidateId: string
): Promise<GetEpicSharedSolutionDesignResponseDto> {
  return apiClient<GetEpicSharedSolutionDesignResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/shared-solution-design`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function compileEpicSharedSolutionDesign(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: CompileEpicSharedSolutionDesignRequestDto = {},
  asyncOptions?: AsyncRequestOptions
): Promise<CompileEpicSharedSolutionDesignResponseDto> {
  return runAsyncOperationRequest<CompileEpicSharedSolutionDesignResponseDto>({
    path: `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/shared-solution-design/compile`,
    body: input,
    productId,
    ...(asyncOptions?.onTick ? { onTick: asyncOptions.onTick } : {}),
    ...(asyncOptions?.signal ? { signal: asyncOptions.signal } : {})
  });
}

export async function approveEpicSharedSolutionDesign(
  productId: string,
  initiativeId: string,
  candidateId: string,
  revisionId: string,
  input: ApproveEpicSharedSolutionDesignRequestDto
): Promise<ApproveEpicSharedSolutionDesignResponseDto> {
  return apiClient<ApproveEpicSharedSolutionDesignResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/shared-solution-design/revisions/${encodeURIComponent(revisionId)}/approve`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function transitionSharedSolutionDesignDecision(
  productId: string,
  initiativeId: string,
  candidateId: string,
  revisionId: string,
  decisionKey: string,
  input: TransitionSharedSolutionDesignDecisionRequestDto
): Promise<TransitionSharedSolutionDesignDecisionResponseDto> {
  return apiClient<TransitionSharedSolutionDesignDecisionResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/shared-solution-design/revisions/${encodeURIComponent(revisionId)}/decisions/${encodeURIComponent(decisionKey)}/transition`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function resolveSharedSolutionDesignAssumption(
  productId: string,
  initiativeId: string,
  candidateId: string,
  revisionId: string,
  assumptionKey: string,
  input: ResolveSharedSolutionDesignAssumptionRequestDto
): Promise<ResolveSharedSolutionDesignBlockerResponseDto> {
  return apiClient<ResolveSharedSolutionDesignBlockerResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/shared-solution-design/revisions/${encodeURIComponent(revisionId)}/assumptions/${encodeURIComponent(assumptionKey)}/resolve`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function resolveSharedSolutionDesignConflict(
  productId: string,
  initiativeId: string,
  candidateId: string,
  revisionId: string,
  conflictKey: string,
  input: ResolveSharedSolutionDesignConflictRequestDto
): Promise<ResolveSharedSolutionDesignBlockerResponseDto> {
  return apiClient<ResolveSharedSolutionDesignBlockerResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/shared-solution-design/revisions/${encodeURIComponent(revisionId)}/conflicts/${encodeURIComponent(conflictKey)}/resolve`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function generateEpicDesignBrief(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: GenerateDesignBriefRequestDto = {}
): Promise<GenerateDesignBriefResponseDto> {
  return apiClient<GenerateDesignBriefResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/design-brief/generate`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function getEpicDesignBrief(
  productId: string,
  initiativeId: string,
  candidateId: string
): Promise<GetEpicDesignBriefResponseDto> {
  return apiClient<GetEpicDesignBriefResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/design-brief`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function exportEpicDesignBriefMarkdown(
  productId: string,
  initiativeId: string,
  candidateId: string,
  revisionId: string
): Promise<DesignBriefMarkdownResponseDto> {
  return apiClient<DesignBriefMarkdownResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/design-brief/${encodeURIComponent(revisionId)}/markdown`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function upsertCandidateDesignObservations(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: UpsertCandidateDesignObservationsRequestDto
): Promise<UpsertCandidateDesignObservationsResponseDto> {
  return apiClient<UpsertCandidateDesignObservationsResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/design-observations`,
    {
      method: 'PUT',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function reconcileEpicDesign(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: ReconcileEpicDesignRequestDto = {}
): Promise<ReconcileEpicDesignResponseDto> {
  return apiClient<ReconcileEpicDesignResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/design-reconciliation/reconcile`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function startAsyncReconcileEpicDesign(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: Omit<ReconcileEpicDesignRequestDto, 'async'> = {}
): Promise<AsyncDesignReconciliationJobDto> {
  return apiClient<AsyncDesignReconciliationJobDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/design-reconciliation/reconcile`,
    {
      method: 'POST',
      body: JSON.stringify({ ...input, async: true }),
      scope: { productId }
    }
  );
}

export async function getAsyncDesignReconciliationJob(
  productId: string,
  initiativeId: string,
  candidateId: string,
  jobId: string
): Promise<AsyncDesignReconciliationJobDto> {
  return apiClient<AsyncDesignReconciliationJobDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/design-reconciliation/jobs/${encodeURIComponent(jobId)}`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function getEpicVisualIntentContract(
  productId: string,
  initiativeId: string,
  candidateId: string
): Promise<GetEpicVisualIntentContractResponseDto> {
  return apiClient<GetEpicVisualIntentContractResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/visual-intent-contract`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function approveEpicVisualIntentContract(
  productId: string,
  initiativeId: string,
  candidateId: string,
  revisionId: string,
  input: ApproveEpicVisualIntentContractRequestDto
): Promise<ApproveEpicVisualIntentContractResponseDto> {
  return apiClient<ApproveEpicVisualIntentContractResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/visual-intent-contract/${encodeURIComponent(revisionId)}/approve`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function getEpicConditionalArtifactPlan(
  productId: string,
  initiativeId: string,
  candidateId: string
): Promise<GetEpicConditionalArtifactPlanResponseDto> {
  return apiClient<GetEpicConditionalArtifactPlanResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/conditional-artifacts`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function compileEpicConditionalArtifacts(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: CompileEpicConditionalArtifactsRequestDto = {},
  asyncOptions?: AsyncRequestOptions
): Promise<CompileEpicConditionalArtifactsResponseDto> {
  return runAsyncOperationRequest<CompileEpicConditionalArtifactsResponseDto>({
    path: `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/conditional-artifacts/compile`,
    body: input,
    productId,
    ...(asyncOptions?.onTick ? { onTick: asyncOptions.onTick } : {}),
    ...(asyncOptions?.signal ? { signal: asyncOptions.signal } : {})
  });
}

export async function applyArtifactApplicabilityOverride(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: ApplyArtifactApplicabilityOverrideRequestDto
): Promise<ApplyArtifactApplicabilityOverrideResponseDto> {
  return apiClient<ApplyArtifactApplicabilityOverrideResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/conditional-artifacts/overrides`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function approveEpicConditionalArtifactPlan(
  productId: string,
  initiativeId: string,
  candidateId: string,
  revisionId: string,
  input: ApproveEpicConditionalArtifactPlanRequestDto = {}
): Promise<ApproveEpicConditionalArtifactPlanResponseDto> {
  return apiClient<ApproveEpicConditionalArtifactPlanResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/conditional-artifacts/revisions/${encodeURIComponent(revisionId)}/approve`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function getEpicStorySet(
  productId: string,
  initiativeId: string,
  candidateId: string
): Promise<GetEpicStorySetResponseDto> {
  return apiClient<GetEpicStorySetResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/story-set`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function compileEpicStorySet(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: CompileEpicStorySetRequestDto = {},
  asyncOptions?: AsyncRequestOptions
): Promise<CompileEpicStorySetResponseDto> {
  return runAsyncOperationRequest<CompileEpicStorySetResponseDto>({
    path: `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/story-set/compile`,
    body: input,
    productId,
    ...(asyncOptions?.onTick ? { onTick: asyncOptions.onTick } : {}),
    ...(asyncOptions?.signal ? { signal: asyncOptions.signal } : {})
  });
}

export async function approveEpicStorySet(
  productId: string,
  initiativeId: string,
  candidateId: string,
  revisionId: string,
  input: ApproveEpicStorySetRequestDto
): Promise<ApproveEpicStorySetResponseDto> {
  return apiClient<ApproveEpicStorySetResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/story-set/revisions/${encodeURIComponent(revisionId)}/approve`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function getIndependentEpicReview(
  productId: string,
  initiativeId: string,
  candidateId: string
): Promise<GetIndependentEpicReviewResponseDto> {
  return apiClient<GetIndependentEpicReviewResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/independent-review`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function runIndependentEpicReview(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: RunIndependentEpicReviewRequestDto = {},
  asyncOptions?: AsyncRequestOptions
): Promise<RunIndependentEpicReviewResponseDto> {
  return runAsyncOperationRequest<RunIndependentEpicReviewResponseDto>({
    path: `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/independent-review/run`,
    body: input,
    productId,
    ...(asyncOptions?.onTick ? { onTick: asyncOptions.onTick } : {}),
    ...(asyncOptions?.signal ? { signal: asyncOptions.signal } : {})
  });
}

export async function resolveIndependentReviewEscalation(
  productId: string,
  initiativeId: string,
  candidateId: string,
  reviewId: string,
  escalationId: string,
  input: ResolveIndependentReviewEscalationRequestDto
): Promise<ResolveIndependentReviewEscalationResponseDto> {
  return apiClient<ResolveIndependentReviewEscalationResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/independent-review/${encodeURIComponent(reviewId)}/escalations/${encodeURIComponent(escalationId)}/resolve`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function compileEpicAcceptanceContract(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: CompileEpicAcceptanceContractRequestDto = {}
): Promise<CompileEpicAcceptanceContractResponseDto> {
  return apiClient<CompileEpicAcceptanceContractResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/acceptance-contract/compile`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function getEpicAcceptanceContract(
  productId: string,
  initiativeId: string,
  candidateId: string
): Promise<GetEpicAcceptanceContractResponseDto> {
  return apiClient<GetEpicAcceptanceContractResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/acceptance-contract`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function downloadPlanningOnlyEpicSpecMarkdown(
  productId: string,
  initiativeId: string,
  candidateId: string
): Promise<string> {
  return apiFetchText(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/planning-spec/markdown`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function approveEpicCandidate(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: ApproveEpicCandidateRequestDto
): Promise<ApproveEpicCandidateResponseDto> {
  return apiClient<ApproveEpicCandidateResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/approve`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function revokeEpicCandidateApproval(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: RevokeEpicCandidateApprovalRequestDto
): Promise<RevokeEpicCandidateApprovalResponseDto> {
  return apiClient<RevokeEpicCandidateApprovalResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/approval/revoke`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function listEpicCandidateApprovals(
  productId: string,
  initiativeId: string,
  candidateId: string
): Promise<ListEpicCandidateApprovalsResponseDto> {
  return apiClient<ListEpicCandidateApprovalsResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/approvals`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function previewEpicHandoffPackage(
  productId: string,
  initiativeId: string,
  candidateId: string
): Promise<HandoffDisclosurePreviewResponseDto> {
  return apiClient<HandoffDisclosurePreviewResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/handoff-package/preview`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function renderEpicHandoffPackage(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: RenderEpicHandoffPackageRequestDto = {}
): Promise<RenderEpicHandoffPackageResponseDto> {
  return apiClient<RenderEpicHandoffPackageResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/handoff-package/render`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function listEpicHandoffPackages(
  productId: string,
  initiativeId: string,
  candidateId: string
): Promise<ListEpicHandoffPackagesResponseDto> {
  return apiClient<ListEpicHandoffPackagesResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/handoff-package`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function getEpicHandoffPackage(
  productId: string,
  initiativeId: string,
  candidateId: string,
  packageId: string
): Promise<GetEpicHandoffPackageResponseDto> {
  return apiClient<GetEpicHandoffPackageResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/handoff-package/${encodeURIComponent(packageId)}`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function downloadEpicHandoffPackageArchive(
  productId: string,
  initiativeId: string,
  candidateId: string,
  packageId: string
): Promise<Blob> {
  return apiFetchBlob(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/handoff-package/${encodeURIComponent(packageId)}/download`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function downloadPlanningOnlyPackageArchive(
  productId: string,
  initiativeId: string,
  candidateId: string
): Promise<Blob> {
  return apiFetchBlob(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/handoff-package/planning-only/download`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function pinExternalDesignAssetLocators(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: PinExternalDesignAssetLocatorsRequestDto
): Promise<PinExternalDesignAssetLocatorsResponseDto> {
  return apiClient<PinExternalDesignAssetLocatorsResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/handoff-package/external-design-locators`,
    {
      method: 'PUT',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export type { AutoPinExternalDesignAssetLocatorsResponseDto };

export async function autoPinExternalDesignAssetLocators(
  productId: string,
  initiativeId: string,
  candidateId: string
): Promise<AutoPinExternalDesignAssetLocatorsResponseDto> {
  return apiClient<AutoPinExternalDesignAssetLocatorsResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/handoff-package/external-design-locators/auto-pin`,
    {
      method: 'POST',
      body: JSON.stringify({}),
      scope: { productId }
    }
  );
}

export async function listExternalDesignAssetLocators(
  productId: string,
  initiativeId: string,
  candidateId: string
): Promise<ListExternalDesignAssetLocatorsResponseDto> {
  return apiClient<ListExternalDesignAssetLocatorsResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/handoff-package/external-design-locators`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function approveSourceDisclosureExcerpt(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: ApproveSourceDisclosureExcerptRequestDto
): Promise<ApproveSourceDisclosureExcerptResponseDto> {
  return apiClient<ApproveSourceDisclosureExcerptResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/handoff-package/source-excerpts`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function listApprovedSourceDisclosureExcerpts(
  productId: string,
  initiativeId: string,
  candidateId: string
): Promise<ListApprovedSourceDisclosureExcerptsResponseDto> {
  return apiClient<ListApprovedSourceDisclosureExcerptsResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/handoff-package/source-excerpts`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function previewSdlcGitHubIssues(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: PreviewSdlcGitHubIssuesRequestDto = {}
): Promise<PreviewSdlcGitHubIssuesResponseDto> {
  return apiClient<PreviewSdlcGitHubIssuesResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/sdlc-issues/preview`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function previewEpicExport(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: PreviewEpicExportRequestDto = {}
): Promise<PreviewEpicExportResponseDto> {
  return apiClient<PreviewEpicExportResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/export/preview`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function executeEpicExport(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: ExecuteEpicExportRequestDto
): Promise<EpicExportRunDto> {
  return apiClient<EpicExportRunDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/export/execute`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function listEpicExportRuns(
  productId: string,
  initiativeId: string,
  candidateId: string
): Promise<ListEpicExportRunsResponseDto> {
  return apiClient<ListEpicExportRunsResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/export/runs`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function getEpicExportStaleness(
  productId: string,
  initiativeId: string,
  candidateId: string,
  options: { readonly inspectRemote?: boolean } = {}
): Promise<BaselineExportStalenessReportDto> {
  const qs = options.inspectRemote ? '?inspectRemote=true' : '';
  return apiClient<BaselineExportStalenessReportDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/export/staleness${qs}`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function previewSdlcBatchManifest(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: PreviewSdlcBatchManifestRequestDto = {}
): Promise<PreviewSdlcBatchManifestResponseDto> {
  return apiClient<PreviewSdlcBatchManifestResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/batch-manifest/preview`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function generateSdlcBatchManifest(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: GenerateSdlcBatchManifestRequestDto = {}
): Promise<GenerateSdlcBatchManifestResponseDto> {
  return apiClient<GenerateSdlcBatchManifestResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/batch-manifest/generate`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function listSdlcBatchManifests(
  productId: string,
  initiativeId: string,
  candidateId: string,
  options: { readonly inspectRemote?: boolean; readonly trackingIssueNumber?: number } = {}
): Promise<ListSdlcBatchManifestsResponseDto> {
  const params = new URLSearchParams();
  if (options.inspectRemote !== undefined) {
    params.set('inspectRemote', String(options.inspectRemote));
  }
  if (options.trackingIssueNumber !== undefined) {
    params.set('trackingIssueNumber', String(options.trackingIssueNumber));
  }
  const qs = params.toString() ? `?${params.toString()}` : '';
  return apiClient<ListSdlcBatchManifestsResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/batch-manifests${qs}`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function getSdlcBatchManifest(
  productId: string,
  initiativeId: string,
  candidateId: string,
  manifestId: string,
  options: { readonly inspectRemote?: boolean; readonly trackingIssueNumber?: number } = {}
): Promise<GetSdlcBatchManifestResponseDto> {
  const params = new URLSearchParams();
  if (options.inspectRemote !== undefined) {
    params.set('inspectRemote', String(options.inspectRemote));
  }
  if (options.trackingIssueNumber !== undefined) {
    params.set('trackingIssueNumber', String(options.trackingIssueNumber));
  }
  const qs = params.toString() ? `?${params.toString()}` : '';
  return apiClient<GetSdlcBatchManifestResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/batch-manifests/${encodeURIComponent(manifestId)}${qs}`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export function downloadSdlcBatchManifestUrl(
  productId: string,
  initiativeId: string,
  candidateId: string,
  manifestId: string
): string {
  return `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/batch-manifests/${encodeURIComponent(manifestId)}/download`;
}

export async function downloadSdlcBatchManifestJson(
  productId: string,
  initiativeId: string,
  candidateId: string,
  manifestId: string
): Promise<Blob> {
  return apiFetchBlob(
    downloadSdlcBatchManifestUrl(productId, initiativeId, candidateId, manifestId),
    { scope: { productId } }
  );
}
