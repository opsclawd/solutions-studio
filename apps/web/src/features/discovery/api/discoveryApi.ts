import type {
  AnalyzeDiscoverySessionRequestDto,
  AnalyzeDiscoverySessionResponseDto,
  BackgroundJobDetailResponseDto,
  BackgroundJobDto,
  BulkApproveDecisionsRequestDto,
  BulkApproveDecisionsResponseDto,
  BulkDecisionPreviewRequestDto,
  BulkDecisionPreviewResponseDto,
  CancelBackgroundJobRequestDto,
  ClarificationProposalDto,
  CompileDiscoverySessionRequestDto,
  CompileDiscoverySessionResponseDto,
  DecisionQueueReadinessSummaryDto,
  DiscoveryReadinessReportDto,
  DiscoverySessionDetailResponseDto,
  DiscoverySessionStatusDto,
  DiscoveryStalenessReportDto,
  FounderDecisionRecordDto,
  FreezeDiscoveryBaselineRequestDto,
  FreezeDiscoveryBaselineResponseDto,
  FreezeSuccessorBaselineRequestDto,
  FreezeSuccessorBaselineResponseDto,
  GenerateClarificationProposalsResponseDto,
  JobKindDto,
  JobStatusDto,
  ListBackgroundJobsResponseDto,
  ListClarificationProposalsResponseDto,
  ListDiscoverySessionsResponseDto,
  ListFounderDecisionsResponseDto,
  ReconcileDiscoverySessionRequestDto,
  ReconcileDiscoverySessionResponseDto,
  RecordFounderDecisionRequestDto,
  RecordFounderDecisionResponseDto,
  ReopenDiscoveryScopeRequestDto,
  ReopenDiscoveryScopeResponseDto,
  ResumeBackgroundJobRequestDto,
  ReverseFounderDecisionRequestDto,
  ReverseFounderDecisionResponseDto,
  StartDiscoverySessionRequestDto,
  StartDiscoverySessionResponseDto
} from '@solutions-studio/contracts';
import { apiClient } from '../../review/api/client';
import { runAsyncOperationRequest } from '../../shared/asyncOperations';

export interface ListDiscoverySessionsFilter {
  readonly initiativeId?: string;
  readonly status?: DiscoverySessionStatusDto;
  readonly limit?: number;
}

export interface ListBackgroundJobsFilter {
  readonly sessionId?: string;
  readonly initiativeId?: string;
  readonly kind?: JobKindDto;
  readonly status?: JobStatusDto;
  readonly limit?: number;
}

export async function startDiscoverySession(
  productId: string,
  body: StartDiscoverySessionRequestDto
): Promise<StartDiscoverySessionResponseDto> {
  return apiClient<StartDiscoverySessionResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/discovery-sessions`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId, ...(body.initiativeId ? { initiativeId: body.initiativeId } : {}) }
    }
  );
}

export async function compileDiscoverySession(
  productId: string,
  sessionId: string,
  body: CompileDiscoverySessionRequestDto = {},
  initiativeId?: string
): Promise<CompileDiscoverySessionResponseDto> {
  return apiClient<CompileDiscoverySessionResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/discovery-sessions/${encodeURIComponent(sessionId)}/compile`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
    }
  );
}

export async function listDiscoverySessions(
  productId: string,
  filter?: ListDiscoverySessionsFilter
): Promise<ListDiscoverySessionsResponseDto> {
  const params = new URLSearchParams();
  if (filter?.initiativeId) params.set('initiativeId', filter.initiativeId);
  if (filter?.status) params.set('status', filter.status);
  if (filter?.limit !== undefined) params.set('limit', String(filter.limit));
  const qs = params.toString();
  return apiClient<ListDiscoverySessionsResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/discovery-sessions${qs ? `?${qs}` : ''}`,
    { scope: { productId, ...(filter?.initiativeId ? { initiativeId: filter.initiativeId } : {}) } }
  );
}

export async function getDiscoverySession(
  productId: string,
  sessionId: string,
  initiativeId?: string
): Promise<DiscoverySessionDetailResponseDto> {
  return apiClient<DiscoverySessionDetailResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/discovery-sessions/${encodeURIComponent(sessionId)}`,
    { scope: { productId, ...(initiativeId ? { initiativeId } : {}) } }
  );
}

export async function analyzeDiscoverySession(
  productId: string,
  sessionId: string,
  body: AnalyzeDiscoverySessionRequestDto = {},
  initiativeId?: string
): Promise<AnalyzeDiscoverySessionResponseDto> {
  return apiClient<AnalyzeDiscoverySessionResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/discovery-sessions/${encodeURIComponent(sessionId)}/analyze`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
    }
  );
}

export async function generateDiscoveryProposals(
  productId: string,
  sessionId: string,
  initiativeId?: string
): Promise<GenerateClarificationProposalsResponseDto> {
  return runAsyncOperationRequest<GenerateClarificationProposalsResponseDto>({
    path: `/api/products/${encodeURIComponent(productId)}/discovery-sessions/${encodeURIComponent(sessionId)}/proposals/generate`,
    body: {},
    productId,
    scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
  });
}

export async function listDiscoveryProposals(
  productId: string,
  sessionId: string,
  initiativeId?: string
): Promise<ListClarificationProposalsResponseDto> {
  return apiClient<ListClarificationProposalsResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/discovery-sessions/${encodeURIComponent(sessionId)}/proposals`,
    { scope: { productId, ...(initiativeId ? { initiativeId } : {}) } }
  );
}

export type {
  ClarificationProposalDto,
  DecisionQueueReadinessSummaryDto,
  FounderDecisionRecordDto
};

export async function recordFounderDecision(
  productId: string,
  sessionId: string,
  proposalId: string,
  body: RecordFounderDecisionRequestDto,
  initiativeId?: string
): Promise<RecordFounderDecisionResponseDto> {
  return apiClient<RecordFounderDecisionResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/discovery-sessions/${encodeURIComponent(sessionId)}/proposals/${encodeURIComponent(proposalId)}/decide`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
    }
  );
}

export async function previewBulkFounderDecisions(
  productId: string,
  sessionId: string,
  body: BulkDecisionPreviewRequestDto,
  initiativeId?: string
): Promise<BulkDecisionPreviewResponseDto> {
  return apiClient<BulkDecisionPreviewResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/discovery-sessions/${encodeURIComponent(sessionId)}/decisions/bulk-preview`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
    }
  );
}

export async function bulkApproveFounderDecisions(
  productId: string,
  sessionId: string,
  body: BulkApproveDecisionsRequestDto,
  initiativeId?: string
): Promise<BulkApproveDecisionsResponseDto> {
  return apiClient<BulkApproveDecisionsResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/discovery-sessions/${encodeURIComponent(sessionId)}/decisions/bulk-approve`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
    }
  );
}

export async function listFounderDecisions(
  productId: string,
  sessionId: string,
  proposalId?: string,
  initiativeId?: string
): Promise<ListFounderDecisionsResponseDto> {
  const qs = proposalId ? `?proposalId=${encodeURIComponent(proposalId)}` : '';
  return apiClient<ListFounderDecisionsResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/discovery-sessions/${encodeURIComponent(sessionId)}/decisions${qs}`,
    {
      scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
    }
  );
}

export async function listBackgroundJobs(
  productId: string,
  filter?: ListBackgroundJobsFilter
): Promise<ListBackgroundJobsResponseDto> {
  const params = new URLSearchParams();
  if (filter?.sessionId) params.set('sessionId', filter.sessionId);
  if (filter?.initiativeId) params.set('initiativeId', filter.initiativeId);
  if (filter?.kind) params.set('kind', filter.kind);
  if (filter?.status) params.set('status', filter.status);
  if (filter?.limit !== undefined) params.set('limit', String(filter.limit));
  const qs = params.toString();
  return apiClient<ListBackgroundJobsResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/jobs${qs ? `?${qs}` : ''}`,
    { scope: { productId, ...(filter?.initiativeId ? { initiativeId: filter.initiativeId } : {}) } }
  );
}

export async function getBackgroundJob(
  productId: string,
  jobId: string,
  initiativeId?: string
): Promise<BackgroundJobDetailResponseDto> {
  return apiClient<BackgroundJobDetailResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/jobs/${encodeURIComponent(jobId)}`,
    { scope: { productId, ...(initiativeId ? { initiativeId } : {}) } }
  );
}

export async function cancelBackgroundJob(
  productId: string,
  jobId: string,
  body: CancelBackgroundJobRequestDto = {},
  initiativeId?: string
): Promise<{ readonly job: BackgroundJobDto }> {
  return apiClient<{ readonly job: BackgroundJobDto }>(
    `/api/products/${encodeURIComponent(productId)}/jobs/${encodeURIComponent(jobId)}/cancel`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
    }
  );
}

export async function resumeBackgroundJob(
  productId: string,
  jobId: string,
  body: ResumeBackgroundJobRequestDto,
  initiativeId?: string
): Promise<{ readonly job: BackgroundJobDto }> {
  return apiClient<{ readonly job: BackgroundJobDto }>(
    `/api/products/${encodeURIComponent(productId)}/jobs/${encodeURIComponent(jobId)}/resume`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
    }
  );
}

export async function reverseFounderDecision(
  productId: string,
  sessionId: string,
  proposalId: string,
  body: ReverseFounderDecisionRequestDto,
  initiativeId?: string
): Promise<ReverseFounderDecisionResponseDto> {
  return apiClient<ReverseFounderDecisionResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/discovery-sessions/${encodeURIComponent(sessionId)}/proposals/${encodeURIComponent(proposalId)}/reverse`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
    }
  );
}

export async function reconcileDiscoverySession(
  productId: string,
  sessionId: string,
  body: ReconcileDiscoverySessionRequestDto = {},
  initiativeId?: string
): Promise<ReconcileDiscoverySessionResponseDto> {
  return apiClient<ReconcileDiscoverySessionResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/discovery-sessions/${encodeURIComponent(sessionId)}/reconcile`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
    }
  );
}

export async function getDiscoveryStaleness(
  productId: string,
  sessionId: string,
  initiativeId?: string
): Promise<DiscoveryStalenessReportDto> {
  return apiClient<DiscoveryStalenessReportDto>(
    `/api/products/${encodeURIComponent(productId)}/discovery-sessions/${encodeURIComponent(sessionId)}/staleness`,
    {
      scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
    }
  );
}

export async function freezeSuccessorBaseline(
  productId: string,
  sessionId: string,
  body: FreezeSuccessorBaselineRequestDto,
  initiativeId?: string
): Promise<FreezeSuccessorBaselineResponseDto> {
  return apiClient<FreezeSuccessorBaselineResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/discovery-sessions/${encodeURIComponent(sessionId)}/baselines/successor`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
    }
  );
}

export async function getDiscoveryReadiness(
  productId: string,
  sessionId: string,
  options?: { readonly initiativeId?: string; readonly requireDesignArtifacts?: boolean }
): Promise<DiscoveryReadinessReportDto> {
  const qs = options?.requireDesignArtifacts ? '?requireDesignArtifacts=true' : '';
  return apiClient<DiscoveryReadinessReportDto>(
    `/api/products/${encodeURIComponent(productId)}/discovery-sessions/${encodeURIComponent(sessionId)}/readiness${qs}`,
    {
      scope: { productId, ...(options?.initiativeId ? { initiativeId: options.initiativeId } : {}) }
    }
  );
}

export async function freezeDiscoveryBaseline(
  productId: string,
  sessionId: string,
  body: FreezeDiscoveryBaselineRequestDto,
  initiativeId?: string
): Promise<FreezeDiscoveryBaselineResponseDto> {
  return apiClient<FreezeDiscoveryBaselineResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/discovery-sessions/${encodeURIComponent(sessionId)}/baselines/freeze`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
    }
  );
}

export async function reopenDiscoveryScope(
  productId: string,
  sessionId: string,
  body: ReopenDiscoveryScopeRequestDto,
  initiativeId?: string
): Promise<ReopenDiscoveryScopeResponseDto> {
  return apiClient<ReopenDiscoveryScopeResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/discovery-sessions/${encodeURIComponent(sessionId)}/reopen`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
    }
  );
}
