import type { FastifyInstance } from 'fastify';
import {
  ApproveEpicArchitectureFoundationRequestDtoSchema,
  ApproveEpicBehavioralSpecRequestDtoSchema,
  CancelEpicCompilationRequestDtoSchema,
  CompileEpicArchitectureFoundationRequestDtoSchema,
  CompileEpicBehavioralSpecRequestDtoSchema,
  RecordGreenfieldSeedEvidenceRequestDtoSchema,
  RefreshAndResumeEpicCompilationRequestDtoSchema,
  RetryEpicCompilationRequestDtoSchema,
  StartEpicCompilationRequestDtoSchema
} from '@solutions-studio/contracts';
import { isAsyncOperationRequested } from '../../asyncOperationRegistry.js';
import {
  assertHeaderProductMatchesPath,
  CandidateParamsSchema,
  CandidateRevisionParamsSchema,
  InitiativeParamsSchema,
  type EpicCompilationRoutesOptions
} from './shared.js';

export function registerEpicCandidateRoutes(
  app: FastifyInstance,
  options: EpicCompilationRoutesOptions
): void {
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
          CandidateRevisionParamsSchema.parse(request.params);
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
          CandidateRevisionParamsSchema.parse(request.params);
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
          CandidateRevisionParamsSchema.parse(request.params);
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
          CandidateRevisionParamsSchema.parse(request.params);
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
}
