import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { InvalidScopeError } from '@solutions-studio/domain';
import {
  GetFeatureAlignmentQueryDtoSchema,
  ListFeatureAlignmentRevisionsQueryDtoSchema,
  ListFeatureAlignmentsQueryDtoSchema,
  ListTrackerOverlapsQueryDtoSchema,
  ResolveTrackerOverlapRequestDtoSchema,
  ReviewFeatureAlignmentRequestDtoSchema,
  StartCapabilityAlignmentRequestDtoSchema
} from '@solutions-studio/contracts';
import type {
  GetCapabilityAlignmentRunUseCase,
  GetFeatureAlignmentUseCase,
  ListCapabilityAlignmentRunsUseCase,
  ListFeatureAlignmentRevisionsUseCase,
  ListFeatureAlignmentsUseCase,
  ListTrackerOverlapsUseCase,
  ResolveTrackerOverlapUseCase,
  ReviewFeatureAlignmentUseCase,
  StartCapabilityAlignmentUseCase
} from '../../application/use-cases/roadmap/CapabilityAlignmentUseCases.js';

export interface CapabilityAlignmentRoutesOptions {
  readonly startCapabilityAlignmentUseCase: StartCapabilityAlignmentUseCase;
  readonly listCapabilityAlignmentRunsUseCase: ListCapabilityAlignmentRunsUseCase;
  readonly getCapabilityAlignmentRunUseCase: GetCapabilityAlignmentRunUseCase;
  readonly listFeatureAlignmentsUseCase: ListFeatureAlignmentsUseCase;
  readonly getFeatureAlignmentUseCase: GetFeatureAlignmentUseCase;
  readonly listFeatureAlignmentRevisionsUseCase: ListFeatureAlignmentRevisionsUseCase;
  readonly reviewFeatureAlignmentUseCase: ReviewFeatureAlignmentUseCase;
  readonly listTrackerOverlapsUseCase: ListTrackerOverlapsUseCase;
  readonly resolveTrackerOverlapUseCase: ResolveTrackerOverlapUseCase;
}

const ProductParamsSchema = z.object({ productId: z.string().min(1) });
const RunParamsSchema = z.object({ productId: z.string().min(1), runId: z.string().min(1) });
const FeatureParamsSchema = z.object({
  productId: z.string().min(1),
  featureId: z.string().min(1)
});
const OverlapParamsSchema = z.object({
  productId: z.string().min(1),
  overlapId: z.string().min(1)
});

function assertHeaderProductMatchesPath(request: FastifyRequest, productId: string): void {
  const raw = request.headers['x-product-id'];
  if (raw === undefined) {
    return;
  }
  if (Array.isArray(raw)) {
    throw new InvalidScopeError("Multiple values provided for header 'x-product-id'");
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new InvalidScopeError("Header 'x-product-id' must not be empty");
  }
  if (trimmed !== productId) {
    throw new InvalidScopeError(
      `Header 'x-product-id' ('${trimmed}') does not match path productId ('${productId}')`
    );
  }
}

export async function capabilityAlignmentRoutes(
  fastify: FastifyInstance,
  options: CapabilityAlignmentRoutesOptions
): Promise<void> {
  fastify.post(
    '/api/products/:productId/feature-inventory/alignment/run',
    async (request, reply) => {
      const { productId } = ProductParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = StartCapabilityAlignmentRequestDtoSchema.parse(request.body ?? {});
      const result = await options.startCapabilityAlignmentUseCase.execute({
        productId,
        request: body,
        actor: request.actor!
      });
      return reply.status(202).send(result);
    }
  );

  fastify.get(
    '/api/products/:productId/feature-inventory/alignment/runs',
    async (request, reply) => {
      const { productId } = ProductParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const runs = await options.listCapabilityAlignmentRunsUseCase.execute({
        productId,
        actor: request.actor!
      });
      return reply.status(200).send({ runs });
    }
  );

  fastify.get(
    '/api/products/:productId/feature-inventory/alignment/runs/:runId',
    async (request, reply) => {
      const { productId, runId } = RunParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const run = await options.getCapabilityAlignmentRunUseCase.execute({
        productId,
        runId,
        actor: request.actor!
      });
      return reply.status(200).send(run);
    }
  );

  fastify.get('/api/products/:productId/feature-inventory/alignments', async (request, reply) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const query = ListFeatureAlignmentsQueryDtoSchema.parse(request.query ?? {});
    const alignments = await options.listFeatureAlignmentsUseCase.execute({
      productId,
      query,
      actor: request.actor!
    });
    return reply.status(200).send({ alignments });
  });

  fastify.get(
    '/api/products/:productId/feature-inventory/:featureId/alignment',
    async (request, reply) => {
      const { productId, featureId } = FeatureParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const query = GetFeatureAlignmentQueryDtoSchema.parse(request.query ?? {});
      const result = await options.getFeatureAlignmentUseCase.execute({
        productId,
        featureId,
        query,
        actor: request.actor!
      });
      return reply.status(200).send(result);
    }
  );

  fastify.get(
    '/api/products/:productId/feature-inventory/:featureId/alignment/revisions',
    async (request, reply) => {
      const { productId, featureId } = FeatureParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const query = ListFeatureAlignmentRevisionsQueryDtoSchema.parse(request.query ?? {});
      const revisions = await options.listFeatureAlignmentRevisionsUseCase.execute({
        productId,
        featureId,
        query,
        actor: request.actor!
      });
      return reply.status(200).send({ revisions });
    }
  );

  fastify.post(
    '/api/products/:productId/feature-inventory/:featureId/alignment/review',
    async (request, reply) => {
      const { productId, featureId } = FeatureParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = ReviewFeatureAlignmentRequestDtoSchema.parse(request.body ?? {});
      const result = await options.reviewFeatureAlignmentUseCase.execute({
        productId,
        featureId,
        request: body,
        actor: request.actor!
      });
      return reply.status(200).send(result);
    }
  );

  fastify.get(
    '/api/products/:productId/feature-inventory/alignment/tracker-overlaps',
    async (request, reply) => {
      const { productId } = ProductParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const query = ListTrackerOverlapsQueryDtoSchema.parse(request.query ?? {});
      const overlaps = await options.listTrackerOverlapsUseCase.execute({
        productId,
        query,
        actor: request.actor!
      });
      return reply.status(200).send({ overlaps });
    }
  );

  fastify.post(
    '/api/products/:productId/feature-inventory/alignment/tracker-overlaps/:overlapId/resolve',
    async (request, reply) => {
      const { productId, overlapId } = OverlapParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = ResolveTrackerOverlapRequestDtoSchema.parse(request.body ?? {});
      const overlap = await options.resolveTrackerOverlapUseCase.execute({
        productId,
        overlapId,
        request: body,
        actor: request.actor!
      });
      return reply.status(200).send(overlap);
    }
  );
}
