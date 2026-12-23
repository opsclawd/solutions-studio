import type {
  ApproveEpicArchitectureFoundationRequestDto,
  ApproveEpicArchitectureFoundationResponseDto,
  ApproveEpicBehavioralSpecRequestDto,
  ApproveEpicBehavioralSpecResponseDto,
  ArchitectureFoundationExportBundleDto,
  CancelEpicCompilationRequestDto,
  CompileEpicArchitectureFoundationRequestDto,
  CompileEpicArchitectureFoundationResponseDto,
  CompileEpicBehavioralSpecRequestDto,
  CompileEpicBehavioralSpecResponseDto,
  EpicCompilationCandidateDetailResponseDto,
  GetEpicArchitectureFoundationResponseDto,
  GetEpicBehavioralSpecResponseDto,
  ListEpicCompilationCandidatesResponseDto,
  RecordGreenfieldSeedEvidenceRequestDto,
  RecordGreenfieldSeedEvidenceResponseDto,
  RefreshAndResumeEpicCompilationRequestDto,
  RetryEpicCompilationRequestDto,
  StartEpicCompilationRequestDto,
  StartEpicCompilationResponseDto
} from '@solutions-studio/contracts';
import { apiClient } from '../../review/api/client';

export async function startEpicCompilation(
  productId: string,
  initiativeId: string,
  input: StartEpicCompilationRequestDto
): Promise<StartEpicCompilationResponseDto> {
  return apiClient<StartEpicCompilationResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/start`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function listEpicCompilationCandidates(
  productId: string,
  initiativeId: string
): Promise<ListEpicCompilationCandidatesResponseDto> {
  return apiClient<ListEpicCompilationCandidatesResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function getEpicCompilationCandidateDetail(
  productId: string,
  initiativeId: string,
  candidateId: string
): Promise<EpicCompilationCandidateDetailResponseDto> {
  return apiClient<EpicCompilationCandidateDetailResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function refreshAndResumeEpicCompilation(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: RefreshAndResumeEpicCompilationRequestDto
): Promise<{ readonly candidate: EpicCompilationCandidateDetailResponseDto['candidate'] }> {
  return apiClient(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/refresh-resume`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function cancelEpicCompilation(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: CancelEpicCompilationRequestDto = {}
): Promise<{ readonly candidate: EpicCompilationCandidateDetailResponseDto['candidate'] }> {
  return apiClient(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/cancel`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function retryEpicCompilation(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: RetryEpicCompilationRequestDto
): Promise<{ readonly candidate: EpicCompilationCandidateDetailResponseDto['candidate'] }> {
  return apiClient(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/retry`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function getEpicBehavioralSpec(
  productId: string,
  initiativeId: string,
  candidateId: string
): Promise<GetEpicBehavioralSpecResponseDto> {
  return apiClient<GetEpicBehavioralSpecResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/behavioral-spec`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function compileEpicBehavioralSpec(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: CompileEpicBehavioralSpecRequestDto = {}
): Promise<CompileEpicBehavioralSpecResponseDto> {
  return apiClient<CompileEpicBehavioralSpecResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/behavioral-spec/compile`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function approveEpicBehavioralSpec(
  productId: string,
  initiativeId: string,
  candidateId: string,
  revisionId: string,
  input: ApproveEpicBehavioralSpecRequestDto
): Promise<ApproveEpicBehavioralSpecResponseDto> {
  return apiClient<ApproveEpicBehavioralSpecResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/behavioral-spec/revisions/${encodeURIComponent(revisionId)}/approve`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function getEpicArchitectureFoundation(
  productId: string,
  initiativeId: string,
  candidateId: string
): Promise<GetEpicArchitectureFoundationResponseDto> {
  return apiClient<GetEpicArchitectureFoundationResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/architecture-foundation`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function compileEpicArchitectureFoundation(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: CompileEpicArchitectureFoundationRequestDto = {}
): Promise<CompileEpicArchitectureFoundationResponseDto> {
  return apiClient<CompileEpicArchitectureFoundationResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/architecture-foundation/compile`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function exportEpicArchitectureFoundationMarkdown(
  productId: string,
  initiativeId: string,
  candidateId: string,
  revisionId: string
): Promise<ArchitectureFoundationExportBundleDto> {
  return apiClient<ArchitectureFoundationExportBundleDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/architecture-foundation/revisions/${encodeURIComponent(revisionId)}/export`,
    {
      method: 'GET',
      scope: { productId }
    }
  );
}

export async function approveEpicArchitectureFoundation(
  productId: string,
  initiativeId: string,
  candidateId: string,
  revisionId: string,
  input: ApproveEpicArchitectureFoundationRequestDto
): Promise<ApproveEpicArchitectureFoundationResponseDto> {
  return apiClient<ApproveEpicArchitectureFoundationResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/architecture-foundation/revisions/${encodeURIComponent(revisionId)}/approve`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}

export async function recordGreenfieldSeedEvidence(
  productId: string,
  initiativeId: string,
  candidateId: string,
  input: RecordGreenfieldSeedEvidenceRequestDto
): Promise<RecordGreenfieldSeedEvidenceResponseDto> {
  return apiClient<RecordGreenfieldSeedEvidenceResponseDto>(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/seed-evidence`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      scope: { productId }
    }
  );
}
