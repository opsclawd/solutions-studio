import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  DesignPackageValidationError,
  InvalidScopeError,
  createDesignArtifactId,
  createDesignArtifactRevisionId,
  type DesignArtifact,
  type DesignArtifactRevision,
  type DesignAssetRole,
  type PinnedProductDesignSystemRef
} from '@solutions-studio/domain';
import {
  AppendDesignArtifactRevisionJsonRequestDtoSchema,
  ApproveDesignVisualIntentRequestDtoSchema,
  ArchiveDesignArtifactRequestDtoSchema,
  DesignArtifactKindSchema,
  GetDesignContextQuerySchema,
  ImportDesignArtifactJsonRequestDtoSchema,
  SelectActiveDesignRevisionRequestDtoSchema
} from '@solutions-studio/contracts';
import type { IAuthorizationPolicy } from '../../application/ports/identity/IAuthorizationPolicy.js';
import {
  resolveDesignIntakeLimits,
  type AppendDesignArtifactRevisionUseCase,
  type ApproveDesignVisualIntentUseCase,
  type ArchiveDesignArtifactUseCase,
  type DesignIntakeLimits,
  type GetDesignArtifactRevisionUseCase,
  type GetDesignArtifactUseCase,
  type GetDesignAssetContentUseCase,
  type GetDesignContextUseCase,
  type ImportDesignArtifactUseCase,
  type ListDesignArtifactsUseCase,
  type RawDesignPackageFileInput,
  type SelectActiveDesignRevisionUseCase
} from '../../application/use-cases/product/index.js';

export interface DesignArtifactsRoutesOptions {
  readonly importDesignArtifactUseCase: ImportDesignArtifactUseCase;
  readonly appendDesignArtifactRevisionUseCase: AppendDesignArtifactRevisionUseCase;
  readonly listDesignArtifactsUseCase: ListDesignArtifactsUseCase;
  readonly getDesignArtifactUseCase: GetDesignArtifactUseCase;
  readonly getDesignArtifactRevisionUseCase: GetDesignArtifactRevisionUseCase;
  readonly getDesignAssetContentUseCase: GetDesignAssetContentUseCase;
  readonly selectActiveDesignRevisionUseCase: SelectActiveDesignRevisionUseCase;
  readonly approveDesignVisualIntentUseCase: ApproveDesignVisualIntentUseCase;
  readonly archiveDesignArtifactUseCase: ArchiveDesignArtifactUseCase;
  readonly getDesignContextUseCase: GetDesignContextUseCase;
  readonly authorizer?: IAuthorizationPolicy;
  readonly limits?: DesignIntakeLimits;
}

const MULTIPART_OVERHEAD_BYTES = 1024 * 1024;
const JSON_OVERHEAD_BYTES = 1024 * 1024;

const ProductParamsSchema = z.object({
  productId: z.string().min(1)
});

const ArtifactParamsSchema = z.object({
  productId: z.string().min(1),
  artifactId: z.string().min(1)
});

const RevisionParamsSchema = z.object({
  productId: z.string().min(1),
  artifactId: z.string().min(1),
  revisionId: z.string().min(1)
});

const AssetContentParamsSchema = z.object({
  productId: z.string().min(1),
  artifactId: z.string().min(1),
  revisionId: z.string().min(1),
  assetId: z.string().min(1)
});

const ListDesignArtifactsQuerySchema = z.object({
  initiativeId: z.string().trim().min(1).optional(),
  artifactKind: DesignArtifactKindSchema.optional(),
  includeArchived: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true')
});

const AssetContentQuerySchema = z.object({
  disposition: z.enum(['inline', 'attachment']).default('inline')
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

function formatArtifactSummary(artifact: DesignArtifact) {
  return {
    id: artifact.id,
    productId: artifact.productId,
    scope: artifact.scope,
    artifactKind: artifact.artifactKind,
    applicability: artifact.applicability,
    title: artifact.title,
    ...(artifact.description !== undefined ? { description: artifact.description } : {}),
    companionSourceId: artifact.companionSourceId,
    lifecycleState: artifact.lifecycleState,
    ...(artifact.activeRevisionId !== undefined
      ? { activeRevisionId: artifact.activeRevisionId }
      : {}),
    ...(artifact.approvedRevisionId !== undefined
      ? { approvedRevisionId: artifact.approvedRevisionId }
      : {}),
    latestRevisionNumber: artifact.latestRevisionNumber,
    ...(artifact.archivedAt !== undefined ? { archivedAt: artifact.archivedAt } : {}),
    ...(artifact.archivedBy !== undefined ? { archivedBy: artifact.archivedBy } : {}),
    ...(artifact.archiveRationale !== undefined
      ? { archiveRationale: artifact.archiveRationale }
      : {}),
    createdAt: artifact.createdAt,
    createdBy: artifact.createdBy,
    updatedAt: artifact.updatedAt,
    updatedBy: artifact.updatedBy
  };
}

function formatRevisionDto(revision: DesignArtifactRevision) {
  return {
    id: revision.id,
    designArtifactId: revision.designArtifactId,
    productId: revision.productId,
    scope: revision.scope,
    artifactKind: revision.artifactKind,
    revision: revision.revision,
    ...(revision.supersedes !== undefined ? { supersedes: revision.supersedes } : {}),
    companionSourceRevisionId: revision.companionSourceRevisionId,
    manifestDigest: revision.manifestDigest,
    sourceAttribution: revision.sourceAttribution,
    ...(revision.pinnedProductDesignSystem !== undefined
      ? { pinnedProductDesignSystem: revision.pinnedProductDesignSystem }
      : {}),
    ...(revision.overrideDeclaration !== undefined
      ? { overrideDeclaration: revision.overrideDeclaration }
      : {}),
    assets: revision.assets,
    screens: revision.screens,
    evidenceLocators: revision.evidenceLocators,
    visualIntentStatus: revision.visualIntentStatus,
    authorityClassification: revision.authorityClassification,
    ...(revision.approvalRecord !== undefined ? { approvalRecord: revision.approvalRecord } : {}),
    totalByteCount: revision.totalByteCount,
    createdAt: revision.createdAt,
    createdBy: revision.createdBy
  };
}

function decodeJsonFiles(
  files: readonly {
    readonly relativePath: string;
    readonly assetRole?: DesignAssetRole;
    readonly declaredMimeType?: string;
    readonly contentBase64?: string;
    readonly textContent?: string;
  }[]
): RawDesignPackageFileInput[] {
  return files.map((f) => {
    let bytes: Uint8Array;
    if (f.contentBase64 !== undefined) {
      bytes = new Uint8Array(Buffer.from(f.contentBase64, 'base64'));
    } else if (f.textContent !== undefined) {
      bytes = new Uint8Array(Buffer.from(f.textContent, 'utf8'));
    } else {
      throw new DesignPackageValidationError(
        `File '${f.relativePath}' must provide either contentBase64 or textContent`
      );
    }
    return {
      relativePath: f.relativePath,
      ...(f.assetRole ? { assetRole: f.assetRole } : {}),
      ...(f.declaredMimeType ? { declaredMimeType: f.declaredMimeType } : {}),
      bytes
    };
  });
}

async function parseMultipartImportPayload(request: FastifyRequest): Promise<{
  metadata: Record<string, unknown>;
  files: RawDesignPackageFileInput[];
}> {
  const contentType = request.headers['content-type'];
  if (!contentType) {
    throw new DesignPackageValidationError('Missing Content-Type header');
  }
  const rawBody = request.body;
  if (!Buffer.isBuffer(rawBody) && !(rawBody instanceof Uint8Array)) {
    throw new DesignPackageValidationError('Expected raw buffer body for multipart/form-data');
  }
  let formData: FormData;
  try {
    formData = await new Response(rawBody as unknown as BodyInit, {
      headers: { 'content-type': contentType }
    }).formData();
  } catch {
    throw new DesignPackageValidationError('Malformed multipart/form-data payload');
  }

  let metadata: Record<string, unknown> = {};
  const metadataRaw = formData.get('metadata');
  if (typeof metadataRaw === 'string' && metadataRaw.trim().length > 0) {
    try {
      metadata = JSON.parse(metadataRaw) as Record<string, unknown>;
    } catch {
      throw new DesignPackageValidationError('Multipart metadata field must be valid JSON');
    }
  } else {
    const parseJsonField = (name: string): unknown => {
      const val = formData.get(name);
      if (typeof val !== 'string' || val.trim().length === 0) return undefined;
      try {
        return JSON.parse(val);
      } catch {
        throw new DesignPackageValidationError(`Multipart field '${name}' must be valid JSON`);
      }
    };
    const strField = (name: string): string | undefined => {
      const val = formData.get(name);
      return typeof val === 'string' && val.trim().length > 0 ? val.trim() : undefined;
    };
    metadata = {
      ...(strField('artifactKind') ? { artifactKind: strField('artifactKind') } : {}),
      ...(strField('initiativeId') ? { initiativeId: strField('initiativeId') } : {}),
      ...(strField('title') ? { title: strField('title') } : {}),
      ...(strField('description') ? { description: strField('description') } : {}),
      ...(strField('sourceTool') ? { sourceTool: strField('sourceTool') } : {}),
      ...(strField('toolVersion') ? { toolVersion: strField('toolVersion') } : {}),
      ...(strField('externalRef') ? { externalRef: strField('externalRef') } : {}),
      ...(parseJsonField('pinnedProductDesignSystem') !== undefined
        ? { pinnedProductDesignSystem: parseJsonField('pinnedProductDesignSystem') }
        : {}),
      ...(parseJsonField('overrideDeclaration') !== undefined
        ? { overrideDeclaration: parseJsonField('overrideDeclaration') }
        : {}),
      ...(parseJsonField('screens') !== undefined ? { screens: parseJsonField('screens') } : {}),
      ...(parseJsonField('assetRoles') !== undefined
        ? { assetRoles: parseJsonField('assetRoles') }
        : {})
    };
  }

  const rawAssetRoles = metadata.assetRoles;
  const assetRolesMap =
    rawAssetRoles && typeof rawAssetRoles === 'object' && !Array.isArray(rawAssetRoles)
      ? (rawAssetRoles as Record<string, DesignAssetRole>)
      : {};
  if ('assetRoles' in metadata) {
    delete metadata.assetRoles;
  }
  const relativePathOverrides = formData.getAll('relativePaths').map((v) => String(v));
  const files: RawDesignPackageFileInput[] = [];

  const fileEntries = formData.getAll('files');
  for (let i = 0; i < fileEntries.length; i++) {
    const entry = fileEntries[i];
    if (typeof entry === 'string') continue;
    const fileObj = entry as File;
    const relativePath = relativePathOverrides[i]?.trim() || fileObj.name;
    const bytes = new Uint8Array(await fileObj.arrayBuffer());
    const role = assetRolesMap[relativePath];
    files.push({
      relativePath,
      ...(role ? { assetRole: role } : {}),
      ...(fileObj.type ? { declaredMimeType: fileObj.type } : {}),
      bytes
    });
  }

  const pastedDesignMd = formData.get('designRulesMarkdown');
  if (typeof pastedDesignMd === 'string' && pastedDesignMd.trim().length > 0) {
    files.push({
      relativePath: 'DESIGN.md',
      assetRole: 'design-rules',
      declaredMimeType: 'text/markdown',
      bytes: new Uint8Array(Buffer.from(pastedDesignMd, 'utf8'))
    });
  }

  return { metadata, files };
}

function toPinnedSystemRef(raw?: {
  designArtifactId: string;
  revisionId: string;
  revisionNumber?: number;
  manifestDigest?: string;
}): PinnedProductDesignSystemRef | undefined {
  if (!raw) return undefined;
  return {
    designArtifactId: createDesignArtifactId(raw.designArtifactId),
    revisionId: createDesignArtifactRevisionId(raw.revisionId),
    ...(raw.revisionNumber !== undefined ? { revisionNumber: raw.revisionNumber } : {}),
    ...(raw.manifestDigest !== undefined ? { manifestDigest: raw.manifestDigest } : {})
  };
}

function sanitizeDownloadFilename(relativePath: string): string {
  const base = relativePath.split('/').pop() || 'asset';
  return base.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export async function designArtifactsRoutes(
  app: FastifyInstance,
  options: DesignArtifactsRoutesOptions
): Promise<void> {
  const limits = options.limits ?? resolveDesignIntakeLimits();
  const multipartBodyLimit = limits.maxTotalBytesPerPackage + MULTIPART_OVERHEAD_BYTES;
  const jsonBodyLimit = Math.ceil(limits.maxTotalBytesPerPackage * 1.4) + JSON_OVERHEAD_BYTES;

  app.addContentTypeParser(
    'multipart/form-data',
    { parseAs: 'buffer', bodyLimit: multipartBodyLimit },
    (_request, payload, done) => {
      done(null, payload);
    }
  );

  app.post(
    '/api/products/:productId/design-artifacts',
    { bodyLimit: jsonBodyLimit },
    async (request, reply) => {
      if (options.authorizer) {
        options.authorizer.authorize(request.actor!, 'product:manage');
      }
      const params = ProductParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, params.productId);
      const headerInitiativeId = readOptionalHeader(request, 'x-initiative-id');

      const contentType = request.headers['content-type'] ?? '';
      let result;
      if (contentType.toLowerCase().startsWith('multipart/form-data')) {
        const { metadata, files } = await parseMultipartImportPayload(request);
        const MetaSchema = ImportDesignArtifactJsonRequestDtoSchema.omit({ files: true });
        const parsedMeta = MetaSchema.parse(metadata);
        result = await options.importDesignArtifactUseCase.execute({
          productId: params.productId,
          headerInitiativeId,
          initiativeId: parsedMeta.initiativeId,
          artifactKind: parsedMeta.artifactKind,
          title: parsedMeta.title,
          description: parsedMeta.description,
          sourceTool: parsedMeta.sourceTool,
          toolVersion: parsedMeta.toolVersion,
          externalRef: parsedMeta.externalRef,
          pinnedProductDesignSystem: toPinnedSystemRef(parsedMeta.pinnedProductDesignSystem),
          overrideDeclaration: parsedMeta.overrideDeclaration,
          screens: parsedMeta.screens,
          files,
          actorId: request.actor!.id
        });
      } else {
        const body = ImportDesignArtifactJsonRequestDtoSchema.parse(request.body);
        result = await options.importDesignArtifactUseCase.execute({
          productId: params.productId,
          headerInitiativeId,
          initiativeId: body.initiativeId,
          artifactKind: body.artifactKind,
          title: body.title,
          description: body.description,
          sourceTool: body.sourceTool,
          toolVersion: body.toolVersion,
          externalRef: body.externalRef,
          pinnedProductDesignSystem: toPinnedSystemRef(body.pinnedProductDesignSystem),
          overrideDeclaration: body.overrideDeclaration,
          screens: body.screens,
          files: decodeJsonFiles(body.files),
          actorId: request.actor!.id
        });
      }

      return reply.code(201).send({
        artifact: formatArtifactSummary(result.artifact),
        revision: formatRevisionDto(result.revision),
        reused: result.reused
      });
    }
  );

  app.get('/api/products/:productId/design-artifacts', async (request, reply) => {
    const params = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, params.productId);
    const headerInitiativeId = readOptionalHeader(request, 'x-initiative-id');
    const query = ListDesignArtifactsQuerySchema.parse(request.query);

    const result = await options.listDesignArtifactsUseCase.execute({
      productId: params.productId,
      initiativeId: query.initiativeId ?? headerInitiativeId,
      artifactKind: query.artifactKind,
      includeArchived: query.includeArchived
    });

    return reply.code(200).send({
      artifacts: result.artifacts.map(formatArtifactSummary),
      limits: result.limits
    });
  });

  app.get('/api/products/:productId/design-artifacts/:artifactId', async (request, reply) => {
    const params = ArtifactParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, params.productId);
    const headerInitiativeId = readOptionalHeader(request, 'x-initiative-id');

    const result = await options.getDesignArtifactUseCase.execute({
      productId: params.productId,
      designArtifactId: params.artifactId,
      headerInitiativeId
    });

    return reply.code(200).send({
      artifact: formatArtifactSummary(result.artifact),
      revisions: result.revisions.map(formatRevisionDto)
    });
  });

  app.post(
    '/api/products/:productId/design-artifacts/:artifactId/revisions',
    { bodyLimit: jsonBodyLimit },
    async (request, reply) => {
      if (options.authorizer) {
        options.authorizer.authorize(request.actor!, 'product:manage');
      }
      const params = ArtifactParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, params.productId);
      const headerInitiativeId = readOptionalHeader(request, 'x-initiative-id');

      const contentType = request.headers['content-type'] ?? '';
      let result;
      if (contentType.toLowerCase().startsWith('multipart/form-data')) {
        const { metadata, files } = await parseMultipartImportPayload(request);
        const MetaSchema = AppendDesignArtifactRevisionJsonRequestDtoSchema.omit({ files: true });
        const parsedMeta = MetaSchema.parse(metadata);
        result = await options.appendDesignArtifactRevisionUseCase.execute({
          productId: params.productId,
          headerInitiativeId,
          designArtifactId: params.artifactId,
          sourceTool: parsedMeta.sourceTool,
          toolVersion: parsedMeta.toolVersion,
          externalRef: parsedMeta.externalRef,
          pinnedProductDesignSystem: toPinnedSystemRef(parsedMeta.pinnedProductDesignSystem),
          overrideDeclaration: parsedMeta.overrideDeclaration,
          screens: parsedMeta.screens,
          files,
          actorId: request.actor!.id
        });
      } else {
        const body = AppendDesignArtifactRevisionJsonRequestDtoSchema.parse(request.body);
        result = await options.appendDesignArtifactRevisionUseCase.execute({
          productId: params.productId,
          headerInitiativeId,
          designArtifactId: params.artifactId,
          sourceTool: body.sourceTool,
          toolVersion: body.toolVersion,
          externalRef: body.externalRef,
          pinnedProductDesignSystem: toPinnedSystemRef(body.pinnedProductDesignSystem),
          overrideDeclaration: body.overrideDeclaration,
          screens: body.screens,
          files: decodeJsonFiles(body.files),
          actorId: request.actor!.id
        });
      }

      return reply.code(result.reused ? 200 : 201).send({
        artifact: formatArtifactSummary(result.artifact),
        revision: formatRevisionDto(result.revision),
        reused: result.reused
      });
    }
  );

  app.get(
    '/api/products/:productId/design-artifacts/:artifactId/revisions/:revisionId',
    async (request, reply) => {
      const params = RevisionParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, params.productId);
      const headerInitiativeId = readOptionalHeader(request, 'x-initiative-id');

      const result = await options.getDesignArtifactRevisionUseCase.execute({
        productId: params.productId,
        designArtifactId: params.artifactId,
        revisionId: params.revisionId,
        headerInitiativeId
      });

      return reply.code(200).send({
        artifact: formatArtifactSummary(result.artifact),
        revision: formatRevisionDto(result.revision)
      });
    }
  );

  app.get(
    '/api/products/:productId/design-artifacts/:artifactId/revisions/:revisionId/assets/:assetId/content',
    async (request, reply) => {
      const params = AssetContentParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, params.productId);
      const headerInitiativeId = readOptionalHeader(request, 'x-initiative-id');
      const query = AssetContentQuerySchema.parse(request.query);

      const result = await options.getDesignAssetContentUseCase.execute({
        productId: params.productId,
        designArtifactId: params.artifactId,
        revisionId: params.revisionId,
        assetId: params.assetId,
        headerInitiativeId
      });

      reply.header('X-Content-Type-Options', 'nosniff');
      reply.header('X-Frame-Options', 'DENY');
      reply.header('Referrer-Policy', 'no-referrer');
      reply.header('Cache-Control', 'private, immutable, max-age=31536000');
      reply.header(
        'Content-Security-Policy',
        "default-src 'none'; img-src 'self'; style-src 'none'; script-src 'none'; sandbox"
      );

      if (query.disposition === 'attachment') {
        const safeName = sanitizeDownloadFilename(result.asset.relativePath);
        reply.header('Content-Disposition', `attachment; filename="${safeName}"`);
        reply.type(result.asset.mimeType);
      } else {
        const safeName = sanitizeDownloadFilename(result.asset.relativePath);
        reply.header('Content-Disposition', `inline; filename="${safeName}"`);
        if (result.asset.mimeType === 'text/html' || result.asset.mimeType === 'text/css') {
          reply.type('text/plain; charset=utf-8');
        } else {
          reply.type(result.asset.mimeType);
        }
      }

      return reply.code(200).send(Buffer.from(result.bytes));
    }
  );

  app.post(
    '/api/products/:productId/design-artifacts/:artifactId/active-revision',
    async (request, reply) => {
      if (options.authorizer) {
        options.authorizer.authorize(request.actor!, 'product:manage');
      }
      const params = ArtifactParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, params.productId);
      const headerInitiativeId = readOptionalHeader(request, 'x-initiative-id');
      const body = SelectActiveDesignRevisionRequestDtoSchema.parse(request.body);

      const result = await options.selectActiveDesignRevisionUseCase.execute({
        productId: params.productId,
        designArtifactId: params.artifactId,
        revisionId: body.revisionId,
        actorId: request.actor!.id,
        headerInitiativeId
      });

      return reply.code(200).send({
        artifact: formatArtifactSummary(result.artifact),
        revision: formatRevisionDto(result.revision)
      });
    }
  );

  app.post(
    '/api/products/:productId/design-artifacts/:artifactId/revisions/:revisionId/approve-visual-intent',
    async (request, reply) => {
      if (options.authorizer) {
        options.authorizer.authorize(request.actor!, 'product:manage');
      }
      const params = RevisionParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, params.productId);
      const headerInitiativeId = readOptionalHeader(request, 'x-initiative-id');
      const body = ApproveDesignVisualIntentRequestDtoSchema.parse(request.body);

      const result = await options.approveDesignVisualIntentUseCase.execute({
        productId: params.productId,
        designArtifactId: params.artifactId,
        revisionId: params.revisionId,
        actor: request.actor!,
        rationale: body.rationale,
        headerInitiativeId
      });

      return reply.code(200).send({
        artifact: formatArtifactSummary(result.artifact),
        revision: formatRevisionDto(result.revision)
      });
    }
  );

  app.post(
    '/api/products/:productId/design-artifacts/:artifactId/archive',
    async (request, reply) => {
      if (options.authorizer) {
        options.authorizer.authorize(request.actor!, 'product:manage');
      }
      const params = ArtifactParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, params.productId);
      const headerInitiativeId = readOptionalHeader(request, 'x-initiative-id');
      const body = ArchiveDesignArtifactRequestDtoSchema.parse(request.body);

      const artifact = await options.archiveDesignArtifactUseCase.execute({
        productId: params.productId,
        designArtifactId: params.artifactId,
        actorId: request.actor!.id,
        rationale: body.rationale,
        headerInitiativeId
      });

      return reply.code(200).send({
        artifact: formatArtifactSummary(artifact)
      });
    }
  );

  app.get('/api/products/:productId/design-context', async (request, reply) => {
    const params = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, params.productId);
    const headerInitiativeId = readOptionalHeader(request, 'x-initiative-id');
    const query = GetDesignContextQuerySchema.parse(request.query);

    const bundle = await options.getDesignContextUseCase.execute({
      productId: params.productId,
      initiativeId: query.initiativeId ?? headerInitiativeId,
      productDesignSystemRevisionId: query.productDesignSystemRevisionId,
      initiativeDesignPackageRevisionId: query.initiativeDesignPackageRevisionId,
      maxTextBytesPerFile: query.maxTextBytesPerFile,
      maxTotalTextBytes: query.maxTotalTextBytes
    });

    return reply.code(200).send({
      ...bundle,
      resolvedArtifacts: bundle.resolvedArtifacts.map((item) => ({
        artifact: formatArtifactSummary(item.artifact),
        revision: formatRevisionDto(item.revision)
      }))
    });
  });
}
