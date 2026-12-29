import crypto from 'node:crypto';
import {
  ArchivedScopeMutationError,
  assertNonLegacyJobScope,
  createBackgroundJob,
  createBackgroundJobId,
  createClarificationProposalId,
  createConfirmedDesignObservation,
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
  createRequirementRevisionId,
  createSourceId,
  CrossScopeOwnershipError,
  DomainError,
  evaluateDecisionQueueReadiness,
  HumanActorRequiredForApprovalError,
  IdempotencyConflictError,
  isReservedLegacyProductId,
  LegacyScopeAssignmentError,
  MAX_DISCOVERY_INTENT_SUMMARY_LENGTH,
  rankCandidateFindings,
  rankClarificationProposals,
  type AuthenticatedActor,
  type BackgroundJob,
  type BackgroundJobAttempt,
  type CandidateFinding,
  type ClarificationProposal,
  type ConfirmedDesignObservation,
  type ContextManifest,
  type DecisionQueueReadinessSummary,
  type DiscoveryReconciliationRun,
  type DiscoverySession,
  type DiscoverySessionStatus,
  type DiscoveryStalenessReport,
  type FounderDecisionId,
  type FounderDecisionRecord,
  type Instant,
  type JobCompilationConfig,
  type JobKind,
  type JobStatus,
  type NonDecisionRemediationPath,
  type PlanningScope,
  type RequirementRevision,
  type SourceId,
  type SourceRevisionId
} from '@solutions-studio/domain';
import type { IOperationalLogger } from '../../ports/observability/IOperationalLogger.js';
import {
  BackgroundJobNotFoundError,
  DiscoverySessionNotFoundError,
  type IBackgroundJobRepository
} from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { BackgroundJobWorker } from '../../jobs/BackgroundJobWorker.js';
import { DiscoveryCompilationStagePipeline } from '../../jobs/DiscoveryCompilationStagePipeline.js';
import { sanitizeJobMessage } from '../../jobs/JobFailureClassifier.js';
import type { EvaluateDiscoveryStalenessUseCase } from './IterativeReconciliationUseCases.js';
import { UnknownContextManifestError } from '../product/ContextAssemblyErrors.js';
import type {
  GetContextManifestUseCase,
  ResolvedContextEvidence
} from '../product/ContextAssemblyUseCases.js';
import type {
  AnalyzeDiscoveryGapsResult,
  AnalyzeDiscoveryGapsUseCase
} from '../AnalyzeDiscoveryGapsUseCase.js';
import { ClarificationProposalNotFoundError } from '../ClarificationProposalErrors.js';
import type {
  GenerateClarificationProposalsOutput,
  GenerateClarificationProposalsUseCase
} from '../GenerateClarificationProposalsUseCase.js';
import { UnknownInitiativeError, UnknownProductError } from '../product/ProductErrors.js';
import { resolveSourceIntakeLimits } from '../product/SourceUseCases.js';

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

export interface ConfirmedDesignObservationInput {
  readonly observationId: string;
  readonly designArtifactId: string;
  readonly designRevisionId: string;
  readonly screenId: string;
  readonly regionRef?: string;
  readonly observedElement: string;
  readonly behavioralNote?: string;
}

export interface DiscoveryCompilationOptionsInput {
  readonly repositoryId?: string;
  readonly repositorySnapshotId?: string;
  readonly requiredSourceIds?: readonly string[];
  readonly excludedSourceIds?: readonly string[];
  readonly selectedSourceRevisionIds?: Readonly<Record<string, string>>;
  readonly productDesignSystemRevisionId?: string;
  readonly initiativeDesignPackageRevisionId?: string;
  readonly requireDesignArtifacts?: boolean;
  readonly requireRepositorySnapshot?: boolean;
  readonly confirmedDesignObservations?: readonly ConfirmedDesignObservationInput[];
  readonly pauseForDecisions?: boolean;
  readonly reconciliationMode?: 'standard' | 'iterative-reconciliation';
  readonly decisionIds?: readonly string[];
}

export interface StartDiscoverySessionInput extends DiscoveryCompilationOptionsInput {
  readonly productId: string;
  readonly initiativeId?: string;
  readonly title: string;
  readonly featureIntent?: string;
  readonly featureIntentSummary?: string;
  readonly featureIntentSourceId?: string;
  readonly contextManifestId?: string;
  readonly idempotencyKey?: string;
  readonly actor: AuthenticatedActor;
}

export interface CompileDiscoverySessionInput extends DiscoveryCompilationOptionsInput {
  readonly productId: string;
  readonly sessionId: string;
  readonly featureIntent?: string;
  readonly featureIntentSummary?: string;
  readonly contextManifestId?: string;
  readonly idempotencyKey?: string;
  readonly actor: AuthenticatedActor;
}

async function validateAndBuildConfirmedObservations(
  requirementsRepository: IRequirementsRepository,
  scope: PlanningScope,
  actor: AuthenticatedActor,
  nowInstant: Instant,
  observations?: readonly ConfirmedDesignObservationInput[]
): Promise<readonly ConfirmedDesignObservation[] | undefined> {
  if (!observations || observations.length === 0) {
    return undefined;
  }
  if (actor.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(
      'Submitting founder-confirmed design observations requires an authenticated human actor'
    );
  }
  const built: ConfirmedDesignObservation[] = [];
  for (const obs of observations) {
    const artifact = await requirementsRepository.getDesignArtifact(
      obs.designArtifactId,
      scope.productId
    );
    if (!artifact) {
      throw new DomainError(
        `Design artifact '${obs.designArtifactId}' was not found in product '${scope.productId}'`
      );
    }
    if (
      artifact.scope.kind === 'initiative' &&
      (scope.kind !== 'initiative' || artifact.scope.initiativeId !== scope.initiativeId)
    ) {
      throw new CrossScopeOwnershipError(
        `Design artifact '${obs.designArtifactId}' belongs to initiative '${artifact.scope.initiativeId}'`
      );
    }
    const rev = await requirementsRepository.getDesignArtifactRevision(
      obs.designRevisionId,
      artifact.scope
    );
    if (!rev || rev.designArtifactId !== artifact.id) {
      throw new DomainError(
        `Design artifact revision '${obs.designRevisionId}' was not found for artifact '${obs.designArtifactId}'`
      );
    }
    const screen = rev.screens.find((s) => s.screenId === obs.screenId);
    if (!screen) {
      throw new DomainError(
        `Screen '${obs.screenId}' was not found in design artifact '${obs.designArtifactId}' revision '${obs.designRevisionId}'`
      );
    }
    if (obs.regionRef) {
      const regionExists = (screen.regions ?? []).some((r) => r.regionRef === obs.regionRef);
      if (!regionExists) {
        throw new DomainError(
          `Region '${obs.regionRef}' was not found on screen '${obs.screenId}'`
        );
      }
    }
    built.push(
      createConfirmedDesignObservation({
        observationId: obs.observationId,
        designArtifactId: obs.designArtifactId,
        designRevisionId: obs.designRevisionId,
        screenId: obs.screenId,
        ...(obs.regionRef ? { regionRef: obs.regionRef } : {}),
        observedElement: obs.observedElement,
        ...(obs.behavioralNote ? { behavioralNote: obs.behavioralNote } : {}),
        confirmedBy: actor.id,
        confirmedAt: nowInstant
      })
    );
  }
  built.sort((a, b) => a.observationId.localeCompare(b.observationId));
  return Object.freeze(built);
}

function canonicalCompilationDigestInput(
  opts: DiscoveryCompilationOptionsInput,
  observations?: readonly ConfirmedDesignObservation[]
): Record<string, unknown> {
  const sortedSelected = opts.selectedSourceRevisionIds
    ? Object.keys(opts.selectedSourceRevisionIds)
        .sort()
        .reduce<Record<string, string>>((acc, k) => {
          acc[k] = opts.selectedSourceRevisionIds![k];
          return acc;
        }, {})
    : null;
  return {
    repositoryId: opts.repositoryId ?? null,
    repositorySnapshotId: opts.repositorySnapshotId ?? null,
    requiredSourceIds: opts.requiredSourceIds ? [...opts.requiredSourceIds].sort() : null,
    excludedSourceIds: opts.excludedSourceIds ? [...opts.excludedSourceIds].sort() : null,
    selectedSourceRevisionIds: sortedSelected,
    productDesignSystemRevisionId: opts.productDesignSystemRevisionId ?? null,
    initiativeDesignPackageRevisionId: opts.initiativeDesignPackageRevisionId ?? null,
    requireDesignArtifacts: opts.requireDesignArtifacts ?? null,
    requireRepositorySnapshot: opts.requireRepositorySnapshot ?? null,
    confirmedDesignObservations: observations
      ? observations.map((o) => ({
          observationId: o.observationId,
          designArtifactId: o.designArtifactId,
          designRevisionId: o.designRevisionId,
          screenId: o.screenId,
          regionRef: o.regionRef ?? null,
          observedElement: o.observedElement,
          behavioralNote: o.behavioralNote ?? null
        }))
      : null
  };
}

function buildCompilationConfig(params: {
  readonly featureIntentSourceId?: SourceId;
  readonly featureIntentSourceRevisionId?: SourceRevisionId;
  readonly opts: DiscoveryCompilationOptionsInput;
  readonly confirmedDesignObservations?: readonly ConfirmedDesignObservation[];
}): JobCompilationConfig | undefined {
  const { opts, confirmedDesignObservations } = params;
  const hasAny =
    params.featureIntentSourceId !== undefined ||
    params.featureIntentSourceRevisionId !== undefined ||
    opts.repositoryId !== undefined ||
    opts.repositorySnapshotId !== undefined ||
    (opts.requiredSourceIds && opts.requiredSourceIds.length > 0) ||
    (opts.excludedSourceIds && opts.excludedSourceIds.length > 0) ||
    (opts.selectedSourceRevisionIds && Object.keys(opts.selectedSourceRevisionIds).length > 0) ||
    opts.productDesignSystemRevisionId !== undefined ||
    opts.initiativeDesignPackageRevisionId !== undefined ||
    opts.requireDesignArtifacts !== undefined ||
    opts.requireRepositorySnapshot !== undefined ||
    opts.pauseForDecisions !== undefined ||
    opts.reconciliationMode !== undefined ||
    (opts.decisionIds && opts.decisionIds.length > 0) ||
    (confirmedDesignObservations && confirmedDesignObservations.length > 0);

  if (!hasAny) {
    return undefined;
  }

  return {
    ...(params.featureIntentSourceId
      ? { featureIntentSourceId: params.featureIntentSourceId }
      : {}),
    ...(params.featureIntentSourceRevisionId
      ? { featureIntentSourceRevisionId: params.featureIntentSourceRevisionId }
      : {}),
    ...(opts.repositoryId
      ? { repositoryId: opts.repositoryId as JobCompilationConfig['repositoryId'] }
      : {}),
    ...(opts.repositorySnapshotId
      ? {
          repositorySnapshotId:
            opts.repositorySnapshotId as JobCompilationConfig['repositorySnapshotId']
        }
      : {}),
    ...(opts.pauseForDecisions !== undefined ? { pauseForDecisions: opts.pauseForDecisions } : {}),
    ...(opts.reconciliationMode !== undefined
      ? { reconciliationMode: opts.reconciliationMode }
      : {}),
    ...(opts.decisionIds && opts.decisionIds.length > 0
      ? { decisionIds: opts.decisionIds.map((d) => d as FounderDecisionId) }
      : {}),
    ...(opts.requiredSourceIds
      ? { requiredSourceIds: opts.requiredSourceIds as JobCompilationConfig['requiredSourceIds'] }
      : {}),
    ...(opts.excludedSourceIds
      ? { excludedSourceIds: opts.excludedSourceIds as JobCompilationConfig['excludedSourceIds'] }
      : {}),
    ...(opts.selectedSourceRevisionIds
      ? {
          selectedSourceRevisionIds:
            opts.selectedSourceRevisionIds as JobCompilationConfig['selectedSourceRevisionIds']
        }
      : {}),
    ...(opts.productDesignSystemRevisionId
      ? {
          productDesignSystemRevisionId:
            opts.productDesignSystemRevisionId as JobCompilationConfig['productDesignSystemRevisionId']
        }
      : {}),
    ...(opts.initiativeDesignPackageRevisionId
      ? {
          initiativeDesignPackageRevisionId:
            opts.initiativeDesignPackageRevisionId as JobCompilationConfig['initiativeDesignPackageRevisionId']
        }
      : {}),
    ...(opts.requireDesignArtifacts !== undefined
      ? { requireDesignArtifacts: opts.requireDesignArtifacts }
      : {}),
    ...(opts.requireRepositorySnapshot !== undefined
      ? { requireRepositorySnapshot: opts.requireRepositorySnapshot }
      : {}),
    ...(confirmedDesignObservations ? { confirmedDesignObservations } : {})
  };
}

async function captureFeatureIntentRevision(params: {
  readonly requirementsRepository: IRequirementsRepository;
  readonly scope: PlanningScope;
  readonly title: string;
  readonly rawIntent: string;
  readonly featureIntentDigest: string;
  readonly actorId: AuthenticatedActor['id'];
  readonly nowInstant: Instant;
  readonly existingSourceId?: SourceId;
}): Promise<{ sourceId: SourceId; revisionId: SourceRevisionId }> {
  const maxBytes = resolveSourceIntakeLimits().maxSourceBytes;
  const byteCount = Buffer.byteLength(params.rawIntent, 'utf8');
  if (byteCount > maxBytes) {
    throw new DomainError(
      `Feature intent exceeds maximum allowed size (${byteCount} bytes > ${maxBytes} bytes)`
    );
  }

  let sourceId = params.existingSourceId;
  let supersedesRevisionId: SourceRevisionId | undefined;

  if (sourceId) {
    const existingSource = await params.requirementsRepository.getSourceForScope(
      sourceId,
      params.scope
    );
    if (existingSource) {
      if (
        params.scope.kind === 'initiative' &&
        (existingSource.scope.kind !== 'initiative' ||
          existingSource.scope.initiativeId !== params.scope.initiativeId)
      ) {
        throw new CrossScopeOwnershipError(
          `Feature intent source '${sourceId}' does not belong to initiative '${params.scope.initiativeId}'`
        );
      }
      const latestRev = await params.requirementsRepository.getLatestSourceRevision(
        sourceId,
        params.scope
      );
      if (latestRev && latestRev.revision.contentHash === params.featureIntentDigest) {
        return { sourceId, revisionId: latestRev.revision.id };
      }
      supersedesRevisionId = latestRev?.revision.id;
    }
  } else {
    sourceId = createSourceId(`SRC-INTENT-${crypto.randomUUID()}`);
  }

  const captured = await params.requirementsRepository.captureSourceRevision({
    sourceId,
    sourceType: 'knowledge-document',
    category: 'feature-intent',
    scope: params.scope,
    title: `${params.title} (Feature Intent)`,
    markdownText: params.rawIntent,
    intakeMethod: 'paste',
    mimeType: 'text/markdown',
    byteCount,
    capturedAt: params.nowInstant,
    actorId: params.actorId,
    ...(supersedesRevisionId ? { supersedesRevisionId } : {})
  });

  return { sourceId, revisionId: captured.revision.id };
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
    const rawIntent = (input.featureIntent ?? input.featureIntentSummary ?? '').trim();
    if (!rawIntent) {
      throw new DomainError('Either featureIntent or featureIntentSummary must be provided');
    }
    const featureIntentSummary = (
      input.featureIntentSummary?.trim() || rawIntent.slice(0, MAX_DISCOVERY_INTENT_SUMMARY_LENGTH)
    ).trim();
    const featureIntentDigest = sha256Text(rawIntent);

    const confirmedDesignObservations = await validateAndBuildConfirmedObservations(
      this.deps.requirementsRepository,
      scope,
      input.actor,
      nowInstant,
      input.confirmedDesignObservations
    );

    const compilationDigestPart = canonicalCompilationDigestInput(
      input,
      confirmedDesignObservations
    );
    const inputDigest = sha256Json({
      operationType: 'discovery',
      productId: scope.productId,
      initiativeId: scope.kind === 'initiative' ? scope.initiativeId : null,
      title: normalizedTitle,
      featureIntentDigest,
      contextManifestId: pinnedManifestId ?? null,
      contextManifestHash: pinnedManifestHash ?? null,
      compilationConfig: compilationDigestPart
    });

    const idempotencyKey = input.idempotencyKey
      ? createIdempotencyKey(input.idempotencyKey)
      : undefined;

    // Scoped idempotency pre-check BEFORE creating any immutable feature-intent source revision
    if (idempotencyKey) {
      const existingJob = await this.deps.jobRepository.findJobByIdempotencyKey(
        scope,
        'discovery',
        idempotencyKey
      );
      if (existingJob) {
        if (existingJob.inputManifest.inputDigest !== inputDigest) {
          throw new IdempotencyConflictError(idempotencyKey, existingJob.id);
        }
        if (!existingJob.sessionId) {
          throw new DiscoverySessionNotFoundError(existingJob.id);
        }
        const existingSession = await this.deps.jobRepository.getDiscoverySession(
          createDiscoverySessionId(existingJob.sessionId),
          productId
        );
        if (!existingSession) {
          throw new DiscoverySessionNotFoundError(existingJob.sessionId);
        }
        return {
          session: existingSession,
          job: existingJob,
          idempotentReplay: true
        };
      }
    }

    let featureIntentSourceId: SourceId | undefined;
    let featureIntentSourceRevisionId: SourceRevisionId | undefined;
    if (scope.kind === 'initiative') {
      const captured = await captureFeatureIntentRevision({
        requirementsRepository: this.deps.requirementsRepository,
        scope,
        title: normalizedTitle,
        rawIntent,
        featureIntentDigest,
        actorId: input.actor.id,
        nowInstant,
        ...(input.featureIntentSourceId
          ? { existingSourceId: createSourceId(input.featureIntentSourceId) }
          : {})
      });
      featureIntentSourceId = captured.sourceId;
      featureIntentSourceRevisionId = captured.revisionId;
    }

    const compilationConfig = buildCompilationConfig({
      featureIntentSourceId,
      featureIntentSourceRevisionId,
      opts: input,
      confirmedDesignObservations
    });

    const sessionId = createDiscoverySessionId(`ds-${crypto.randomUUID()}`);
    const jobId = createBackgroundJobId(`job-${crypto.randomUUID()}`);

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
      ),
      ...(compilationConfig ? { compilationConfig } : {})
    });

    const job = createBackgroundJob({
      id: jobId,
      kind: 'discovery',
      scope,
      sessionId,
      ...(idempotencyKey ? { idempotencyKey } : {}),
      inputManifest,
      totalStages: DiscoveryCompilationStagePipeline.STAGES.length,
      initialStageKey: 'validate-scope-and-inputs',
      initialStageLabel: 'Validate scope & pinned context',
      createdBy: input.actor.id,
      createdAt: nowInstant
    });

    const session = createDiscoverySession({
      id: sessionId,
      scope,
      title: normalizedTitle,
      featureIntentSummary,
      featureIntentDigest,
      ...(featureIntentSourceId ? { featureIntentSourceId } : {}),
      ...(featureIntentSourceRevisionId ? { featureIntentSourceRevisionId } : {}),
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

export class CompileDiscoverySessionUseCase {
  private readonly clock: () => Date;

  constructor(private readonly deps: DiscoveryUseCaseDeps) {
    this.clock = deps.clock ?? (() => new Date());
  }

  async execute(input: CompileDiscoverySessionInput): Promise<StartDiscoverySessionOutput> {
    if (isReservedLegacyProductId(input.productId)) {
      throw new LegacyScopeAssignmentError(
        'Discovery compilation cannot run under the reserved legacy product scope'
      );
    }

    const productId = createProductId(input.productId);
    const sessionId = createDiscoverySessionId(input.sessionId);
    const session = await this.deps.jobRepository.getDiscoverySession(sessionId, productId);
    if (!session) {
      throw new DiscoverySessionNotFoundError(sessionId);
    }
    if (session.scope.kind !== 'initiative') {
      throw new DomainError(
        'Candidate requirements compilation requires an initiative-scoped discovery session'
      );
    }
    if (session.status === 'archived') {
      throw new DomainError(`Discovery session '${session.id}' is archived and cannot be compiled`);
    }

    const product = await this.deps.requirementsRepository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    if (product.lifecycleState === 'ARCHIVED') {
      throw new ArchivedScopeMutationError('product', product.id, 'compile discovery session');
    }
    const initiative = await this.deps.requirementsRepository.getInitiative(
      session.scope.initiativeId,
      productId
    );
    if (!initiative) {
      throw new UnknownInitiativeError(session.scope.initiativeId, productId);
    }
    if (initiative.lifecycleState === 'ARCHIVED') {
      throw new ArchivedScopeMutationError(
        'initiative',
        initiative.id,
        'compile discovery session'
      );
    }

    const nowInstant = createInstant(this.clock().toISOString());
    const rawIntent = (input.featureIntent ?? input.featureIntentSummary)?.trim();
    const featureIntentDigest = rawIntent ? sha256Text(rawIntent) : session.featureIntentDigest;
    const intentChanged = Boolean(rawIntent && featureIntentDigest !== session.featureIntentDigest);
    const featureIntentSummary = rawIntent
      ? (
          input.featureIntentSummary?.trim() ||
          rawIntent.slice(0, MAX_DISCOVERY_INTENT_SUMMARY_LENGTH)
        ).trim()
      : session.featureIntentSummary;

    let pinnedManifestId = intentChanged ? undefined : session.contextManifestId;
    let pinnedManifestHash = intentChanged ? undefined : session.contextManifestHash;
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
        manifest.scope.kind === 'initiative' &&
        manifest.scope.initiativeId !== session.scope.initiativeId
      ) {
        throw new CrossScopeOwnershipError(
          `Context manifest '${manifestId}' belongs to initiative '${manifest.scope.initiativeId}'`
        );
      }
      pinnedManifestId = manifest.id;
      pinnedManifestHash = manifest.contextHash;
    }

    const confirmedDesignObservations = await validateAndBuildConfirmedObservations(
      this.deps.requirementsRepository,
      session.scope,
      input.actor,
      nowInstant,
      input.confirmedDesignObservations
    );

    const compilationDigestPart = canonicalCompilationDigestInput(
      input,
      confirmedDesignObservations
    );
    const inputDigest = sha256Json({
      operationType: 'requirements-compile',
      sessionId: session.id,
      productId: session.scope.productId,
      initiativeId: session.scope.initiativeId,
      featureIntentDigest,
      contextManifestId: pinnedManifestId ?? null,
      contextManifestHash: pinnedManifestHash ?? null,
      compilationConfig: compilationDigestPart
    });

    const idempotencyKey = input.idempotencyKey
      ? createIdempotencyKey(input.idempotencyKey)
      : undefined;

    if (idempotencyKey) {
      const existingJob = await this.deps.jobRepository.findJobByIdempotencyKey(
        session.scope,
        'requirements-compile',
        idempotencyKey
      );
      if (existingJob) {
        if (existingJob.inputManifest.inputDigest !== inputDigest) {
          throw new IdempotencyConflictError(idempotencyKey, existingJob.id);
        }
        return {
          session,
          job: existingJob,
          idempotentReplay: true
        };
      }
    }

    let featureIntentSourceId = session.featureIntentSourceId;
    let featureIntentSourceRevisionId = session.featureIntentSourceRevisionId;

    if (
      !featureIntentSourceRevisionId ||
      (rawIntent && featureIntentDigest !== session.featureIntentDigest)
    ) {
      const captured = await captureFeatureIntentRevision({
        requirementsRepository: this.deps.requirementsRepository,
        scope: session.scope,
        title: session.title,
        rawIntent: rawIntent ?? session.featureIntentSummary,
        featureIntentDigest,
        actorId: input.actor.id,
        nowInstant,
        ...(featureIntentSourceId ? { existingSourceId: featureIntentSourceId } : {})
      });
      featureIntentSourceId = captured.sourceId;
      featureIntentSourceRevisionId = captured.revisionId;
    }

    const compilationConfig = buildCompilationConfig({
      featureIntentSourceId,
      featureIntentSourceRevisionId,
      opts: input,
      confirmedDesignObservations
    });

    const jobId = createBackgroundJobId(`job-${crypto.randomUUID()}`);
    const inputManifest = createJobInputManifest({
      operationType: 'requirements-compile',
      scope: session.scope,
      sessionId: session.id,
      ...(pinnedManifestId ? { contextManifestId: pinnedManifestId } : {}),
      ...(pinnedManifestHash ? { contextManifestHash: pinnedManifestHash } : {}),
      inputDigest,
      parametersSummary: sanitizeJobMessage(
        `session=${session.id}; intentDigest=${featureIntentDigest.slice(0, 12)}` +
          (pinnedManifestId ? `; manifest=${pinnedManifestId}` : ''),
        500
      ),
      ...(compilationConfig ? { compilationConfig } : {})
    });

    const job = createBackgroundJob({
      id: jobId,
      kind: 'requirements-compile',
      scope: session.scope,
      sessionId: session.id,
      ...(idempotencyKey ? { idempotencyKey } : {}),
      inputManifest,
      totalStages: DiscoveryCompilationStagePipeline.STAGES.length,
      initialStageKey: 'validate-scope-and-inputs',
      initialStageLabel: 'Validate scope & pinned context',
      createdBy: input.actor.id,
      createdAt: nowInstant
    });

    const result = await this.deps.jobRepository.attachJobToSessionAtomic({
      sessionId: session.id,
      productId,
      job,
      featureIntentSummary,
      featureIntentDigest,
      featureIntentSourceRevisionId,
      ...(pinnedManifestId ? { contextManifestId: pinnedManifestId } : {}),
      ...(pinnedManifestHash ? { contextManifestHash: pinnedManifestHash } : {})
    });

    if (!result.idempotentReplay) {
      this.deps.operationalLogger?.log(
        'command.executed',
        {
          action: 'discovery_session.compiled',
          sessionId: result.session.id,
          jobId: result.job.id,
          productId: session.scope.productId,
          initiativeId: session.scope.initiativeId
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
  constructor(
    private readonly deps: DiscoveryUseCaseDeps & {
      readonly evaluateDiscoveryStalenessUseCase?: EvaluateDiscoveryStalenessUseCase;
    }
  ) {}

  async execute(input: { readonly productId: string; readonly sessionId: string }): Promise<{
    readonly session: DiscoverySession;
    readonly latestJob?: BackgroundJob;
    readonly attempts: readonly BackgroundJobAttempt[];
    readonly compiledRequirements?: readonly RequirementRevision[];
    readonly compiledFindings?: readonly CandidateFinding[];
    readonly supersededFindings?: readonly CandidateFinding[];
    readonly clarificationProposals?: readonly ClarificationProposal[];
    readonly historicalProposals?: readonly ClarificationProposal[];
    readonly remediationPaths?: readonly NonDecisionRemediationPath[];
    readonly decisionReadiness?: DecisionQueueReadinessSummary;
    readonly founderDecisions?: readonly FounderDecisionRecord[];
    readonly reconciliationRuns?: readonly DiscoveryReconciliationRun[];
    readonly staleArtifacts?: DiscoveryStalenessReport;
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

    if (session.scope.kind !== 'initiative') {
      return { session, latestJob, attempts };
    }

    const refs = [...(latestJob?.resultRefs ?? []), ...session.resultRefs];
    const reqRevIds = Array.from(
      new Set(refs.filter((r) => r.kind === 'requirement-revision').map((r) => r.id))
    );

    const compiledRequirements: RequirementRevision[] = [];
    for (const id of reqRevIds) {
      const rev = await this.deps.requirementsRepository.getRequirementRevision(
        createRequirementRevisionId(id),
        session.scope
      );
      if (rev) {
        compiledRequirements.push(rev);
      }
    }

    const allScopeFindings = await this.deps.requirementsRepository.listCandidateFindings(
      session.scope
    );
    const compiledFindings = rankCandidateFindings(
      allScopeFindings.filter((f) => f.disposition !== 'SUPERSEDED')
    );
    const supersededFindings = allScopeFindings.filter((f) => f.disposition === 'SUPERSEDED');

    const allScopeProposals = await this.deps.requirementsRepository.listClarificationProposals(
      session.scope,
      { includeHistory: true }
    );
    const allProposals = allScopeProposals.filter(
      (p) => p.sessionId === undefined || p.sessionId === session.id
    );
    const clarificationProposals = rankClarificationProposals(
      allProposals.filter((p) => p.status !== 'SUPERSEDED' && p.status !== 'STALE')
    );
    const historicalProposals = rankClarificationProposals(
      allProposals.filter((p) => p.status === 'SUPERSEDED' || p.status === 'STALE')
    );
    const allScopeRemediationPaths =
      await this.deps.requirementsRepository.listClarificationRemediationPaths(session.scope);
    const remediationPaths = allScopeRemediationPaths.filter(
      (r) => r.sessionId === undefined || r.sessionId === session.id
    );
    const founderDecisions = await this.deps.requirementsRepository.listFounderDecisionRecords(
      session.scope,
      { sessionId: session.id }
    );
    const decisionReadiness = evaluateDecisionQueueReadiness(allProposals, remediationPaths);
    const reconciliationRuns =
      await this.deps.requirementsRepository.listDiscoveryReconciliationRuns(session.scope, {
        sessionId: session.id
      });
    const staleArtifacts = this.deps.evaluateDiscoveryStalenessUseCase
      ? await this.deps.evaluateDiscoveryStalenessUseCase.execute({
          productId: session.scope.productId,
          sessionId: session.id
        })
      : undefined;

    return {
      session,
      latestJob,
      attempts,
      compiledRequirements,
      compiledFindings,
      supersededFindings,
      clarificationProposals,
      historicalProposals,
      remediationPaths,
      decisionReadiness,
      founderDecisions,
      reconciliationRuns,
      ...(staleArtifacts !== undefined ? { staleArtifacts } : {})
    };
  }
}

export class AnalyzeDiscoverySessionUseCase {
  constructor(
    private readonly deps: DiscoveryUseCaseDeps & {
      readonly analyzeDiscoveryGapsUseCase: AnalyzeDiscoveryGapsUseCase;
      readonly getContextManifestUseCase?: GetContextManifestUseCase;
    }
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly sessionId: string;
    readonly runIndependentPass?: boolean;
    readonly actor: AuthenticatedActor;
  }): Promise<AnalyzeDiscoveryGapsResult & { readonly sessionId: string }> {
    const productId = createProductId(input.productId);
    const sessionId = createDiscoverySessionId(input.sessionId);
    const session = await this.deps.jobRepository.getDiscoverySession(sessionId, productId);
    if (!session) {
      throw new DiscoverySessionNotFoundError(sessionId);
    }
    if (session.scope.kind !== 'initiative') {
      throw new DomainError(
        `Cross-source gap analysis requires an initiative-scoped discovery session`
      );
    }

    const latestJob = session.latestJobId
      ? await this.deps.jobRepository.getJob(session.latestJobId, productId)
      : undefined;

    const manifestRef =
      latestJob?.checkpoints
        .flatMap((c) => c.resultRefs)
        .find((r) => r.kind === 'context-manifest') ??
      (latestJob?.inputManifest.contextManifestId
        ? { kind: 'context-manifest' as const, id: latestJob.inputManifest.contextManifestId }
        : undefined);

    let contextManifest: ContextManifest | undefined;
    let resolvedContextEvidence: ResolvedContextEvidence | undefined;
    if (manifestRef && this.deps.getContextManifestUseCase) {
      const loaded = await this.deps.getContextManifestUseCase.execute({
        productId: session.scope.productId,
        manifestId: createContextManifestId(manifestRef.id)
      });
      contextManifest = loaded.manifest;
      resolvedContextEvidence = loaded.evidence;
    }

    const confirmedDesignObservations =
      latestJob?.inputManifest.compilationConfig?.confirmedDesignObservations;

    const result = await this.deps.analyzeDiscoveryGapsUseCase.execute({
      scope: session.scope,
      ...(contextManifest !== undefined ? { contextManifest } : {}),
      ...(resolvedContextEvidence !== undefined ? { resolvedContextEvidence } : {}),
      ...(confirmedDesignObservations !== undefined ? { confirmedDesignObservations } : {}),
      ...(input.runIndependentPass !== undefined
        ? { runIndependentPass: input.runIndependentPass }
        : {}),
      actorId: input.actor.id
    });

    return {
      sessionId: session.id,
      ...result
    };
  }
}

export class GenerateDiscoveryProposalsUseCase {
  constructor(
    private readonly deps: DiscoveryUseCaseDeps & {
      readonly generateClarificationProposalsUseCase: GenerateClarificationProposalsUseCase;
    }
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly sessionId: string;
    readonly actor: AuthenticatedActor;
  }): Promise<GenerateClarificationProposalsOutput & { readonly sessionId: string }> {
    const productId = createProductId(input.productId);
    const sessionId = createDiscoverySessionId(input.sessionId);
    const session = await this.deps.jobRepository.getDiscoverySession(sessionId, productId);
    if (!session) {
      throw new DiscoverySessionNotFoundError(sessionId);
    }
    if (session.scope.kind !== 'initiative') {
      throw new DomainError(
        'Clarification proposal generation requires an initiative-scoped discovery session'
      );
    }

    const latestJob = session.latestJobId
      ? await this.deps.jobRepository.getJob(session.latestJobId, productId)
      : undefined;

    const contextManifestId =
      latestJob?.checkpoints.flatMap((c) => c.resultRefs).find((r) => r.kind === 'context-manifest')
        ?.id ??
      latestJob?.inputManifest.contextManifestId ??
      session.contextManifestId;

    const confirmedDesignObservations =
      latestJob?.inputManifest.compilationConfig?.confirmedDesignObservations;

    const result = await this.deps.generateClarificationProposalsUseCase.execute({
      scope: session.scope,
      sessionId: session.id,
      ...(contextManifestId
        ? { contextManifestId: createContextManifestId(contextManifestId) }
        : {}),
      ...(confirmedDesignObservations ? { confirmedDesignObservations } : {}),
      actorId: input.actor.id
    });

    return {
      ...result,
      sessionId: session.id
    };
  }
}

export class ListDiscoveryProposalsUseCase {
  constructor(private readonly deps: DiscoveryUseCaseDeps) {}

  async execute(input: { readonly productId: string; readonly sessionId: string }): Promise<{
    readonly sessionId: string;
    readonly scope: DiscoverySession['scope'];
    readonly proposals: readonly ClarificationProposal[];
    readonly historicalProposals: readonly ClarificationProposal[];
    readonly remediationPaths: readonly NonDecisionRemediationPath[];
    readonly decisionReadiness: DecisionQueueReadinessSummary;
    readonly founderDecisions: readonly FounderDecisionRecord[];
  }> {
    const productId = createProductId(input.productId);
    const sessionId = createDiscoverySessionId(input.sessionId);
    const session = await this.deps.jobRepository.getDiscoverySession(sessionId, productId);
    if (!session) {
      throw new DiscoverySessionNotFoundError(sessionId);
    }
    if (session.scope.kind !== 'initiative') {
      throw new DomainError(
        'Clarification proposals require an initiative-scoped discovery session'
      );
    }

    const allScopeProposals = await this.deps.requirementsRepository.listClarificationProposals(
      session.scope,
      { includeHistory: true }
    );
    const allProposals = allScopeProposals.filter(
      (p) => p.sessionId === undefined || p.sessionId === session.id
    );
    const allScopeRemediationPaths =
      await this.deps.requirementsRepository.listClarificationRemediationPaths(session.scope);
    const remediationPaths = allScopeRemediationPaths.filter(
      (r) => r.sessionId === undefined || r.sessionId === session.id
    );
    const founderDecisions = await this.deps.requirementsRepository.listFounderDecisionRecords(
      session.scope,
      { sessionId: session.id }
    );
    const decisionReadiness = evaluateDecisionQueueReadiness(allProposals, remediationPaths);

    return {
      sessionId: session.id,
      scope: session.scope,
      proposals: rankClarificationProposals(
        allProposals.filter((p) => p.status !== 'SUPERSEDED' && p.status !== 'STALE')
      ),
      historicalProposals: rankClarificationProposals(
        allProposals.filter((p) => p.status === 'SUPERSEDED' || p.status === 'STALE')
      ),
      remediationPaths,
      decisionReadiness,
      founderDecisions
    };
  }
}

export class GetDiscoveryProposalUseCase {
  constructor(private readonly deps: DiscoveryUseCaseDeps) {}

  async execute(input: {
    readonly productId: string;
    readonly sessionId: string;
    readonly proposalId: string;
  }): Promise<{ readonly proposal: ClarificationProposal }> {
    const productId = createProductId(input.productId);
    const sessionId = createDiscoverySessionId(input.sessionId);
    const proposalId = createClarificationProposalId(input.proposalId);

    const session = await this.deps.jobRepository.getDiscoverySession(sessionId, productId);
    if (!session) {
      throw new DiscoverySessionNotFoundError(sessionId);
    }
    if (session.scope.kind !== 'initiative') {
      throw new ClarificationProposalNotFoundError(
        `ClarificationProposal '${proposalId}' was not found in session '${sessionId}'`
      );
    }

    const proposal = await this.deps.requirementsRepository.getClarificationProposal(
      proposalId,
      session.scope
    );
    if (!proposal || (proposal.sessionId && proposal.sessionId !== session.id)) {
      throw new ClarificationProposalNotFoundError(
        `ClarificationProposal '${proposalId}' was not found in session '${sessionId}'`
      );
    }

    return { proposal };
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
