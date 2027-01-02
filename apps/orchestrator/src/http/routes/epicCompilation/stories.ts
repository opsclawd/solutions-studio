import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  createEpicAcceptanceContractRevisionId,
  createEpicCompilationCandidateId,
  createEpicIndependentReviewId,
  createEpicReviewEscalationId,
  createEpicStorySetRevisionId,
  createInitiativeId,
  createProductId
} from '@solutions-studio/domain';
import {
  ApproveEpicCandidateRequestDtoSchema,
  ApproveEpicStorySetRequestDtoSchema,
  CompileEpicAcceptanceContractRequestDtoSchema,
  CompileEpicStorySetRequestDtoSchema,
  ResolveIndependentReviewEscalationRequestDtoSchema,
  RevokeEpicCandidateApprovalRequestDtoSchema,
  RunIndependentEpicReviewRequestDtoSchema
} from '@solutions-studio/contracts';
import { isAsyncOperationRequested } from '../../asyncOperationRegistry.js';
import {
  assertHeaderProductMatchesPath,
  CandidateParamsSchema,
  CandidateRevisionParamsSchema,
  EscalationParamsSchema,
  type EpicCompilationRoutesOptions
} from './shared.js';

export function registerEpicStoryRoutes(
  app: FastifyInstance,
  options: EpicCompilationRoutesOptions
): void {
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
          CandidateRevisionParamsSchema.parse(request.params);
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
          CandidateRevisionParamsSchema.parse(request.params);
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
}
