import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { InvalidScopeError } from '@solutions-studio/domain';
import {
  AppendSourceRevisionRequestDtoSchema,
  CreateSourceRequestDtoSchema,
  SourceCategorySchema,
  UpdateSourceMetadataRequestDtoSchema
} from '@solutions-studio/contracts';
import type { IAuthorizationPolicy } from '../../application/ports/identity/IAuthorizationPolicy.js';
import type {
  SourceRecord,
  SourceRevisionRecord
} from '../../application/ports/persistence/IRequirementsRepository.js';
import type {
  AppendSourceRevisionUseCase,
  CreateSourceUseCase,
  GetSourceRevisionUseCase,
  GetSourceUseCase,
  ListSourcesUseCase,
  UpdateSourceMetadataUseCase
} from '../../application/use-cases/product/SourceUseCases.js';

export interface SourcesRoutesOptions {
  readonly createSourceUseCase: CreateSourceUseCase;
  readonly listSourcesUseCase: ListSourcesUseCase;
  readonly getSourceUseCase: GetSourceUseCase;
  readonly getSourceRevisionUseCase: GetSourceRevisionUseCase;
  readonly appendSourceRevisionUseCase: AppendSourceRevisionUseCase;
  readonly updateSourceMetadataUseCase: UpdateSourceMetadataUseCase;
  readonly authorizer?: IAuthorizationPolicy;
}

const ProductParamsSchema = z.object({
  productId: z.string().min(1)
});

const SourceParamsSchema = z.object({
  productId: z.string().min(1),
  sourceId: z.string().min(1)
});

const SourceRevisionParamsSchema = z.object({
  productId: z.string().min(1),
  sourceId: z.string().min(1),
  revisionId: z.string().min(1)
});

const ListSourcesQuerySchema = z.object({
  scopeKind: z.enum(['product', 'initiative']).optional(),
  initiativeId: z.string().min(1).optional(),
  category: SourceCategorySchema.optional()
});

const GetSourceQuerySchema = z.object({
  revisionId: z.string().min(1).optional()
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

function formatRevisionSummary(rec: SourceRevisionRecord['revision']) {
  return {
    id: rec.id,
    sourceId: rec.sourceId,
    revision: rec.revision,
    contentHash: rec.contentHash,
    capturedAt: rec.capturedAt,
    ...(rec.supersedes !== undefined ? { supersedes: rec.supersedes } : {}),
    ...(rec.originalFilename !== undefined ? { originalFilename: rec.originalFilename } : {}),
    ...(rec.mimeType !== undefined ? { mimeType: rec.mimeType } : {}),
    ...(rec.byteCount !== undefined ? { byteCount: rec.byteCount } : {}),
    ...(rec.intakeMethod !== undefined ? { intakeMethod: rec.intakeMethod } : {}),
    ...(rec.capturedBy !== undefined ? { capturedBy: rec.capturedBy } : {})
  };
}

function formatSourceSummary(source: SourceRecord) {
  return {
    id: source.id,
    sourceType: source.sourceType,
    scope: source.scope,
    title: source.title,
    category: source.category,
    ...(source.description !== undefined ? { description: source.description } : {}),
    ...(source.createdAt !== undefined ? { createdAt: source.createdAt } : {}),
    ...(source.createdBy !== undefined ? { createdBy: source.createdBy } : {}),
    ...(source.updatedAt !== undefined ? { updatedAt: source.updatedAt } : {}),
    ...(source.updatedBy !== undefined ? { updatedBy: source.updatedBy } : {}),
    revisionCount: source.revisionCount,
    ...(source.latestRevision !== undefined
      ? { latestRevision: formatRevisionSummary(source.latestRevision) }
      : {})
  };
}

export async function sourcesRoutes(
  app: FastifyInstance,
  options: SourcesRoutesOptions
): Promise<void> {
  app.post('/api/products/:productId/sources', async (request, reply) => {
    if (options.authorizer) {
      options.authorizer.authorize(request.actor!, 'product:manage');
    }
    const params = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, params.productId);
    const headerInitiativeId = readOptionalHeader(request, 'x-initiative-id');

    const body = CreateSourceRequestDtoSchema.parse(request.body);
    if (
      headerInitiativeId !== undefined &&
      body.initiativeId !== undefined &&
      body.initiativeId !== headerInitiativeId
    ) {
      throw new InvalidScopeError(
        `X-Initiative-Id header ('${headerInitiativeId}') conflicts with body initiativeId ('${body.initiativeId}')`
      );
    }

    const effectiveInitiativeId = body.initiativeId ?? headerInitiativeId;
    const result = await options.createSourceUseCase.execute({
      productId: params.productId,
      ...(effectiveInitiativeId !== undefined ? { initiativeId: effectiveInitiativeId } : {}),
      title: body.title,
      category: body.category,
      ...(body.description !== undefined ? { description: body.description } : {}),
      ...(body.intakeMethod !== undefined ? { intakeMethod: body.intakeMethod } : {}),
      ...(body.originalFilename !== undefined ? { originalFilename: body.originalFilename } : {}),
      ...(body.mimeType !== undefined ? { mimeType: body.mimeType } : {}),
      content: body.content,
      actorId: request.actor?.id ?? 'operator'
    });

    return reply.status(201).send({
      source: formatSourceSummary(result.source),
      revision: formatRevisionSummary(result.revisionRecord.revision),
      rawText: result.revisionRecord.rawText,
      locatorCount: result.revisionRecord.locatorIndex.length
    });
  });

  app.get('/api/products/:productId/sources', async (request, reply) => {
    const params = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, params.productId);
    const headerInitiativeId = readOptionalHeader(request, 'x-initiative-id');

    const query = ListSourcesQuerySchema.parse(request.query ?? {});
    if (headerInitiativeId !== undefined) {
      if (query.scopeKind === 'product') {
        throw new InvalidScopeError(
          "Cannot combine X-Initiative-Id header with scopeKind='product'"
        );
      }
      if (query.initiativeId !== undefined && query.initiativeId !== headerInitiativeId) {
        throw new InvalidScopeError(
          `X-Initiative-Id header ('${headerInitiativeId}') conflicts with query initiativeId ('${query.initiativeId}')`
        );
      }
    }

    const effectiveInitiativeId = query.initiativeId ?? headerInitiativeId;
    const result = await options.listSourcesUseCase.execute({
      productId: params.productId,
      ...(query.scopeKind !== undefined ? { scopeKind: query.scopeKind } : {}),
      ...(effectiveInitiativeId !== undefined ? { initiativeId: effectiveInitiativeId } : {}),
      ...(query.category !== undefined ? { category: query.category } : {})
    });

    return reply.status(200).send({
      sources: result.sources.map(formatSourceSummary),
      limits: result.limits
    });
  });

  app.get('/api/products/:productId/sources/:sourceId', async (request, reply) => {
    const params = SourceParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, params.productId);
    const headerInitiativeId = readOptionalHeader(request, 'x-initiative-id');
    const query = GetSourceQuerySchema.parse(request.query ?? {});

    const result = await options.getSourceUseCase.execute({
      productId: params.productId,
      sourceId: params.sourceId,
      ...(query.revisionId !== undefined ? { revisionId: query.revisionId } : {}),
      ...(headerInitiativeId !== undefined ? { headerInitiativeId } : {})
    });

    return reply.status(200).send({
      source: formatSourceSummary(result.source),
      revisions: result.revisions.map(formatRevisionSummary),
      activeRevision: {
        ...formatRevisionSummary(result.activeRevision.revision),
        rawText: result.activeRevision.rawText,
        locatorCount: result.activeRevision.locatorIndex.length
      }
    });
  });

  app.get(
    '/api/products/:productId/sources/:sourceId/revisions/:revisionId',
    async (request, reply) => {
      const params = SourceRevisionParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, params.productId);
      const headerInitiativeId = readOptionalHeader(request, 'x-initiative-id');

      const rev = await options.getSourceRevisionUseCase.execute({
        productId: params.productId,
        sourceId: params.sourceId,
        revisionId: params.revisionId,
        ...(headerInitiativeId !== undefined ? { headerInitiativeId } : {})
      });

      return reply.status(200).send({
        ...formatRevisionSummary(rev.revision),
        rawText: rev.rawText,
        locatorCount: rev.locatorIndex.length
      });
    }
  );

  app.post('/api/products/:productId/sources/:sourceId/revisions', async (request, reply) => {
    if (options.authorizer) {
      options.authorizer.authorize(request.actor!, 'product:manage');
    }
    const params = SourceParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, params.productId);
    const headerInitiativeId = readOptionalHeader(request, 'x-initiative-id');
    const body = AppendSourceRevisionRequestDtoSchema.parse(request.body);

    const result = await options.appendSourceRevisionUseCase.execute({
      productId: params.productId,
      sourceId: params.sourceId,
      ...(body.intakeMethod !== undefined ? { intakeMethod: body.intakeMethod } : {}),
      ...(body.originalFilename !== undefined ? { originalFilename: body.originalFilename } : {}),
      ...(body.mimeType !== undefined ? { mimeType: body.mimeType } : {}),
      content: body.content,
      actorId: request.actor?.id ?? 'operator',
      ...(headerInitiativeId !== undefined ? { headerInitiativeId } : {})
    });

    return reply.status(result.deduplicated ? 200 : 201).send({
      source: formatSourceSummary(result.source),
      revision: formatRevisionSummary(result.revisionRecord.revision),
      rawText: result.revisionRecord.rawText,
      locatorCount: result.revisionRecord.locatorIndex.length,
      deduplicated: result.deduplicated
    });
  });

  app.patch('/api/products/:productId/sources/:sourceId', async (request, reply) => {
    if (options.authorizer) {
      options.authorizer.authorize(request.actor!, 'product:manage');
    }
    const params = SourceParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, params.productId);
    const headerInitiativeId = readOptionalHeader(request, 'x-initiative-id');
    const body = UpdateSourceMetadataRequestDtoSchema.parse(request.body);

    const updated = await options.updateSourceMetadataUseCase.execute({
      productId: params.productId,
      sourceId: params.sourceId,
      ...(body.title !== undefined ? { title: body.title } : {}),
      ...(body.category !== undefined ? { category: body.category } : {}),
      ...(body.description !== undefined ? { description: body.description } : {}),
      actorId: request.actor?.id ?? 'operator',
      ...(headerInitiativeId !== undefined ? { headerInitiativeId } : {})
    });

    return reply.status(200).send({
      source: formatSourceSummary(updated)
    });
  });
}
