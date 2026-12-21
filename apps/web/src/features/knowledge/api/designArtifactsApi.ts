import type {
  AppendDesignArtifactRevisionJsonRequestDto,
  ApproveDesignVisualIntentRequestDto,
  ArchiveDesignArtifactRequestDto,
  DesignArtifactSummaryDto,
  DesignContextBundleDto,
  GetDesignArtifactResponseDto,
  ImportDesignArtifactJsonRequestDto,
  ImportDesignArtifactResponseDto,
  ListDesignArtifactsResponseDto,
  SelectActiveDesignRevisionRequestDto
} from '@solutions-studio/contracts';
import { apiClient, apiFetchBlob, apiFetchText } from '../../review/api/client';

export interface ListDesignArtifactsFilter {
  readonly initiativeId?: string;
  readonly artifactKind?: 'product-design-system' | 'initiative-design-package';
  readonly includeArchived?: boolean;
}

export async function listDesignArtifacts(
  productId: string,
  filter?: ListDesignArtifactsFilter
): Promise<ListDesignArtifactsResponseDto> {
  const params = new URLSearchParams();
  if (filter?.initiativeId) params.set('initiativeId', filter.initiativeId);
  if (filter?.artifactKind) params.set('artifactKind', filter.artifactKind);
  if (filter?.includeArchived) params.set('includeArchived', 'true');
  const qs = params.toString();
  return apiClient<ListDesignArtifactsResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/design-artifacts${qs ? `?${qs}` : ''}`,
    { scope: { productId, ...(filter?.initiativeId ? { initiativeId: filter.initiativeId } : {}) } }
  );
}

export async function getDesignArtifact(
  productId: string,
  artifactId: string,
  initiativeId?: string
): Promise<GetDesignArtifactResponseDto> {
  return apiClient<GetDesignArtifactResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/design-artifacts/${encodeURIComponent(artifactId)}`,
    { scope: { productId, ...(initiativeId ? { initiativeId } : {}) } }
  );
}

export async function importDesignArtifactJson(
  productId: string,
  body: ImportDesignArtifactJsonRequestDto
): Promise<ImportDesignArtifactResponseDto> {
  return apiClient<ImportDesignArtifactResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/design-artifacts`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId, ...(body.initiativeId ? { initiativeId: body.initiativeId } : {}) }
    }
  );
}

export async function importDesignArtifactMultipart(
  productId: string,
  formData: FormData,
  initiativeId?: string
): Promise<ImportDesignArtifactResponseDto> {
  return apiClient<ImportDesignArtifactResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/design-artifacts`,
    {
      method: 'POST',
      body: formData,
      scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
    }
  );
}

export async function appendDesignArtifactRevisionJson(
  productId: string,
  artifactId: string,
  body: AppendDesignArtifactRevisionJsonRequestDto,
  initiativeId?: string
): Promise<ImportDesignArtifactResponseDto> {
  return apiClient<ImportDesignArtifactResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/design-artifacts/${encodeURIComponent(artifactId)}/revisions`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
    }
  );
}

export async function appendDesignArtifactRevisionMultipart(
  productId: string,
  artifactId: string,
  formData: FormData,
  initiativeId?: string
): Promise<ImportDesignArtifactResponseDto> {
  return apiClient<ImportDesignArtifactResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/design-artifacts/${encodeURIComponent(artifactId)}/revisions`,
    {
      method: 'POST',
      body: formData,
      scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
    }
  );
}

export async function selectActiveDesignRevision(
  productId: string,
  artifactId: string,
  body: SelectActiveDesignRevisionRequestDto,
  initiativeId?: string
): Promise<{ artifact: DesignArtifactSummaryDto }> {
  return apiClient<{ artifact: DesignArtifactSummaryDto }>(
    `/api/products/${encodeURIComponent(productId)}/design-artifacts/${encodeURIComponent(artifactId)}/active-revision`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
    }
  );
}

export async function approveDesignVisualIntent(
  productId: string,
  artifactId: string,
  revisionId: string,
  body: ApproveDesignVisualIntentRequestDto,
  initiativeId?: string
): Promise<{ artifact: DesignArtifactSummaryDto }> {
  return apiClient<{ artifact: DesignArtifactSummaryDto }>(
    `/api/products/${encodeURIComponent(productId)}/design-artifacts/${encodeURIComponent(artifactId)}/revisions/${encodeURIComponent(revisionId)}/approve-visual-intent`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
    }
  );
}

export async function archiveDesignArtifact(
  productId: string,
  artifactId: string,
  body: ArchiveDesignArtifactRequestDto,
  initiativeId?: string
): Promise<{ artifact: DesignArtifactSummaryDto }> {
  return apiClient<{ artifact: DesignArtifactSummaryDto }>(
    `/api/products/${encodeURIComponent(productId)}/design-artifacts/${encodeURIComponent(artifactId)}/archive`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
    }
  );
}

export async function getDesignContext(
  productId: string,
  params?: {
    readonly initiativeId?: string;
    readonly productDesignSystemRevisionId?: string;
    readonly initiativeDesignPackageRevisionId?: string;
  }
): Promise<DesignContextBundleDto> {
  const qsParams = new URLSearchParams();
  if (params?.initiativeId) qsParams.set('initiativeId', params.initiativeId);
  if (params?.productDesignSystemRevisionId) {
    qsParams.set('productDesignSystemRevisionId', params.productDesignSystemRevisionId);
  }
  if (params?.initiativeDesignPackageRevisionId) {
    qsParams.set('initiativeDesignPackageRevisionId', params.initiativeDesignPackageRevisionId);
  }
  const qs = qsParams.toString();
  return apiClient<DesignContextBundleDto>(
    `/api/products/${encodeURIComponent(productId)}/design-context${qs ? `?${qs}` : ''}`,
    { scope: { productId, ...(params?.initiativeId ? { initiativeId: params.initiativeId } : {}) } }
  );
}

export async function fetchDesignAssetPreviewBlob(
  productId: string,
  artifactId: string,
  revisionId: string,
  assetId: string,
  disposition: 'inline' | 'attachment' = 'inline',
  initiativeId?: string
): Promise<Blob> {
  return apiFetchBlob(
    `/api/products/${encodeURIComponent(productId)}/design-artifacts/${encodeURIComponent(artifactId)}/revisions/${encodeURIComponent(revisionId)}/assets/${encodeURIComponent(assetId)}/content?disposition=${disposition}`,
    { scope: { productId, ...(initiativeId ? { initiativeId } : {}) } }
  );
}

export async function fetchDesignAssetPreviewText(
  productId: string,
  artifactId: string,
  revisionId: string,
  assetId: string,
  initiativeId?: string
): Promise<string> {
  return apiFetchText(
    `/api/products/${encodeURIComponent(productId)}/design-artifacts/${encodeURIComponent(artifactId)}/revisions/${encodeURIComponent(revisionId)}/assets/${encodeURIComponent(assetId)}/content?disposition=inline`,
    { scope: { productId, ...(initiativeId ? { initiativeId } : {}) } }
  );
}
