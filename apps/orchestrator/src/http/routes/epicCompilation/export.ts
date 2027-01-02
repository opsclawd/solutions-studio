import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  createEpicCompilationCandidateId,
  createEpicExportRunId,
  createInitiativeId,
  createProductId,
  EpicCompilationCandidateNotFoundError,
  EpicExportRunNotFoundError
} from '@solutions-studio/domain';
import {
  ExecuteEpicExportRequestDtoSchema,
  GetEpicExportStalenessQueryDtoSchema,
  PreviewEpicExportRequestDtoSchema
} from '@solutions-studio/contracts';
import {
  assertAuthenticatedNonAnonymousActor,
  assertHeaderProductMatchesPath,
  CandidateParamsSchema,
  type EpicCompilationRoutesOptions
} from './shared.js';

export function registerEpicExportRoutes(
  app: FastifyInstance,
  options: EpicCompilationRoutesOptions
): void {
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
}
