import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { InvalidScopeError } from '@solutions-studio/domain';
import type { IRequirementsRepository } from '../../application/ports/persistence/IRequirementsRepository.js';
import type { AsyncOperationRegistry } from '../asyncOperationRegistry.js';
import { resolveInitiativeRequestScope } from '../scopeResolver.js';

export interface AsyncOperationsRoutesOptions {
  readonly asyncOperationRegistry: AsyncOperationRegistry;
  readonly repository: IRequirementsRepository;
}

const ProductOperationParamsSchema = z.object({
  productId: z.string().trim().min(1),
  operationId: z.string().trim().min(1)
});

const ScopedOperationParamsSchema = z.object({
  operationId: z.string().trim().min(1)
});

export async function asyncOperationsRoutes(
  app: FastifyInstance,
  options: AsyncOperationsRoutesOptions
): Promise<void> {
  app.get('/api/products/:productId/async-operations/:operationId', async (request, reply) => {
    const { productId, operationId } = ProductOperationParamsSchema.parse(request.params);
    const headerRaw = request.headers['x-product-id'];
    const headerProductId = Array.isArray(headerRaw) ? headerRaw[0] : headerRaw;
    if (typeof headerProductId === 'string' && headerProductId.trim() !== productId) {
      throw new InvalidScopeError(
        `Header X-Product-Id '${headerProductId.trim()}' does not match path productId '${productId}'`
      );
    }

    const op = await options.asyncOperationRegistry.get(operationId, productId);
    if (!op) {
      return reply.status(404).send({
        code: 'NOT_FOUND',
        message: `Async operation '${operationId}' not found`
      });
    }
    return reply.status(200).send(op);
  });

  app.get('/api/async-operations/:operationId', async (request, reply) => {
    const { operationId } = ScopedOperationParamsSchema.parse(request.params);
    const scope = await resolveInitiativeRequestScope(request, options.repository, 'read');
    const op = await options.asyncOperationRegistry.get(operationId, scope.productId);
    if (!op) {
      return reply.status(404).send({
        code: 'NOT_FOUND',
        message: `Async operation '${operationId}' not found`
      });
    }
    return reply.status(200).send(op);
  });
}
