import type {
  ArchiveInitiativeRequestDto,
  ArchiveProductRequestDto,
  CreateProductRequestDto,
  InitiativeDto,
  ListInitiativesResponseDto,
  ListProductsResponseDto,
  ProductDetailDto,
  ProductDto,
  RenameProductRequestDto
} from '@solutions-studio/contracts';
import { apiClient } from '../../review/api/client';

export interface CreateInitiativeBody {
  readonly id?: string;
  readonly name: string;
  readonly slug: string;
  readonly description?: string;
  readonly selectedRepositoryId?: string;
}

export interface UpdateInitiativeBody {
  readonly name?: string;
  readonly description?: string;
  readonly toState?: 'DRAFT' | 'ACTIVE' | 'COMPLETED' | 'ARCHIVED';
  readonly rationale?: string;
}

export async function listProducts(options?: {
  readonly includeArchived?: boolean;
  readonly includeLegacy?: boolean;
  readonly baseUrl?: string;
}): Promise<ListProductsResponseDto> {
  const params = new URLSearchParams();
  if (options?.includeArchived !== undefined) {
    params.set('includeArchived', String(options.includeArchived));
  }
  if (options?.includeLegacy !== undefined) {
    params.set('includeLegacy', String(options.includeLegacy));
  }
  const qs = params.toString();
  return apiClient<ListProductsResponseDto>(`/api/products${qs ? `?${qs}` : ''}`, {
    baseUrl: options?.baseUrl
  });
}

export async function getProductDetail(
  productId: string,
  baseUrl?: string
): Promise<ProductDetailDto> {
  return apiClient<ProductDetailDto>(`/api/products/${encodeURIComponent(productId)}`, {
    baseUrl
  });
}

export async function createProduct(
  body: CreateProductRequestDto,
  baseUrl?: string
): Promise<ProductDto> {
  return apiClient<ProductDto>('/api/products', {
    method: 'POST',
    body: JSON.stringify(body),
    baseUrl
  });
}

export async function renameProduct(
  productId: string,
  body: RenameProductRequestDto,
  baseUrl?: string
): Promise<ProductDto> {
  return apiClient<ProductDto>(`/api/products/${encodeURIComponent(productId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
    baseUrl
  });
}

export async function archiveProduct(
  productId: string,
  body: ArchiveProductRequestDto = {},
  baseUrl?: string
): Promise<ProductDto> {
  return apiClient<ProductDto>(`/api/products/${encodeURIComponent(productId)}/archive`, {
    method: 'POST',
    body: JSON.stringify(body),
    baseUrl
  });
}

export async function listInitiatives(
  productId: string,
  options?: { readonly includeArchived?: boolean; readonly baseUrl?: string }
): Promise<ListInitiativesResponseDto> {
  const params = new URLSearchParams();
  if (options?.includeArchived !== undefined) {
    params.set('includeArchived', String(options.includeArchived));
  }
  const qs = params.toString();
  return apiClient<ListInitiativesResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives${qs ? `?${qs}` : ''}`,
    { baseUrl: options?.baseUrl }
  );
}

export async function createInitiative(
  productId: string,
  body: CreateInitiativeBody,
  baseUrl?: string
): Promise<InitiativeDto> {
  return apiClient<InitiativeDto>(`/api/products/${encodeURIComponent(productId)}/initiatives`, {
    method: 'POST',
    body: JSON.stringify(body),
    baseUrl
  });
}

export async function updateInitiative(
  productId: string,
  initiativeId: string,
  body: UpdateInitiativeBody,
  baseUrl?: string
): Promise<InitiativeDto> {
  return apiClient<InitiativeDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
      baseUrl
    }
  );
}

export async function archiveInitiative(
  productId: string,
  initiativeId: string,
  body: ArchiveInitiativeRequestDto = {},
  baseUrl?: string
): Promise<InitiativeDto> {
  return apiClient<InitiativeDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/archive`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      baseUrl
    }
  );
}
