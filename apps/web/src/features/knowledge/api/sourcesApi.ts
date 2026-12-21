import type {
  AppendSourceRevisionRequestDto,
  AppendSourceRevisionResponseDto,
  CreateSourceRequestDto,
  CreateSourceResponseDto,
  ListSourcesResponseDto,
  SourceCategoryDto,
  SourceDetailResponseDto,
  SourceRevisionDetailDto,
  SourceSummaryDto,
  UpdateSourceMetadataRequestDto
} from '@solutions-studio/contracts';
import { apiClient } from '../../review/api/client';

export interface ListSourcesFilter {
  readonly scopeKind?: 'product' | 'initiative';
  readonly initiativeId?: string;
  readonly category?: SourceCategoryDto;
}

export async function listSources(
  productId: string,
  filter?: ListSourcesFilter
): Promise<ListSourcesResponseDto> {
  const params = new URLSearchParams();
  if (filter?.scopeKind) params.set('scopeKind', filter.scopeKind);
  if (filter?.initiativeId) params.set('initiativeId', filter.initiativeId);
  if (filter?.category) params.set('category', filter.category);
  const qs = params.toString();
  return apiClient<ListSourcesResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/sources${qs ? `?${qs}` : ''}`,
    { scope: { productId } }
  );
}

export async function getSource(
  productId: string,
  sourceId: string,
  revisionId?: string
): Promise<SourceDetailResponseDto> {
  const params = new URLSearchParams();
  if (revisionId) params.set('revisionId', revisionId);
  const qs = params.toString();
  return apiClient<SourceDetailResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/sources/${encodeURIComponent(sourceId)}${qs ? `?${qs}` : ''}`,
    { scope: { productId } }
  );
}

export async function getSourceRevision(
  productId: string,
  sourceId: string,
  revisionId: string
): Promise<SourceRevisionDetailDto> {
  return apiClient<SourceRevisionDetailDto>(
    `/api/products/${encodeURIComponent(productId)}/sources/${encodeURIComponent(sourceId)}/revisions/${encodeURIComponent(revisionId)}`,
    { scope: { productId } }
  );
}

export async function createSource(
  productId: string,
  body: CreateSourceRequestDto
): Promise<CreateSourceResponseDto> {
  return apiClient<CreateSourceResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/sources`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId }
    }
  );
}

export async function appendSourceRevision(
  productId: string,
  sourceId: string,
  body: AppendSourceRevisionRequestDto
): Promise<AppendSourceRevisionResponseDto> {
  return apiClient<AppendSourceRevisionResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/sources/${encodeURIComponent(sourceId)}/revisions`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId }
    }
  );
}

export async function updateSourceMetadata(
  productId: string,
  sourceId: string,
  body: UpdateSourceMetadataRequestDto
): Promise<{ readonly source: SourceSummaryDto }> {
  return apiClient<{ readonly source: SourceSummaryDto }>(
    `/api/products/${encodeURIComponent(productId)}/sources/${encodeURIComponent(sourceId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
      scope: { productId }
    }
  );
}
