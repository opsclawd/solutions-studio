import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  DiscoverySessionStatusSchema,
  StartDiscoverySessionRequestDtoSchema
} from '@solutions-studio/contracts';
import { InvalidScopeError } from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../application/ports/identity/IAuthorizationPolicy.js';
import type {
  GetDiscoverySessionUseCase,
  ListDiscoverySessionsUseCase,
  StartDiscoverySessionUseCase
} from '../../application/use-cases/discovery/DiscoverySessionUseCases.js';

export interface DiscoverySessionsRoutesOptions {
  readonly startDiscoverySessionUseCase: StartDiscoverySessionUseCase;
  readonly listDiscoverySessionsUseCase: ListDiscoverySessionsUseCase;
  readonly getDiscoverySessionUseCase: GetDiscoverySessionUseCase;
  readonly authorizer?: IAuthorizationPolicy;
}

const ProductParamsSchema = z.object({
  productId: z.string().min(1)
});

const SessionParamsSchema = z.object({
  productId: z.string().min(1),
  sessionId: z.string().min(1)
});

const ListQuerySchema = z.object({
  initiativeId: z.string().min(1).optional(),
  status: DiscoverySessionStatusSchema.optional(),
  limit: z.coerce.number().int().positive().max(200).optional()
});

function readOptionalHeader(request: FastifyRequest, headerName: string): string | undefined {
  const raw = request.headers[headerName];
  if (raw === undefined) {
    return undefined;
  }
  if (Array.isArray(raw)) {
    throw new InvalidScopeError(`Multiple values provided for header '${headerName}'`);
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new InvalidScopeError(`Header '${headerName}' must not be empty`);
  }
  return trimmed;
}

function assertHeaderProductMatchesPath(request: FastifyRequest, productId: string): void {
  const headerProductId = readOptionalHeader(request, 'x-product-id');
  if (headerProductId !== undefined && headerProductId !== productId) {
    throw new InvalidScopeError(
      `X-Product-Id header ('${headerProductId}') does not match route productId ('${productId}')`
    );
  }
}

export async function discoverySessionsRoutes(
  app: FastifyInstance,
  options: DiscoverySessionsRoutesOptions
): Promise<void> {
  app.post('/api/products/:productId/discovery-sessions', async (request, reply) => {
    if (options.authorizer) {
      options.authorizer.authorize(request.actor!, 'product:manage');
    }
    const params = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, params.productId);
    const body = StartDiscoverySessionRequestDtoSchema.parse(request.body ?? {});
    const result = await options.startDiscoverySessionUseCase.execute({
      productId: params.productId,
      ...(body.initiativeId !== undefined ? { initiativeId: body.initiativeId } : {}),
      title: body.title,
      featureIntentSummary: body.featureIntentSummary,
      ...(body.contextManifestId !== undefined
        ? { contextManifestId: body.contextManifestId }
        : {}),
      ...(body.idempotencyKey !== undefined ? { idempotencyKey: body.idempotencyKey } : {}),
      actor: request.actor!
    });
    return reply.status(result.idempotentReplay ? 200 : 201).send(result);
  });

  app.get('/api/products/:productId/discovery-sessions', async (request, reply) => {
    const params = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, params.productId);
    const query = ListQuerySchema.parse(request.query ?? {});
    const sessions = await options.listDiscoverySessionsUseCase.execute({
      productId: params.productId,
      ...(query.initiativeId !== undefined ? { initiativeId: query.initiativeId } : {}),
      ...(query.status !== undefined ? { status: query.status } : {}),
      ...(query.limit !== undefined ? { limit: query.limit } : {})
    });
    return reply.status(200).send({ sessions });
  });

  app.get('/api/products/:productId/discovery-sessions/:sessionId', async (request, reply) => {
    const params = SessionParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, params.productId);
    const detail = await options.getDiscoverySessionUseCase.execute({
      productId: params.productId,
      sessionId: params.sessionId
    });
    return reply.status(200).send(detail);
  });
}
