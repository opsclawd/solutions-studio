import type {
  ApproveRoadmapRevisionRequest,
  ApproveRoadmapRevisionResponse,
  BackgroundJobDto,
  CreateBusinessGoalRequest,
  CreateDirectEpicInitiativeRequest,
  CreateDirectEpicInitiativeResponse,
  DeferFeaturePriorityRequest,
  EditRoadmapRevisionRequest,
  EditRoadmapRevisionResponse,
  FeatureDependencyEdgeDto,
  FeatureInventoryWithRevisionsDto,
  FeatureOverlapCandidateDto,
  FeaturePriorityWithRevisionsDto,
  GetInitiativeSelectionResponse,
  GetProductRoadmapResponse,
  GetRoadmapStalenessResponse,
  ListInitiativeSelectionsResponse,
  ListRoadmapApprovalAuditsResponse,
  ListRoadmapRevisionsResponse,
  OverrideFeaturePriorityOrderRequest,
  ProductBusinessGoalDto,
  SelectRoadmapEpicInitiativeRequest,
  SelectRoadmapEpicInitiativeResponse,
  StartFeatureExtractionRequestDto,
  StartFeaturePrioritizationRequest,
  StartFeaturePrioritizationResponse,
  StartRoadmapGenerationRequest,
  StartRoadmapGenerationResponse,
  TransitionFeatureLifecycleRequestDto
} from '@solutions-studio/contracts';
import { apiClient } from '../../review/api/client';

export interface CreateWishListSourceInput {
  readonly title: string;
  readonly content: string;
  readonly description?: string;
  readonly intakeMethod?: 'paste' | 'upload';
  readonly originalFilename?: string;
}

export async function createWishListSource(
  productId: string,
  input: CreateWishListSourceInput
): Promise<{ readonly source: { readonly id: string; readonly title: string } }> {
  return apiClient(`/api/products/${encodeURIComponent(productId)}/sources`, {
    method: 'POST',
    scope: { productId },
    body: JSON.stringify({
      title: input.title,
      category: 'feature-intent',
      description: input.description ?? 'Product wish list intake',
      intakeMethod: input.intakeMethod ?? 'paste',
      ...(input.originalFilename ? { originalFilename: input.originalFilename } : {}),
      content: input.content
    })
  });
}

export async function startFeatureExtraction(
  productId: string,
  body: StartFeatureExtractionRequestDto = {}
): Promise<{ readonly jobId: string; readonly status: string }> {
  const res = await apiClient<{
    readonly job?: BackgroundJobDto;
    readonly jobId?: string;
    readonly status?: string;
  }>(`/api/products/${encodeURIComponent(productId)}/feature-inventory/extract`, {
    method: 'POST',
    scope: { productId },
    body: JSON.stringify(body)
  });
  return {
    jobId: res.jobId ?? res.job?.id ?? '',
    status: res.status ?? res.job?.status ?? 'queued'
  };
}

export async function listFeatures(
  productId: string
): Promise<{ readonly features: readonly FeatureInventoryWithRevisionsDto[] }> {
  return apiClient(`/api/products/${encodeURIComponent(productId)}/feature-inventory`, {
    scope: { productId }
  });
}

export async function listFeatureOverlaps(
  productId: string
): Promise<{ readonly overlaps: readonly FeatureOverlapCandidateDto[] }> {
  return apiClient(`/api/products/${encodeURIComponent(productId)}/feature-inventory/overlaps`, {
    scope: { productId }
  });
}

export async function transitionFeatureLifecycle(
  productId: string,
  featureId: string,
  body: TransitionFeatureLifecycleRequestDto
): Promise<{ readonly feature: FeatureInventoryWithRevisionsDto }> {
  return apiClient(
    `/api/products/${encodeURIComponent(productId)}/feature-inventory/${encodeURIComponent(featureId)}/lifecycle`,
    {
      method: 'POST',
      scope: { productId },
      body: JSON.stringify(body)
    }
  );
}

export async function listBusinessGoals(
  productId: string
): Promise<{ readonly goals: readonly ProductBusinessGoalDto[] }> {
  return apiClient(`/api/products/${encodeURIComponent(productId)}/business-goals`, {
    scope: { productId }
  });
}

export async function createBusinessGoal(
  productId: string,
  body: CreateBusinessGoalRequest
): Promise<{ readonly goal: ProductBusinessGoalDto }> {
  return apiClient(`/api/products/${encodeURIComponent(productId)}/business-goals`, {
    method: 'POST',
    scope: { productId },
    body: JSON.stringify(body)
  });
}

export async function startPrioritization(
  productId: string,
  body: StartFeaturePrioritizationRequest = {}
): Promise<StartFeaturePrioritizationResponse> {
  return apiClient(`/api/products/${encodeURIComponent(productId)}/prioritization/run`, {
    method: 'POST',
    scope: { productId },
    body: JSON.stringify(body)
  });
}

export async function listFeaturePriorities(
  productId: string
): Promise<{ readonly priorities: readonly FeaturePriorityWithRevisionsDto[] }> {
  return apiClient(`/api/products/${encodeURIComponent(productId)}/prioritization/features`, {
    scope: { productId }
  });
}

export async function listDependencyEdges(
  productId: string
): Promise<{ readonly edges: readonly FeatureDependencyEdgeDto[] }> {
  const res = await apiClient<{ readonly edges?: readonly FeatureDependencyEdgeDto[] }>(
    `/api/products/${encodeURIComponent(productId)}/prioritization/dependency-graph`,
    {
      scope: { productId }
    }
  );
  return { edges: res.edges ?? [] };
}

export async function overridePriorityOrder(
  productId: string,
  body: OverrideFeaturePriorityOrderRequest
): Promise<{ readonly priorities: readonly FeaturePriorityWithRevisionsDto[] }> {
  return apiClient(`/api/products/${encodeURIComponent(productId)}/prioritization/override-order`, {
    method: 'POST',
    scope: { productId },
    body: JSON.stringify(body)
  });
}

export async function deferFeaturePriority(
  productId: string,
  featureId: string,
  body: DeferFeaturePriorityRequest
): Promise<{ readonly priority: FeaturePriorityWithRevisionsDto }> {
  return apiClient(
    `/api/products/${encodeURIComponent(productId)}/prioritization/features/${encodeURIComponent(featureId)}/defer`,
    {
      method: 'POST',
      scope: { productId },
      body: JSON.stringify(body)
    }
  );
}

export async function startRoadmapGeneration(
  productId: string,
  body: StartRoadmapGenerationRequest = {}
): Promise<StartRoadmapGenerationResponse> {
  return apiClient(`/api/products/${encodeURIComponent(productId)}/roadmap/generate`, {
    method: 'POST',
    scope: { productId },
    body: JSON.stringify(body)
  });
}

export async function getProductRoadmap(productId: string): Promise<GetProductRoadmapResponse> {
  return apiClient(`/api/products/${encodeURIComponent(productId)}/roadmap`, {
    scope: { productId }
  });
}

export async function listRoadmapRevisions(
  productId: string
): Promise<ListRoadmapRevisionsResponse> {
  return apiClient(`/api/products/${encodeURIComponent(productId)}/roadmap/revisions`, {
    scope: { productId }
  });
}

export async function getRoadmapStaleness(
  productId: string,
  revisionId: string
): Promise<GetRoadmapStalenessResponse> {
  return apiClient(
    `/api/products/${encodeURIComponent(productId)}/roadmap/revisions/${encodeURIComponent(revisionId)}/staleness`,
    {
      scope: { productId }
    }
  );
}

export async function editRoadmapRevision(
  productId: string,
  revisionId: string,
  body: EditRoadmapRevisionRequest
): Promise<EditRoadmapRevisionResponse> {
  return apiClient(
    `/api/products/${encodeURIComponent(productId)}/roadmap/revisions/${encodeURIComponent(revisionId)}/edit`,
    {
      method: 'POST',
      scope: { productId },
      body: JSON.stringify(body)
    }
  );
}

export async function approveRoadmapRevision(
  productId: string,
  revisionId: string,
  body: ApproveRoadmapRevisionRequest
): Promise<ApproveRoadmapRevisionResponse> {
  return apiClient(
    `/api/products/${encodeURIComponent(productId)}/roadmap/revisions/${encodeURIComponent(revisionId)}/approve`,
    {
      method: 'POST',
      scope: { productId },
      body: JSON.stringify(body)
    }
  );
}

export async function listRoadmapApprovalAudits(
  productId: string
): Promise<ListRoadmapApprovalAuditsResponse> {
  return apiClient(`/api/products/${encodeURIComponent(productId)}/roadmap/approvals`, {
    scope: { productId }
  });
}

export async function selectRoadmapEpicInitiative(
  productId: string,
  revisionId: string,
  epicId: string,
  body: SelectRoadmapEpicInitiativeRequest
): Promise<SelectRoadmapEpicInitiativeResponse> {
  return apiClient(
    `/api/products/${encodeURIComponent(productId)}/roadmap/revisions/${encodeURIComponent(revisionId)}/epics/${encodeURIComponent(epicId)}/select-initiative`,
    {
      method: 'POST',
      scope: { productId },
      body: JSON.stringify(body)
    }
  );
}

export async function listRoadmapSelections(
  productId: string
): Promise<ListInitiativeSelectionsResponse> {
  return apiClient(`/api/products/${encodeURIComponent(productId)}/roadmap/selections`, {
    scope: { productId }
  });
}

export async function getInitiativeSelection(
  productId: string,
  initiativeId: string
): Promise<GetInitiativeSelectionResponse> {
  return apiClient(
    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/selection`,
    {
      scope: { productId, initiativeId }
    }
  );
}

export async function createDirectEpicInitiative(
  productId: string,
  body: CreateDirectEpicInitiativeRequest
): Promise<CreateDirectEpicInitiativeResponse> {
  return apiClient(`/api/products/${encodeURIComponent(productId)}/initiatives/direct-epic`, {
    method: 'POST',
    scope: { productId },
    body: JSON.stringify(body)
  });
}

export async function getProductBackgroundJob(
  productId: string,
  jobId: string
): Promise<{ readonly job: BackgroundJobDto }> {
  return apiClient(
    `/api/products/${encodeURIComponent(productId)}/jobs/${encodeURIComponent(jobId)}`,
    {
      scope: { productId }
    }
  );
}
