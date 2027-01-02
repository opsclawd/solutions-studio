import type { FastifyInstance } from 'fastify';
import {
  createEpicCompilationCandidateId,
  createEpicConditionalArtifactPlanRevisionId,
  createInitiativeId,
  createProductId
} from '@solutions-studio/domain';
import {
  ApplyArtifactApplicabilityOverrideRequestDtoSchema,
  ApproveEpicConditionalArtifactPlanRequestDtoSchema,
  CompileEpicConditionalArtifactsRequestDtoSchema
} from '@solutions-studio/contracts';
import { isAsyncOperationRequested } from '../../asyncOperationRegistry.js';
import {
  assertHeaderProductMatchesPath,
  CandidateParamsSchema,
  CandidateRevisionParamsSchema,
  type EpicCompilationRoutesOptions
} from './shared.js';

export function registerEpicConditionalArtifactRoutes(
  app: FastifyInstance,
  options: EpicCompilationRoutesOptions
): void {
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
          CandidateRevisionParamsSchema.parse(request.params);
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
}
