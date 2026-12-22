import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  createFeatureExtractionRunId,
  createFeatureOverlapId,
  InvalidScopeError
} from '@solutions-studio/domain';
import {
  ArchiveFeatureRequestDtoSchema,
  CreateFeatureRequestDtoSchema,
  EditFeatureRequestDtoSchema,
  ListFeatureOverlapsQueryDtoSchema,
  ListFeaturesQueryDtoSchema,
  ResolveFeatureOverlapRequestDtoSchema,
  StartFeatureExtractionRequestDtoSchema,
  TransitionFeatureLifecycleRequestDtoSchema
} from '@solutions-studio/contracts';
import type {
  GetFeatureExtractionRunUseCase,
  ListFeatureExtractionRunsUseCase,
  StartFeatureInventoryExtractionUseCase
} from '../../application/use-cases/roadmap/FeatureInventoryExtractionUseCases.js';
import type {
  ArchiveFeatureUseCase,
  CreateManualFeatureUseCase,
  EditFeatureUseCase,
  GetFeatureUseCase,
  ListFeatureOverlapsUseCase,
  ListFeatureRevisionsUseCase,
  ListFeaturesUseCase,
  ResolveFeatureEvidenceUseCase,
  ResolveFeatureOverlapUseCase,
  TransitionFeatureLifecycleUseCase
} from '../../application/use-cases/roadmap/FeatureInventoryUseCases.js';

export interface FeatureInventoryRoutesOptions {
  readonly startFeatureExtractionUseCase: StartFeatureInventoryExtractionUseCase;
  readonly listFeatureExtractionRunsUseCase: ListFeatureExtractionRunsUseCase;
  readonly getFeatureExtractionRunUseCase: GetFeatureExtractionRunUseCase;
  readonly listFeaturesUseCase: ListFeaturesUseCase;
  readonly getFeatureUseCase: GetFeatureUseCase;
  readonly listFeatureRevisionsUseCase: ListFeatureRevisionsUseCase;
  readonly createManualFeatureUseCase: CreateManualFeatureUseCase;
  readonly editFeatureUseCase: EditFeatureUseCase;
  readonly transitionFeatureLifecycleUseCase: TransitionFeatureLifecycleUseCase;
  readonly archiveFeatureUseCase: ArchiveFeatureUseCase;
  readonly resolveFeatureEvidenceUseCase: ResolveFeatureEvidenceUseCase;
  readonly listFeatureOverlapsUseCase: ListFeatureOverlapsUseCase;
  readonly resolveFeatureOverlapUseCase: ResolveFeatureOverlapUseCase;
}

const ProductParamsSchema = z.object({ productId: z.string().min(1) });
const FeatureParamsSchema = z.object({
  productId: z.string().min(1),
  featureId: z.string().min(1)
});
const RunParamsSchema = z.object({ productId: z.string().min(1), runId: z.string().min(1) });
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

export async function featureInventoryRoutes(
  fastify: FastifyInstance,
  options: FeatureInventoryRoutesOptions
): Promise<void> {
  fastify.post('/api/products/:productId/feature-inventory/extract', async (request, reply) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const body = StartFeatureExtractionRequestDtoSchema.parse(request.body ?? {});
    const result = await options.startFeatureExtractionUseCase.execute({
      productId,
      request: body,
      actor: request.actor!
    });
    return reply.status(202).send(result);
  });

  fastify.get(
    '/api/products/:productId/feature-inventory/extraction-runs',
    async (request, reply) => {
      const { productId } = ProductParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const runs = await options.listFeatureExtractionRunsUseCase.execute({
        productId,
        actor: request.actor!
      });
      return reply.status(200).send({ runs });
    }
  );

  fastify.get(
    '/api/products/:productId/feature-inventory/extraction-runs/:runId',
    async (request, reply) => {
      const { productId, runId } = RunParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const run = await options.getFeatureExtractionRunUseCase.execute({
        productId,
        runId: createFeatureExtractionRunId(runId),
        actor: request.actor!
      });
      return reply.status(200).send(run);
    }
  );

  fastify.get('/api/products/:productId/feature-inventory/overlaps', async (request, reply) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const query = ListFeatureOverlapsQueryDtoSchema.parse(request.query ?? {});
    const overlaps = await options.listFeatureOverlapsUseCase.execute({
      productId,
      query,
      actor: request.actor!
    });
    return reply.status(200).send({ overlaps });
  });

  fastify.post(
    '/api/products/:productId/feature-inventory/overlaps/:overlapId/resolve',
    async (request, reply) => {
      const { productId, overlapId } = OverlapParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = ResolveFeatureOverlapRequestDtoSchema.parse(request.body ?? {});
      const resolved = await options.resolveFeatureOverlapUseCase.execute({
        productId,
        overlapId: createFeatureOverlapId(overlapId),
        request: body,
        actor: request.actor!
      });
      return reply.status(200).send(resolved);
    }
  );

  fastify.get('/api/products/:productId/feature-inventory', async (request, reply) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const query = ListFeaturesQueryDtoSchema.parse(request.query ?? {});
    const features = await options.listFeaturesUseCase.execute({
      productId,
      query,
      actor: request.actor!
    });
    return reply.status(200).send({ features });
  });

  fastify.post('/api/products/:productId/feature-inventory', async (request, reply) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const body = CreateFeatureRequestDtoSchema.parse(request.body ?? {});
    const created = await options.createManualFeatureUseCase.execute({
      productId,
      request: body,
      actor: request.actor!
    });
    return reply.status(201).send(created);
  });

  fastify.get('/api/products/:productId/feature-inventory/:featureId', async (request, reply) => {
    const { productId, featureId } = FeatureParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const feature = await options.getFeatureUseCase.execute({
      productId,
      featureId,
      actor: request.actor!
    });
    return reply.status(200).send(feature);
  });

  fastify.patch('/api/products/:productId/feature-inventory/:featureId', async (request, reply) => {
    const { productId, featureId } = FeatureParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const body = EditFeatureRequestDtoSchema.parse(request.body ?? {});
    const updated = await options.editFeatureUseCase.execute({
      productId,
      featureId,
      request: body,
      actor: request.actor!
    });
    return reply.status(200).send(updated);
  });

  fastify.get(
    '/api/products/:productId/feature-inventory/:featureId/revisions',
    async (request, reply) => {
      const { productId, featureId } = FeatureParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const revisions = await options.listFeatureRevisionsUseCase.execute({
        productId,
        featureId,
        actor: request.actor!
      });
      return reply.status(200).send({ revisions });
    }
  );

  fastify.post(
    '/api/products/:productId/feature-inventory/:featureId/lifecycle',
    async (request, reply) => {
      const { productId, featureId } = FeatureParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = TransitionFeatureLifecycleRequestDtoSchema.parse(request.body ?? {});
      const updated = await options.transitionFeatureLifecycleUseCase.execute({
        productId,
        featureId,
        request: body,
        actor: request.actor!
      });
      return reply.status(200).send(updated);
    }
  );

  fastify.post(
    '/api/products/:productId/feature-inventory/:featureId/archive',
    async (request, reply) => {
      const { productId, featureId } = FeatureParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = ArchiveFeatureRequestDtoSchema.parse(request.body ?? {});
      const item = await options.archiveFeatureUseCase.execute({
        productId,
        featureId,
        request: body,
        actor: request.actor!
      });
      return reply.status(200).send(item);
    }
  );

  fastify.get(
    '/api/products/:productId/feature-inventory/:featureId/evidence',
    async (request, reply) => {
      const { productId, featureId } = FeatureParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const evidenceLinks = await options.resolveFeatureEvidenceUseCase.execute({
        productId,
        featureId,
        actor: request.actor!
      });
      return reply.status(200).send({ evidenceLinks });
    }
  );
}
