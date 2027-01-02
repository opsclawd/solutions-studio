import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { InvalidScopeError } from '@solutions-studio/domain';
import type {
  AcceptSharedSolutionDesignDecisionUseCase,
  ResolveSharedSolutionDesignBlockerUseCase,
  ApplyArtifactApplicabilityOverrideUseCase,
  ApproveEpicArchitectureFoundationUseCase,
  ApproveEpicBehavioralSpecUseCase,
  ApproveEpicConditionalArtifactPlanUseCase,
  ApproveEpicStorySetUseCase,
  RunIndependentEpicReviewUseCase,
  GetIndependentEpicReviewUseCase,
  ResolveIndependentReviewEscalationUseCase,
  CompileEpicAcceptanceContractUseCase,
  GetEpicAcceptanceContractUseCase,
  ExportPlanningOnlyEpicSpecUseCase,
  ApproveEpicCompilationCandidateUseCase,
  ApproveSourceDisclosureExcerptUseCase,
  ExportPlanningOnlyPackageUseCase,
  GetEpicHandoffPackageUseCase,
  PinExternalDesignAssetLocatorsUseCase,
  PreviewEpicHandoffPackageUseCase,
  PreviewSdlcGitHubIssuesUseCase,
  PreviewSdlcBatchManifestUseCase,
  GenerateSdlcBatchManifestUseCase,
  GetSdlcBatchManifestUseCase,
  RenderEpicHandoffPackageUseCase,
  RevokeEpicCandidateApprovalUseCase,
  ApproveEpicSharedSolutionDesignUseCase,
  ApproveEpicVisualIntentContractUseCase,
  CancelEpicCompilationUseCase,
  CompileEpicArchitectureFoundationUseCase,
  CompileEpicBehavioralSpecUseCase,
  CompileEpicConditionalArtifactsUseCase,
  CompileEpicStorySetUseCase,
  CompileEpicSharedSolutionDesignUseCase,
  ExportEpicArchitectureFoundationMarkdownUseCase,
  ExportEpicDesignBriefMarkdownUseCase,
  GenerateEpicDesignBriefUseCase,
  GetEpicArchitectureFoundationUseCase,
  GetEpicBehavioralSpecUseCase,
  GetEpicCompilationCandidateUseCase,
  GetEpicConditionalArtifactPlanUseCase,
  GetEpicStorySetUseCase,
  GetEpicDesignBriefUseCase,
  GetEpicSharedSolutionDesignUseCase,
  GetEpicVisualIntentContractUseCase,
  ReconcileEpicDesignUseCase,
  RecordGreenfieldSeedEvidenceUseCase,
  RefreshAndResumeEpicCompilationUseCase,
  RetryEpicCompilationUseCase,
  StartEpicCompilationUseCase,
  UpsertCandidateDesignObservationsUseCase
} from '../../../application/use-cases/epic-compilation/index.js';
import type { ExportBacklogUseCase } from '../../../application/use-cases/ExportBacklogUseCase.js';
import type { EvaluateExportStalenessUseCase } from '../../../application/use-cases/EvaluateExportStalenessUseCase.js';
import type { IEpicCompilationRepository } from '../../../application/ports/persistence/IEpicCompilationRepository.js';
import {
  AuthenticationError,
  type IAuthorizationPolicy
} from '../../../application/ports/identity/index.js';
import type { AsyncOperationRegistry } from '../../asyncOperationRegistry.js';

export interface EpicCompilationRoutesOptions {
  readonly startEpicCompilationUseCase: StartEpicCompilationUseCase;
  readonly getEpicCompilationCandidateUseCase: GetEpicCompilationCandidateUseCase;
  readonly refreshAndResumeEpicCompilationUseCase: RefreshAndResumeEpicCompilationUseCase;
  readonly cancelEpicCompilationUseCase: CancelEpicCompilationUseCase;
  readonly retryEpicCompilationUseCase: RetryEpicCompilationUseCase;
  readonly compileEpicBehavioralSpecUseCase?: CompileEpicBehavioralSpecUseCase;
  readonly getEpicBehavioralSpecUseCase?: GetEpicBehavioralSpecUseCase;
  readonly approveEpicBehavioralSpecUseCase?: ApproveEpicBehavioralSpecUseCase;
  readonly compileEpicArchitectureFoundationUseCase?: CompileEpicArchitectureFoundationUseCase;
  readonly getEpicArchitectureFoundationUseCase?: GetEpicArchitectureFoundationUseCase;
  readonly exportEpicArchitectureFoundationMarkdownUseCase?: ExportEpicArchitectureFoundationMarkdownUseCase;
  readonly approveEpicArchitectureFoundationUseCase?: ApproveEpicArchitectureFoundationUseCase;
  readonly recordGreenfieldSeedEvidenceUseCase?: RecordGreenfieldSeedEvidenceUseCase;
  readonly compileEpicSharedSolutionDesignUseCase?: CompileEpicSharedSolutionDesignUseCase;
  readonly getEpicSharedSolutionDesignUseCase?: GetEpicSharedSolutionDesignUseCase;
  readonly approveEpicSharedSolutionDesignUseCase?: ApproveEpicSharedSolutionDesignUseCase;
  readonly acceptSharedSolutionDesignDecisionUseCase?: AcceptSharedSolutionDesignDecisionUseCase;
  readonly resolveSharedSolutionDesignBlockerUseCase?: ResolveSharedSolutionDesignBlockerUseCase;
  readonly generateEpicDesignBriefUseCase?: GenerateEpicDesignBriefUseCase;
  readonly getEpicDesignBriefUseCase?: GetEpicDesignBriefUseCase;
  readonly exportEpicDesignBriefMarkdownUseCase?: ExportEpicDesignBriefMarkdownUseCase;
  readonly reconcileEpicDesignUseCase?: ReconcileEpicDesignUseCase;
  readonly getEpicVisualIntentContractUseCase?: GetEpicVisualIntentContractUseCase;
  readonly approveEpicVisualIntentContractUseCase?: ApproveEpicVisualIntentContractUseCase;
  readonly upsertCandidateDesignObservationsUseCase?: UpsertCandidateDesignObservationsUseCase;
  readonly compileEpicConditionalArtifactsUseCase?: CompileEpicConditionalArtifactsUseCase;
  readonly getEpicConditionalArtifactPlanUseCase?: GetEpicConditionalArtifactPlanUseCase;
  readonly applyArtifactApplicabilityOverrideUseCase?: ApplyArtifactApplicabilityOverrideUseCase;
  readonly approveEpicConditionalArtifactPlanUseCase?: ApproveEpicConditionalArtifactPlanUseCase;
  readonly compileEpicStorySetUseCase?: CompileEpicStorySetUseCase;
  readonly getEpicStorySetUseCase?: GetEpicStorySetUseCase;
  readonly approveEpicStorySetUseCase?: ApproveEpicStorySetUseCase;
  readonly runIndependentEpicReviewUseCase?: RunIndependentEpicReviewUseCase;
  readonly getIndependentEpicReviewUseCase?: GetIndependentEpicReviewUseCase;
  readonly resolveIndependentReviewEscalationUseCase?: ResolveIndependentReviewEscalationUseCase;
  readonly compileEpicAcceptanceContractUseCase?: CompileEpicAcceptanceContractUseCase;
  readonly getEpicAcceptanceContractUseCase?: GetEpicAcceptanceContractUseCase;
  readonly exportPlanningOnlyEpicSpecUseCase?: ExportPlanningOnlyEpicSpecUseCase;
  readonly approveEpicCompilationCandidateUseCase?: ApproveEpicCompilationCandidateUseCase;
  readonly revokeEpicCandidateApprovalUseCase?: RevokeEpicCandidateApprovalUseCase;
  readonly pinExternalDesignAssetLocatorsUseCase?: PinExternalDesignAssetLocatorsUseCase;
  readonly approveSourceDisclosureExcerptUseCase?: ApproveSourceDisclosureExcerptUseCase;
  readonly previewEpicHandoffPackageUseCase?: PreviewEpicHandoffPackageUseCase;
  readonly previewSdlcGitHubIssuesUseCase?: PreviewSdlcGitHubIssuesUseCase;
  readonly previewSdlcBatchManifestUseCase?: PreviewSdlcBatchManifestUseCase;
  readonly generateSdlcBatchManifestUseCase?: GenerateSdlcBatchManifestUseCase;
  readonly getSdlcBatchManifestUseCase?: GetSdlcBatchManifestUseCase;
  readonly renderEpicHandoffPackageUseCase?: RenderEpicHandoffPackageUseCase;
  readonly getEpicHandoffPackageUseCase?: GetEpicHandoffPackageUseCase;
  readonly exportPlanningOnlyPackageUseCase?: ExportPlanningOnlyPackageUseCase;
  readonly exportBacklogUseCase?: ExportBacklogUseCase;
  readonly evaluateExportStalenessUseCase?: EvaluateExportStalenessUseCase;
  readonly epicCompilationRepo?: IEpicCompilationRepository;
  readonly authorizer?: IAuthorizationPolicy;
  readonly asyncOperationRegistry?: AsyncOperationRegistry;
}

export const InitiativeParamsSchema = z.object({
  productId: z.string().min(1),
  initiativeId: z.string().min(1)
});

export const CandidateParamsSchema = z.object({
  productId: z.string().min(1),
  initiativeId: z.string().min(1),
  candidateId: z.string().min(1)
});

export const CandidateRevisionParamsSchema = z.object({
  productId: z.string().min(1),
  initiativeId: z.string().min(1),
  candidateId: z.string().min(1),
  revisionId: z.string().min(1)
});

export const EscalationParamsSchema = z.object({
  productId: z.string().trim().min(1),
  initiativeId: z.string().trim().min(1),
  candidateId: z.string().trim().min(1),
  reviewId: z.string().trim().min(1),
  escalationId: z.string().trim().min(1)
});

export const PackageParamsSchema = z.object({
  productId: z.string().min(1),
  initiativeId: z.string().min(1),
  candidateId: z.string().min(1),
  packageId: z.string().min(1)
});

export function assertHeaderProductMatchesPath(request: FastifyRequest, productId: string): void {
  const raw = request.headers['x-product-id'];
  if (raw === undefined) return;
  const headerProductId = Array.isArray(raw) ? raw[0] : raw;
  if (typeof headerProductId === 'string' && headerProductId.trim() !== productId) {
    throw new InvalidScopeError(
      `Header X-Product-Id '${headerProductId.trim()}' does not match path productId '${productId}'`
    );
  }
}

export function assertAuthenticatedNonAnonymousActor(
  actor: FastifyRequest['actor']
): asserts actor is NonNullable<FastifyRequest['actor']> {
  if (!actor || Boolean(actor.metadata?.isAnonymousFallback)) {
    throw new AuthenticationError('Explicit authentication required for epic export operations', {
      reason: 'AUTHENTICATION_REQUIRED'
    });
  }
}
