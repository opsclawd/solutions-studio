import crypto from 'node:crypto';
import {
  ArchivedScopeMutationError,
  assertNonLegacyJobScope,
  createBackgroundJob,
  createBackgroundJobId,
  createContextManifestId,
  createDiscoverySession,
  createDiscoverySessionId,
  createIdempotencyKey,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createJobInputManifest,
  createProductId,
  createProductScope,
  CrossScopeOwnershipError,
  HumanActorRequiredForApprovalError,
  isReservedLegacyProductId,
  LegacyScopeAssignmentError,
  type AuthenticatedActor,
  type BackgroundJob,
  type BackgroundJobAttempt,
  type DiscoverySession,
  type DiscoverySessionStatus,
  type JobKind,
  type JobStatus,
  type PlanningScope
} from '@solutions-studio/domain';
import type { IOperationalLogger } from '../../ports/observability/IOperationalLogger.js';
import {
  BackgroundJobNotFoundError,
  DiscoverySessionNotFoundError,
  type IBackgroundJobRepository
} from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { BackgroundJobWorker } from '../../jobs/BackgroundJobWorker.js';
import { sanitizeJobMessage } from '../../jobs/JobFailureClassifier.js';
import { UnknownContextManifestError } from '../product/ContextAssemblyErrors.js';
import { UnknownInitiativeError, UnknownProductError } from '../product/ProductErrors.js';

function sha256Text(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function sha256Json(value: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(value), 'utf8').digest('hex');
}

export interface DiscoveryUseCaseDeps {
  readonly jobRepository: IBackgroundJobRepository;
  readonly requirementsRepository: IRequirementsRepository;
  readonly worker?: BackgroundJobWorker;
  readonly operationalLogger?: IOperationalLogger;
  readonly clock?: () => Date;
}

export interface StartDiscoverySessionInput {
  readonly productId: string;
  readonly initiativeId?: string;
  readonly title: string;
  readonly featureIntentSummary: string;
  readonly contextManifestId?: string;
  readonly idempotencyKey?: string;
  readonly actor: AuthenticatedActor;
}

export interface StartDiscoverySessionOutput {
  readonly session: DiscoverySession;
  readonly job: BackgroundJob;
  readonly idempotentReplay: boolean;
}

export class StartDiscoverySessionUseCase {
  private readonly clock: () => Date;

  constructor(private readonly deps: DiscoveryUseCaseDeps) {
    this.clock = deps.clock ?? (() => new Date());
  }

  async execute(input: StartDiscoverySessionInput): Promise<StartDiscoverySessionOutput> {
    if (isReservedLegacyProductId(input.productId)) {
      throw new LegacyScopeAssignmentError(
        'Discovery sessions cannot be created under the reserved legacy product scope'
      );
    }

    const productId = createProductId(input.productId);
    const product = await this.deps.requirementsRepository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    if (product.lifecycleState === 'ARCHIVED') {
      throw new ArchivedScopeMutationError('product', product.id, 'start discovery session');
    }

    let scope: PlanningScope;
    if (input.initiativeId) {
      const initiativeId = createInitiativeId(input.initiativeId);
      const initiative = await this.deps.requirementsRepository.getInitiative(
        initiativeId,
        productId
      );
      if (!initiative) {
        throw new UnknownInitiativeError(initiativeId, productId);
      }
      if (initiative.lifecycleState === 'ARCHIVED') {
        throw new ArchivedScopeMutationError(
          'initiative',
          initiative.id,
          'start discovery session'
        );
      }
      scope = assertNonLegacyJobScope(createInitiativeScope(productId, initiativeId));
    } else {
      scope = assertNonLegacyJobScope(createProductScope(productId));
    }

    let pinnedManifestId: ReturnType<typeof createContextManifestId> | undefined;
    let pinnedManifestHash: string | undefined;
    if (input.contextManifestId) {
      const manifestId = createContextManifestId(input.contextManifestId);
      const manifest = await this.deps.requirementsRepository.getContextManifest(
        manifestId,
        productId
      );
      if (!manifest) {
        throw new UnknownContextManifestError(manifestId, productId);
      }
      if (
        scope.kind === 'initiative' &&
        manifest.scope.kind === 'initiative' &&
        manifest.scope.initiativeId !== scope.initiativeId
      ) {
        throw new CrossScopeOwnershipError(
          `Context manifest '${manifestId}' belongs to initiative '${manifest.scope.initiativeId}' and cannot be used for initiative '${scope.initiativeId}'`
        );
      }
      pinnedManifestId = manifest.id;
      pinnedManifestHash = manifest.contextHash;
    }

    const nowInstant = createInstant(this.clock().toISOString());
    const normalizedTitle = input.title.trim();
    const normalizedIntent = input.featureIntentSummary.trim();
    const featureIntentDigest = sha256Text(normalizedIntent);
    const inputDigest = sha256Json({
      operationType: 'discovery',
      productId: scope.productId,
      initiativeId: scope.kind === 'initiative' ? scope.initiativeId : null,
      title: normalizedTitle,
      featureIntentDigest,
      contextManifestId: pinnedManifestId ?? null,
      contextManifestHash: pinnedManifestHash ?? null
    });

    const sessionId = createDiscoverySessionId(`ds-${crypto.randomUUID()}`);
    const jobId = createBackgroundJobId(`job-${crypto.randomUUID()}`);
    const idempotencyKey = input.idempotencyKey
      ? createIdempotencyKey(input.idempotencyKey)
      : undefined;

    const inputManifest = createJobInputManifest({
      operationType: 'discovery',
      scope,
      sessionId,
      ...(pinnedManifestId ? { contextManifestId: pinnedManifestId } : {}),
      ...(pinnedManifestHash ? { contextManifestHash: pinnedManifestHash } : {}),
      inputDigest,
      parametersSummary: sanitizeJobMessage(
        `title=${normalizedTitle}; intentDigest=${featureIntentDigest.slice(0, 12)}` +
          (pinnedManifestId ? `; manifest=${pinnedManifestId}` : ''),
        500
      )
    });

    const job = createBackgroundJob({
      id: jobId,
      kind: 'discovery',
      scope,
      sessionId,
      ...(idempotencyKey ? { idempotencyKey } : {}),
      inputManifest,
      totalStages: 3,
      initialStageKey: 'validate-scope-and-inputs',
      initialStageLabel: 'Validate scope & pinned context',
      createdBy: input.actor.id,
      createdAt: nowInstant
    });

    const session = createDiscoverySession({
      id: sessionId,
      scope,
      title: normalizedTitle,
      featureIntentSummary: normalizedIntent,
      featureIntentDigest,
      ...(pinnedManifestId ? { contextManifestId: pinnedManifestId } : {}),
      ...(pinnedManifestHash ? { contextManifestHash: pinnedManifestHash } : {}),
      latestJobId: jobId,
      createdBy: input.actor.id,
      createdAt: nowInstant
    });

    const result = await this.deps.jobRepository.createSessionAndJobAtomic({ session, job });

    if (!result.idempotentReplay) {
      this.deps.operationalLogger?.log(
        'command.executed',
        {
          action: 'discovery_session.started',
          sessionId: result.session.id,
          jobId: result.job.id,
          productId: scope.productId,
          initiativeId: scope.kind === 'initiative' ? scope.initiativeId : undefined
        },
        { actorId: input.actor.id }
      );
      this.deps.worker?.nudge();
    }

    return result;
  }
}

export class ListDiscoverySessionsUseCase {
  constructor(private readonly deps: DiscoveryUseCaseDeps) {}

  async execute(input: {
    readonly productId: string;
    readonly initiativeId?: string;
    readonly status?: DiscoverySessionStatus;
    readonly limit?: number;
  }): Promise<readonly DiscoverySession[]> {
    const productId = createProductId(input.productId);
    const product = await this.deps.requirementsRepository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    return this.deps.jobRepository.listDiscoverySessions(productId, {
      ...(input.initiativeId ? { initiativeId: createInitiativeId(input.initiativeId) } : {}),
      ...(input.status ? { status: input.status } : {}),
      ...(input.limit ? { limit: input.limit } : {})
    });
  }
}

export class GetDiscoverySessionUseCase {
  constructor(private readonly deps: DiscoveryUseCaseDeps) {}

  async execute(input: { readonly productId: string; readonly sessionId: string }): Promise<{
    readonly session: DiscoverySession;
    readonly latestJob?: BackgroundJob;
    readonly attempts: readonly BackgroundJobAttempt[];
  }> {
    const productId = createProductId(input.productId);
    const sessionId = createDiscoverySessionId(input.sessionId);
    const session = await this.deps.jobRepository.getDiscoverySession(sessionId, productId);
    if (!session) {
      throw new DiscoverySessionNotFoundError(sessionId);
    }
    const latestJob = session.latestJobId
      ? await this.deps.jobRepository.getJob(session.latestJobId, productId)
      : undefined;
    const attempts = latestJob
      ? await this.deps.jobRepository.listJobAttempts(latestJob.id, productId)
      : Object.freeze([]);
    return { session, latestJob, attempts };
  }
}

export class ListBackgroundJobsUseCase {
  constructor(private readonly deps: DiscoveryUseCaseDeps) {}

  async execute(input: {
    readonly productId: string;
    readonly sessionId?: string;
    readonly initiativeId?: string;
    readonly kind?: JobKind;
    readonly status?: JobStatus;
    readonly limit?: number;
  }): Promise<readonly BackgroundJob[]> {
    const productId = createProductId(input.productId);
    const product = await this.deps.requirementsRepository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    return this.deps.jobRepository.listJobs(productId, {
      ...(input.sessionId ? { sessionId: createDiscoverySessionId(input.sessionId) } : {}),
      ...(input.initiativeId ? { initiativeId: createInitiativeId(input.initiativeId) } : {}),
      ...(input.kind ? { kind: input.kind } : {}),
      ...(input.status ? { status: input.status } : {}),
      ...(input.limit ? { limit: input.limit } : {})
    });
  }
}

export class GetBackgroundJobUseCase {
  constructor(private readonly deps: DiscoveryUseCaseDeps) {}

  async execute(input: { readonly productId: string; readonly jobId: string }): Promise<{
    readonly job: BackgroundJob;
    readonly attempts: readonly BackgroundJobAttempt[];
  }> {
    const productId = createProductId(input.productId);
    const jobId = createBackgroundJobId(input.jobId);
    const job = await this.deps.jobRepository.getJob(jobId, productId);
    if (!job) {
      throw new BackgroundJobNotFoundError(jobId);
    }
    const attempts = await this.deps.jobRepository.listJobAttempts(job.id, productId);
    return { job, attempts };
  }
}

export class CancelBackgroundJobUseCase {
  private readonly clock: () => Date;

  constructor(private readonly deps: DiscoveryUseCaseDeps) {
    this.clock = deps.clock ?? (() => new Date());
  }

  async execute(input: {
    readonly productId: string;
    readonly jobId: string;
    readonly reason?: string;
    readonly actor: AuthenticatedActor;
  }): Promise<BackgroundJob> {
    if (isReservedLegacyProductId(input.productId)) {
      throw new LegacyScopeAssignmentError('Cannot cancel jobs in legacy scope');
    }
    const productId = createProductId(input.productId);
    const jobId = createBackgroundJobId(input.jobId);
    const product = await this.deps.requirementsRepository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    if (product.lifecycleState === 'ARCHIVED') {
      throw new ArchivedScopeMutationError('product', product.id, 'cancel background job');
    }

    const sanitizedReason = input.reason ? sanitizeJobMessage(input.reason, 400) : undefined;
    const updated = await this.deps.jobRepository.requestJobCancellation({
      jobId,
      productId,
      actorId: input.actor.id,
      now: createInstant(this.clock().toISOString()),
      ...(sanitizedReason ? { reason: sanitizedReason } : {})
    });

    if (updated.status === 'running') {
      this.deps.worker?.requestCancel(jobId, sanitizedReason);
    }

    this.deps.operationalLogger?.log(
      'command.executed',
      {
        action: 'background_job.cancel_requested',
        jobId,
        productId,
        status: updated.status
      },
      { actorId: input.actor.id }
    );

    return updated;
  }
}

export class ResumeBackgroundJobUseCase {
  private readonly clock: () => Date;

  constructor(private readonly deps: DiscoveryUseCaseDeps) {
    this.clock = deps.clock ?? (() => new Date());
  }

  async execute(input: {
    readonly productId: string;
    readonly jobId: string;
    readonly rationale: string;
    readonly decisionRef?: string;
    readonly actor: AuthenticatedActor;
  }): Promise<BackgroundJob> {
    if (isReservedLegacyProductId(input.productId)) {
      throw new LegacyScopeAssignmentError('Cannot resume jobs in legacy scope');
    }
    const productId = createProductId(input.productId);
    const jobId = createBackgroundJobId(input.jobId);
    const product = await this.deps.requirementsRepository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    if (product.lifecycleState === 'ARCHIVED') {
      throw new ArchivedScopeMutationError('product', product.id, 'resume background job');
    }

    const current = await this.deps.jobRepository.getJob(jobId, productId);
    if (!current) {
      throw new BackgroundJobNotFoundError(jobId);
    }

    if (current.status === 'waiting-for-decision' && input.actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        `Resuming job '${jobId}' from waiting-for-decision requires an authenticated human founder actor (received '${input.actor.actorType}')`
      );
    }

    const updated = await this.deps.jobRepository.resumeJob({
      jobId,
      productId,
      actorId: input.actor.id,
      now: createInstant(this.clock().toISOString()),
      rationale: sanitizeJobMessage(input.rationale, 400),
      ...(input.decisionRef ? { decisionRef: input.decisionRef } : {})
    });

    this.deps.operationalLogger?.log(
      'command.executed',
      {
        action: 'background_job.resumed',
        jobId,
        productId,
        previousStatus: current.status
      },
      { actorId: input.actor.id }
    );
    this.deps.worker?.nudge();

    return updated;
  }
}
