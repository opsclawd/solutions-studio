import type {
  AnalyzeDiscoverySessionRequestDto,
  AnalyzeDiscoverySessionResponseDto,
  BackgroundJobDetailResponseDto,
  BackgroundJobDto,
  CancelBackgroundJobRequestDto,
  ClarificationProposalDto,
  CompileDiscoverySessionRequestDto,
  CompileDiscoverySessionResponseDto,
  DiscoverySessionDetailResponseDto,
  DiscoverySessionStatusDto,
  GenerateClarificationProposalsResponseDto,
  JobKindDto,
  JobStatusDto,
  ListBackgroundJobsResponseDto,
  ListClarificationProposalsResponseDto,
  ListDiscoverySessionsResponseDto,
  ResumeBackgroundJobRequestDto,
  StartDiscoverySessionRequestDto,
  StartDiscoverySessionResponseDto
} from '@solutions-studio/contracts';
import { apiClient } from '../../review/api/client';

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
  return apiClient<GenerateClarificationProposalsResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/discovery-sessions/${encodeURIComponent(sessionId)}/proposals/generate`,
    {
      method: 'POST',
      body: JSON.stringify({}),
      scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
    }
  );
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

export type { ClarificationProposalDto };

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
