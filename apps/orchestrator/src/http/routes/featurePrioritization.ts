import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  BUSINESS_GOAL_LIFECYCLE_STATES,
  InvalidScopeError,
  PRIORITY_CONFLICT_STATUSES
} from '@solutions-studio/domain';
import {
  ArchiveBusinessGoalRequestSchema,
  CreateBusinessGoalRequestSchema,
  CreateFeatureDependencyEdgeRequestSchema,
  DeferFeaturePriorityRequestSchema,
  OverrideFeaturePriorityOrderRequestSchema,
  RecordProductFounderDecisionRequestSchema,
  ResolvePriorityConflictRequestSchema,
  ReviewFeatureDependencyEdgeRequestSchema,
  ReviewFeaturePriorityRequestSchema,
  StartFeaturePrioritizationRequestSchema,
  UpdateBusinessGoalRequestSchema
} from '@solutions-studio/contracts';
import type {
  ArchiveBusinessGoalUseCase,
  CreateBusinessGoalUseCase,
  DeferFeaturePriorityUseCase,
  GetFeatureDependencyGraphUseCase,
  GetFeaturePriorityUseCase,
  GetPriorityProposalRunUseCase,
  ListBusinessGoalsUseCase,
  ListFeaturePrioritiesUseCase,
  ListFeaturePriorityRevisionsUseCase,
  ListPriorityConflictsUseCase,
  ListPriorityProposalRunsUseCase,
  ListProductDecisionProposalsUseCase,
  ListProductFounderDecisionsUseCase,
  ManageFeatureDependencyEdgeUseCase,
  OverrideFeaturePriorityOrderUseCase,
  RecordProductFounderDecisionUseCase,
  ResolvePriorityConflictUseCase,
  ReviewFeaturePriorityUseCase,
  StartFeaturePrioritizationUseCase,
  UpdateBusinessGoalUseCase
} from '../../application/use-cases/roadmap/FeaturePrioritizationUseCases.js';

export interface FeaturePrioritizationRoutesOptions {
  readonly createBusinessGoalUseCase: CreateBusinessGoalUseCase;
  readonly listBusinessGoalsUseCase: ListBusinessGoalsUseCase;
  readonly updateBusinessGoalUseCase: UpdateBusinessGoalUseCase;
  readonly archiveBusinessGoalUseCase: ArchiveBusinessGoalUseCase;
  readonly startFeaturePrioritizationUseCase: StartFeaturePrioritizationUseCase;
  readonly listPriorityProposalRunsUseCase: ListPriorityProposalRunsUseCase;
  readonly getPriorityProposalRunUseCase: GetPriorityProposalRunUseCase;
  readonly listFeaturePrioritiesUseCase: ListFeaturePrioritiesUseCase;
  readonly getFeaturePriorityUseCase: GetFeaturePriorityUseCase;
  readonly listFeaturePriorityRevisionsUseCase: ListFeaturePriorityRevisionsUseCase;
  readonly reviewFeaturePriorityUseCase: ReviewFeaturePriorityUseCase;
  readonly overrideFeaturePriorityOrderUseCase: OverrideFeaturePriorityOrderUseCase;
  readonly deferFeaturePriorityUseCase: DeferFeaturePriorityUseCase;
  readonly getFeatureDependencyGraphUseCase: GetFeatureDependencyGraphUseCase;
  readonly manageFeatureDependencyEdgeUseCase: ManageFeatureDependencyEdgeUseCase;
  readonly listPriorityConflictsUseCase: ListPriorityConflictsUseCase;
  readonly resolvePriorityConflictUseCase: ResolvePriorityConflictUseCase;
  readonly listProductDecisionProposalsUseCase: ListProductDecisionProposalsUseCase;
  readonly recordProductFounderDecisionUseCase: RecordProductFounderDecisionUseCase;
  readonly listProductFounderDecisionsUseCase: ListProductFounderDecisionsUseCase;
}

const ProductParamsSchema = z.object({ productId: z.string().min(1) });
const GoalParamsSchema = z.object({ productId: z.string().min(1), goalId: z.string().min(1) });
const RunParamsSchema = z.object({ productId: z.string().min(1), runId: z.string().min(1) });
const FeatureParamsSchema = z.object({
  productId: z.string().min(1),
  featureId: z.string().min(1)
});
const EdgeParamsSchema = z.object({ productId: z.string().min(1), edgeId: z.string().min(1) });
const ConflictParamsSchema = z.object({
  productId: z.string().min(1),
  conflictId: z.string().min(1)
});
const ProposalParamsSchema = z.object({
  productId: z.string().min(1),
  proposalId: z.string().min(1)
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

export async function featurePrioritizationRoutes(
  app: FastifyInstance,
  options: FeaturePrioritizationRoutesOptions
): Promise<void> {
  // --- Business Goals ---
  app.post('/api/products/:productId/business-goals', async (request, reply) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const body = CreateBusinessGoalRequestSchema.parse(request.body ?? {});
    const goal = await options.createBusinessGoalUseCase.execute(request.actor!, productId, body);
    return reply.status(201).send({ goal });
  });

  app.get('/api/products/:productId/business-goals', async (request, reply) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const query = z
      .object({ lifecycleState: z.enum(BUSINESS_GOAL_LIFECYCLE_STATES).optional() })
      .parse(request.query ?? {});
    const goals = await options.listBusinessGoalsUseCase.execute(
      request.actor!,
      productId,
      query.lifecycleState
    );
    return reply.status(200).send({ goals });
  });

  app.patch('/api/products/:productId/business-goals/:goalId', async (request, reply) => {
    const { productId, goalId } = GoalParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const body = UpdateBusinessGoalRequestSchema.parse(request.body ?? {});
    const goal = await options.updateBusinessGoalUseCase.execute(
      request.actor!,
      productId,
      goalId,
      body
    );
    return reply.status(200).send({ goal });
  });

  app.delete('/api/products/:productId/business-goals/:goalId', async (request, reply) => {
    const { productId, goalId } = GoalParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const body = ArchiveBusinessGoalRequestSchema.parse(request.body ?? {});
    const goal = await options.archiveBusinessGoalUseCase.execute(
      request.actor!,
      productId,
      goalId,
      body
    );
    return reply.status(200).send({ goal });
  });

  // --- Prioritization Runs ---
  app.post('/api/products/:productId/prioritization/run', async (request, reply) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const body = StartFeaturePrioritizationRequestSchema.parse(request.body ?? {});
    const job = await options.startFeaturePrioritizationUseCase.execute(
      request.actor!,
      productId,
      body
    );
    return reply.status(202).send({ jobId: job.id, status: job.status });
  });

  app.get('/api/products/:productId/prioritization/runs', async (request, reply) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const runs = await options.listPriorityProposalRunsUseCase.execute(request.actor!, productId);
    return reply.status(200).send({ runs });
  });

  app.get('/api/products/:productId/prioritization/runs/:runId', async (request, reply) => {
    const { productId, runId } = RunParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const run = await options.getPriorityProposalRunUseCase.execute(
      request.actor!,
      productId,
      runId
    );
    return reply.status(200).send({ run });
  });

  // --- Feature Priorities ---
  app.get('/api/products/:productId/prioritization/features', async (request, reply) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const priorities = await options.listFeaturePrioritiesUseCase.execute(
      request.actor!,
      productId
    );
    return reply.status(200).send({ priorities });
  });

  app.get('/api/products/:productId/prioritization/features/:featureId', async (request, reply) => {
    const { productId, featureId } = FeatureParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const priority = await options.getFeaturePriorityUseCase.execute(
      request.actor!,
      productId,
      featureId
    );
    return reply.status(200).send(priority);
  });

  app.get(
    '/api/products/:productId/prioritization/features/:featureId/revisions',
    async (request, reply) => {
      const { productId, featureId } = FeatureParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const result = await options.listFeaturePriorityRevisionsUseCase.execute(
        request.actor!,
        productId,
        featureId
      );
      return reply.status(200).send(result);
    }
  );

  app.post(
    '/api/products/:productId/prioritization/features/:featureId/review',
    async (request, reply) => {
      const { productId, featureId } = FeatureParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = ReviewFeaturePriorityRequestSchema.parse(request.body ?? {});
      const result = await options.reviewFeaturePriorityUseCase.execute(
        request.actor!,
        productId,
        featureId,
        body
      );
      return reply.status(200).send(result);
    }
  );

  app.post('/api/products/:productId/prioritization/override-order', async (request, reply) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const body = OverrideFeaturePriorityOrderRequestSchema.parse(request.body ?? {});
    const result = await options.overrideFeaturePriorityOrderUseCase.execute(
      request.actor!,
      productId,
      body
    );
    return reply.status(200).send(result);
  });

  app.post(
    '/api/products/:productId/prioritization/features/:featureId/defer',
    async (request, reply) => {
      const { productId, featureId } = FeatureParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = DeferFeaturePriorityRequestSchema.parse(request.body ?? {});
      const result = await options.deferFeaturePriorityUseCase.execute(
        request.actor!,
        productId,
        featureId,
        body
      );
      return reply.status(200).send(result);
    }
  );

  // --- Dependency Graph & Edges ---
  app.get('/api/products/:productId/prioritization/dependency-graph', async (request, reply) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const graph = await options.getFeatureDependencyGraphUseCase.execute(request.actor!, productId);
    return reply.status(200).send(graph);
  });

  app.post('/api/products/:productId/prioritization/dependencies', async (request, reply) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const body = CreateFeatureDependencyEdgeRequestSchema.parse(request.body ?? {});
    const edge = await options.manageFeatureDependencyEdgeUseCase.createEdge(
      request.actor!,
      productId,
      body
    );
    return reply.status(201).send({ edge });
  });

  app.post(
    '/api/products/:productId/prioritization/dependencies/:edgeId/review',
    async (request, reply) => {
      const { productId, edgeId } = EdgeParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = ReviewFeatureDependencyEdgeRequestSchema.parse(request.body ?? {});
      const edge = await options.manageFeatureDependencyEdgeUseCase.reviewEdge(
        request.actor!,
        productId,
        edgeId,
        body
      );
      return reply.status(200).send({ edge });
    }
  );

  app.get(
    '/api/products/:productId/prioritization/dependencies/:edgeId/revisions',
    async (request, reply) => {
      const { productId, edgeId } = EdgeParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const revisions = await options.manageFeatureDependencyEdgeUseCase.listEdgeRevisions(
        request.actor!,
        productId,
        edgeId
      );
      return reply.status(200).send({ revisions });
    }
  );

  // --- Conflicts ---
  app.get('/api/products/:productId/prioritization/conflicts', async (request, reply) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const query = z
      .object({ status: z.enum(PRIORITY_CONFLICT_STATUSES).optional() })
      .parse(request.query ?? {});
    const conflicts = await options.listPriorityConflictsUseCase.execute(
      request.actor!,
      productId,
      query.status
    );
    return reply.status(200).send({ conflicts });
  });

  app.post(
    '/api/products/:productId/prioritization/conflicts/:conflictId/resolve',
    async (request, reply) => {
      const { productId, conflictId } = ConflictParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = ResolvePriorityConflictRequestSchema.parse(request.body ?? {});
      const conflict = await options.resolvePriorityConflictUseCase.execute(
        request.actor!,
        productId,
        conflictId,
        body
      );
      return reply.status(200).send({ conflict });
    }
  );

  // --- Product-Scoped Decision Queue ---
  app.get('/api/products/:productId/decisions/proposals', async (request, reply) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const query = z
      .object({
        includeHistory: z
          .enum(['true', 'false'])
          .optional()
          .transform((v) => v === 'true')
      })
      .parse(request.query ?? {});
    const result = await options.listProductDecisionProposalsUseCase.execute(
      request.actor!,
      productId,
      query.includeHistory
    );
    return reply.status(200).send(result);
  });

  app.post(
    '/api/products/:productId/decisions/proposals/:proposalId/decide',
    async (request, reply) => {
      const { productId, proposalId } = ProposalParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = RecordProductFounderDecisionRequestSchema.parse(request.body ?? {});
      const result = await options.recordProductFounderDecisionUseCase.execute(
        request.actor!,
        productId,
        proposalId,
        body
      );
      return reply.status(200).send(result);
    }
  );

  app.get('/api/products/:productId/decisions', async (request, reply) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const decisions = await options.listProductFounderDecisionsUseCase.execute(
      request.actor!,
      productId
    );
    return reply.status(200).send({ decisions });
  });
}
