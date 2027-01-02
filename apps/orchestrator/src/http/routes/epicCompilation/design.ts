import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  createEpicCompilationCandidateId,
  createEpicDesignBriefRevisionId,
  createEpicVisualIntentContractRevisionId,
  createProductId
} from '@solutions-studio/domain';
import {
  ApproveEpicSharedSolutionDesignRequestDtoSchema,
  ApproveEpicVisualIntentContractRequestDtoSchema,
  CompileEpicSharedSolutionDesignRequestDtoSchema,
  GenerateDesignBriefRequestDtoSchema,
  ReconcileEpicDesignRequestDtoSchema,
  ResolveSharedSolutionDesignAssumptionRequestDtoSchema,
  ResolveSharedSolutionDesignConflictRequestDtoSchema,
  TransitionSharedSolutionDesignDecisionRequestDtoSchema,
  UpsertCandidateDesignObservationsRequestDtoSchema
} from '@solutions-studio/contracts';
import { isAsyncOperationRequested } from '../../asyncOperationRegistry.js';
import {
  assertHeaderProductMatchesPath,
  CandidateParamsSchema,
  CandidateRevisionParamsSchema,
  type EpicCompilationRoutesOptions
} from './shared.js';

export function registerEpicDesignRoutes(
  app: FastifyInstance,
  options: EpicCompilationRoutesOptions
): void {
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
        const { productId, initiativeId, candidateId, revisionId } =
          CandidateRevisionParamsSchema.parse(request.params);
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
        const { productId, revisionId } = CandidateRevisionParamsSchema.parse(request.params);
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
        const { productId, revisionId } = CandidateRevisionParamsSchema.parse(request.params);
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
}
