import { createHash, randomUUID } from 'node:crypto';
import {
  ArchivedDesignArtifactMutationError,
  ArchivedScopeMutationError,
  CrossScopeOwnershipError,
  InvalidScopeError,
  TEXT_DESIGN_MIME_TYPES,
  approveDesignVisualIntent,
  archiveDesignArtifact,
  assertProductCanInitiateWork,
  buildDesignEvidenceLocators,
  createActorId,
  createDesignArtifact,
  createDesignArtifactId,
  createDesignArtifactRevision,
  createDesignArtifactRevisionId,
  createInitiativeId,
  createInitiativeScope,
  createProductId,
  createProductScope,
  createSourceId,
  createSourceRevisionId,
  now,
  resolveDesignContextBundle,
  type ActorId,
  type AuthenticatedActor,
  type DesignArtifact,
  type DesignArtifactKind,
  type DesignArtifactRevision,
  type DesignArtifactRevisionId,
  type DesignContextBundle,
  type DesignOverrideDeclaration,
  type DesignPackageAssetEntry,
  type DesignScreenMetadata,
  type DesignSourceTool,
  type Instant,
  type PinnedProductDesignSystemRef,
  type PlanningScope,
  type ProductId,
  type RepositoryContextSnapshot,
  type SourceRevisionId
} from '@solutions-studio/domain';
import type {
  IRequirementsRepository,
  ScopedBinaryObjectRecord
} from '../../ports/persistence/IRequirementsRepository.js';
import { UnknownInitiativeError, UnknownProductError } from './ProductErrors.js';
import {
  UnknownDesignArtifactError,
  UnknownDesignArtifactRevisionError,
  UnknownDesignAssetError
} from './DesignArtifactErrors.js';
import {
  DesignPackageLimitExceededError,
  DesignPackageValidationError
} from '@solutions-studio/domain';
import {
  buildCompanionSourceManifestMarkdown,
  resolveDesignIntakeLimits,
  validateDesignPackageFiles,
  type DesignIntakeLimits,
  type RawDesignPackageFileInput,
  type ValidatedDesignPackageAsset
} from './DesignPackageValidator.js';

function buildScopedDesignObjectKey(scope: PlanningScope, contentHash: string): string {
  if (scope.kind === 'product') {
    return `products/${scope.productId}/objects/design/sha256/${contentHash}`;
  }
  return `products/${scope.productId}/initiatives/${scope.initiativeId}/design/sha256/${contentHash}`;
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

function assertArtifactHeaderInitiativeScope(
  artifact: DesignArtifact,
  headerInitiativeId?: string
): void {
  if (headerInitiativeId === undefined) return;
  if (artifact.scope.kind === 'initiative' && artifact.scope.initiativeId !== headerInitiativeId) {
    throw new CrossScopeOwnershipError(
      `Design artifact '${artifact.id}' belongs to initiative '${artifact.scope.initiativeId}', not '${headerInitiativeId}'`
    );
  }
}

async function validatePinnedSystemRef(params: {
  readonly repository: IRequirementsRepository;
  readonly productId: ProductId;
  readonly artifactKind: DesignArtifactKind;
  readonly pinnedProductDesignSystem?: PinnedProductDesignSystemRef;
}): Promise<PinnedProductDesignSystemRef | undefined> {
  if (!params.pinnedProductDesignSystem) {
    return undefined;
  }
  if (params.artifactKind === 'product-design-system') {
    throw new InvalidScopeError(`'product-design-system' cannot specify pinnedProductDesignSystem`);
  }
  const sysId = createDesignArtifactId(params.pinnedProductDesignSystem.designArtifactId);
  const revId = createDesignArtifactRevisionId(params.pinnedProductDesignSystem.revisionId);
  const sysArtifact = await params.repository.getDesignArtifact(sysId, params.productId);
  if (!sysArtifact) {
    throw new UnknownDesignArtifactError(sysId, params.productId);
  }
  if (sysArtifact.artifactKind !== 'product-design-system') {
    throw new InvalidScopeError(
      `Pinned design artifact '${sysId}' must have artifactKind 'product-design-system'`
    );
  }
  const sysRevision = await params.repository.getDesignArtifactRevision(revId, sysArtifact.scope);
  if (!sysRevision || sysRevision.designArtifactId !== sysArtifact.id) {
    throw new UnknownDesignArtifactRevisionError(revId, sysId);
  }
  return {
    designArtifactId: sysArtifact.id,
    revisionId: sysRevision.id,
    revisionNumber: sysRevision.revision,
    manifestDigest: sysRevision.manifestDigest
  };
}

async function persistValidatedAssets(params: {
  readonly repository: IRequirementsRepository;
  readonly scope: PlanningScope;
  readonly artifactKind: DesignArtifactKind;
  readonly companionSourceRevisionId: SourceRevisionId;
  readonly validatedAssets: readonly ValidatedDesignPackageAsset[];
  readonly actorId: ActorId;
  readonly timestamp: Instant;
}): Promise<readonly DesignPackageAssetEntry[]> {
  const entries: DesignPackageAssetEntry[] = [];
  for (const asset of params.validatedAssets) {
    const objectKey = buildScopedDesignObjectKey(params.scope, asset.contentHash);
    let existing: ScopedBinaryObjectRecord | undefined =
      await params.repository.findScopedBinaryObjectByKey(objectKey, params.scope);
    if (!existing) {
      existing = await params.repository.saveScopedBinaryObject({
        record: {
          id: `dbo-${randomUUID()}`,
          productId: params.scope.productId,
          ...(params.scope.kind === 'initiative'
            ? { initiativeId: params.scope.initiativeId }
            : {}),
          scopeKind: params.scope.kind,
          objectKey,
          originalPath: asset.relativePath,
          mimeType: asset.mimeType,
          byteCount: asset.byteCount,
          contentHash: asset.contentHash,
          artifactKind: params.artifactKind,
          sourceRevisionId: params.companionSourceRevisionId,
          ...(asset.imageDimensions
            ? { metadata: { imageDimensions: asset.imageDimensions } }
            : {}),
          createdAt: params.timestamp,
          createdBy: params.actorId
        },
        content: asset.bytes
      });
    }

    entries.push({
      assetId: `da-${asset.contentHash.slice(0, 12)}-${entries.length + 1}`,
      relativePath: asset.relativePath,
      assetRole: asset.assetRole,
      mimeType: asset.mimeType,
      ...(asset.declaredMimeType ? { declaredMimeType: asset.declaredMimeType } : {}),
      byteCount: asset.byteCount,
      contentHash: asset.contentHash,
      objectKey: existing.objectKey,
      ...(asset.imageDimensions ? { imageDimensions: asset.imageDimensions } : {})
    });
  }
  return entries;
}

export interface ImportDesignArtifactInput {
  readonly productId: string;
  readonly headerInitiativeId?: string;
  readonly initiativeId?: string;
  readonly artifactKind: DesignArtifactKind;
  readonly title: string;
  readonly description?: string;
  readonly sourceTool: DesignSourceTool;
  readonly toolVersion?: string;
  readonly externalRef?: string;
  readonly pinnedProductDesignSystem?: PinnedProductDesignSystemRef;
  readonly overrideDeclaration?: DesignOverrideDeclaration;
  readonly screens?: readonly DesignScreenMetadata[];
  readonly files: readonly RawDesignPackageFileInput[];
  readonly actorId: ActorId | string;
  readonly capturedAt?: Instant;
}

export interface ImportDesignArtifactResult {
  readonly artifact: DesignArtifact;
  readonly revision: DesignArtifactRevision;
  readonly reused: boolean;
}

export class ImportDesignArtifactUseCase {
  constructor(
    private readonly repository: IRequirementsRepository,
    private readonly limits: DesignIntakeLimits = resolveDesignIntakeLimits()
  ) {}

  async execute(input: ImportDesignArtifactInput): Promise<ImportDesignArtifactResult> {
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    assertProductCanInitiateWork(product, 'import design artifact');

    if (input.headerInitiativeId !== undefined) {
      await resolveInitiativeOwnedByProduct(this.repository, productId, input.headerInitiativeId);
    }

    let scope: PlanningScope;
    if (input.artifactKind === 'product-design-system') {
      if (input.initiativeId !== undefined) {
        throw new InvalidScopeError(
          `'product-design-system' must use product scope and cannot specify initiativeId`
        );
      }
      scope = createProductScope(productId);
    } else {
      const targetInitiativeId = input.initiativeId ?? input.headerInitiativeId;
      if (!targetInitiativeId) {
        throw new InvalidScopeError(
          `'initiative-design-package' requires initiativeId in body or X-Initiative-Id header`
        );
      }
      if (
        input.headerInitiativeId !== undefined &&
        input.initiativeId !== undefined &&
        input.headerInitiativeId !== input.initiativeId
      ) {
        throw new CrossScopeOwnershipError(
          `Request initiativeId '${input.initiativeId}' does not match X-Initiative-Id '${input.headerInitiativeId}'`
        );
      }
      const initiative = await resolveInitiativeOwnedByProduct(
        this.repository,
        productId,
        targetInitiativeId
      );
      if (initiative.lifecycleState === 'ARCHIVED' || initiative.isLegacy === true) {
        throw new ArchivedScopeMutationError('initiative', initiative.id, 'import design package');
      }
      scope = createInitiativeScope(productId, initiative.id);
    }

    const existingCount = await this.repository.countDesignArtifactsInProduct(productId);
    if (existingCount >= this.limits.maxDesignArtifactsPerProduct) {
      throw new DesignPackageLimitExceededError(
        `Product '${productId}' has reached maximum design artifacts (${existingCount}/${this.limits.maxDesignArtifactsPerProduct})`
      );
    }

    const resolvedPin = await validatePinnedSystemRef({
      repository: this.repository,
      productId,
      artifactKind: input.artifactKind,
      pinnedProductDesignSystem: input.pinnedProductDesignSystem
    });

    const screens = input.screens ?? [];
    const validated = validateDesignPackageFiles({
      files: input.files,
      screens,
      sourceTool: input.sourceTool,
      pinnedProductDesignSystem: resolvedPin,
      overrideDeclaration: input.overrideDeclaration,
      limits: this.limits
    });

    const actorId = createActorId(input.actorId);
    const timestamp = input.capturedAt ?? now();
    const designArtifactId = createDesignArtifactId(`des-${randomUUID()}`);
    const revisionId = createDesignArtifactRevisionId(`desrev-${randomUUID()}`);
    const companionSourceId = createSourceId(`src-${randomUUID()}`);

    const precheckAssets: DesignPackageAssetEntry[] = validated.assets.map((asset, index) => ({
      assetId: `dbo-precheck-${index}`,
      relativePath: asset.relativePath,
      mimeType: asset.mimeType,
      assetRole: asset.assetRole,
      byteCount: asset.byteCount,
      contentHash: asset.contentHash,
      objectKey: `precheck/${asset.contentHash}`,
      ...(asset.imageDimensions ? { imageDimensions: asset.imageDimensions } : {})
    }));
    const precheckRevision = createDesignArtifactRevision({
      id: revisionId,
      designArtifactId,
      scope,
      artifactKind: input.artifactKind,
      revision: 1,
      companionSourceRevisionId: createSourceRevisionId('srcrev-precheck'),
      manifestDigest: validated.manifestDigest,
      sourceAttribution: {
        sourceTool: input.sourceTool,
        ...(input.toolVersion ? { toolVersion: input.toolVersion } : {}),
        ...(input.externalRef ? { externalRef: input.externalRef } : {})
      },
      ...(resolvedPin ? { pinnedProductDesignSystem: resolvedPin } : {}),
      ...(input.overrideDeclaration ? { overrideDeclaration: input.overrideDeclaration } : {}),
      assets: precheckAssets,
      screens,
      visualIntentStatus: 'PROPOSED_REFERENCE',
      createdAt: timestamp,
      createdBy: actorId
    });
    createDesignArtifact({
      id: designArtifactId,
      scope,
      artifactKind: input.artifactKind,
      title: input.title,
      ...(input.description !== undefined ? { description: input.description } : {}),
      companionSourceId,
      lifecycleState: 'ACTIVE',
      activeRevisionId: precheckRevision.id,
      latestRevisionNumber: 1,
      createdAt: timestamp,
      createdBy: actorId,
      updatedAt: timestamp,
      updatedBy: actorId
    });

    const manifestMarkdown = buildCompanionSourceManifestMarkdown({
      designArtifactId,
      artifactKind: input.artifactKind,
      title: input.title.trim(),
      revision: 1,
      manifestDigest: validated.manifestDigest,
      sourceTool: input.sourceTool,
      pinnedProductDesignSystem: resolvedPin,
      overrideDeclaration: input.overrideDeclaration,
      assets: validated.assets,
      screens
    });

    const companionSourceRevRecord = await this.repository.captureSourceRevision({
      sourceId: companionSourceId,
      sourceType:
        input.artifactKind === 'product-design-system' ? 'design-system' : 'design-package',
      scope,
      title: input.title.trim(),
      category: 'design',
      ...(input.description !== undefined ? { description: input.description } : {}),
      intakeMethod: 'upload',
      originalFilename: 'design-manifest.md',
      mimeType: 'text/markdown',
      byteCount: Buffer.byteLength(manifestMarkdown, 'utf8'),
      markdownText: manifestMarkdown,
      capturedAt: timestamp,
      actorId
    });
    const companionSourceRevisionId = companionSourceRevRecord.revision.id;

    const assetEntries = await persistValidatedAssets({
      repository: this.repository,
      scope,
      artifactKind: input.artifactKind,
      companionSourceRevisionId,
      validatedAssets: validated.assets,
      actorId,
      timestamp
    });

    const evidenceLocators = buildDesignEvidenceLocators({
      designArtifactId,
      revision: 1,
      assets: assetEntries,
      screens
    });

    const revision = createDesignArtifactRevision({
      id: revisionId,
      designArtifactId,
      scope,
      artifactKind: input.artifactKind,
      revision: 1,
      companionSourceRevisionId,
      manifestDigest: validated.manifestDigest,
      sourceAttribution: {
        sourceTool: input.sourceTool,
        ...(input.toolVersion ? { toolVersion: input.toolVersion } : {}),
        ...(input.externalRef ? { externalRef: input.externalRef } : {})
      },
      ...(resolvedPin ? { pinnedProductDesignSystem: resolvedPin } : {}),
      ...(input.overrideDeclaration ? { overrideDeclaration: input.overrideDeclaration } : {}),
      assets: assetEntries,
      screens,
      evidenceLocators,
      visualIntentStatus: 'PROPOSED_REFERENCE',
      createdAt: timestamp,
      createdBy: actorId
    });

    const artifact = createDesignArtifact({
      id: designArtifactId,
      scope,
      artifactKind: input.artifactKind,
      title: input.title,
      ...(input.description !== undefined ? { description: input.description } : {}),
      companionSourceId,
      lifecycleState: 'ACTIVE',
      activeRevisionId: revision.id,
      latestRevisionNumber: 1,
      createdAt: timestamp,
      createdBy: actorId,
      updatedAt: timestamp,
      updatedBy: actorId
    });

    await this.repository.saveDesignArtifact(artifact);
    await this.repository.saveDesignArtifactRevision(revision);

    return { artifact, revision, reused: false };
  }
}

export interface AppendDesignArtifactRevisionInput {
  readonly productId: string;
  readonly headerInitiativeId?: string;
  readonly designArtifactId: string;
  readonly sourceTool: DesignSourceTool;
  readonly toolVersion?: string;
  readonly externalRef?: string;
  readonly pinnedProductDesignSystem?: PinnedProductDesignSystemRef;
  readonly overrideDeclaration?: DesignOverrideDeclaration;
  readonly screens?: readonly DesignScreenMetadata[];
  readonly files: readonly RawDesignPackageFileInput[];
  readonly actorId: ActorId | string;
  readonly capturedAt?: Instant;
}

export class AppendDesignArtifactRevisionUseCase {
  constructor(
    private readonly repository: IRequirementsRepository,
    private readonly limits: DesignIntakeLimits = resolveDesignIntakeLimits()
  ) {}

  async execute(input: AppendDesignArtifactRevisionInput): Promise<ImportDesignArtifactResult> {
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    assertProductCanInitiateWork(product, 'append design artifact revision');

    const designArtifactId = createDesignArtifactId(input.designArtifactId);
    const artifact = await this.repository.getDesignArtifact(designArtifactId, productId);
    if (!artifact) {
      throw new UnknownDesignArtifactError(designArtifactId, productId);
    }
    assertArtifactHeaderInitiativeScope(artifact, input.headerInitiativeId);

    if (artifact.lifecycleState === 'ARCHIVED') {
      throw new ArchivedDesignArtifactMutationError(artifact.id, 'append revision');
    }

    if (artifact.scope.kind === 'initiative') {
      const initiative = await this.repository.getInitiative(
        artifact.scope.initiativeId,
        productId
      );
      if (!initiative) {
        throw new UnknownInitiativeError(artifact.scope.initiativeId, productId);
      }
      if (initiative.lifecycleState === 'ARCHIVED' || initiative.isLegacy === true) {
        throw new ArchivedScopeMutationError(
          'initiative',
          initiative.id,
          'append design artifact revision'
        );
      }
    }

    const resolvedPin = await validatePinnedSystemRef({
      repository: this.repository,
      productId,
      artifactKind: artifact.artifactKind,
      pinnedProductDesignSystem: input.pinnedProductDesignSystem
    });

    const screens = input.screens ?? [];
    const validated = validateDesignPackageFiles({
      files: input.files,
      screens,
      sourceTool: input.sourceTool,
      pinnedProductDesignSystem: resolvedPin,
      overrideDeclaration: input.overrideDeclaration,
      limits: this.limits
    });

    // Idempotent re-import/retry check
    const existingByDigest = await this.repository.findDesignArtifactRevisionByDigest(
      artifact.id,
      validated.manifestDigest
    );
    if (existingByDigest) {
      return { artifact, revision: existingByDigest, reused: true };
    }

    const existingRevisions = await this.repository.listDesignArtifactRevisions(
      artifact.id,
      artifact.scope
    );
    if (existingRevisions.length >= this.limits.maxRevisionsPerDesignArtifact) {
      throw new DesignPackageLimitExceededError(
        `Design artifact '${artifact.id}' has reached maximum revisions (${existingRevisions.length}/${this.limits.maxRevisionsPerDesignArtifact})`
      );
    }

    const previousLatest = existingRevisions[existingRevisions.length - 1];
    const nextRevNumber = artifact.latestRevisionNumber + 1;
    const actorId = createActorId(input.actorId);
    const timestamp = input.capturedAt ?? now();
    const revisionId = createDesignArtifactRevisionId(`desrev-${randomUUID()}`);

    const precheckAssets: DesignPackageAssetEntry[] = validated.assets.map((asset, index) => ({
      assetId: `dbo-precheck-${index}`,
      relativePath: asset.relativePath,
      mimeType: asset.mimeType,
      assetRole: asset.assetRole,
      byteCount: asset.byteCount,
      contentHash: asset.contentHash,
      objectKey: `precheck/${asset.contentHash}`,
      ...(asset.imageDimensions ? { imageDimensions: asset.imageDimensions } : {})
    }));
    createDesignArtifactRevision({
      id: revisionId,
      designArtifactId: artifact.id,
      scope: artifact.scope,
      artifactKind: artifact.artifactKind,
      revision: nextRevNumber,
      ...(previousLatest ? { supersedes: previousLatest.id } : {}),
      companionSourceRevisionId: createSourceRevisionId('srcrev-precheck'),
      manifestDigest: validated.manifestDigest,
      sourceAttribution: {
        sourceTool: input.sourceTool,
        ...(input.toolVersion ? { toolVersion: input.toolVersion } : {}),
        ...(input.externalRef ? { externalRef: input.externalRef } : {})
      },
      ...(resolvedPin ? { pinnedProductDesignSystem: resolvedPin } : {}),
      ...(input.overrideDeclaration ? { overrideDeclaration: input.overrideDeclaration } : {}),
      assets: precheckAssets,
      screens,
      visualIntentStatus: 'PROPOSED_REFERENCE',
      createdAt: timestamp,
      createdBy: actorId
    });

    const manifestMarkdown = buildCompanionSourceManifestMarkdown({
      designArtifactId: artifact.id,
      artifactKind: artifact.artifactKind,
      title: artifact.title,
      revision: nextRevNumber,
      manifestDigest: validated.manifestDigest,
      sourceTool: input.sourceTool,
      pinnedProductDesignSystem: resolvedPin,
      overrideDeclaration: input.overrideDeclaration,
      assets: validated.assets,
      screens
    });

    const companionSourceRevRecord = await this.repository.captureSourceRevision({
      sourceId: artifact.companionSourceId,
      sourceType:
        artifact.artifactKind === 'product-design-system' ? 'design-system' : 'design-package',
      scope: artifact.scope,
      title: artifact.title,
      category: 'design',
      intakeMethod: 'upload',
      originalFilename: 'design-manifest.md',
      mimeType: 'text/markdown',
      byteCount: Buffer.byteLength(manifestMarkdown, 'utf8'),
      ...(previousLatest ? { supersedesRevisionId: previousLatest.companionSourceRevisionId } : {}),
      markdownText: manifestMarkdown,
      capturedAt: timestamp,
      actorId
    });
    const companionSourceRevisionId = companionSourceRevRecord.revision.id;

    const assetEntries = await persistValidatedAssets({
      repository: this.repository,
      scope: artifact.scope,
      artifactKind: artifact.artifactKind,
      companionSourceRevisionId,
      validatedAssets: validated.assets,
      actorId,
      timestamp
    });

    const evidenceLocators = buildDesignEvidenceLocators({
      designArtifactId: artifact.id,
      revision: nextRevNumber,
      assets: assetEntries,
      screens
    });

    const revision = createDesignArtifactRevision({
      id: revisionId,
      designArtifactId: artifact.id,
      scope: artifact.scope,
      artifactKind: artifact.artifactKind,
      revision: nextRevNumber,
      ...(previousLatest ? { supersedes: previousLatest.id } : {}),
      companionSourceRevisionId,
      manifestDigest: validated.manifestDigest,
      sourceAttribution: {
        sourceTool: input.sourceTool,
        ...(input.toolVersion ? { toolVersion: input.toolVersion } : {}),
        ...(input.externalRef ? { externalRef: input.externalRef } : {})
      },
      ...(resolvedPin ? { pinnedProductDesignSystem: resolvedPin } : {}),
      ...(input.overrideDeclaration ? { overrideDeclaration: input.overrideDeclaration } : {}),
      assets: assetEntries,
      screens,
      evidenceLocators,
      visualIntentStatus: 'PROPOSED_REFERENCE',
      createdAt: timestamp,
      createdBy: actorId
    });

    const updatedArtifact: DesignArtifact = Object.freeze({
      ...artifact,
      activeRevisionId: revision.id,
      latestRevisionNumber: nextRevNumber,
      updatedAt: timestamp,
      updatedBy: actorId
    });

    await this.repository.saveDesignArtifactRevision(revision);
    await this.repository.updateDesignArtifact(updatedArtifact);

    return { artifact: updatedArtifact, revision, reused: false };
  }
}

export class ListDesignArtifactsUseCase {
  constructor(
    private readonly repository: IRequirementsRepository,
    private readonly limits: DesignIntakeLimits = resolveDesignIntakeLimits()
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly initiativeId?: string;
    readonly artifactKind?: DesignArtifactKind;
    readonly includeArchived?: boolean;
  }): Promise<{
    readonly artifacts: readonly DesignArtifact[];
    readonly limits: DesignIntakeLimits;
  }> {
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    if (input.initiativeId !== undefined) {
      await resolveInitiativeOwnedByProduct(this.repository, productId, input.initiativeId);
    }
    const artifacts = await this.repository.listDesignArtifacts(productId, {
      ...(input.initiativeId !== undefined ? { initiativeId: input.initiativeId } : {}),
      ...(input.artifactKind !== undefined ? { artifactKind: input.artifactKind } : {}),
      includeArchived: input.includeArchived ?? false
    });
    return { artifacts, limits: this.limits };
  }
}

export class GetDesignArtifactUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: {
    readonly productId: string;
    readonly designArtifactId: string;
    readonly headerInitiativeId?: string;
  }): Promise<{
    readonly artifact: DesignArtifact;
    readonly revisions: readonly DesignArtifactRevision[];
  }> {
    const productId = createProductId(input.productId);
    const designArtifactId = createDesignArtifactId(input.designArtifactId);
    const artifact = await this.repository.getDesignArtifact(designArtifactId, productId);
    if (!artifact) {
      throw new UnknownDesignArtifactError(designArtifactId, productId);
    }
    assertArtifactHeaderInitiativeScope(artifact, input.headerInitiativeId);
    const revisions = await this.repository.listDesignArtifactRevisions(
      artifact.id,
      artifact.scope
    );
    return { artifact, revisions };
  }
}

export class GetDesignArtifactRevisionUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: {
    readonly productId: string;
    readonly designArtifactId: string;
    readonly revisionId: string;
    readonly headerInitiativeId?: string;
  }): Promise<{
    readonly artifact: DesignArtifact;
    readonly revision: DesignArtifactRevision;
  }> {
    const productId = createProductId(input.productId);
    const designArtifactId = createDesignArtifactId(input.designArtifactId);
    const revisionId = createDesignArtifactRevisionId(input.revisionId);
    const artifact = await this.repository.getDesignArtifact(designArtifactId, productId);
    if (!artifact) {
      throw new UnknownDesignArtifactError(designArtifactId, productId);
    }
    assertArtifactHeaderInitiativeScope(artifact, input.headerInitiativeId);
    const revision = await this.repository.getDesignArtifactRevision(revisionId, artifact.scope);
    if (!revision || revision.designArtifactId !== artifact.id) {
      throw new UnknownDesignArtifactRevisionError(revisionId, artifact.id);
    }
    return { artifact, revision };
  }
}

export class GetDesignAssetContentUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: {
    readonly productId: string;
    readonly designArtifactId: string;
    readonly revisionId: string;
    readonly assetId: string;
    readonly headerInitiativeId?: string;
  }): Promise<{
    readonly artifact: DesignArtifact;
    readonly revision: DesignArtifactRevision;
    readonly asset: DesignPackageAssetEntry;
    readonly bytes: Uint8Array;
  }> {
    const productId = createProductId(input.productId);
    const designArtifactId = createDesignArtifactId(input.designArtifactId);
    const revisionId = createDesignArtifactRevisionId(input.revisionId);

    const artifact = await this.repository.getDesignArtifact(designArtifactId, productId);
    if (!artifact) {
      throw new UnknownDesignArtifactError(designArtifactId, productId);
    }
    assertArtifactHeaderInitiativeScope(artifact, input.headerInitiativeId);

    const revision = await this.repository.getDesignArtifactRevision(revisionId, artifact.scope);
    if (!revision || revision.designArtifactId !== artifact.id) {
      throw new UnknownDesignArtifactRevisionError(revisionId, artifact.id);
    }

    const asset = revision.assets.find((a) => a.assetId === input.assetId);
    if (!asset) {
      throw new UnknownDesignAssetError(input.assetId, revision.id);
    }

    const record = await this.repository.findScopedBinaryObjectByKey(
      asset.objectKey,
      artifact.scope
    );
    if (!record) {
      throw new UnknownDesignAssetError(input.assetId, revision.id);
    }
    const loaded = await this.repository.getScopedBinaryObjectContent(record.id, artifact.scope);
    if (!loaded) {
      throw new UnknownDesignAssetError(input.assetId, revision.id);
    }

    const actualHash = createHash('sha256').update(loaded.content).digest('hex');
    if (actualHash !== asset.contentHash) {
      throw new DesignPackageValidationError(
        `Stored binary object integrity check failed for asset '${asset.assetId}'`
      );
    }

    return { artifact, revision, asset, bytes: loaded.content };
  }
}

export class SelectActiveDesignRevisionUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: {
    readonly productId: string;
    readonly designArtifactId: string;
    readonly revisionId: string;
    readonly actorId: ActorId | string;
    readonly headerInitiativeId?: string;
  }): Promise<{ readonly artifact: DesignArtifact; readonly revision: DesignArtifactRevision }> {
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    assertProductCanInitiateWork(product, 'select active design revision');

    const designArtifactId = createDesignArtifactId(input.designArtifactId);
    const artifact = await this.repository.getDesignArtifact(designArtifactId, productId);
    if (!artifact) {
      throw new UnknownDesignArtifactError(designArtifactId, productId);
    }
    assertArtifactHeaderInitiativeScope(artifact, input.headerInitiativeId);

    if (artifact.lifecycleState === 'ARCHIVED') {
      throw new ArchivedDesignArtifactMutationError(artifact.id, 'select active revision');
    }

    const revisionId = createDesignArtifactRevisionId(input.revisionId);
    const revision = await this.repository.getDesignArtifactRevision(revisionId, artifact.scope);
    if (!revision || revision.designArtifactId !== artifact.id) {
      throw new UnknownDesignArtifactRevisionError(revisionId, artifact.id);
    }

    const actorId = createActorId(input.actorId);
    const timestamp = now();
    const updatedArtifact: DesignArtifact = Object.freeze({
      ...artifact,
      activeRevisionId: revision.id,
      updatedAt: timestamp,
      updatedBy: actorId
    });

    await this.repository.updateDesignArtifact(updatedArtifact);
    await this.repository.setActiveSourceRevision({
      sourceId: artifact.companionSourceId,
      productId,
      revisionId: revision.companionSourceRevisionId,
      updatedAt: timestamp,
      updatedBy: actorId
    });

    return { artifact: updatedArtifact, revision };
  }
}

export class ApproveDesignVisualIntentUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: {
    readonly productId: string;
    readonly designArtifactId: string;
    readonly revisionId: string;
    readonly actor: AuthenticatedActor;
    readonly rationale: string;
    readonly headerInitiativeId?: string;
  }): Promise<{
    readonly artifact: DesignArtifact;
    readonly revision: DesignArtifactRevision;
  }> {
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    assertProductCanInitiateWork(product, 'approve design visual intent');

    const designArtifactId = createDesignArtifactId(input.designArtifactId);
    const artifact = await this.repository.getDesignArtifact(designArtifactId, productId);
    if (!artifact) {
      throw new UnknownDesignArtifactError(designArtifactId, productId);
    }
    assertArtifactHeaderInitiativeScope(artifact, input.headerInitiativeId);

    const revisionId = createDesignArtifactRevisionId(input.revisionId);
    const targetRevision = await this.repository.getDesignArtifactRevision(
      revisionId,
      artifact.scope
    );
    if (!targetRevision || targetRevision.designArtifactId !== artifact.id) {
      throw new UnknownDesignArtifactRevisionError(revisionId, artifact.id);
    }

    const previouslyApproved = artifact.approvedRevisionId
      ? await this.repository.getDesignArtifactRevision(artifact.approvedRevisionId, artifact.scope)
      : undefined;

    const result = approveDesignVisualIntent({
      artifact,
      targetRevision,
      previouslyApprovedRevision: previouslyApproved,
      actor: input.actor,
      rationale: input.rationale
    });

    if (result.supersededRevision) {
      await this.repository.updateDesignArtifactRevision(result.supersededRevision);
    }
    await this.repository.updateDesignArtifactRevision(result.approvedRevision);
    await this.repository.updateDesignArtifact(result.artifact);
    await this.repository.setActiveSourceRevision({
      sourceId: artifact.companionSourceId,
      productId,
      revisionId: result.approvedRevision.companionSourceRevisionId,
      updatedAt: result.artifact.updatedAt,
      updatedBy: input.actor.id
    });

    return { artifact: result.artifact, revision: result.approvedRevision };
  }
}

export class ArchiveDesignArtifactUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: {
    readonly productId: string;
    readonly designArtifactId: string;
    readonly actorId: ActorId | string;
    readonly rationale: string;
    readonly headerInitiativeId?: string;
  }): Promise<DesignArtifact> {
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    assertProductCanInitiateWork(product, 'archive design artifact');

    const designArtifactId = createDesignArtifactId(input.designArtifactId);
    const artifact = await this.repository.getDesignArtifact(designArtifactId, productId);
    if (!artifact) {
      throw new UnknownDesignArtifactError(designArtifactId, productId);
    }
    assertArtifactHeaderInitiativeScope(artifact, input.headerInitiativeId);

    const actorId = createActorId(input.actorId);
    const archived = archiveDesignArtifact({
      artifact,
      actorId,
      rationale: input.rationale
    });

    await this.repository.updateDesignArtifact(archived);
    await this.repository.archiveSource({
      sourceId: artifact.companionSourceId,
      productId,
      rationale: archived.archiveRationale ?? input.rationale.trim(),
      archivedAt: archived.archivedAt ?? now(),
      archivedBy: actorId
    });

    return archived;
  }
}

export class GetDesignContextUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: {
    readonly productId: string;
    readonly initiativeId?: string;
    readonly productDesignSystemRevisionId?: string;
    readonly initiativeDesignPackageRevisionId?: string;
    readonly maxTextBytesPerFile?: number;
    readonly maxTotalTextBytes?: number;
  }): Promise<DesignContextBundle> {
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }

    if (input.initiativeDesignPackageRevisionId !== undefined && input.initiativeId === undefined) {
      throw new InvalidScopeError(
        'initiativeId is required when pinning initiativeDesignPackageRevisionId'
      );
    }

    if (input.initiativeId !== undefined) {
      await resolveInitiativeOwnedByProduct(this.repository, productId, input.initiativeId);
    }

    const artifacts = await this.repository.listDesignArtifacts(productId, {
      includeArchived: true
    });

    const revisionsById = new Map<DesignArtifactRevisionId, DesignArtifactRevision>();
    const textByObjectKey = new Map<string, string>();

    const loadRevisionAndText = async (
      artifact: DesignArtifact,
      revId: DesignArtifactRevisionId
    ): Promise<DesignArtifactRevision | undefined> => {
      const existing = revisionsById.get(revId);
      if (existing) return existing;
      const rev = await this.repository.getDesignArtifactRevision(revId, artifact.scope);
      if (!rev) return undefined;
      revisionsById.set(rev.id, rev);
      for (const asset of rev.assets) {
        if (TEXT_DESIGN_MIME_TYPES.has(asset.mimeType) && !textByObjectKey.has(asset.objectKey)) {
          const objRecord = await this.repository.findScopedBinaryObjectByKey(
            asset.objectKey,
            artifact.scope
          );
          if (objRecord) {
            const loaded = await this.repository.getScopedBinaryObjectContent(
              objRecord.id,
              artifact.scope
            );
            if (loaded) {
              textByObjectKey.set(asset.objectKey, new TextDecoder('utf-8').decode(loaded.content));
            }
          }
        }
      }
      return rev;
    };

    for (const artifact of artifacts) {
      if (artifact.activeRevisionId) {
        await loadRevisionAndText(artifact, artifact.activeRevisionId);
      }
    }

    let pinnedSysRevId: DesignArtifactRevisionId | undefined;
    if (input.productDesignSystemRevisionId !== undefined) {
      pinnedSysRevId = createDesignArtifactRevisionId(input.productDesignSystemRevisionId);
      let found = false;
      for (const artifact of artifacts) {
        if (artifact.artifactKind !== 'product-design-system') continue;
        const rev = await loadRevisionAndText(artifact, pinnedSysRevId);
        if (rev && rev.designArtifactId === artifact.id) {
          found = true;
          break;
        }
      }
      if (!found) {
        throw new UnknownDesignArtifactRevisionError(pinnedSysRevId);
      }
    }

    let pinnedPkgRevId: DesignArtifactRevisionId | undefined;
    if (input.initiativeDesignPackageRevisionId !== undefined) {
      pinnedPkgRevId = createDesignArtifactRevisionId(input.initiativeDesignPackageRevisionId);
      let found = false;
      for (const artifact of artifacts) {
        if (artifact.artifactKind !== 'initiative-design-package') continue;
        if (
          input.initiativeId !== undefined &&
          artifact.scope.kind === 'initiative' &&
          artifact.scope.initiativeId !== input.initiativeId
        ) {
          continue;
        }
        const rev = await loadRevisionAndText(artifact, pinnedPkgRevId);
        if (rev && rev.designArtifactId === artifact.id) {
          found = true;
          break;
        }
      }
      if (!found) {
        throw new UnknownDesignArtifactRevisionError(pinnedPkgRevId);
      }
    }

    let repoSnapshot: RepositoryContextSnapshot | undefined;
    const repos = await this.repository.listRegisteredRepositories(productId, {
      includeArchived: false
    });
    if (repos.length > 0) {
      const candidates: RepositoryContextSnapshot[] = [];
      for (const repo of repos) {
        const latest = await this.repository.getLatestRepositoryContextSnapshot(productId, repo.id);
        if (latest) candidates.push(latest);
      }
      candidates.sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));
      repoSnapshot = candidates[0];
    }

    return resolveDesignContextBundle({
      productId,
      ...(input.initiativeId !== undefined ? { initiativeId: input.initiativeId } : {}),
      artifacts,
      revisionsById,
      readTextAsset: (_rev, asset) => textByObjectKey.get(asset.objectKey),
      repoSnapshot,
      ...(pinnedSysRevId !== undefined ? { productDesignSystemRevisionId: pinnedSysRevId } : {}),
      ...(pinnedPkgRevId !== undefined
        ? { initiativeDesignPackageRevisionId: pinnedPkgRevId }
        : {}),
      ...(input.maxTextBytesPerFile !== undefined
        ? { maxTextBytesPerFile: input.maxTextBytesPerFile }
        : {}),
      ...(input.maxTotalTextBytes !== undefined
        ? { maxTotalTextBytes: input.maxTotalTextBytes }
        : {})
    });
  }
}
