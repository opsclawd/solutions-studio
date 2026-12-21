import type {
  ArchiveRepositoryRequestDto,
  InitiativeDto,
  ListRepositoriesResponseDto,
  RegisterRepositoryResponseDto,
  RegisteredRepositoryDto,
  RepositoryProviderDto,
  VerifyRepositoryResponseDto
} from '@solutions-studio/contracts';
import { apiClient } from '../../review/api/client';

export interface RegisterRepositoryBody {
  readonly id?: string;
  readonly provider: RepositoryProviderDto;
  readonly repositorySlug: string;
  readonly defaultBranch?: string;
}

export async function listRepositories(
  productId: string,
  options?: { readonly includeArchived?: boolean; readonly baseUrl?: string }
): Promise<ListRepositoriesResponseDto> {
  const params = new URLSearchParams();
  if (options?.includeArchived !== undefined) {
    params.set('includeArchived', String(options.includeArchived));
  }
  const qs = params.toString();
  return apiClient<ListRepositoriesResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/repositories${qs ? `?${qs}` : ''}`,
    { baseUrl: options?.baseUrl }
  );
}

export async function registerRepository(
  productId: string,
  body: RegisterRepositoryBody,
  baseUrl?: string
): Promise<RegisterRepositoryResponseDto> {
  return apiClient<RegisterRepositoryResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/repositories`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      baseUrl
    }
  );
}

export async function verifyRepository(
  productId: string,
  repositoryId: string,
  baseUrl?: string
): Promise<VerifyRepositoryResponseDto> {
  return apiClient<VerifyRepositoryResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/repositories/${encodeURIComponent(repositoryId)}/verify`,
    {
      method: 'POST',
      body: JSON.stringify({}),
      baseUrl
    }
  );
}

export async function removeRepository(
  productId: string,
  repositoryId: string,
  body: ArchiveRepositoryRequestDto = {},
  baseUrl?: string
): Promise<RegisteredRepositoryDto> {
  return apiClient<RegisteredRepositoryDto>(
    `/api/products/${encodeURIComponent(productId)}/repositories/${encodeURIComponent(repositoryId)}`,
    {
      method: 'DELETE',
      body: JSON.stringify(body),
      baseUrl
    }
  );
}

export async function selectInitiativeRepository(
  productId: string,
  initiativeId: string,
  repositoryId: string | null,
  baseUrl?: string
): Promise<InitiativeDto> {
  return apiClient<InitiativeDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/repository`,
    {
      method: 'PUT',
      body: JSON.stringify({ repositoryId }),
      baseUrl
    }
  );
}
