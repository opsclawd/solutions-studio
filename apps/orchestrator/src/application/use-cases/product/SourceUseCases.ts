import { createHash, randomUUID } from 'node:crypto';
import {
  ArchivedScopeMutationError,
  CompanionDesignSourceMutationError,
  CrossScopeOwnershipError,
  DomainError,
  InvalidScopeError,
  SOURCE_CATEGORIES,
  assertProductCanInitiateWork,
  assertSourceActive,
  assertSourceVisibleToScope,
  createActorId,
  createInitiativeId,
  createInitiativeScope,
  createProductId,
  createProductScope,
  createSourceId,
  createSourceRevisionId,
  deriveDefaultSourceTypeForCategory,
  normalizeKnowledgeMimeType,
  now,
  validateKnowledgeTextContent,
  validateSafeSourceDescription,
  validateSafeSourceFilename,
  validateSafeSourceTitle,
  type ActorId,
  type InitiativeId,
  type Instant,
  type PlanningScope,
  type ProductId,
  type SourceCategory,
  type SourceIntakeMethod,
  type SourceRevision
} from '@solutions-studio/domain';
import type {
  IRequirementsRepository,
  SourceRecord,
  SourceRevisionRecord
} from '../../ports/persistence/IRequirementsRepository.js';
import { UnknownInitiativeError, UnknownProductError } from './ProductErrors.js';
import {
  SourceContentTooLargeError,
  SourceLimitExceededError,
  UnknownSourceError
} from './SourceErrors.js';

export interface SourceIntakeLimits {
  readonly maxSourceBytes: number;
  readonly maxSourcesPerProduct: number;
  readonly maxRevisionsPerSource: number;
}

export const DEFAULT_SOURCE_INTAKE_LIMITS: SourceIntakeLimits = Object.freeze({
  maxSourceBytes: 262_144,
  maxSourcesPerProduct: 200,
  maxRevisionsPerSource: 100
});

function parsePositiveIntEnv(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim().length === 0) {
    return fallback;
  }
  const parsed = Number.parseInt(value.trim(), 10);
  if (!Number.isInteger(parsed) || parsed < 1) {
    return fallback;
  }
  return parsed;
}

export function resolveSourceIntakeLimits(
  overrides?: Partial<SourceIntakeLimits>
): SourceIntakeLimits {
  return Object.freeze({
    maxSourceBytes:
      overrides?.maxSourceBytes ??
      parsePositiveIntEnv(
        process.env['KNOWLEDGE_MAX_SOURCE_BYTES'],
        DEFAULT_SOURCE_INTAKE_LIMITS.maxSourceBytes
      ),
    maxSourcesPerProduct:
      overrides?.maxSourcesPerProduct ??
      parsePositiveIntEnv(
        process.env['KNOWLEDGE_MAX_SOURCES_PER_PRODUCT'],
        DEFAULT_SOURCE_INTAKE_LIMITS.maxSourcesPerProduct
      ),
    maxRevisionsPerSource:
      overrides?.maxRevisionsPerSource ??
      parsePositiveIntEnv(
        process.env['KNOWLEDGE_MAX_REVISIONS_PER_SOURCE'],
        DEFAULT_SOURCE_INTAKE_LIMITS.maxRevisionsPerSource
      )
  });
}

async function resolveInitiativeOwnedByProduct(
  repository: IRequirementsRepository,
  productId: ProductId,
  rawInitiativeId: string
) {
  const initiativeId = createInitiativeId(rawInitiativeId);
  const initiative = await repository.getInitiative(initiativeId);
  if (!initiative) {
    throw new UnknownInitiativeError(initiativeId, productId);
  }
  if (initiative.productId !== productId) {
    throw new CrossScopeOwnershipError(
      `Initiative '${initiativeId}' belongs to product '${initiative.productId}', not '${productId}'`
    );
  }
  return initiative;
}

export interface CreateSourceInput {
  readonly productId: ProductId | string;
  readonly initiativeId?: InitiativeId | string;
  readonly title: string;
  readonly category: SourceCategory;
  readonly description?: string;
  readonly intakeMethod?: SourceIntakeMethod;
  readonly originalFilename?: string;
  readonly mimeType?: string;
  readonly content: string;
  readonly actorId: ActorId | string;
  readonly capturedAt?: Instant;
}

export interface CreateSourceResult {
  readonly source: SourceRecord;
  readonly revisionRecord: SourceRevisionRecord;
}

export class CreateSourceUseCase {
  constructor(
    private readonly repository: IRequirementsRepository,
    private readonly limits: SourceIntakeLimits = resolveSourceIntakeLimits()
  ) {}

  async execute(input: CreateSourceInput): Promise<CreateSourceResult> {
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    assertProductCanInitiateWork(product, 'create source');

    let scope: PlanningScope = createProductScope(productId);
    if (input.initiativeId !== undefined) {
      const initiative = await resolveInitiativeOwnedByProduct(
        this.repository,
        productId,
        input.initiativeId
      );
      if (initiative.lifecycleState === 'ARCHIVED' || initiative.isLegacy === true) {
        throw new ArchivedScopeMutationError('initiative', initiative.id, 'create source');
      }
      scope = createInitiativeScope(productId, initiative.id);
    }

    const title = validateSafeSourceTitle(input.title);
    if (!SOURCE_CATEGORIES.includes(input.category)) {
      throw new DomainError(`Invalid SourceCategory: '${String(input.category)}'`);
    }
    const description = validateSafeSourceDescription(input.description);
    const intakeMethod: SourceIntakeMethod =
      input.intakeMethod ?? (input.originalFilename !== undefined ? 'upload' : 'paste');

    if (
      intakeMethod === 'upload' &&
      (input.originalFilename === undefined || input.originalFilename.trim().length === 0)
    ) {
      throw new DomainError("originalFilename is required when intakeMethod is 'upload'");
    }

    const originalFilename =
      input.originalFilename !== undefined
        ? validateSafeSourceFilename(input.originalFilename)
        : undefined;
    const mimeType = normalizeKnowledgeMimeType(input.mimeType, originalFilename);
    validateKnowledgeTextContent(input.content);

    const byteCount = Buffer.byteLength(input.content, 'utf8');
    if (byteCount > this.limits.maxSourceBytes) {
      throw new SourceContentTooLargeError(byteCount, this.limits.maxSourceBytes);
    }

    const currentSourceCount = await this.repository.countSourcesInProduct(productId);
    if (currentSourceCount >= this.limits.maxSourcesPerProduct) {
      throw new SourceLimitExceededError(
        'sources-per-product',
        currentSourceCount,
        this.limits.maxSourcesPerProduct
      );
    }

    const sourceId = createSourceId(`SRC-${randomUUID().slice(0, 12)}`);
    const sourceType = deriveDefaultSourceTypeForCategory(input.category);
    const actorId = createActorId(input.actorId);
    const capturedAt = input.capturedAt ?? now();

    const revisionRecord = await this.repository.captureSourceRevision({
      sourceId,
      sourceType,
      markdownText: input.content,
      capturedAt,
      actorId,
      scope,
      title,
      category: input.category,
      ...(description !== undefined ? { description } : {}),
      ...(originalFilename !== undefined ? { originalFilename } : {}),
      mimeType,
      intakeMethod,
      byteCount
    });

    const source = (await this.repository.getSource(sourceId, productId)) ?? {
      id: sourceId,
      sourceType,
      scope,
      title,
      category: input.category,
      ...(description !== undefined ? { description } : {}),
      lifecycleState: 'ACTIVE' as const,
      activeRevisionId: revisionRecord.revision.id,
      activeRevision: revisionRecord.revision,
      createdAt: capturedAt,
      createdBy: actorId,
      updatedAt: capturedAt,
      updatedBy: actorId,
      revisionCount: 1,
      latestRevision: revisionRecord.revision
    };

    return { source, revisionRecord };
  }
}

export interface ListSourcesInput {
  readonly productId: ProductId | string;
  readonly scopeKind?: 'product' | 'initiative';
  readonly initiativeId?: InitiativeId | string;
  readonly category?: SourceCategory;
}

export interface ListSourcesResult {
  readonly sources: readonly SourceRecord[];
  readonly limits: SourceIntakeLimits;
}

export class ListSourcesUseCase {
  constructor(
    private readonly repository: IRequirementsRepository,
    private readonly limits: SourceIntakeLimits = resolveSourceIntakeLimits()
  ) {}

  async execute(input: ListSourcesInput): Promise<ListSourcesResult> {
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }

    if (input.scopeKind === 'product' && input.initiativeId !== undefined) {
      throw new InvalidScopeError("Cannot combine scopeKind='product' with an initiativeId filter");
    }

    let initiativeId: InitiativeId | undefined;
    if (input.initiativeId !== undefined) {
      const initiative = await resolveInitiativeOwnedByProduct(
        this.repository,
        productId,
        input.initiativeId
      );
      initiativeId = initiative.id;
    }

    const sources = await this.repository.listSourcesInProduct(productId, {
      ...(input.scopeKind !== undefined ? { scopeKind: input.scopeKind } : {}),
      ...(initiativeId !== undefined ? { initiativeId } : {}),
      ...(input.category !== undefined ? { category: input.category } : {})
    });

    return { sources, limits: this.limits };
  }
}

export interface GetSourceInput {
  readonly productId: ProductId | string;
  readonly sourceId: string;
  readonly revisionId?: string;
  readonly headerInitiativeId?: string;
}

export interface GetSourceResult {
  readonly source: SourceRecord;
  readonly revisions: readonly SourceRevision[];
  readonly activeRevision: SourceRevisionRecord;
}

export class GetSourceUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: GetSourceInput): Promise<GetSourceResult> {
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }

    let headerInitiativeId: InitiativeId | undefined;
    if (input.headerInitiativeId !== undefined) {
      const initiative = await resolveInitiativeOwnedByProduct(
        this.repository,
        productId,
        input.headerInitiativeId
      );
      headerInitiativeId = initiative.id;
    }

    const sourceId = createSourceId(input.sourceId);
    const source = await this.repository.getSource(sourceId, productId);
    if (!source) {
      throw new UnknownSourceError(sourceId, productId);
    }

    if (headerInitiativeId !== undefined) {
      try {
        assertSourceVisibleToScope(
          source.scope,
          createInitiativeScope(productId, headerInitiativeId)
        );
      } catch (error) {
        if (error instanceof CrossScopeOwnershipError) {
          throw new UnknownSourceError(sourceId, productId);
        }
        throw error;
      }
    }

    const revisions = await this.repository.listSourceRevisions(source.id, source.scope);
    const targetRevId =
      input.revisionId !== undefined
        ? createSourceRevisionId(input.revisionId)
        : (source.activeRevisionId ??
          source.latestRevision?.id ??
          revisions[revisions.length - 1]?.id);

    if (!targetRevId) {
      throw new UnknownSourceError(sourceId, productId);
    }

    const activeRevision = await this.repository.getSourceRevision(targetRevId, source.scope);
    if (!activeRevision || activeRevision.revision.sourceId !== source.id) {
      throw new UnknownSourceError(sourceId, productId);
    }

    return { source, revisions, activeRevision };
  }
}

export interface GetSourceRevisionInput {
  readonly productId: ProductId | string;
  readonly sourceId: string;
  readonly revisionId: string;
  readonly headerInitiativeId?: string;
}

export class GetSourceRevisionUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: GetSourceRevisionInput): Promise<SourceRevisionRecord> {
    const getSource = new GetSourceUseCase(this.repository);
    const result = await getSource.execute({
      productId: input.productId,
      sourceId: input.sourceId,
      revisionId: input.revisionId,
      ...(input.headerInitiativeId !== undefined
        ? { headerInitiativeId: input.headerInitiativeId }
        : {})
    });
    return result.activeRevision;
  }
}

export interface AppendSourceRevisionInput {
  readonly productId: ProductId | string;
  readonly sourceId: string;
  readonly intakeMethod?: SourceIntakeMethod;
  readonly originalFilename?: string;
  readonly mimeType?: string;
  readonly content: string;
  readonly supersedesRevisionId?: string;
  readonly actorId: ActorId | string;
  readonly capturedAt?: Instant;
  readonly headerInitiativeId?: string;
}

export interface AppendSourceRevisionResult {
  readonly source: SourceRecord;
  readonly revisionRecord: SourceRevisionRecord;
  readonly deduplicated: boolean;
}

export class AppendSourceRevisionUseCase {
  constructor(
    private readonly repository: IRequirementsRepository,
    private readonly limits: SourceIntakeLimits = resolveSourceIntakeLimits()
  ) {}

  async execute(input: AppendSourceRevisionInput): Promise<AppendSourceRevisionResult> {
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    assertProductCanInitiateWork(product, 'append source revision');

    const sourceId = createSourceId(input.sourceId);
    const source = await this.repository.getSource(sourceId, productId);
    if (!source) {
      throw new UnknownSourceError(sourceId, productId);
    }
    if (source.sourceType === 'design-system' || source.sourceType === 'design-package') {
      throw new CompanionDesignSourceMutationError(
        source.id,
        source.sourceType,
        'append source revision'
      );
    }
    assertSourceActive(source, 'append source revision');

    if (input.headerInitiativeId !== undefined) {
      const headerInitiative = await resolveInitiativeOwnedByProduct(
        this.repository,
        productId,
        input.headerInitiativeId
      );
      if (source.scope.kind === 'initiative' && source.scope.initiativeId !== headerInitiative.id) {
        throw new CrossScopeOwnershipError(
          `Source '${source.id}' belongs to initiative '${source.scope.initiativeId}', not '${headerInitiative.id}'`
        );
      }
    }

    if (source.scope.kind === 'initiative') {
      const initiative = await this.repository.getInitiative(source.scope.initiativeId, productId);
      if (!initiative) {
        throw new UnknownInitiativeError(source.scope.initiativeId, productId);
      }
      if (initiative.lifecycleState === 'ARCHIVED' || initiative.isLegacy === true) {
        throw new ArchivedScopeMutationError('initiative', initiative.id, 'append source revision');
      }
    }

    const intakeMethod: SourceIntakeMethod =
      input.intakeMethod ?? (input.originalFilename !== undefined ? 'upload' : 'paste');
    if (
      intakeMethod === 'upload' &&
      (input.originalFilename === undefined || input.originalFilename.trim().length === 0)
    ) {
      throw new DomainError("originalFilename is required when intakeMethod is 'upload'");
    }

    const originalFilename =
      input.originalFilename !== undefined
        ? validateSafeSourceFilename(input.originalFilename)
        : undefined;
    const mimeType = normalizeKnowledgeMimeType(input.mimeType, originalFilename);
    validateKnowledgeTextContent(input.content);

    const byteCount = Buffer.byteLength(input.content, 'utf8');
    if (byteCount > this.limits.maxSourceBytes) {
      throw new SourceContentTooLargeError(byteCount, this.limits.maxSourceBytes);
    }

    const incomingHash = createHash('sha256').update(input.content, 'utf8').digest('hex');
    const currentActiveRevision = source.activeRevision ?? source.latestRevision;
    const isDeduplicated =
      currentActiveRevision !== undefined && currentActiveRevision.contentHash === incomingHash;

    if (!isDeduplicated && source.revisionCount >= this.limits.maxRevisionsPerSource) {
      throw new SourceLimitExceededError(
        'revisions-per-source',
        source.revisionCount,
        this.limits.maxRevisionsPerSource
      );
    }

    const revisionRecord = await this.repository.captureSourceRevision({
      sourceId: source.id,
      sourceType: source.sourceType,
      markdownText: input.content,
      capturedAt: input.capturedAt ?? now(),
      actorId: createActorId(input.actorId),
      scope: source.scope,
      ...(originalFilename !== undefined ? { originalFilename } : {}),
      mimeType,
      intakeMethod,
      byteCount,
      ...(input.supersedesRevisionId !== undefined
        ? { supersedesRevisionId: createSourceRevisionId(input.supersedesRevisionId) }
        : {})
    });

    const updatedSource = (await this.repository.getSource(source.id, productId)) ?? source;
    return {
      source: updatedSource,
      revisionRecord,
      deduplicated: isDeduplicated
    };
  }
}

export interface UpdateSourceMetadataInput {
  readonly productId: ProductId | string;
  readonly sourceId: string;
  readonly title?: string;
  readonly category?: SourceCategory;
  readonly description?: string;
  readonly actorId: ActorId | string;
  readonly updatedAt?: Instant;
  readonly headerInitiativeId?: string;
}

export class UpdateSourceMetadataUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: UpdateSourceMetadataInput): Promise<SourceRecord> {
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    assertProductCanInitiateWork(product, 'update source metadata');

    const sourceId = createSourceId(input.sourceId);
    const source = await this.repository.getSource(sourceId, productId);
    if (!source) {
      throw new UnknownSourceError(sourceId, productId);
    }
    if (source.sourceType === 'design-system' || source.sourceType === 'design-package') {
      throw new CompanionDesignSourceMutationError(
        source.id,
        source.sourceType,
        'update source metadata'
      );
    }
    assertSourceActive(source, 'update source metadata');

    if (input.headerInitiativeId !== undefined) {
      const headerInitiative = await resolveInitiativeOwnedByProduct(
        this.repository,
        productId,
        input.headerInitiativeId
      );
      if (source.scope.kind === 'initiative' && source.scope.initiativeId !== headerInitiative.id) {
        throw new CrossScopeOwnershipError(
          `Source '${source.id}' belongs to initiative '${source.scope.initiativeId}', not '${headerInitiative.id}'`
        );
      }
    }

    if (source.scope.kind === 'initiative') {
      const initiative = await this.repository.getInitiative(source.scope.initiativeId, productId);
      if (!initiative) {
        throw new UnknownInitiativeError(source.scope.initiativeId, productId);
      }
      if (initiative.lifecycleState === 'ARCHIVED' || initiative.isLegacy === true) {
        throw new ArchivedScopeMutationError('initiative', initiative.id, 'update source metadata');
      }
    }

    const title = input.title !== undefined ? validateSafeSourceTitle(input.title) : undefined;
    if (input.category !== undefined && !SOURCE_CATEGORIES.includes(input.category)) {
      throw new DomainError(`Invalid SourceCategory: '${String(input.category)}'`);
    }
    const hasDescription =
      Object.prototype.hasOwnProperty.call(input, 'description') && input.description !== undefined;
    const description = hasDescription
      ? (validateSafeSourceDescription(input.description) ?? null)
      : undefined;

    return this.repository.updateSourceMetadata({
      sourceId: source.id,
      productId,
      ...(title !== undefined ? { title } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(description !== undefined ? { description } : {}),
      updatedAt: input.updatedAt ?? now(),
      updatedBy: createActorId(input.actorId)
    });
  }
}
