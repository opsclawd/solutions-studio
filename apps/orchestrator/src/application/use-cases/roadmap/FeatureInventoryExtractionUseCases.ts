import crypto from 'node:crypto';
import {
  ArchivedScopeMutationError,
  createActorId,
  createBackgroundJob,
  createBackgroundJobId,
  createIdempotencyKey,
  createJobInputManifest,
  createProductId,
  createProductScope,
  createSourceId,
  createSourceRevisionId,
  isReservedLegacyProductId,
  LegacyScopeAssignmentError,
  now,
  type AuthenticatedActor,
  type BackgroundJob,
  type FeatureExtractionRun,
  type FeatureExtractionRunId,
  type SourceRevisionId
} from '@solutions-studio/domain';
import type { StartFeatureExtractionRequestDto } from '@solutions-studio/contracts';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IBackgroundJobRepository } from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IFeatureInventoryRepository } from '../../ports/persistence/IFeatureInventoryRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import { UnknownProductError } from '../product/ProductErrors.js';
import { FeatureExtractionRunNotFoundError } from './FeatureInventoryErrors.js';

export class StartFeatureInventoryExtractionUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly jobRepo: IBackgroundJobRepository,
    private readonly authorizationPolicy: IAuthorizationPolicy,
    private readonly nudgeWorker?: () => void
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly request: StartFeatureExtractionRequestDto;
    readonly actor: AuthenticatedActor;
  }): Promise<{ readonly job: BackgroundJob; readonly idempotentReplay: boolean }> {
    if (isReservedLegacyProductId(input.productId)) {
      throw new LegacyScopeAssignmentError(
        'Feature inventory extraction is not allowed on legacy unscoped product scope'
      );
    }

    this.authorizationPolicy.authorize(input.actor, 'product:manage');

    const productId = createProductId(input.productId);
    const product = await this.requirementsRepo.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    if (product.lifecycleState === 'ARCHIVED') {
      throw new ArchivedScopeMutationError('product', productId, 'extract feature inventory');
    }

    const scope = createProductScope(productId);
    const sourceIds = input.request.sourceIds?.map((id) => createSourceId(id));
    const excludedSourceIds = input.request.excludedSourceIds?.map((id) => createSourceId(id));
    const selectedSourceRevisionIds: Record<string, SourceRevisionId> | undefined = input.request
      .selectedSourceRevisionIds
      ? Object.fromEntries(
          Object.entries(input.request.selectedSourceRevisionIds).map(([k, v]) => [
            k,
            createSourceRevisionId(v)
          ])
        )
      : undefined;

    const digestPayload = JSON.stringify({
      operation: 'feature-inventory-extraction',
      productId,
      sourceIds: sourceIds ? [...sourceIds].sort() : null,
      excludedSourceIds: excludedSourceIds ? [...excludedSourceIds].sort() : null,
      selectedSourceRevisionIds: selectedSourceRevisionIds ?? null,
      maxChunkBytes: input.request.maxChunkBytes ?? null,
      forceReextract: input.request.forceReextract ?? false
    });
    const inputDigest = crypto.createHash('sha256').update(digestPayload, 'utf8').digest('hex');

    const job = createBackgroundJob({
      id: createBackgroundJobId(`JOB-${crypto.randomUUID()}`),
      kind: 'roadmap-planning',
      scope,
      ...(input.request.idempotencyKey
        ? { idempotencyKey: createIdempotencyKey(input.request.idempotencyKey) }
        : {}),
      inputManifest: createJobInputManifest({
        operationType: 'roadmap-planning',
        scope,
        inputDigest,
        parametersSummary: `Feature inventory extraction for product ${productId}`,
        roadmapConfig: {
          operation: 'feature-inventory-extraction',
          ...(sourceIds ? { sourceIds } : {}),
          ...(excludedSourceIds ? { excludedSourceIds } : {}),
          ...(selectedSourceRevisionIds ? { selectedSourceRevisionIds } : {}),
          ...(input.request.maxChunkBytes !== undefined
            ? { maxChunkBytes: input.request.maxChunkBytes }
            : {}),
          ...(input.request.forceReextract !== undefined
            ? { forceReextract: input.request.forceReextract }
            : {})
        }
      }),
      createdBy: createActorId(input.actor.id),
      createdAt: now(),
      totalStages: 4
    });

    const result = await this.jobRepo.createJobWithIdempotency(job);
    if (!result.idempotentReplay) {
      this.nudgeWorker?.();
    }
    return result;
  }
}

export class ListFeatureExtractionRunsUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly featureRepo: IFeatureInventoryRepository,
    private readonly authorizationPolicy: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly actor: AuthenticatedActor;
    readonly limit?: number;
  }): Promise<readonly FeatureExtractionRun[]> {
    this.authorizationPolicy.authorize(input.actor, 'product:manage');
    const productId = createProductId(input.productId);
    const product = await this.requirementsRepo.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    return this.featureRepo.listExtractionRuns(productId, { limit: input.limit });
  }
}

export class GetFeatureExtractionRunUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly featureRepo: IFeatureInventoryRepository,
    private readonly authorizationPolicy: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly runId: FeatureExtractionRunId;
    readonly actor: AuthenticatedActor;
  }): Promise<FeatureExtractionRun> {
    this.authorizationPolicy.authorize(input.actor, 'product:manage');
    const productId = createProductId(input.productId);
    const product = await this.requirementsRepo.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    const run = await this.featureRepo.getExtractionRun(productId, input.runId);
    if (!run) {
      throw new FeatureExtractionRunNotFoundError(productId, input.runId);
    }
    return run;
  }
}
