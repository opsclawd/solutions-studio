import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  AssembleContextRequestDtoSchema,
  ContextOperationTypeSchema
} from '@solutions-studio/contracts';
import { InvalidScopeError } from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../application/ports/identity/IAuthorizationPolicy.js';
import type {
  AssembleProductContextUseCase,
  GetContextManifestUseCase,
  ListContextManifestsUseCase
} from '../../application/use-cases/product/ContextAssemblyUseCases.js';

export interface ContextManifestsRoutesOptions {
  readonly assembleProductContextUseCase: AssembleProductContextUseCase;
  readonly listContextManifestsUseCase: ListContextManifestsUseCase;
  readonly getContextManifestUseCase: GetContextManifestUseCase;
  readonly authorizer?: IAuthorizationPolicy;
}

const ProductParamsSchema = z.object({
  productId: z.string().min(1)
});

const ManifestParamsSchema = z.object({
  productId: z.string().min(1),
  manifestId: z.string().min(1)
});

const ListQuerySchema = z.object({
  initiativeId: z.string().min(1).optional(),
  operationType: ContextOperationTypeSchema.optional(),
  limit: z.coerce.number().int().positive().max(100).optional()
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

export async function contextManifestsRoutes(
  app: FastifyInstance,
  options: ContextManifestsRoutesOptions
): Promise<void> {
  app.post('/api/products/:productId/context/preview', async (request, reply) => {
    const params = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, params.productId);
    const body = AssembleContextRequestDtoSchema.parse(request.body ?? {});
    const result = await options.assembleProductContextUseCase.execute({
      productId: params.productId,
      request: body,
      actorId: request.actor?.id ?? 'operator',
      persist: false
    });
    return reply.status(200).send(result);
  });

  app.post('/api/products/:productId/context-manifests', async (request, reply) => {
    if (options.authorizer) {
      options.authorizer.authorize(request.actor!, 'product:manage');
    }
    const params = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, params.productId);
    const body = AssembleContextRequestDtoSchema.parse(request.body ?? {});
    const result = await options.assembleProductContextUseCase.execute({
      productId: params.productId,
      request: body,
      actorId: request.actor?.id ?? 'operator',
      persist: true
    });
    return reply.status(201).send(result);
  });

  app.get('/api/products/:productId/context-manifests', async (request, reply) => {
    const params = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, params.productId);
    const query = ListQuerySchema.parse(request.query ?? {});
    const items = await options.listContextManifestsUseCase.execute({
      productId: params.productId,
      filter: {
        ...(query.initiativeId !== undefined ? { initiativeId: query.initiativeId } : {}),
        ...(query.operationType !== undefined ? { operationType: query.operationType } : {}),
        ...(query.limit !== undefined ? { limit: query.limit } : {})
      }
    });
    return reply.status(200).send({ items });
  });

  app.get('/api/products/:productId/context-manifests/:manifestId', async (request, reply) => {
    const params = ManifestParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, params.productId);
    const result = await options.getContextManifestUseCase.execute({
      productId: params.productId,
      manifestId: params.manifestId
    });
    return reply.status(200).send(result);
  });
}
