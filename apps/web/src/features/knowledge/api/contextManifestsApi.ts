import type {
  AssembleContextRequestDto,
  AssembleContextResponseDto,
  ContextOperationTypeDto,
  GetContextManifestResponseDto,
  ListContextManifestsResponseDto
} from '@solutions-studio/contracts';
import { apiClient } from '../../review/api/client';

export interface ListContextManifestsFilter {
  readonly initiativeId?: string;
  readonly operationType?: ContextOperationTypeDto;
  readonly limit?: number;
}

export async function previewContext(
  productId: string,
  body: AssembleContextRequestDto
): Promise<AssembleContextResponseDto> {
  return apiClient<AssembleContextResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/context/preview`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId, ...(body.initiativeId ? { initiativeId: body.initiativeId } : {}) }
    }
  );
}

export async function createContextManifest(
  productId: string,
  body: AssembleContextRequestDto
): Promise<AssembleContextResponseDto> {
  return apiClient<AssembleContextResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/context-manifests`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId, ...(body.initiativeId ? { initiativeId: body.initiativeId } : {}) }
    }
  );
}

export async function listContextManifests(
  productId: string,
  filter?: ListContextManifestsFilter
): Promise<ListContextManifestsResponseDto> {
  const params = new URLSearchParams();
  if (filter?.initiativeId) params.set('initiativeId', filter.initiativeId);
  if (filter?.operationType) params.set('operationType', filter.operationType);
  if (filter?.limit !== undefined) params.set('limit', String(filter.limit));
  const qs = params.toString();
  return apiClient<ListContextManifestsResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/context-manifests${qs ? `?${qs}` : ''}`,
    { scope: { productId, ...(filter?.initiativeId ? { initiativeId: filter.initiativeId } : {}) } }
  );
}

export async function getContextManifest(
  productId: string,
  manifestId: string,
  initiativeId?: string
): Promise<GetContextManifestResponseDto> {
  return apiClient<GetContextManifestResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/context-manifests/${encodeURIComponent(manifestId)}`,
    { scope: { productId, ...(initiativeId ? { initiativeId } : {}) } }
  );
}
