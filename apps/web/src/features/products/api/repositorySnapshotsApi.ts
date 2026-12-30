import type {
  CheckRepositorySnapshotStalenessResponseDto,
  GetRepositorySnapshotResponseDto,
  ListRepositorySnapshotsResponseDto,
  RefreshRepositorySnapshotRequestDto,
  RefreshRepositorySnapshotResponseDto
} from '@solutions-studio/contracts';
import { apiClient } from '../../review/api/client';
import { runAsyncOperationRequest } from '../../shared/asyncOperations';

export interface AsyncRefreshOptions {
  readonly onTick?: (elapsedSeconds: number) => void;
  readonly signal?: AbortSignal;
}

export async function refreshRepositorySnapshot(
  productId: string,
  repositoryId: string,
  body: RefreshRepositorySnapshotRequestDto = {},
  baseUrl?: string,
  asyncOpts?: AsyncRefreshOptions
): Promise<RefreshRepositorySnapshotResponseDto> {
  return runAsyncOperationRequest<RefreshRepositorySnapshotResponseDto>({
    path: `/api/products/${encodeURIComponent(productId)}/repositories/${encodeURIComponent(repositoryId)}/snapshots`,
    body,
    productId,
    baseUrl,
    onTick: asyncOpts?.onTick,
    signal: asyncOpts?.signal
  });
}

export async function listRepositorySnapshots(
  productId: string,
  repositoryId: string,
  baseUrl?: string
): Promise<ListRepositorySnapshotsResponseDto> {
  return apiClient<ListRepositorySnapshotsResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/repositories/${encodeURIComponent(repositoryId)}/snapshots`,
    { baseUrl }
  );
}

export async function getRepositorySnapshot(
  productId: string,
  repositoryId: string,
  snapshotId: string,
  baseUrl?: string
): Promise<GetRepositorySnapshotResponseDto> {
  return apiClient<GetRepositorySnapshotResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/repositories/${encodeURIComponent(repositoryId)}/snapshots/${encodeURIComponent(snapshotId)}`,
    { baseUrl }
  );
}

export async function checkRepositorySnapshotStaleness(
  productId: string,
  repositoryId: string,
  snapshotId: string,
  baseUrl?: string
): Promise<CheckRepositorySnapshotStalenessResponseDto> {
  return apiClient<CheckRepositorySnapshotStalenessResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/repositories/${encodeURIComponent(repositoryId)}/snapshots/${encodeURIComponent(snapshotId)}/staleness`,
    {
      method: 'POST',
      body: JSON.stringify({}),
      baseUrl
    }
  );
}
