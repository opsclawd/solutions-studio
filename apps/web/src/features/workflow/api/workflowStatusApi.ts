import type { FounderWorkflowStatusResponseDto } from '@solutions-studio/contracts';
import { apiClient } from '../../review/api/client';

export interface GetFounderWorkflowStatusParams {
  readonly productId: string;
  readonly initiativeId?: string;
  readonly candidateId?: string;
  readonly sessionId?: string;
  readonly baseUrl?: string;
}

export async function getFounderWorkflowStatus(
  params: GetFounderWorkflowStatusParams
): Promise<FounderWorkflowStatusResponseDto> {
  const qs = new URLSearchParams();
  if (params.initiativeId) qs.set('initiativeId', params.initiativeId);
  if (params.candidateId) qs.set('candidateId', params.candidateId);
  if (params.sessionId) qs.set('sessionId', params.sessionId);
  const queryStr = qs.toString();

  return apiClient<FounderWorkflowStatusResponseDto>(
    `/api/products/${encodeURIComponent(params.productId)}/workflow-status${queryStr ? `?${queryStr}` : ''}`,
    {
      baseUrl: params.baseUrl,
      scope: {
        productId: params.productId,
        ...(params.initiativeId ? { initiativeId: params.initiativeId } : {})
      }
    }
  );
}
