import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { InvalidScopeError } from '@solutions-studio/domain';
import {
  CreateDirectEpicInitiativeRequestSchema,
  EditRoadmapRevisionRequestSchema,
  SelectRoadmapEpicInitiativeRequestSchema
} from '@solutions-studio/contracts';
import type {
  CreateDirectEpicInitiativeUseCase,
  EditRoadmapRevisionUseCase,
  EvaluateRoadmapStalenessUseCase,
  GetInitiativeSelectionUseCase,
  ListRoadmapApprovalAuditsUseCase,
  ListRoadmapInitiativeSelectionsUseCase,
  SelectRoadmapEpicInitiativeUseCase
} from '../../application/use-cases/roadmap/RoadmapReviewUseCases.js';

export interface RoadmapReviewRoutesOptions {
  readonly evaluateRoadmapStalenessUseCase: EvaluateRoadmapStalenessUseCase;
  readonly editRoadmapRevisionUseCase: EditRoadmapRevisionUseCase;
  readonly listRoadmapApprovalAuditsUseCase: ListRoadmapApprovalAuditsUseCase;
  readonly selectRoadmapEpicInitiativeUseCase: SelectRoadmapEpicInitiativeUseCase;
  readonly listRoadmapInitiativeSelectionsUseCase: ListRoadmapInitiativeSelectionsUseCase;
  readonly getInitiativeSelectionUseCase: GetInitiativeSelectionUseCase;
  readonly createDirectEpicInitiativeUseCase: CreateDirectEpicInitiativeUseCase;
}

const ProductParamsSchema = z.object({ productId: z.string().min(1) });
const RevisionParamsSchema = z.object({
  productId: z.string().min(1),
  revisionId: z.string().min(1)
});
const EpicParamsSchema = z.object({
  productId: z.string().min(1),
  revisionId: z.string().min(1),
  epicId: z.string().min(1)
});
const InitiativeParamsSchema = z.object({
  productId: z.string().min(1),
  initiativeId: z.string().min(1)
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

export async function roadmapReviewRoutes(
  app: FastifyInstance,
  options: RoadmapReviewRoutesOptions
): Promise<void> {
  app.get('/api/products/:productId/roadmap/revisions/:revisionId/staleness', async (request) => {
    const { productId, revisionId } = RevisionParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const staleness = await options.evaluateRoadmapStalenessUseCase.execute(
      request.actor!,
      productId,
      revisionId
    );
    return { staleness };
  });

  app.post('/api/products/:productId/roadmap/revisions/:revisionId/edit', async (request) => {
    const { productId, revisionId } = RevisionParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const body = EditRoadmapRevisionRequestSchema.parse(request.body ?? {});
    return options.editRoadmapRevisionUseCase.execute(request.actor!, productId, revisionId, body);
  });

  app.get('/api/products/:productId/roadmap/approvals', async (request) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const approvals = await options.listRoadmapApprovalAuditsUseCase.execute(
      request.actor!,
      productId
    );
    return { approvals };
  });

  app.post(
    '/api/products/:productId/roadmap/revisions/:revisionId/epics/:epicId/select-initiative',
    async (request, reply) => {
      const { productId, revisionId, epicId } = EpicParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = SelectRoadmapEpicInitiativeRequestSchema.parse(request.body ?? {});
      const result = await options.selectRoadmapEpicInitiativeUseCase.execute(
        request.actor!,
        productId,
        revisionId,
        epicId,
        body
      );
      return reply.status(result.reusedExistingInitiative ? 200 : 201).send(result);
    }
  );

  app.get('/api/products/:productId/roadmap/selections', async (request) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const selections = await options.listRoadmapInitiativeSelectionsUseCase.execute(
      request.actor!,
      productId
    );
    return { selections };
  });

  app.get('/api/products/:productId/initiatives/:initiativeId/selection', async (request) => {
    const { productId, initiativeId } = InitiativeParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    return options.getInitiativeSelectionUseCase.execute(request.actor!, productId, initiativeId);
  });

  app.post('/api/products/:productId/initiatives/direct-epic', async (request, reply) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const body = CreateDirectEpicInitiativeRequestSchema.parse(request.body ?? {});
    const result = await options.createDirectEpicInitiativeUseCase.execute(
      request.actor!,
      productId,
      body
    );
    return reply.status(201).send(result);
  });
}
