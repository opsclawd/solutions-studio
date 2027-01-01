import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  createEpicCompilationCandidateId,
  createEpicConditionalArtifactPlanRevisionId,
  createEpicDesignBriefRevisionId,
  createEpicStorySetRevisionId,
  createEpicIndependentReviewId,
  createEpicReviewEscalationId,
  createEpicVisualIntentContractRevisionId,
  createEpicAcceptanceContractRevisionId,
  createEpicHandoffPackageId,
  createEpicExportRunId,
  createSdlcBatchManifestId,
  createInitiativeId,
  createProductId,
  EpicCompilationCandidateNotFoundError,
  EpicExportRunNotFoundError,
  InvalidScopeError
} from '@solutions-studio/domain';
import {
  ApplyArtifactApplicabilityOverrideRequestDtoSchema,
  ApproveEpicArchitectureFoundationRequestDtoSchema,
  ApproveEpicBehavioralSpecRequestDtoSchema,
  ApproveEpicConditionalArtifactPlanRequestDtoSchema,
  ApproveEpicStorySetRequestDtoSchema,
  ApproveEpicSharedSolutionDesignRequestDtoSchema,
  ApproveEpicVisualIntentContractRequestDtoSchema,
  CancelEpicCompilationRequestDtoSchema,
  CompileEpicArchitectureFoundationRequestDtoSchema,
  CompileEpicBehavioralSpecRequestDtoSchema,
  CompileEpicConditionalArtifactsRequestDtoSchema,
  CompileEpicStorySetRequestDtoSchema,
  RunIndependentEpicReviewRequestDtoSchema,
  ResolveIndependentReviewEscalationRequestDtoSchema,
  CompileEpicAcceptanceContractRequestDtoSchema,
  ApproveEpicCandidateRequestDtoSchema,
  ApproveSourceDisclosureExcerptRequestDtoSchema,
  AutoPinExternalDesignAssetLocatorsResponseDtoSchema,
  PinExternalDesignAssetLocatorsRequestDtoSchema,
  PreviewSdlcGitHubIssuesRequestDtoSchema,
  PreviewEpicExportRequestDtoSchema,
  ExecuteEpicExportRequestDtoSchema,
  GetEpicExportStalenessQueryDtoSchema,
  PreviewSdlcBatchManifestRequestDtoSchema,
  GenerateSdlcBatchManifestRequestDtoSchema,
  GetSdlcBatchManifestFreshnessQueryDtoSchema,
  RenderEpicHandoffPackageRequestDtoSchema,
  RevokeEpicCandidateApprovalRequestDtoSchema,
  CompileEpicSharedSolutionDesignRequestDtoSchema,
  GenerateDesignBriefRequestDtoSchema,
  ReconcileEpicDesignRequestDtoSchema,
  RecordGreenfieldSeedEvidenceRequestDtoSchema,
  RefreshAndResumeEpicCompilationRequestDtoSchema,
  RetryEpicCompilationRequestDtoSchema,
  StartEpicCompilationRequestDtoSchema,
  TransitionSharedSolutionDesignDecisionRequestDtoSchema,
  ResolveSharedSolutionDesignAssumptionRequestDtoSchema,
  ResolveSharedSolutionDesignConflictRequestDtoSchema,
  UpsertCandidateDesignObservationsRequestDtoSchema
} from '@solutions-studio/contracts';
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
} from '../../application/use-cases/epic-compilation/index.js';
import type { ExportBacklogUseCase } from '../../application/use-cases/ExportBacklogUseCase.js';
import type { EvaluateExportStalenessUseCase } from '../../application/use-cases/EvaluateExportStalenessUseCase.js';
import type { IEpicCompilationRepository } from '../../application/ports/persistence/IEpicCompilationRepository.js';
import {
  AuthenticationError,
  type IAuthorizationPolicy
} from '../../application/ports/identity/index.js';
import {
  isAsyncOperationRequested,
  type AsyncOperationRegistry
} from '../asyncOperationRegistry.js';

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

const InitiativeParamsSchema = z.object({
  productId: z.string().min(1),
  initiativeId: z.string().min(1)
});

const CandidateParamsSchema = z.object({
  productId: z.string().min(1),
  initiativeId: z.string().min(1),
  candidateId: z.string().min(1)
});

const BehavioralSpecRevisionParamsSchema = z.object({
  productId: z.string().min(1),
  initiativeId: z.string().min(1),
  candidateId: z.string().min(1),
  revisionId: z.string().min(1)
});

const EscalationParamsSchema = z.object({
  productId: z.string().trim().min(1),
  initiativeId: z.string().trim().min(1),
  candidateId: z.string().trim().min(1),
  reviewId: z.string().trim().min(1),
  escalationId: z.string().trim().min(1)
});

function assertHeaderProductMatchesPath(request: FastifyRequest, productId: string): void {
  const raw = request.headers['x-product-id'];
  if (raw === undefined) return;
  const headerProductId = Array.isArray(raw) ? raw[0] : raw;
  if (typeof headerProductId === 'string' && headerProductId.trim() !== productId) {
    throw new InvalidScopeError(
      `Header X-Product-Id '${headerProductId.trim()}' does not match path productId '${productId}'`
    );
  }
}

function assertAuthenticatedNonAnonymousActor(
  actor: FastifyRequest['actor']
): asserts actor is NonNullable<FastifyRequest['actor']> {
  if (!actor || Boolean(actor.metadata?.isAnonymousFallback)) {
    throw new AuthenticationError('Explicit authentication required for epic export operations', {
      reason: 'AUTHENTICATION_REQUIRED'
    });
  }
}

export async function epicCompilationRoutes(
  app: FastifyInstance,
  options: EpicCompilationRoutesOptions
): Promise<void> {
  app.post(
    '/api/products/:productId/initiatives/:initiativeId/epic-compilation/start',
    async (request, reply) => {
      const { productId, initiativeId } = InitiativeParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = StartEpicCompilationRequestDtoSchema.parse(request.body ?? {});
      const headerIdem = request.headers['idempotency-key'];
      const idempotencyKey =
        body.idempotencyKey ??
        (typeof headerIdem === 'string' && headerIdem.trim() ? headerIdem.trim() : undefined);

      const result = await options.startEpicCompilationUseCase.execute({
        productId,
        initiativeId,
        actor: request.actor!,
        ...(idempotencyKey ? { idempotencyKey } : {}),
        ...(body.selectionId ? { selectionId: body.selectionId } : {}),
        ...(body.targetMode ? { targetMode: body.targetMode } : {}),
        ...(body.repositoryId ? { repositoryId: body.repositoryId } : {}),
        ...(body.prospectiveRepositorySlug
          ? { prospectiveRepositorySlug: body.prospectiveRepositorySlug }
          : {}),
        ...(body.pauseForBootstrapEvidence !== undefined
          ? { pauseForBootstrapEvidence: body.pauseForBootstrapEvidence }
          : {}),
        ...(body.approvedBaselineId ? { approvedBaselineId: body.approvedBaselineId } : {}),
        ...(body.sessionId ? { sessionId: body.sessionId } : {}),
        ...(body.designBranchMode ? { designBranchMode: body.designBranchMode } : {}),
        ...(body.requireDesignArtifacts !== undefined
          ? { requireDesignArtifacts: body.requireDesignArtifacts }
          : {}),
        ...(body.designApplicabilityRationale
          ? { designApplicabilityRationale: body.designApplicabilityRationale }
          : {}),
        ...(body.productDesignSystemRevisionId
          ? { productDesignSystemRevisionId: body.productDesignSystemRevisionId }
          : {}),
        ...(body.initiativeDesignPackageRevisionId
          ? { initiativeDesignPackageRevisionId: body.initiativeDesignPackageRevisionId }
          : {}),
        ...(body.designBriefRef ? { designBriefRef: body.designBriefRef } : {}),
        ...(body.designBriefRevisionId
          ? { designBriefRevisionId: body.designBriefRevisionId }
          : {}),
        ...(body.confirmedDesignObservations
          ? { confirmedDesignObservations: body.confirmedDesignObservations }
          : {}),
        ...(body.architecturePolicyRef ? { architecturePolicyRef: body.architecturePolicyRef } : {})
      });

      return reply.code(result.reusedExisting ? 200 : 201).send(result);
    }
  );

  app.get(
    '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates',
    async (request) => {
      const { productId, initiativeId } = InitiativeParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const candidates = await options.getEpicCompilationCandidateUseCase.listCandidates({
        productId,
        initiativeId,
        actor: request.actor!
      });
      return { candidates };
    }
  );

  app.get(
    '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId',
    async (request) => {
      const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      return options.getEpicCompilationCandidateUseCase.getCandidateDetail({
        productId,
        initiativeId,
        candidateId,
        actor: request.actor!
      });
    }
  );

  app.post(
    '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/refresh-resume',
    async (request) => {
      const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = RefreshAndResumeEpicCompilationRequestDtoSchema.parse(request.body ?? {});
      return options.refreshAndResumeEpicCompilationUseCase.execute({
        productId,
        initiativeId,
        candidateId,
        actor: request.actor!,
        rationale: body.rationale,
        ...(body.repositoryId ? { repositoryId: body.repositoryId } : {}),
        ...(body.seedVerificationSummary
          ? { seedVerificationSummary: body.seedVerificationSummary }
          : {}),
        ...(body.transitionGreenfieldToRegistered !== undefined
          ? { transitionGreenfieldToRegistered: body.transitionGreenfieldToRegistered }
          : {}),
        ...(body.pauseForBootstrapEvidence !== undefined
          ? { pauseForBootstrapEvidence: body.pauseForBootstrapEvidence }
          : {}),
        ...(body.approvedBaselineId ? { approvedBaselineId: body.approvedBaselineId } : {}),
        ...(body.designBranchMode ? { designBranchMode: body.designBranchMode } : {}),
        ...(body.requireDesignArtifacts !== undefined
          ? { requireDesignArtifacts: body.requireDesignArtifacts }
          : {}),
        ...(body.designApplicabilityRationale
          ? { designApplicabilityRationale: body.designApplicabilityRationale }
          : {}),
        ...(body.productDesignSystemRevisionId
          ? { productDesignSystemRevisionId: body.productDesignSystemRevisionId }
          : {}),
        ...(body.initiativeDesignPackageRevisionId
          ? { initiativeDesignPackageRevisionId: body.initiativeDesignPackageRevisionId }
          : {}),
        ...(body.designBriefRef ? { designBriefRef: body.designBriefRef } : {}),
        ...(body.designBriefRevisionId
          ? { designBriefRevisionId: body.designBriefRevisionId }
          : {}),
        ...(body.confirmedDesignObservations
          ? { confirmedDesignObservations: body.confirmedDesignObservations }
          : {}),
        ...(body.architecturePolicyRef
          ? { architecturePolicyRef: body.architecturePolicyRef }
          : {}),
        ...(body.decisionRef ? { decisionRef: body.decisionRef } : {})
      });
    }
  );

  app.post(
    '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/cancel',
    async (request) => {
      const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = CancelEpicCompilationRequestDtoSchema.parse(request.body ?? {});
      return options.cancelEpicCompilationUseCase.execute({
        productId,
        initiativeId,
        candidateId,
        actor: request.actor!,
        ...(body.reason ? { reason: body.reason } : {})
      });
    }
  );

  app.post(
    '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/retry',
    async (request) => {
      const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = RetryEpicCompilationRequestDtoSchema.parse(request.body ?? {});
      return options.retryEpicCompilationUseCase.execute({
        productId,
        initiativeId,
        candidateId,
        actor: request.actor!,
        rationale: body.rationale,
        ...(body.decisionRef ? { decisionRef: body.decisionRef } : {})
      });
    }
  );

  if (
    options.compileEpicBehavioralSpecUseCase &&
    options.getEpicBehavioralSpecUseCase &&
    options.approveEpicBehavioralSpecUseCase
  ) {
    const compileUseCase = options.compileEpicBehavioralSpecUseCase;
    const getSpecUseCase = options.getEpicBehavioralSpecUseCase;
    const approveSpecUseCase = options.approveEpicBehavioralSpecUseCase;

    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/behavioral-spec/compile',
      async (request, reply) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = CompileEpicBehavioralSpecRequestDtoSchema.parse(request.body ?? {});
        const execInput = {
          productId,
          initiativeId,
          candidateId,
          actor: request.actor!,
          ...(body.forceRecompile !== undefined ? { forceRecompile: body.forceRecompile } : {}),
          ...(body.confirmedDesignObservations
            ? { confirmedDesignObservations: body.confirmedDesignObservations }
            : {})
        };
        if (options.asyncOperationRegistry && isAsyncOperationRequested(request)) {
          const op = await options.asyncOperationRegistry.start({
            productId,
            kind: 'epic.behavioral-spec.compile',
            run: () => compileUseCase.execute(execInput)
          });
          return reply.code(202).send(op);
        }
        const result = await compileUseCase.execute(execInput);
        return reply.code(result.reusedExisting ? 200 : 201).send(result);
      }
    );

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/behavioral-spec',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        return getSpecUseCase.getForCandidate({
          productId,
          initiativeId,
          candidateId,
          actor: request.actor!
        });
      }
    );

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/behavioral-spec/revisions/:revisionId',
      async (request) => {
        const { productId, initiativeId, candidateId, revisionId } =
          BehavioralSpecRevisionParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, productId);
        return getSpecUseCase.getRevision({
          productId,
          initiativeId,
          candidateId,
          revisionId,
          actor: request.actor!
        });
      }
    );

    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/behavioral-spec/revisions/:revisionId/approve',
      async (request) => {
        const { productId, initiativeId, candidateId, revisionId } =
          BehavioralSpecRevisionParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, productId);
        const body = ApproveEpicBehavioralSpecRequestDtoSchema.parse(request.body ?? {});
        return approveSpecUseCase.execute({
          productId,
          initiativeId,
          candidateId,
          revisionId,
          rationale: body.rationale,
          actor: request.actor!
        });
      }
    );
  }

  if (
    options.compileEpicArchitectureFoundationUseCase &&
    options.getEpicArchitectureFoundationUseCase &&
    options.exportEpicArchitectureFoundationMarkdownUseCase &&
    options.approveEpicArchitectureFoundationUseCase
  ) {
    const compileFoundation = options.compileEpicArchitectureFoundationUseCase;
    const getFoundation = options.getEpicArchitectureFoundationUseCase;
    const exportFoundation = options.exportEpicArchitectureFoundationMarkdownUseCase;
    const approveFoundation = options.approveEpicArchitectureFoundationUseCase;

    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/architecture-foundation/compile',
      async (request, reply) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = CompileEpicArchitectureFoundationRequestDtoSchema.parse(request.body ?? {});
        const result = await compileFoundation.execute({
          productId,
          initiativeId,
          candidateId,
          actor: request.actor!,
          ...(body.forceRecompile !== undefined ? { forceRecompile: body.forceRecompile } : {})
        });
        return reply.code(result.reusedExisting ? 200 : 201).send(result);
      }
    );

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/architecture-foundation',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        return getFoundation.execute({
          productId,
          initiativeId,
          candidateId,
          actor: request.actor!
        });
      }
    );

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/architecture-foundation/revisions/:revisionId/export',
      async (request) => {
        const { productId, initiativeId, candidateId, revisionId } =
          BehavioralSpecRevisionParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, productId);
        return exportFoundation.execute({
          productId,
          initiativeId,
          candidateId,
          revisionId,
          actor: request.actor!
        });
      }
    );

    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/architecture-foundation/revisions/:revisionId/approve',
      async (request) => {
        const { productId, initiativeId, candidateId, revisionId } =
          BehavioralSpecRevisionParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, productId);
        const body = ApproveEpicArchitectureFoundationRequestDtoSchema.parse(request.body ?? {});
        return approveFoundation.execute({
          productId,
          initiativeId,
          candidateId,
          revisionId,
          rationale: body.rationale,
          actor: request.actor!
        });
      }
    );
  }

  if (options.recordGreenfieldSeedEvidenceUseCase) {
    const recordSeedEvidence = options.recordGreenfieldSeedEvidenceUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/seed-evidence',
      async (request, reply) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = RecordGreenfieldSeedEvidenceRequestDtoSchema.parse(request.body ?? {});
        const result = await recordSeedEvidence.execute({
          productId,
          initiativeId,
          candidateId,
          repositoryId: body.repositoryId,
          gateRunEvidence: body.gateRunEvidence,
          ciWorkflowConfigured: body.ciWorkflowConfigured,
          ciRequiredCheckName: body.ciRequiredCheckName,
          branchProtectionConfigured: body.branchProtectionConfigured,
          ...(body.branchProtectionAttestationMode
            ? { branchProtectionAttestationMode: body.branchProtectionAttestationMode }
            : {}),
          requiredSdlcLabelsPresent: body.requiredSdlcLabelsPresent,
          cleanWorkingTreeVerified: body.cleanWorkingTreeVerified,
          repositoryRegisteredInSdlc: body.repositoryRegisteredInSdlc,
          ...(body.notes ? { notes: body.notes } : {}),
          ...(body.evidenceLimitations ? { evidenceLimitations: body.evidenceLimitations } : {}),
          actor: request.actor!
        });
        return reply.code(201).send(result);
      }
    );
  }

  if (
    options.compileEpicSharedSolutionDesignUseCase &&
    options.getEpicSharedSolutionDesignUseCase &&
    options.approveEpicSharedSolutionDesignUseCase &&
    options.acceptSharedSolutionDesignDecisionUseCase
  ) {
    const compileDesign = options.compileEpicSharedSolutionDesignUseCase;
    const getDesign = options.getEpicSharedSolutionDesignUseCase;
    const approveDesign = options.approveEpicSharedSolutionDesignUseCase;
    const transitionDecision = options.acceptSharedSolutionDesignDecisionUseCase;

    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/shared-solution-design/compile',
      async (request, reply) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = CompileEpicSharedSolutionDesignRequestDtoSchema.parse(request.body ?? {});
        const execInput = {
          productId,
          initiativeId,
          candidateId,
          ...(body.forceRecompile !== undefined ? { forceRecompile: body.forceRecompile } : {}),
          actor: request.actor!
        };
        if (options.asyncOperationRegistry && isAsyncOperationRequested(request)) {
          const op = await options.asyncOperationRegistry.start({
            productId,
            kind: 'epic.shared-solution-design.compile',
            run: () => compileDesign.execute(execInput)
          });
          return reply.status(202).send(op);
        }
        return compileDesign.execute(execInput);
      }
    );

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/shared-solution-design',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        return getDesign.execute({
          productId,
          initiativeId,
          candidateId,
          actor: request.actor!
        });
      }
    );

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/shared-solution-design/revisions',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const result = await getDesign.execute({
          productId,
          initiativeId,
          candidateId,
          actor: request.actor!
        });
        return { revisions: result.revisions };
      }
    );

    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/shared-solution-design/revisions/:revisionId/approve',
      async (request) => {
        const { productId, initiativeId, candidateId, revisionId } = z
          .object({
            productId: z.string().min(1),
            initiativeId: z.string().min(1),
            candidateId: z.string().min(1),
            revisionId: z.string().min(1)
          })
          .parse(request.params);
        assertHeaderProductMatchesPath(request, productId);
        const body = ApproveEpicSharedSolutionDesignRequestDtoSchema.parse(request.body ?? {});
        return approveDesign.execute({
          productId,
          initiativeId,
          candidateId,
          revisionId,
          rationale: body.rationale,
          actor: request.actor!
        });
      }
    );

    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/shared-solution-design/revisions/:revisionId/decisions/:decisionKey/transition',
      async (request) => {
        const { productId, initiativeId, candidateId, revisionId, decisionKey } = z
          .object({
            productId: z.string().min(1),
            initiativeId: z.string().min(1),
            candidateId: z.string().min(1),
            revisionId: z.string().min(1),
            decisionKey: z.string().min(1)
          })
          .parse(request.params);
        assertHeaderProductMatchesPath(request, productId);
        const body = TransitionSharedSolutionDesignDecisionRequestDtoSchema.parse(
          request.body ?? {}
        );
        return transitionDecision.execute({
          productId,
          initiativeId,
          candidateId,
          revisionId,
          decisionKey,
          targetState: body.targetState,
          rationale: body.rationale,
          actor: request.actor!
        });
      }
    );

    if (options.resolveSharedSolutionDesignBlockerUseCase) {
      const resolveBlocker = options.resolveSharedSolutionDesignBlockerUseCase;

      app.post(
        '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/shared-solution-design/revisions/:revisionId/assumptions/:assumptionKey/resolve',
        async (request) => {
          const { productId, initiativeId, candidateId, revisionId, assumptionKey } = z
            .object({
              productId: z.string().min(1),
              initiativeId: z.string().min(1),
              candidateId: z.string().min(1),
              revisionId: z.string().min(1),
              assumptionKey: z.string().min(1)
            })
            .parse(request.params);
          assertHeaderProductMatchesPath(request, productId);
          const body = ResolveSharedSolutionDesignAssumptionRequestDtoSchema.parse(
            request.body ?? {}
          );
          return resolveBlocker.resolveAssumption({
            productId,
            initiativeId,
            candidateId,
            revisionId,
            assumptionKey,
            action: body.action,
            rationale: body.rationale,
            actor: request.actor!
          });
        }
      );

      app.post(
        '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/shared-solution-design/revisions/:revisionId/conflicts/:conflictKey/resolve',
        async (request) => {
          const { productId, initiativeId, candidateId, revisionId, conflictKey } = z
            .object({
              productId: z.string().min(1),
              initiativeId: z.string().min(1),
              candidateId: z.string().min(1),
              revisionId: z.string().min(1),
              conflictKey: z.string().min(1)
            })
            .parse(request.params);
          assertHeaderProductMatchesPath(request, productId);
          const body = ResolveSharedSolutionDesignConflictRequestDtoSchema.parse(
            request.body ?? {}
          );
          return resolveBlocker.resolveConflict({
            productId,
            initiativeId,
            candidateId,
            revisionId,
            conflictKey,
            action: body.action,
            rationale: body.rationale,
            actor: request.actor!
          });
        }
      );
    }
  }

  if (options.generateEpicDesignBriefUseCase) {
    const generateBrief = options.generateEpicDesignBriefUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/design-brief/generate',
      async (request) => {
        const { productId, candidateId } = CandidateParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, productId);
        const body = GenerateDesignBriefRequestDtoSchema.parse(request.body ?? {});
        return generateBrief.execute({
          productId: createProductId(productId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!,
          ...(body.forceRegenerate !== undefined ? { forceRegenerate: body.forceRegenerate } : {}),
          ...(body.enterWaitingForDesign !== undefined
            ? { enterWaitingForDesign: body.enterWaitingForDesign }
            : {})
        });
      }
    );
  }

  if (options.getEpicDesignBriefUseCase) {
    const getBrief = options.getEpicDesignBriefUseCase;
    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/design-brief',
      async (request) => {
        const { productId, candidateId } = CandidateParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, productId);
        return getBrief.execute({
          productId: createProductId(productId),
          candidateId: createEpicCompilationCandidateId(candidateId)
        });
      }
    );
  }

  if (options.exportEpicDesignBriefMarkdownUseCase) {
    const exportBrief = options.exportEpicDesignBriefMarkdownUseCase;
    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/design-brief/:revisionId/markdown',
      async (request) => {
        const { productId, revisionId } = BehavioralSpecRevisionParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, productId);
        return exportBrief.execute({
          productId: createProductId(productId),
          revisionId: createEpicDesignBriefRevisionId(revisionId)
        });
      }
    );
  }

  if (options.upsertCandidateDesignObservationsUseCase) {
    const upsertObs = options.upsertCandidateDesignObservationsUseCase;
    app.put(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/design-observations',
      async (request) => {
        const { productId, candidateId } = CandidateParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, productId);
        const body = UpsertCandidateDesignObservationsRequestDtoSchema.parse(request.body ?? {});
        return upsertObs.execute({
          productId: createProductId(productId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!,
          observations: body.observations
        });
      }
    );
  }

  if (options.reconcileEpicDesignUseCase) {
    const reconcileDesign = options.reconcileEpicDesignUseCase;

    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/design-reconciliation/reconcile',
      async (request, reply) => {
        const { productId, candidateId } = CandidateParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, productId);
        const body = ReconcileEpicDesignRequestDtoSchema.parse(request.body ?? {});
        const execInput = {
          productId: createProductId(productId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!,
          ...(body.forceReconcile !== undefined ? { forceReconcile: body.forceReconcile } : {}),
          ...(body.visualTransmissionConsent
            ? { visualTransmissionConsent: body.visualTransmissionConsent }
            : {})
        };

        if (options.asyncOperationRegistry && isAsyncOperationRequested(request)) {
          const op = await options.asyncOperationRegistry.start({
            productId,
            kind: 'epic.design-reconciliation.reconcile',
            run: () => reconcileDesign.execute(execInput)
          });
          return reply.status(202).send({
            ...op,
            jobId: op.operationId,
            candidateId
          });
        }

        return reconcileDesign.execute(execInput);
      }
    );

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/design-reconciliation/jobs/:jobId',
      async (request, reply) => {
        const params = request.params as {
          productId?: string;
          initiativeId?: string;
          candidateId?: string;
          jobId?: string;
        };
        const { productId, candidateId } = CandidateParamsSchema.parse(params);
        assertHeaderProductMatchesPath(request, productId);
        const jobId = typeof params.jobId === 'string' ? params.jobId.trim() : '';
        const sharedOp = await options.asyncOperationRegistry?.get(jobId, productId);
        if (!sharedOp) {
          return reply
            .status(404)
            .send({ error: `Design reconciliation job '${jobId}' not found` });
        }
        return {
          jobId: sharedOp.operationId,
          candidateId,
          status: sharedOp.status,
          startedAt: sharedOp.startedAt,
          ...(sharedOp.finishedAt ? { finishedAt: sharedOp.finishedAt } : {}),
          ...(sharedOp.error ? { error: sharedOp.error } : {})
        };
      }
    );
  }

  if (options.getEpicVisualIntentContractUseCase) {
    const getContract = options.getEpicVisualIntentContractUseCase;
    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/visual-intent-contract',
      async (request) => {
        const { productId, candidateId } = CandidateParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, productId);
        return getContract.execute({
          productId: createProductId(productId),
          candidateId: createEpicCompilationCandidateId(candidateId)
        });
      }
    );
  }

  if (options.approveEpicVisualIntentContractUseCase) {
    const approveContract = options.approveEpicVisualIntentContractUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/visual-intent-contract/:revisionId/approve',
      async (request) => {
        const { productId, revisionId } = BehavioralSpecRevisionParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, productId);
        const body = ApproveEpicVisualIntentContractRequestDtoSchema.parse(request.body ?? {});
        return approveContract.execute({
          productId: createProductId(productId),
          revisionId: createEpicVisualIntentContractRevisionId(revisionId),
          actor: request.actor!,
          rationale: body.rationale,
          scopeBoundaryAck: body.scopeBoundaryAck
        });
      }
    );
  }

  if (options.compileEpicConditionalArtifactsUseCase) {
    const compileArtifacts = options.compileEpicConditionalArtifactsUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/conditional-artifacts/compile',
      async (request, reply) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = CompileEpicConditionalArtifactsRequestDtoSchema.parse(request.body ?? {});
        const execInput = {
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!,
          ...(body.forceRecompile !== undefined ? { forceRecompile: body.forceRecompile } : {})
        };
        if (options.asyncOperationRegistry && isAsyncOperationRequested(request)) {
          const op = await options.asyncOperationRegistry.start({
            productId,
            kind: 'epic.conditional-artifacts.compile',
            run: () => compileArtifacts.execute(execInput)
          });
          return reply.status(202).send(op);
        }
        return compileArtifacts.execute(execInput);
      }
    );
  }

  if (options.getEpicConditionalArtifactPlanUseCase) {
    const getPlan = options.getEpicConditionalArtifactPlanUseCase;
    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/conditional-artifacts',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        return getPlan.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId)
        });
      }
    );

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/conditional-artifacts/revisions',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const result = await getPlan.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId)
        });
        return { revisions: result.revisions };
      }
    );
  }

  if (options.applyArtifactApplicabilityOverrideUseCase) {
    const applyOverride = options.applyArtifactApplicabilityOverrideUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/conditional-artifacts/overrides',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = ApplyArtifactApplicabilityOverrideRequestDtoSchema.parse(request.body ?? {});
        const result = await applyOverride.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!,
          overrides: [
            {
              artifactKind: body.artifactKind,
              decision: body.decision,
              rationale: body.rationale
            }
          ]
        });
        return {
          planRevision: result.planRevision,
          liveReport: result.liveReport,
          hydratedArtifacts: result.hydratedArtifacts
        };
      }
    );
  }

  if (options.approveEpicConditionalArtifactPlanUseCase) {
    const approvePlan = options.approveEpicConditionalArtifactPlanUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/conditional-artifacts/revisions/:revisionId/approve',
      async (request) => {
        const { productId, initiativeId, candidateId, revisionId } =
          BehavioralSpecRevisionParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, productId);
        ApproveEpicConditionalArtifactPlanRequestDtoSchema.parse(request.body ?? {});
        return approvePlan.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          revisionId: createEpicConditionalArtifactPlanRevisionId(revisionId),
          actor: request.actor!
        });
      }
    );
  }

  if (options.compileEpicStorySetUseCase) {
    const compileStorySet = options.compileEpicStorySetUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/story-set/compile',
      async (request, reply) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = CompileEpicStorySetRequestDtoSchema.parse(request.body ?? {});
        const execInput = {
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!,
          ...(body.forceRecompile !== undefined ? { forceRecompile: body.forceRecompile } : {})
        };
        if (options.asyncOperationRegistry && isAsyncOperationRequested(request)) {
          const op = await options.asyncOperationRegistry.start({
            productId,
            kind: 'epic.story-set.compile',
            run: () => compileStorySet.execute(execInput)
          });
          return reply.status(202).send(op);
        }
        return compileStorySet.execute(execInput);
      }
    );
  }

  if (options.getEpicStorySetUseCase) {
    const getStorySet = options.getEpicStorySetUseCase;
    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/story-set',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        return getStorySet.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId)
        });
      }
    );

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/story-set/revisions/:revisionId',
      async (request) => {
        const { productId, initiativeId, candidateId, revisionId } =
          BehavioralSpecRevisionParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, productId);
        return getStorySet.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          revisionId: createEpicStorySetRevisionId(revisionId)
        });
      }
    );
  }

  if (options.approveEpicStorySetUseCase) {
    const approveStorySet = options.approveEpicStorySetUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/story-set/revisions/:revisionId/approve',
      async (request) => {
        const { productId, initiativeId, candidateId, revisionId } =
          BehavioralSpecRevisionParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, productId);
        const body = ApproveEpicStorySetRequestDtoSchema.parse(request.body ?? {});
        return approveStorySet.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          revisionId: createEpicStorySetRevisionId(revisionId),
          expectedStorySetContentDigest: body.expectedStorySetContentDigest,
          ...(body.rationale ? { rationale: body.rationale } : {}),
          actor: request.actor!
        });
      }
    );
  }

  if (options.runIndependentEpicReviewUseCase) {
    const runReview = options.runIndependentEpicReviewUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/independent-review/run',
      async (request, reply) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = RunIndependentEpicReviewRequestDtoSchema.parse(request.body ?? {});
        const execInput = {
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!,
          ...(body.forceRerun !== undefined ? { forceRerun: body.forceRerun } : {}),
          ...(body.maxRemediationAttempts !== undefined
            ? { maxRemediationAttempts: body.maxRemediationAttempts }
            : {}),
          ...(body.idempotencyKey ? { idempotencyKey: body.idempotencyKey } : {})
        };
        if (options.asyncOperationRegistry && isAsyncOperationRequested(request)) {
          const op = await options.asyncOperationRegistry.start({
            productId,
            kind: 'epic.independent-review.run',
            run: () => runReview.execute(execInput)
          });
          return reply.status(202).send(op);
        }
        return runReview.execute(execInput);
      }
    );
  }

  if (options.getIndependentEpicReviewUseCase) {
    const getReview = options.getIndependentEpicReviewUseCase;
    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/independent-review',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        return getReview.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!
        });
      }
    );
  }

  if (options.resolveIndependentReviewEscalationUseCase) {
    const resolveEscalation = options.resolveIndependentReviewEscalationUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/independent-review/:reviewId/escalations/:escalationId/resolve',
      async (request) => {
        const { productId, initiativeId, candidateId, reviewId, escalationId } =
          EscalationParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, productId);
        const body = ResolveIndependentReviewEscalationRequestDtoSchema.parse(request.body ?? {});
        return resolveEscalation.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          reviewId: createEpicIndependentReviewId(reviewId),
          escalationId: createEpicReviewEscalationId(escalationId),
          disposition: body.disposition,
          rationale: body.rationale,
          actor: request.actor!
        });
      }
    );
  }

  if (options.compileEpicAcceptanceContractUseCase) {
    const compileContract = options.compileEpicAcceptanceContractUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/acceptance-contract/compile',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = CompileEpicAcceptanceContractRequestDtoSchema.parse(request.body ?? {});
        return compileContract.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!,
          ...(body.forceRecompile !== undefined ? { forceRecompile: body.forceRecompile } : {}),
          ...(body.idempotencyKey ? { idempotencyKey: body.idempotencyKey } : {})
        });
      }
    );
  }

  if (options.getEpicAcceptanceContractUseCase) {
    const getContract = options.getEpicAcceptanceContractUseCase;
    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/acceptance-contract',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const query = z
          .object({ revisionId: z.string().min(1).optional() })
          .parse(request.query ?? {});
        return getContract.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!,
          ...(query.revisionId
            ? { revisionId: createEpicAcceptanceContractRevisionId(query.revisionId) }
            : {})
        });
      }
    );

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/acceptance-contract/revisions',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const res = await getContract.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!
        });
        return { revisions: res.revisions };
      }
    );
  }

  if (options.exportPlanningOnlyEpicSpecUseCase) {
    const exportPlanningSpec = options.exportPlanningOnlyEpicSpecUseCase;
    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/planning-spec/markdown',
      async (request, reply) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const result = await exportPlanningSpec.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!
        });
        reply.header('Content-Type', result.contentType);
        reply.header('Content-Disposition', `attachment; filename="${result.filename}"`);
        return result.markdown;
      }
    );
  }

  if (options.approveEpicCompilationCandidateUseCase) {
    const approveCandidate = options.approveEpicCompilationCandidateUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/approve',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = ApproveEpicCandidateRequestDtoSchema.parse(request.body ?? {});
        return approveCandidate.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          expectedCandidateVersion: body.expectedCandidateVersion,
          expectedCandidateDigest: body.expectedCandidateDigest,
          expectedAcceptanceContractRevisionId: body.expectedAcceptanceContractRevisionId,
          expectedAcceptanceContractDigest: body.expectedAcceptanceContractDigest,
          rationale: body.rationale,
          ...(body.confirmSeedEvidenceAttestation !== undefined
            ? { confirmSeedEvidenceAttestation: body.confirmSeedEvidenceAttestation }
            : {}),
          ...(body.seedAttestationNote ? { seedAttestationNote: body.seedAttestationNote } : {}),
          actor: request.actor!
        });
      }
    );
  }

  if (options.revokeEpicCandidateApprovalUseCase) {
    const revokeApproval = options.revokeEpicCandidateApprovalUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/approval/revoke',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = RevokeEpicCandidateApprovalRequestDtoSchema.parse(request.body ?? {});
        return revokeApproval.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          rationale: body.rationale,
          actor: request.actor!
        });
      }
    );
  }

  if (options.getEpicAcceptanceContractUseCase) {
    const getContract = options.getEpicAcceptanceContractUseCase;
    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/approvals',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const res = await getContract.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!
        });
        return {
          approvalEvaluation: res.approvalEvaluation,
          approvals: res.approvalHistory
        };
      }
    );
  }

  const PackageParamsSchema = z.object({
    productId: z.string().min(1),
    initiativeId: z.string().min(1),
    candidateId: z.string().min(1),
    packageId: z.string().min(1)
  });

  if (options.pinExternalDesignAssetLocatorsUseCase) {
    const pinLocators = options.pinExternalDesignAssetLocatorsUseCase;
    app.put(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/handoff-package/external-design-locators',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = PinExternalDesignAssetLocatorsRequestDtoSchema.parse(request.body ?? {});
        return pinLocators.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          locators: body.locators,
          actor: request.actor!
        });
      }
    );

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/handoff-package/external-design-locators',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        return pinLocators.list({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!
        });
      }
    );

    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/handoff-package/external-design-locators/auto-pin',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const result = await pinLocators.autoPinFromTargetRepository({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!
        });
        return AutoPinExternalDesignAssetLocatorsResponseDtoSchema.parse(result);
      }
    );
  }

  if (options.approveSourceDisclosureExcerptUseCase) {
    const approveExcerpt = options.approveSourceDisclosureExcerptUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/handoff-package/source-excerpts',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = ApproveSourceDisclosureExcerptRequestDtoSchema.parse(request.body ?? {});
        return approveExcerpt.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          sourceId: body.sourceId,
          sourceRevisionId: body.sourceRevisionId,
          locator: body.locator,
          excerptText: body.excerptText,
          rationale: body.rationale,
          actor: request.actor!
        });
      }
    );

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/handoff-package/source-excerpts',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        return approveExcerpt.list({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!
        });
      }
    );
  }

  if (options.previewEpicHandoffPackageUseCase) {
    const previewPkg = options.previewEpicHandoffPackageUseCase;
    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/handoff-package/preview',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        return previewPkg.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!
        });
      }
    );
  }

  if (options.previewSdlcGitHubIssuesUseCase) {
    const previewSdlcIssues = options.previewSdlcGitHubIssuesUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/sdlc-issues/preview',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = PreviewSdlcGitHubIssuesRequestDtoSchema.parse(request.body ?? {});
        return previewSdlcIssues.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!,
          mode: body.mode,
          targetContainer: body.targetContainer,
          prerequisiteIssueNumberMap: body.prerequisiteIssueNumberMap,
          trackingIssueNumber: body.trackingIssueNumber
        });
      }
    );
  }

  if (options.renderEpicHandoffPackageUseCase) {
    const renderPkg = options.renderEpicHandoffPackageUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/handoff-package/render',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = RenderEpicHandoffPackageRequestDtoSchema.parse(request.body ?? {});
        return renderPkg.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          ...(body.expectedDisclosurePreviewDigest
            ? { expectedDisclosurePreviewDigest: body.expectedDisclosurePreviewDigest }
            : {}),
          actor: request.actor!
        });
      }
    );
  }

  if (options.exportPlanningOnlyPackageUseCase) {
    const exportPlanningPkg = options.exportPlanningOnlyPackageUseCase;
    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/handoff-package/planning-only/download',
      async (request, reply) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const res = await exportPlanningPkg.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!
        });
        reply.header('Content-Type', res.contentType);
        reply.header('Content-Disposition', `attachment; filename="${res.filename}"`);
        reply.header('X-Package-Digest', res.packageDigest);
        reply.header('X-Package-Export-Ready', 'false');
        return res.archiveBuffer;
      }
    );
  }

  if (options.getEpicHandoffPackageUseCase) {
    const getPkg = options.getEpicHandoffPackageUseCase;
    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/handoff-package',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        return getPkg.list({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!
        });
      }
    );

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/handoff-package/:packageId',
      async (request) => {
        const { productId, initiativeId, candidateId, packageId } = PackageParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        return getPkg.get({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          packageId: createEpicHandoffPackageId(packageId),
          actor: request.actor!
        });
      }
    );

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/handoff-package/:packageId/download',
      async (request, reply) => {
        const { productId, initiativeId, candidateId, packageId } = PackageParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const res = await getPkg.download({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          packageId: createEpicHandoffPackageId(packageId),
          actor: request.actor!
        });
        reply.header('Content-Type', res.contentType);
        reply.header('Content-Disposition', `attachment; filename="${res.filename}"`);
        reply.header('X-Package-Digest', res.handoffPackage.packageDigest);
        reply.header('X-Archive-Sha256', res.handoffPackage.archiveSha256);
        return res.archiveBuffer;
      }
    );
  }

  if (options.exportBacklogUseCase) {
    const exportBacklog = options.exportBacklogUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/export/preview',
      async (request) => {
        assertAuthenticatedNonAnonymousActor(request.actor);
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = PreviewEpicExportRequestDtoSchema.parse(request.body ?? {});
        return exportBacklog.previewEpicExport({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          targetContainer: body.targetContainer,
          trackingIssueNumber: body.trackingIssueNumber,
          actor: request.actor
        });
      }
    );

    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/export/execute',
      async (request) => {
        assertAuthenticatedNonAnonymousActor(request.actor);
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = ExecuteEpicExportRequestDtoSchema.parse(request.body ?? {});
        return exportBacklog.executeEpicExport({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          targetContainer: body.targetContainer,
          expectedCandidateDigest: body.expectedCandidateDigest,
          expectedDisclosurePreviewDigest: body.expectedDisclosurePreviewDigest,
          operationMode: body.operationMode,
          updateRationale: body.updateRationale,
          expectedConflictPreviewDigest: body.expectedConflictPreviewDigest,
          acknowledgeExternalConflicts: body.acknowledgeExternalConflicts,
          trackingIssueNumber: body.trackingIssueNumber,
          actor: request.actor
        });
      }
    );
  }

  if (options.epicCompilationRepo) {
    const repo = options.epicCompilationRepo;
    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/export/runs',
      async (request) => {
        assertAuthenticatedNonAnonymousActor(request.actor);
        options.authorizer?.authorize(request.actor, 'backlog:export');
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const prodId = createProductId(productId);
        const candId = createEpicCompilationCandidateId(candidateId);
        const candidate = await repo.getCandidate(candId, prodId);
        if (!candidate || candidate.initiativeId !== initiativeId) {
          throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
        }
        const runs = await repo.listEpicExportRuns(candId, prodId);
        return { runs };
      }
    );

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/export/runs/:runId',
      async (request) => {
        assertAuthenticatedNonAnonymousActor(request.actor);
        options.authorizer?.authorize(request.actor, 'backlog:export');
        const { productId, initiativeId, candidateId, runId } = z
          .object({
            productId: z.string().min(1),
            initiativeId: z.string().min(1),
            candidateId: z.string().min(1),
            runId: z.string().min(1)
          })
          .parse(request.params);
        assertHeaderProductMatchesPath(request, productId);
        const prodId = createProductId(productId);
        const candId = createEpicCompilationCandidateId(candidateId);
        const candidate = await repo.getCandidate(candId, prodId);
        if (!candidate || candidate.initiativeId !== initiativeId) {
          throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
        }
        const run = await repo.getEpicExportRun(createEpicExportRunId(runId), prodId);
        if (!run || run.candidateId !== candId) {
          throw new EpicExportRunNotFoundError(runId, candidateId);
        }
        return run;
      }
    );

    if (options.evaluateExportStalenessUseCase) {
      const evalStaleness = options.evaluateExportStalenessUseCase;
      app.get(
        '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/export/staleness',
        async (request) => {
          assertAuthenticatedNonAnonymousActor(request.actor);
          options.authorizer?.authorize(request.actor, 'backlog:export');
          const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
            request.params
          );
          assertHeaderProductMatchesPath(request, productId);
          const query = GetEpicExportStalenessQueryDtoSchema.parse(request.query ?? {});
          const prodId = createProductId(productId);
          const initId = createInitiativeId(initiativeId);
          const candId = createEpicCompilationCandidateId(candidateId);
          const candidate = await repo.getCandidate(candId, prodId);
          if (!candidate || candidate.initiativeId !== initId) {
            throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
          }
          const target = candidate.inputManifest.target;
          const targetContainer =
            target.mode === 'registered-execution'
              ? target.repositorySlug
              : target.prospectiveRepositorySlug;
          return evalStaleness.execute({
            baselineId: candidate.inputManifest.approvedBaselineId ?? 'unbaselined',
            provider: 'github-issues',
            targetContainer,
            actor: request.actor,
            scope: {
              kind: 'initiative',
              productId: prodId,
              initiativeId: initId
            },
            candidateId: candId,
            productId: prodId,
            inspectRemote: query.inspectRemote
          });
        }
      );
    }
  }

  if (options.previewSdlcBatchManifestUseCase) {
    const previewBatchManifest = options.previewSdlcBatchManifestUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/batch-manifest/preview',
      async (request) => {
        assertAuthenticatedNonAnonymousActor(request.actor);
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = PreviewSdlcBatchManifestRequestDtoSchema.parse(request.body ?? {});
        return previewBatchManifest.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor,
          repoId: body.repoId,
          sourceBranch: body.sourceBranch,
          inspectRemote: body.inspectRemote,
          trackingIssueNumber: body.trackingIssueNumber,
          humanGateOrTrackerIssueNumbers: body.humanGateOrTrackerIssueNumbers
        });
      }
    );
  }

  if (options.generateSdlcBatchManifestUseCase) {
    const generateBatchManifest = options.generateSdlcBatchManifestUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/batch-manifest/generate',
      async (request) => {
        assertAuthenticatedNonAnonymousActor(request.actor);
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = GenerateSdlcBatchManifestRequestDtoSchema.parse(request.body ?? {});
        return generateBatchManifest.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor,
          repoId: body.repoId,
          sourceBranch: body.sourceBranch,
          inspectRemote: body.inspectRemote,
          trackingIssueNumber: body.trackingIssueNumber,
          humanGateOrTrackerIssueNumbers: body.humanGateOrTrackerIssueNumbers
        });
      }
    );
  }

  if (options.getSdlcBatchManifestUseCase) {
    const getBatchManifest = options.getSdlcBatchManifestUseCase;
    const ManifestParamsSchema = CandidateParamsSchema.extend({
      manifestId: z.string().min(1)
    });

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/batch-manifests',
      async (request) => {
        assertAuthenticatedNonAnonymousActor(request.actor);
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const query = GetSdlcBatchManifestFreshnessQueryDtoSchema.parse(request.query ?? {});
        const manifests = await getBatchManifest.list({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor,
          inspectRemote: query.inspectRemote,
          trackingIssueNumber: query.trackingIssueNumber
        });
        return { manifests };
      }
    );

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/batch-manifests/:manifestId',
      async (request) => {
        assertAuthenticatedNonAnonymousActor(request.actor);
        const { productId, initiativeId, candidateId, manifestId } = ManifestParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const query = GetSdlcBatchManifestFreshnessQueryDtoSchema.parse(request.query ?? {});
        return getBatchManifest.get({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          manifestId: createSdlcBatchManifestId(manifestId),
          actor: request.actor,
          inspectRemote: query.inspectRemote,
          trackingIssueNumber: query.trackingIssueNumber
        });
      }
    );

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/batch-manifests/:manifestId/download',
      async (request, reply) => {
        assertAuthenticatedNonAnonymousActor(request.actor);
        const { productId, initiativeId, candidateId, manifestId } = ManifestParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const downloaded = await getBatchManifest.downloadJson({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          manifestId: createSdlcBatchManifestId(manifestId),
          actor: request.actor
        });
        return reply
          .header('Content-Type', 'application/json; charset=utf-8')
          .header('Content-Disposition', `attachment; filename="${downloaded.filename}"`)
          .header('X-Manifest-Digest', downloaded.record.manifestDigest)
          .header('X-Candidate-Digest', downloaded.record.manifest.candidateDigest)
          .header('X-Package-Digest', downloaded.record.manifest.handoffPackageDigest)
          .send(downloaded.json);
      }
    );
  }
}
