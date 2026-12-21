import type {
  AppendSourceRevisionRequestDto,
  AppendSourceRevisionResponseDto,
  ArchiveSourceRequestDto,
  ArchiveSourceResponseDto,
  CreateSourceRequestDto,
  CreateSourceResponseDto,
  ListSourcesResponseDto,
  ResolveSourceLocatorResponseDto,
  ResolveSourceSelectionRequestDto,
  ResolveSourceSelectionResponseDto,
  SetActiveSourceRevisionRequestDto,
  SetActiveSourceRevisionResponseDto,
  SourceCategoryDto,
  SourceDetailResponseDto,
  SourceImpactResponseDto,
  SourceRevisionDetailDto,
  SourceRevisionDiffResponseDto,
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

export async function setActiveSourceRevision(
  productId: string,
  sourceId: string,
  body: SetActiveSourceRevisionRequestDto
): Promise<SetActiveSourceRevisionResponseDto> {
  return apiClient<SetActiveSourceRevisionResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/sources/${encodeURIComponent(sourceId)}/active-revision`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId }
    }
  );
}

export async function archiveSource(
  productId: string,
  sourceId: string,
  body: ArchiveSourceRequestDto
): Promise<ArchiveSourceResponseDto> {
  return apiClient<ArchiveSourceResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/sources/${encodeURIComponent(sourceId)}/archive`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId }
    }
  );
}

export async function diffSourceRevisions(
  productId: string,
  sourceId: string,
  fromRevisionId: string,
  toRevisionId: string
): Promise<SourceRevisionDiffResponseDto> {
  const params = new URLSearchParams({
    fromRevisionId,
    toRevisionId
  });
  return apiClient<SourceRevisionDiffResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/sources/${encodeURIComponent(sourceId)}/diff?${params.toString()}`,
    { scope: { productId } }
  );
}

export async function getSourceImpact(
  productId: string,
  sourceId: string
): Promise<SourceImpactResponseDto> {
  return apiClient<SourceImpactResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/sources/${encodeURIComponent(sourceId)}/impact`,
    { scope: { productId } }
  );
}

export async function resolveSourceLocator(
  productId: string,
  sourceId: string,
  revisionId: string,
  locator: string
): Promise<ResolveSourceLocatorResponseDto> {
  const params = new URLSearchParams({ locator });
  return apiClient<ResolveSourceLocatorResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/sources/${encodeURIComponent(sourceId)}/revisions/${encodeURIComponent(revisionId)}/locators/resolve?${params.toString()}`,
    { scope: { productId } }
  );
}

export async function resolveSourceSelection(
  productId: string,
  body: ResolveSourceSelectionRequestDto
): Promise<ResolveSourceSelectionResponseDto> {
  return apiClient<ResolveSourceSelectionResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/sources/resolve-selection`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId }
    }
  );
}
