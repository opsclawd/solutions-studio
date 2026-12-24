import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  createInitiativeScope,
  createProductScope,
  InvalidScopeError
} from '@solutions-studio/domain';
import {
  ArchiveInitiativeRequestDtoSchema,
  ArchiveProductRequestDtoSchema,
  CreateInitiativeRequestDtoSchema,
  CreateProductRequestDtoSchema,
  InitiativeLifecycleStateSchema,
  MigrateLegacyScopeRequestDtoSchema,
  ProductNameSchema,
  RenameProductRequestDtoSchema
} from '@solutions-studio/contracts';
import type { IAuthorizationPolicy } from '../../application/ports/identity/IAuthorizationPolicy.js';
import type {
  ArchiveProductUseCase,
  CreateProductUseCase,
  GetProductUseCase,
  ListProductsUseCase,
  RenameProductUseCase
} from '../../application/use-cases/product/ProductUseCases.js';
import type {
  ArchiveInitiativeUseCase,
  CreateInitiativeUseCase,
  GetInitiativeUseCase,
  ListInitiativesUseCase,
  UpdateInitiativeUseCase
} from '../../application/use-cases/product/InitiativeUseCases.js';
import type { MigrateLegacyScopeUseCase } from '../../application/use-cases/product/MigrateLegacyScopeUseCase.js';
import type { GetFounderWorkflowStatusUseCase } from '../../application/use-cases/product/GetFounderWorkflowStatusUseCase.js';

export interface ProductsRoutesOptions {
  readonly createProductUseCase: CreateProductUseCase;
  readonly listProductsUseCase: ListProductsUseCase;
  readonly getProductUseCase: GetProductUseCase;
  readonly renameProductUseCase: RenameProductUseCase;
  readonly archiveProductUseCase: ArchiveProductUseCase;
  readonly createInitiativeUseCase: CreateInitiativeUseCase;
  readonly listInitiativesUseCase: ListInitiativesUseCase;
  readonly getInitiativeUseCase: GetInitiativeUseCase;
  readonly updateInitiativeUseCase: UpdateInitiativeUseCase;
  readonly archiveInitiativeUseCase: ArchiveInitiativeUseCase;
  readonly migrateLegacyScopeUseCase: MigrateLegacyScopeUseCase;
  readonly getFounderWorkflowStatusUseCase?: GetFounderWorkflowStatusUseCase;
  readonly authorizer?: IAuthorizationPolicy;
}

const ProductParamsSchema = z.object({
  productId: z.string().min(1)
});

const InitiativeParamsSchema = z.object({
  productId: z.string().min(1),
  initiativeId: z.string().min(1)
});

const ListProductsQuerySchema = z.object({
  includeArchived: z.enum(['true', 'false']).optional(),
  includeLegacy: z.enum(['true', 'false']).optional()
});

const ListInitiativesQuerySchema = z.object({
  includeArchived: z.enum(['true', 'false']).optional()
});

const WorkflowStatusQuerySchema = z.object({
  initiativeId: z.string().trim().min(1).optional(),
  candidateId: z.string().trim().min(1).optional(),
  sessionId: z.string().trim().min(1).optional()
});

function readOptionalScopeHeader(
  rawHeader: string | string[] | undefined,
  headerName: string
): string | undefined {
  if (rawHeader === undefined) return undefined;
  if (Array.isArray(rawHeader)) {
    throw new InvalidScopeError(`Multiple values provided for header '${headerName}'`);
  }
  const trimmed = rawHeader.trim();
  if (trimmed.length === 0) {
    throw new InvalidScopeError(`Header '${headerName}' must not be empty`);
  }
  return trimmed;
}

const CreateInitiativeRouteBodySchema = CreateInitiativeRequestDtoSchema.omit({ productId: true });

const UpdateInitiativeBodySchema = z
  .object({
    name: ProductNameSchema.optional(),
    description: z.string().optional(),
    toState: InitiativeLifecycleStateSchema.optional(),
    rationale: z.string().trim().min(1).optional()
  })
  .superRefine((data, ctx) => {
    if (data.name === undefined && data.description === undefined && data.toState === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'At least one of name, description, or toState must be provided'
      });
    }
  });

export async function productsRoutes(
  app: FastifyInstance,
  options: ProductsRoutesOptions
): Promise<void> {
  app.post('/api/products', async (request, reply) => {
    if (options.authorizer) {
      options.authorizer.authorize(request.actor!, 'product:manage');
    }
    const body = CreateProductRequestDtoSchema.parse(request.body);
    const product = await options.createProductUseCase.execute({
      id: body.id,
      name: body.name,
      slug: body.slug,
      description: body.description,
      createdBy: request.actor?.id ?? body.createdBy ?? 'operator'
    });
    return reply.status(201).send(product);
  });

  app.get('/api/products', async (request, reply) => {
    const query = ListProductsQuerySchema.parse(request.query ?? {});
    const products = await options.listProductsUseCase.execute({
      includeArchived: query.includeArchived !== 'false',
      includeLegacy: query.includeLegacy !== 'false'
    });
    return reply.status(200).send({ products });
  });

  app.get('/api/products/:productId', async (request, reply) => {
    const params = ProductParamsSchema.parse(request.params);
    const detail = await options.getProductUseCase.execute(params.productId);
    return reply.status(200).send(detail);
  });

  if (options.getFounderWorkflowStatusUseCase) {
    const getWorkflowStatus = options.getFounderWorkflowStatusUseCase;
    app.get('/api/products/:productId/workflow-status', async (request, reply) => {
      const params = ProductParamsSchema.parse(request.params);
      const query = WorkflowStatusQuerySchema.parse(request.query ?? {});
      const headerProductId = readOptionalScopeHeader(
        request.headers['x-product-id'],
        'x-product-id'
      );
      if (headerProductId !== undefined && headerProductId !== params.productId) {
        throw new InvalidScopeError(
          `Conflicting 'productId' between header 'x-product-id' ('${headerProductId}') and route ('${params.productId}')`
        );
      }
      const headerInitiativeId = readOptionalScopeHeader(
        request.headers['x-initiative-id'],
        'x-initiative-id'
      );
      if (
        headerInitiativeId !== undefined &&
        query.initiativeId !== undefined &&
        headerInitiativeId !== query.initiativeId
      ) {
        throw new InvalidScopeError(
          `Conflicting 'initiativeId' between header 'x-initiative-id' ('${headerInitiativeId}') and query ('${query.initiativeId}')`
        );
      }
      const scopedInitiativeId = query.initiativeId ?? headerInitiativeId;
      const status = await getWorkflowStatus.execute({
        productId: params.productId,
        ...(scopedInitiativeId ? { initiativeId: scopedInitiativeId } : {}),
        ...(query.candidateId ? { candidateId: query.candidateId } : {}),
        ...(query.sessionId ? { sessionId: query.sessionId } : {})
      });
      return reply.status(200).send(status);
    });
  }

  app.patch('/api/products/:productId', async (request, reply) => {
    if (options.authorizer) {
      options.authorizer.authorize(request.actor!, 'product:manage');
    }
    const params = ProductParamsSchema.parse(request.params);
    const body = RenameProductRequestDtoSchema.parse(request.body);
    const product = await options.renameProductUseCase.execute({
      productId: params.productId,
      name: body.name,
      description: body.description
    });
    return reply.status(200).send(product);
  });

  app.post('/api/products/:productId/archive', async (request, reply) => {
    if (options.authorizer) {
      options.authorizer.authorize(request.actor!, 'product:manage');
    }
    const params = ProductParamsSchema.parse(request.params);
    const body = ArchiveProductRequestDtoSchema.parse(request.body ?? {});
    const product = await options.archiveProductUseCase.execute({
      productId: params.productId,
      archivedBy: request.actor?.id ?? body.archivedBy ?? 'operator',
      rationale: body.rationale
    });
    return reply.status(200).send(product);
  });

  app.post('/api/products/:productId/initiatives', async (request, reply) => {
    if (options.authorizer) {
      options.authorizer.authorize(request.actor!, 'product:manage');
    }
    const params = ProductParamsSchema.parse(request.params);
    const body = CreateInitiativeRouteBodySchema.parse(request.body);
    const initiative = await options.createInitiativeUseCase.execute({
      id: body.id,
      productId: params.productId,
      name: body.name,
      slug: body.slug,
      description: body.description,
      selectedRepositoryId: body.selectedRepositoryId,
      createdBy: request.actor?.id ?? body.createdBy ?? 'operator'
    });
    return reply.status(201).send(initiative);
  });

  app.get('/api/products/:productId/initiatives', async (request, reply) => {
    const params = ProductParamsSchema.parse(request.params);
    const query = ListInitiativesQuerySchema.parse(request.query ?? {});
    const initiatives = await options.listInitiativesUseCase.execute(params.productId, {
      includeArchived: query.includeArchived !== 'false'
    });
    return reply.status(200).send({ initiatives });
  });

  app.get('/api/products/:productId/initiatives/:initiativeId', async (request, reply) => {
    const params = InitiativeParamsSchema.parse(request.params);
    const initiative = await options.getInitiativeUseCase.execute(
      params.productId,
      params.initiativeId
    );
    return reply.status(200).send(initiative);
  });

  app.patch('/api/products/:productId/initiatives/:initiativeId', async (request, reply) => {
    if (options.authorizer) {
      options.authorizer.authorize(request.actor!, 'product:manage');
    }
    const params = InitiativeParamsSchema.parse(request.params);
    const body = UpdateInitiativeBodySchema.parse(request.body);
    const initiative = await options.updateInitiativeUseCase.execute({
      productId: params.productId,
      initiativeId: params.initiativeId,
      name: body.name,
      description: body.description,
      toState: body.toState,
      actorId: request.actor?.id ?? 'operator',
      rationale: body.rationale
    });
    return reply.status(200).send(initiative);
  });

  app.post('/api/products/:productId/initiatives/:initiativeId/archive', async (request, reply) => {
    if (options.authorizer) {
      options.authorizer.authorize(request.actor!, 'product:manage');
    }
    const params = InitiativeParamsSchema.parse(request.params);
    const body = ArchiveInitiativeRequestDtoSchema.parse(request.body ?? {});
    const initiative = await options.archiveInitiativeUseCase.execute({
      productId: params.productId,
      initiativeId: params.initiativeId,
      archivedBy: request.actor?.id ?? body.archivedBy ?? 'operator',
      rationale: body.rationale
    });
    return reply.status(200).send(initiative);
  });

  app.post(
    '/api/products/:productId/initiatives/:initiativeId/migrate-legacy',
    async (request, reply) => {
      if (options.authorizer) {
        options.authorizer.authorize(request.actor!, 'product:manage');
      }
      const params = InitiativeParamsSchema.parse(request.params);
      const body = MigrateLegacyScopeRequestDtoSchema.parse(request.body);
      const sourceScope = body.sourceScope
        ? body.sourceScope.kind === 'product'
          ? createProductScope(body.sourceScope.productId, {
              ...(body.sourceScope.isLegacy !== undefined
                ? { isLegacy: body.sourceScope.isLegacy }
                : {})
            })
          : createInitiativeScope(body.sourceScope.productId, body.sourceScope.initiativeId, {
              ...(body.sourceScope.isLegacy !== undefined
                ? { isLegacy: body.sourceScope.isLegacy }
                : {})
            })
        : undefined;
      const result = await options.migrateLegacyScopeUseCase.execute({
        sourceScope,
        targetProductId: params.productId,
        targetInitiativeId: params.initiativeId,
        preservedEntityIds: body.preservedEntityIds,
        migrateAll: body.migrateAll,
        migratedBy: request.actor?.id ?? 'operator',
        rationale: body.rationale
      });
      return reply.status(200).send(result);
    }
  );
}
