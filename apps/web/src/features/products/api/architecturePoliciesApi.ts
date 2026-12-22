import type {
  ApproveArchitecturePolicyExceptionRequestDto,
  ApproveArchitecturePolicyRevisionRequestDto,
  ArchiveArchitecturePolicyRequestDto,
  ArchitecturePolicyExceptionDto,
  ArchitecturePolicyRevisionDto,
  CreateArchitecturePolicyExceptionRequestDto,
  CreateArchitecturePolicyRequestDto,
  CreateArchitecturePolicyRevisionRequestDto,
  GetArchitecturePolicyDetailResponseDto,
  ListArchitecturePolicyProfilesResponseDto,
  ListProductArchitecturePoliciesResponseDto,
  ProductArchitecturePolicyDto,
  ProposePreserveExistingArchitecturePolicyRequestDto,
  ResolveEffectiveArchitecturePolicyRequestDto,
  ResolvedEffectiveArchitecturePolicyDto,
  RevokeArchitecturePolicyExceptionRequestDto
} from '@solutions-studio/contracts';
import { apiClient } from '../../review/api/client';

export async function listArchitecturePolicyProfiles(
  baseUrl?: string
): Promise<ListArchitecturePolicyProfilesResponseDto> {
  return apiClient<ListArchitecturePolicyProfilesResponseDto>('/api/architecture-policy-profiles', {
    baseUrl
  });
}

export async function listProductArchitecturePolicies(
  productId: string,
  options?: { readonly includeArchived?: boolean; readonly baseUrl?: string }
): Promise<ListProductArchitecturePoliciesResponseDto> {
  const params = new URLSearchParams();
  if (options?.includeArchived !== undefined) {
    params.set('includeArchived', String(options.includeArchived));
  }
  const qs = params.toString();
  return apiClient<ListProductArchitecturePoliciesResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/architecture-policies${qs ? `?${qs}` : ''}`,
    { baseUrl: options?.baseUrl }
  );
}

export async function getArchitecturePolicyDetail(
  productId: string,
  policyId: string,
  baseUrl?: string
): Promise<GetArchitecturePolicyDetailResponseDto> {
  return apiClient<GetArchitecturePolicyDetailResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/architecture-policies/${encodeURIComponent(policyId)}`,
    { baseUrl }
  );
}

export async function createArchitecturePolicy(
  productId: string,
  body: CreateArchitecturePolicyRequestDto,
  baseUrl?: string
): Promise<{
  readonly policy: ProductArchitecturePolicyDto;
  readonly revision: ArchitecturePolicyRevisionDto;
  readonly replayed: boolean;
}> {
  return apiClient(`/api/products/${encodeURIComponent(productId)}/architecture-policies`, {
    method: 'POST',
    body: JSON.stringify(body),
    baseUrl
  });
}

export async function proposePreserveExistingArchitecturePolicy(
  productId: string,
  body: ProposePreserveExistingArchitecturePolicyRequestDto,
  baseUrl?: string
): Promise<{
  readonly policy: ProductArchitecturePolicyDto;
  readonly revision: ArchitecturePolicyRevisionDto;
  readonly replayed: boolean;
}> {
  return apiClient(
    `/api/products/${encodeURIComponent(productId)}/architecture-policies/propose-preserve-existing`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      baseUrl
    }
  );
}

export async function createArchitecturePolicyRevision(
  productId: string,
  policyId: string,
  body: CreateArchitecturePolicyRevisionRequestDto,
  baseUrl?: string
): Promise<{
  readonly policy: ProductArchitecturePolicyDto;
  readonly revision: ArchitecturePolicyRevisionDto;
  readonly replayed: boolean;
}> {
  return apiClient(
    `/api/products/${encodeURIComponent(productId)}/architecture-policies/${encodeURIComponent(policyId)}/revisions`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      baseUrl
    }
  );
}

export async function approveArchitecturePolicyRevision(
  productId: string,
  policyId: string,
  revisionId: string,
  body: ApproveArchitecturePolicyRevisionRequestDto,
  baseUrl?: string
): Promise<{
  readonly policy: ProductArchitecturePolicyDto;
  readonly revision: ArchitecturePolicyRevisionDto;
  readonly replayed: boolean;
}> {
  return apiClient(
    `/api/products/${encodeURIComponent(productId)}/architecture-policies/${encodeURIComponent(policyId)}/revisions/${encodeURIComponent(revisionId)}/approve`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      baseUrl
    }
  );
}

export async function archiveArchitecturePolicy(
  productId: string,
  policyId: string,
  body: ArchiveArchitecturePolicyRequestDto,
  baseUrl?: string
): Promise<{
  readonly policy: ProductArchitecturePolicyDto;
  readonly replayed: boolean;
}> {
  return apiClient(
    `/api/products/${encodeURIComponent(productId)}/architecture-policies/${encodeURIComponent(policyId)}/archive`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      baseUrl
    }
  );
}

export async function createArchitecturePolicyException(
  productId: string,
  policyId: string,
  body: CreateArchitecturePolicyExceptionRequestDto,
  baseUrl?: string
): Promise<{
  readonly exception: ArchitecturePolicyExceptionDto;
  readonly replayed: boolean;
}> {
  return apiClient(
    `/api/products/${encodeURIComponent(productId)}/architecture-policies/${encodeURIComponent(policyId)}/exceptions`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      baseUrl
    }
  );
}

export async function approveArchitecturePolicyException(
  productId: string,
  policyId: string,
  exceptionId: string,
  body: ApproveArchitecturePolicyExceptionRequestDto,
  baseUrl?: string
): Promise<{
  readonly exception: ArchitecturePolicyExceptionDto;
  readonly replayed: boolean;
}> {
  return apiClient(
    `/api/products/${encodeURIComponent(productId)}/architecture-policies/${encodeURIComponent(policyId)}/exceptions/${encodeURIComponent(exceptionId)}/approve`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      baseUrl
    }
  );
}

export async function revokeArchitecturePolicyException(
  productId: string,
  policyId: string,
  exceptionId: string,
  body: RevokeArchitecturePolicyExceptionRequestDto,
  baseUrl?: string
): Promise<{
  readonly exception: ArchitecturePolicyExceptionDto;
  readonly replayed: boolean;
}> {
  return apiClient(
    `/api/products/${encodeURIComponent(productId)}/architecture-policies/${encodeURIComponent(policyId)}/exceptions/${encodeURIComponent(exceptionId)}/revoke`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      baseUrl
    }
  );
}

export async function resolveEffectiveArchitecturePolicy(
  productId: string,
  body: ResolveEffectiveArchitecturePolicyRequestDto,
  baseUrl?: string
): Promise<ResolvedEffectiveArchitecturePolicyDto> {
  return apiClient<ResolvedEffectiveArchitecturePolicyDto>(
    `/api/products/${encodeURIComponent(productId)}/architecture-policies/resolve-effective`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      baseUrl
    }
  );
}
