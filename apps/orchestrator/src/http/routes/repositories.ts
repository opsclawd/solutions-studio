import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  ArchiveRepositoryRequestDtoSchema,
  RegisterRepositoryRequestDtoSchema,
  SelectInitiativeRepositoryRequestDtoSchema
} from '@solutions-studio/contracts';
import type { IAuthorizationPolicy } from '../../application/ports/identity/IAuthorizationPolicy.js';
import type {
  GetRepositoryUseCase,
  ListRepositoriesUseCase,
  RegisterRepositoryUseCase,
  RemoveRepositoryUseCase,
  VerifyRepositoryUseCase
} from '../../application/use-cases/product/RepositoryUseCases.js';
import type { SelectInitiativeRepositoryUseCase } from '../../application/use-cases/product/InitiativeUseCases.js';

export interface RepositoriesRoutesOptions {
  readonly registerRepositoryUseCase: RegisterRepositoryUseCase;
  readonly listRepositoriesUseCase: ListRepositoriesUseCase;
  readonly getRepositoryUseCase: GetRepositoryUseCase;
  readonly verifyRepositoryUseCase: VerifyRepositoryUseCase;
  readonly removeRepositoryUseCase: RemoveRepositoryUseCase;
  readonly selectInitiativeRepositoryUseCase: SelectInitiativeRepositoryUseCase;
  readonly authorizer?: IAuthorizationPolicy;
}

const ProductParamsSchema = z.object({
  productId: z.string().min(1)
});

const RepositoryParamsSchema = z.object({
  productId: z.string().min(1),
  repositoryId: z.string().min(1)
});

const InitiativeParamsSchema = z.object({
  productId: z.string().min(1),
  initiativeId: z.string().min(1)
});

const ListRepositoriesQuerySchema = z.object({
  includeArchived: z.enum(['true', 'false']).optional()
});

const RegisterRepositoryBodySchema = RegisterRepositoryRequestDtoSchema.omit({ productId: true });

export async function repositoriesRoutes(
  app: FastifyInstance,
  options: RepositoriesRoutesOptions
): Promise<void> {
  app.post('/api/products/:productId/repositories', async (request, reply) => {
    if (options.authorizer) {
      options.authorizer.authorize(request.actor!, 'product:manage');
    }
    const params = ProductParamsSchema.parse(request.params);
    const body = RegisterRepositoryBodySchema.parse(request.body);
    const result = await options.registerRepositoryUseCase.execute({
      id: body.id,
      productId: params.productId,
      provider: body.provider,
      repositorySlug: body.repositorySlug,
      defaultBranch: body.defaultBranch,
      registeredBy: request.actor?.id ?? body.registeredBy ?? 'operator'
    });
    return reply.status(201).send(result);
  });

  app.get('/api/products/:productId/repositories', async (request, reply) => {
    const params = ProductParamsSchema.parse(request.params);
    const query = ListRepositoriesQuerySchema.parse(request.query ?? {});
    const repositories = await options.listRepositoriesUseCase.execute(params.productId, {
      includeArchived: query.includeArchived === 'true'
    });
    return reply.status(200).send({ repositories });
  });

  app.get('/api/products/:productId/repositories/:repositoryId', async (request, reply) => {
    const params = RepositoryParamsSchema.parse(request.params);
    const repository = await options.getRepositoryUseCase.execute(
      params.productId,
      params.repositoryId
    );
    return reply.status(200).send(repository);
  });

  app.post('/api/products/:productId/repositories/:repositoryId/verify', async (request, reply) => {
    if (options.authorizer) {
      options.authorizer.authorize(request.actor!, 'product:manage');
    }
    const params = RepositoryParamsSchema.parse(request.params);
    const result = await options.verifyRepositoryUseCase.execute({
      productId: params.productId,
      repositoryId: params.repositoryId
    });
    return reply.status(200).send(result);
  });

  app.delete('/api/products/:productId/repositories/:repositoryId', async (request, reply) => {
    if (options.authorizer) {
      options.authorizer.authorize(request.actor!, 'product:manage');
    }
    const params = RepositoryParamsSchema.parse(request.params);
    const body = ArchiveRepositoryRequestDtoSchema.parse(request.body ?? {});
    const repository = await options.removeRepositoryUseCase.execute({
      productId: params.productId,
      repositoryId: params.repositoryId,
      archivedBy: request.actor?.id ?? body.archivedBy ?? 'operator',
      rationale: body.rationale
    });
    return reply.status(200).send(repository);
  });

  app.put(
    '/api/products/:productId/initiatives/:initiativeId/repository',
    async (request, reply) => {
      if (options.authorizer) {
        options.authorizer.authorize(request.actor!, 'product:manage');
      }
      const params = InitiativeParamsSchema.parse(request.params);
      const body = SelectInitiativeRepositoryRequestDtoSchema.parse(request.body);
      const initiative = await options.selectInitiativeRepositoryUseCase.execute({
        productId: params.productId,
        initiativeId: params.initiativeId,
        repositoryId: body.repositoryId
      });
      return reply.status(200).send(initiative);
    }
  );
}
