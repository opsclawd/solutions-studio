import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { InvalidScopeError } from '@solutions-studio/domain';
import {
  ApproveRoadmapRevisionRequestSchema,
  StartRoadmapGenerationRequestSchema
} from '@solutions-studio/contracts';
import type {
  ApproveRoadmapRevisionUseCase,
  GetProductRoadmapUseCase,
  GetRoadmapEpicGraphUseCase,
  GetRoadmapGenerationRunUseCase,
  GetRoadmapRevisionUseCase,
  ListRoadmapGenerationRunsUseCase,
  ListRoadmapRevisionsUseCase,
  StartRoadmapGenerationUseCase
} from '../../application/use-cases/roadmap/RoadmapGenerationUseCases.js';

export interface RoadmapGenerationRoutesOptions {
  readonly startRoadmapGenerationUseCase: StartRoadmapGenerationUseCase;
  readonly listRoadmapGenerationRunsUseCase: ListRoadmapGenerationRunsUseCase;
  readonly getRoadmapGenerationRunUseCase: GetRoadmapGenerationRunUseCase;
  readonly getProductRoadmapUseCase: GetProductRoadmapUseCase;
  readonly listRoadmapRevisionsUseCase: ListRoadmapRevisionsUseCase;
  readonly getRoadmapRevisionUseCase: GetRoadmapRevisionUseCase;
  readonly getRoadmapEpicGraphUseCase: GetRoadmapEpicGraphUseCase;
  readonly approveRoadmapRevisionUseCase: ApproveRoadmapRevisionUseCase;
}

const ProductParamsSchema = z.object({ productId: z.string().min(1) });
const RunParamsSchema = z.object({ productId: z.string().min(1), runId: z.string().min(1) });
const RevisionParamsSchema = z.object({
  productId: z.string().min(1),
  revisionId: z.string().min(1)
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

export async function roadmapGenerationRoutes(
  app: FastifyInstance,
  options: RoadmapGenerationRoutesOptions
): Promise<void> {
  app.post('/api/products/:productId/roadmap/generate', async (request, reply) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const body = StartRoadmapGenerationRequestSchema.parse(request.body ?? {});
    const job = await options.startRoadmapGenerationUseCase.execute(
      request.actor!,
      productId,
      body
    );
    return reply.status(202).send({
      jobId: job.id,
      status: job.status
    });
  });

  app.get('/api/products/:productId/roadmap/runs', async (request) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const runs = await options.listRoadmapGenerationRunsUseCase.execute(request.actor!, productId);
    return { runs };
  });

  app.get('/api/products/:productId/roadmap/runs/:runId', async (request) => {
    const { productId, runId } = RunParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const run = await options.getRoadmapGenerationRunUseCase.execute(
      request.actor!,
      productId,
      runId
    );
    return { run };
  });

  app.get('/api/products/:productId/roadmap', async (request) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    return options.getProductRoadmapUseCase.execute(request.actor!, productId);
  });

  app.get('/api/products/:productId/roadmap/revisions', async (request) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const revisions = await options.listRoadmapRevisionsUseCase.execute(request.actor!, productId);
    return { revisions };
  });

  app.get('/api/products/:productId/roadmap/revisions/:revisionId', async (request) => {
    const { productId, revisionId } = RevisionParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const revision = await options.getRoadmapRevisionUseCase.execute(
      request.actor!,
      productId,
      revisionId
    );
    return { revision };
  });

  app.get('/api/products/:productId/roadmap/revisions/:revisionId/graph', async (request) => {
    const { productId, revisionId } = RevisionParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    return options.getRoadmapEpicGraphUseCase.execute(request.actor!, productId, revisionId);
  });

  app.post('/api/products/:productId/roadmap/revisions/:revisionId/approve', async (request) => {
    const { productId, revisionId } = RevisionParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const body = ApproveRoadmapRevisionRequestSchema.parse(request.body ?? {});
    return options.approveRoadmapRevisionUseCase.execute(
      request.actor!,
      productId,
      revisionId,
      body
    );
  });
}
