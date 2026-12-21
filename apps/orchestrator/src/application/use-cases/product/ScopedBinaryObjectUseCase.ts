import { createHash, randomUUID } from 'node:crypto';
import {
  assertProductCanInitiateWork,
  assertSourceVisibleToScope,
  createActorId,
  createBinaryEvidenceDescriptor,
  createSourceRevisionId,
  CrossScopeOwnershipError,
  InvalidScopeError,
  now,
  validatePlanningScope,
  type ActorId,
  type DesignArtifactKind,
  type DesignEvidenceMimeType,
  type Instant,
  type PlanningScope,
  type SourceRevisionId
} from '@solutions-studio/domain';
import type {
  IRequirementsRepository,
  ScopedBinaryObjectRecord
} from '../../ports/persistence/IRequirementsRepository.js';
import {
  UnknownInitiativeError,
  UnknownProductError,
  UnknownScopedBinaryObjectError
} from './ProductErrors.js';

export interface SaveScopedBinaryObjectUseCaseInput {
  readonly id?: string;
  readonly scope: PlanningScope;
  readonly objectKey?: string;
  readonly originalPath: string;
  readonly mimeType: DesignEvidenceMimeType;
  readonly content: Uint8Array;
  readonly artifactKind?: DesignArtifactKind;
  readonly sourceRevisionId?: SourceRevisionId | string;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly createdBy: ActorId | string;
  readonly createdAt?: Instant;
}

export function buildExpectedBinaryObjectKeyPrefix(scope: PlanningScope): string {
  if (scope.kind === 'product') {
    return `products/${scope.productId}/objects/`;
  }
  return `products/${scope.productId}/initiatives/${scope.initiativeId}/`;
}

export function assertScopedBinaryObjectKey(objectKey: string, scope: PlanningScope): void {
  const expectedPrefix = buildExpectedBinaryObjectKeyPrefix(scope);
  if (!objectKey.startsWith(expectedPrefix)) {
    throw new InvalidScopeError(
      `Scoped binary objectKey '${objectKey}' must start with '${expectedPrefix}'`
    );
  }
  if (
    scope.kind === 'product' &&
    objectKey.startsWith(`products/${scope.productId}/initiatives/`)
  ) {
    throw new InvalidScopeError(
      `Product-scoped binary objectKey '${objectKey}' cannot reside under initiatives/ namespace`
    );
  }
}

export function assertArtifactKindMatchesScopeKind(
  artifactKind: DesignArtifactKind | undefined,
  scopeKind: 'product' | 'initiative'
): void {
  if (artifactKind === 'product-design-system' && scopeKind !== 'product') {
    throw new InvalidScopeError(
      `artifactKind 'product-design-system' requires scopeKind='product'`
    );
  }
  if (artifactKind === 'initiative-design-package' && scopeKind !== 'initiative') {
    throw new InvalidScopeError(
      `artifactKind 'initiative-design-package' requires scopeKind='initiative'`
    );
  }
}

export class ScopedBinaryObjectUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async save(input: SaveScopedBinaryObjectUseCaseInput): Promise<ScopedBinaryObjectRecord> {
    const scope = validatePlanningScope(input.scope);

    const product = await this.repository.getProduct(scope.productId);
    if (!product) {
      throw new UnknownProductError(scope.productId);
    }
    assertProductCanInitiateWork(product, 'save binary object');

    if (scope.kind === 'initiative') {
      const initiative = await this.repository.getInitiative(scope.initiativeId);
      if (!initiative) {
        throw new UnknownInitiativeError(scope.initiativeId, scope.productId);
      }
      if (initiative.productId !== scope.productId) {
        throw new CrossScopeOwnershipError(
          `Initiative '${scope.initiativeId}' belongs to product '${initiative.productId}', not '${scope.productId}'`
        );
      }
    }

    assertArtifactKindMatchesScopeKind(input.artifactKind, scope.kind);

    const id = input.id?.trim() || `bin-${randomUUID()}`;
    const objectKey = input.objectKey ?? `${buildExpectedBinaryObjectKeyPrefix(scope)}${id}`;
    assertScopedBinaryObjectKey(objectKey, scope);

    const contentHash = createHash('sha256').update(input.content).digest('hex');
    const descriptor = createBinaryEvidenceDescriptor({
      objectKey,
      originalPath: input.originalPath,
      mimeType: input.mimeType,
      byteCount: input.content.byteLength,
      contentHash
    });

    let sourceRevisionId: SourceRevisionId | undefined;
    if (input.sourceRevisionId !== undefined) {
      sourceRevisionId = createSourceRevisionId(input.sourceRevisionId);
      const sourceRev = await this.repository.getSourceRevision(sourceRevisionId, scope);
      if (!sourceRev) {
        throw new CrossScopeOwnershipError(
          `SourceRevision '${sourceRevisionId}' does not exist in or is not visible to scope '${scope.kind}:${scope.productId}'`
        );
      }
      assertSourceVisibleToScope(
        sourceRev.revision.scope,
        scope,
        'ScopedBinaryObject sourceRevisionId visibility'
      );
    }

    const record: ScopedBinaryObjectRecord = {
      id,
      productId: scope.productId,
      ...(scope.kind === 'initiative' ? { initiativeId: scope.initiativeId } : {}),
      scopeKind: scope.kind,
      objectKey: descriptor.objectKey,
      originalPath: descriptor.originalPath,
      mimeType: descriptor.mimeType,
      byteCount: descriptor.byteCount,
      contentHash: descriptor.contentHash,
      ...(input.artifactKind !== undefined ? { artifactKind: input.artifactKind } : {}),
      ...(sourceRevisionId !== undefined ? { sourceRevisionId } : {}),
      ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
      createdAt: input.createdAt ?? now(),
      createdBy: createActorId(input.createdBy)
    };

    return this.repository.saveScopedBinaryObject({
      record,
      content: input.content
    });
  }

  async getMetadata(id: string, scope: PlanningScope): Promise<ScopedBinaryObjectRecord> {
    const validatedScope = validatePlanningScope(scope);
    const record = await this.repository.getScopedBinaryObject(id, validatedScope);
    if (!record) {
      throw new UnknownScopedBinaryObjectError(id);
    }
    return record;
  }

  async getContent(
    id: string,
    scope: PlanningScope
  ): Promise<{ readonly record: ScopedBinaryObjectRecord; readonly content: Uint8Array }> {
    const validatedScope = validatePlanningScope(scope);
    const result = await this.repository.getScopedBinaryObjectContent(id, validatedScope);
    if (!result) {
      throw new UnknownScopedBinaryObjectError(id);
    }
    return result;
  }

  async list(scope: PlanningScope): Promise<readonly ScopedBinaryObjectRecord[]> {
    const validatedScope = validatePlanningScope(scope);
    return this.repository.listScopedBinaryObjects(validatedScope);
  }
}
