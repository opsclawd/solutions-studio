import crypto from 'node:crypto';
import {
  applyAiRealignmentRevision,
  buildFeatureAlignmentRevisionDigestInput,
  createActorId,
  createCapabilityAlignmentRunId,
  createFeatureAlignmentId,
  createFeatureAlignmentRecord,
  createFeatureAlignmentRevision,
  createFeatureAlignmentRevisionId,
  createFeatureId,
  createFeatureTrackerOverlapLink,
  createProductScope,
  createTrackerOverlapLinkId,
  matchFeatureAgainstTrackerItems,
  now,
  resolveAlignmentRepositoryKey,
  type AlignmentModelMetadata,
  type AlignmentRunSummary,
  type AlignmentSnapshotAvailability,
  type CapabilityAlignmentRun,
  type DeterministicTrackerMatch,
  type FeatureId,
  type FeatureInventoryItem,
  type FeatureRevision,
  type ProductId,
  type RegisteredRepository,
  type RegisteredRepositoryId,
  type RepositoryContextSnapshot
} from '@solutions-studio/domain';
import type { IGenerationGateway } from '../ports/generation/IGenerationGateway.js';
import type { ICapabilityAlignmentRepository } from '../ports/persistence/ICapabilityAlignmentRepository.js';
import type { IFeatureInventoryRepository } from '../ports/persistence/IFeatureInventoryRepository.js';
import type { IRequirementsRepository } from '../ports/persistence/IRequirementsRepository.js';
import {
  buildCapabilityAlignmentPrompt,
  buildSnapshotOmissionDisclosures,
  groundProposedFeatureAlignment,
  parseProposedAlignmentBatchOutput,
  type AlignmentFeaturePromptInput,
  type GroundedFeatureAlignmentProposal
} from '../use-cases/roadmap/CapabilityAlignmentPrompt.js';
import type {
  IJobStagePipeline,
  JobStageDescriptor,
  JobStageExecutionContext,
  JobStageOutcome
} from './IJobStagePipeline.js';

const SYSTEM_ACTOR_ID = createActorId('system-capability-alignment');
const ALIGNMENT_BATCH_SIZE = 10;

interface AlignmentPipelineState {
  readonly productId: ProductId;
  readonly shortCircuited: boolean;
  run: CapabilityAlignmentRun;
  readonly features: readonly {
    readonly item: FeatureInventoryItem;
    readonly activeRevision: FeatureRevision;
  }[];
  readonly repository?: RegisteredRepository;
  readonly snapshot?: RepositoryContextSnapshot;
  readonly snapshotAvailability: AlignmentSnapshotAvailability;
  readonly uncertaintyDisclosures: string[];
  readonly deterministicMatchesByFeatureId: Map<FeatureId, readonly DeterministicTrackerMatch[]>;
  readonly proposalsByFeatureId: Map<FeatureId, GroundedFeatureAlignmentProposal>;
  modelMetadata: AlignmentModelMetadata;
}

function sha256(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

export class CapabilityBacklogAlignmentStagePipeline implements IJobStagePipeline {
  readonly stages: readonly JobStageDescriptor[] = Object.freeze([
    {
      stageKey: 'resolve-pinned-inputs',
      stageLabel: 'Resolve pinned feature inventory and repository snapshot',
      stageOrder: 1
    },
    {
      stageKey: 'deterministic-evidence-and-tracker-matching',
      stageLabel: 'Match tracker issues/PRs and capability map entries',
      stageOrder: 2
    },
    {
      stageKey: 'propose-grounded-alignments',
      stageLabel: 'Generate and ground capability alignment proposals',
      stageOrder: 3
    },
    {
      stageKey: 'persist-alignment-results',
      stageLabel: 'Persist alignment revisions and tracker overlap links',
      stageOrder: 4
    }
  ]);

  private readonly stateByJobId = new Map<string, AlignmentPipelineState>();

  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly featureRepo: IFeatureInventoryRepository,
    private readonly alignmentRepo: ICapabilityAlignmentRepository,
    private readonly generationGateway: IGenerationGateway
  ) {}

  async executeStage(
    stage: JobStageDescriptor,
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    context.assertActive();
    try {
      switch (stage.stageKey) {
        case 'resolve-pinned-inputs':
          return await this.runStage1ResolvePinnedInputs(context);
        case 'deterministic-evidence-and-tracker-matching':
          return await this.runStage2DeterministicMatching(context);
        case 'propose-grounded-alignments':
          return await this.runStage3ProposeAlignments(context);
        case 'persist-alignment-results':
          return await this.runStage4PersistResults(context);
        default:
          throw new Error(`Unknown capability alignment stage: '${stage.stageKey}'`);
      }
    } catch (err) {
      const state = this.stateByJobId.get(context.job.id);
      if (state && !state.shortCircuited && state.run.status === 'running') {
        const isCancelled = context.signal.aborted;
        const failedAt = now();
        const failedRun: CapabilityAlignmentRun = Object.freeze({
          ...state.run,
          status: isCancelled ? 'cancelled' : 'failed',
          updatedAt: failedAt,
          ...(isCancelled ? { completedAt: failedAt } : {}),
          errorMessage: err instanceof Error ? err.message.slice(0, 1000) : String(err)
        });
        await this.alignmentRepo.updateAlignmentRun(failedRun).catch(() => {});
      }
      this.stateByJobId.delete(context.job.id);
      throw err;
    }
  }

  private async loadEligibleFeatures(
    productId: ProductId,
    requestedFeatureIds?: readonly FeatureId[]
  ): Promise<{ item: FeatureInventoryItem; activeRevision: FeatureRevision }[]> {
    const allFeatures = await this.featureRepo.listFeatures(productId, { includeArchived: false });
    const eligibleItems = allFeatures.filter((item) => {
      if (requestedFeatureIds && requestedFeatureIds.length > 0) {
        return requestedFeatureIds.includes(item.id);
      }
      return item.lifecycleState !== 'rejected';
    });

    const features: { item: FeatureInventoryItem; activeRevision: FeatureRevision }[] = [];
    for (const item of eligibleItems) {
      const rev = await this.featureRepo.getFeatureRevision(productId, item.activeRevisionId);
      if (rev) {
        features.push({ item, activeRevision: rev });
      }
    }
    return features;
  }

  private populateDeterministicMatches(state: AlignmentPipelineState): number {
    let totalMatches = 0;
    if (state.snapshot) {
      const issues = state.snapshot.manifest.mutableMetadata.issues.items;
      const pullRequests = state.snapshot.manifest.mutableMetadata.pullRequests.items;
      for (const { item, activeRevision } of state.features) {
        const matches = matchFeatureAgainstTrackerItems(
          { title: activeRevision.title, conciseOutcome: activeRevision.conciseOutcome },
          issues,
          pullRequests
        );
        state.deterministicMatchesByFeatureId.set(item.id, matches);
        totalMatches += matches.length;
      }
    }
    return totalMatches;
  }

  private async ensurePipelineState(
    context: JobStageExecutionContext
  ): Promise<AlignmentPipelineState> {
    const existingState = this.stateByJobId.get(context.job.id);
    if (existingState) {
      return existingState;
    }

    const productId = context.job.scope.productId;
    const allRefs = [
      ...context.completedCheckpoints.flatMap((c) => c.resultRefs),
      ...context.job.checkpoints.flatMap((c) => c.resultRefs)
    ];
    const runRef = allRefs.find((r) => r.kind === 'capability-alignment-run');
    if (!runRef) {
      throw new Error(
        `Missing alignment pipeline state and capability-alignment-run checkpoint for job '${context.job.id}'`
      );
    }

    const loadedRun = await this.alignmentRepo.getAlignmentRun(
      productId,
      createCapabilityAlignmentRunId(runRef.id)
    );
    if (!loadedRun) {
      throw new Error(`Missing CapabilityAlignmentRun '${runRef.id}' for job '${context.job.id}'`);
    }

    const isReplay =
      loadedRun.status === 'succeeded' &&
      (loadedRun.backgroundJobId !== context.job.id ||
        allRefs.some(
          (r) =>
            r.kind === 'capability-alignment-run' &&
            r.id === loadedRun.id &&
            r.label?.includes('Idempotent alignment run reuse')
        ));

    if (isReplay) {
      const replayState: AlignmentPipelineState = {
        productId,
        shortCircuited: true,
        run: loadedRun,
        features: [],
        snapshotAvailability: loadedRun.snapshotAvailability,
        uncertaintyDisclosures: [...loadedRun.uncertaintyDisclosures],
        deterministicMatchesByFeatureId: new Map(),
        proposalsByFeatureId: new Map(),
        modelMetadata: loadedRun.modelMetadata
      };
      this.stateByJobId.set(context.job.id, replayState);
      return replayState;
    }

    let activeRun = loadedRun;
    if (loadedRun.status === 'failed' || loadedRun.status === 'cancelled') {
      const { errorMessage, completedAt, ...restRun } = loadedRun;
      void errorMessage;
      void completedAt;
      activeRun = Object.freeze({
        ...restRun,
        status: 'running',
        updatedAt: now()
      });
      await this.alignmentRepo.updateAlignmentRun(activeRun);
    }

    const features = await this.loadEligibleFeatures(productId, activeRun.requestedFeatureIds);
    const repository = activeRun.resolvedRepositoryId
      ? await this.requirementsRepo.getRegisteredRepository(
          activeRun.resolvedRepositoryId,
          productId
        )
      : undefined;
    const snapshot = activeRun.resolvedRepositorySnapshotId
      ? await this.requirementsRepo.getRepositoryContextSnapshot(
          activeRun.resolvedRepositorySnapshotId,
          productId
        )
      : undefined;

    const reconstructed: AlignmentPipelineState = {
      productId,
      shortCircuited: false,
      run: activeRun,
      features,
      ...(repository ? { repository } : {}),
      ...(snapshot ? { snapshot } : {}),
      snapshotAvailability: activeRun.snapshotAvailability,
      uncertaintyDisclosures: [...activeRun.uncertaintyDisclosures],
      deterministicMatchesByFeatureId: new Map(),
      proposalsByFeatureId: new Map(),
      modelMetadata: activeRun.modelMetadata
    };

    if (
      context.completedCheckpoints.some(
        (c) => c.stageKey === 'deterministic-evidence-and-tracker-matching'
      )
    ) {
      this.populateDeterministicMatches(reconstructed);
    }

    this.stateByJobId.set(context.job.id, reconstructed);
    return reconstructed;
  }

  private async runStage1ResolvePinnedInputs(
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    const productId = context.job.scope.productId;
    const rawConfig = context.job.inputManifest.roadmapConfig;
    const config = rawConfig?.operation === 'capability-backlog-alignment' ? rawConfig : undefined;

    await context.reportProgress('Resolving pinned feature inventory and repository snapshot');

    const requestedFeatureIds = config?.featureIds?.map((id) => createFeatureId(id));
    const features = await this.loadEligibleFeatures(productId, requestedFeatureIds);

    let repository: RegisteredRepository | undefined;
    let snapshot: RepositoryContextSnapshot | undefined;
    let snapshotAvailability: AlignmentSnapshotAvailability = 'no-repository';
    const uncertaintyDisclosures: string[] = [];

    if (config?.repositorySnapshotId) {
      snapshot = await this.requirementsRepo.getRepositoryContextSnapshot(
        config.repositorySnapshotId,
        productId
      );
      if (snapshot) {
        repository = await this.requirementsRepo.getRegisteredRepository(
          snapshot.repositoryId,
          productId
        );
        snapshotAvailability = snapshot.manifest.completeness;
      } else {
        snapshotAvailability = 'no-snapshot';
        uncertaintyDisclosures.push(
          `Pinned repository snapshot '${config.repositorySnapshotId}' could not be loaded.`
        );
      }
    } else if (config?.repositoryId) {
      repository = await this.requirementsRepo.getRegisteredRepository(
        config.repositoryId,
        productId
      );
      if (!repository) {
        snapshotAvailability = 'inaccessible';
        uncertaintyDisclosures.push(
          `Registered repository '${config.repositoryId}' was not found.`
        );
      } else if (repository.refreshStatus === 'FAILED') {
        snapshotAvailability = 'inaccessible';
        uncertaintyDisclosures.push(
          `Repository '${repository.repositorySlug}' is currently inaccessible (refreshStatus=FAILED${repository.lastRefreshErrorCode ? `: ${repository.lastRefreshErrorCode}` : ''}).`
        );
      } else {
        snapshot = await this.requirementsRepo.getLatestRepositoryContextSnapshot(
          productId,
          repository.id
        );
        if (!snapshot) {
          snapshotAvailability = 'no-snapshot';
          uncertaintyDisclosures.push(
            `Repository '${repository.repositorySlug}' has no captured context snapshot yet.`
          );
        } else {
          snapshotAvailability = snapshot.manifest.completeness;
        }
      }
    } else {
      const activeRepos = await this.requirementsRepo.listRegisteredRepositories(productId, {
        includeArchived: false
      });
      if (activeRepos.length === 0) {
        snapshotAvailability = 'no-repository';
        uncertaintyDisclosures.push('Product has no active registered implementation repository.');
      } else if (activeRepos.length === 1) {
        repository = activeRepos[0];
        if (repository.refreshStatus === 'FAILED') {
          snapshotAvailability = 'inaccessible';
          uncertaintyDisclosures.push(
            `Repository '${repository.repositorySlug}' is currently inaccessible (refreshStatus=FAILED).`
          );
        } else {
          snapshot = await this.requirementsRepo.getLatestRepositoryContextSnapshot(
            productId,
            repository.id
          );
          if (!snapshot) {
            snapshotAvailability = 'no-snapshot';
            uncertaintyDisclosures.push(
              `Repository '${repository.repositorySlug}' has no captured context snapshot yet.`
            );
          } else {
            snapshotAvailability = snapshot.manifest.completeness;
          }
        }
      } else {
        snapshotAvailability = 'inaccessible';
        uncertaintyDisclosures.push(
          `Product has ${activeRepos.length} active repositories; explicit repositoryId is required.`
        );
      }
    }

    if (snapshot && snapshotAvailability === 'partial') {
      uncertaintyDisclosures.push(...buildSnapshotOmissionDisclosures(snapshot));
    }

    const inputDigest = context.job.inputManifest.inputDigest;
    if (!config?.forceRealign) {
      const existingSucceeded = await this.alignmentRepo.findSucceededAlignmentRunByInputDigest(
        productId,
        inputDigest
      );
      if (existingSucceeded) {
        this.stateByJobId.set(context.job.id, {
          productId,
          shortCircuited: true,
          run: existingSucceeded,
          features,
          repository,
          snapshot,
          snapshotAvailability,
          uncertaintyDisclosures,
          deterministicMatchesByFeatureId: new Map(),
          proposalsByFeatureId: new Map(),
          modelMetadata: existingSucceeded.modelMetadata
        });
        return {
          kind: 'completed',
          outputDigest: sha256(existingSucceeded.id),
          resultRefs: [
            {
              kind: 'capability-alignment-run',
              id: existingSucceeded.id,
              label: 'Idempotent alignment run reuse'
            }
          ],
          summary: `Reused existing succeeded alignment run '${existingSucceeded.id}'`
        };
      }
    }

    const timestamp = now();
    const run: CapabilityAlignmentRun = Object.freeze({
      id: createCapabilityAlignmentRunId(`ALNRUN-${crypto.randomUUID()}`),
      productId,
      backgroundJobId: context.job.id,
      ...(config?.repositoryId ? { requestedRepositoryId: config.repositoryId } : {}),
      ...(config?.repositorySnapshotId
        ? { requestedRepositorySnapshotId: config.repositorySnapshotId }
        : {}),
      ...(requestedFeatureIds ? { requestedFeatureIds } : {}),
      forceRealign: config?.forceRealign ?? false,
      ...(repository ? { resolvedRepositoryId: repository.id } : {}),
      ...(snapshot ? { resolvedRepositorySnapshotId: snapshot.id } : {}),
      snapshotAvailability,
      inputDigest,
      status: 'running',
      summary: {
        alignedCount: 0,
        pendingProposalCount: 0,
        unchangedCount: 0,
        overlapCount: 0,
        disagreementCount: 0,
        unknownCount: 0
      },
      modelMetadata: {
        analysisMode: snapshot ? ('generation' as const) : ('structural_only' as const)
      },
      uncertaintyDisclosures: Object.freeze([...uncertaintyDisclosures]),
      createdBy: context.job.createdBy,
      createdAt: timestamp,
      updatedAt: timestamp
    });

    await this.alignmentRepo.createAlignmentRun(run);
    this.stateByJobId.set(context.job.id, {
      productId,
      shortCircuited: false,
      run,
      features,
      repository,
      snapshot,
      snapshotAvailability,
      uncertaintyDisclosures,
      deterministicMatchesByFeatureId: new Map(),
      proposalsByFeatureId: new Map(),
      modelMetadata: run.modelMetadata
    });

    return {
      kind: 'completed',
      outputDigest: sha256(run.id),
      resultRefs: [{ kind: 'capability-alignment-run', id: run.id }],
      summary: `Pinned ${features.length} features (availability=${snapshotAvailability})`
    };
  }

  private async runStage2DeterministicMatching(
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    const state = await this.ensurePipelineState(context);
    if (state.shortCircuited) {
      return {
        kind: 'completed',
        outputDigest: sha256(`short-circuit:${state.run.id}`),
        resultRefs: [],
        summary: 'Skipped deterministic matching on idempotent replay'
      };
    }

    await context.reportProgress('Matching tracker issues, PRs, and capability map entries');

    const totalMatches = this.populateDeterministicMatches(state);

    return {
      kind: 'completed',
      outputDigest: sha256(`matches:${totalMatches}:${state.features.length}`),
      resultRefs: [],
      summary: `Found ${totalMatches} deterministic tracker overlap candidates`
    };
  }

  private async runStage3ProposeAlignments(
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    const state = await this.ensurePipelineState(context);
    if (state.shortCircuited) {
      return {
        kind: 'completed',
        outputDigest: sha256(`short-circuit:${state.run.id}`),
        resultRefs: [],
        summary: 'Skipped alignment generation on idempotent replay'
      };
    }

    if (
      !state.snapshot ||
      state.snapshotAvailability === 'no-repository' ||
      state.snapshotAvailability === 'no-snapshot' ||
      state.snapshotAvailability === 'inaccessible'
    ) {
      await context.reportProgress(
        `Repository snapshot unavailable (${state.snapshotAvailability}); emitting explicit uncertainty`
      );
      const reasons =
        state.uncertaintyDisclosures.length > 0
          ? state.uncertaintyDisclosures
          : [`Repository snapshot availability is '${state.snapshotAvailability}'.`];
      for (const { item } of state.features) {
        state.proposalsByFeatureId.set(item.id, {
          featureId: item.id,
          classification: 'unknown',
          confidence: 'low',
          rationale: `Cannot verify existing capability or backlog status because repository snapshot availability is '${state.snapshotAvailability}'.`,
          gaps: [],
          uncertaintyReasons: reasons,
          citations: [],
          disagreements: [],
          trackerOverlaps: []
        });
      }
      state.modelMetadata = { analysisMode: 'structural_only' };
      return {
        kind: 'completed',
        outputDigest: sha256(`unknown:${state.features.length}:${state.snapshotAvailability}`),
        resultRefs: [],
        summary: `Emitted 'unknown' with explicit uncertainty for ${state.features.length} features`
      };
    }

    await context.reportProgress('Generating grounded capability alignment proposals');

    const snapshot = state.snapshot;
    const promptInputs: AlignmentFeaturePromptInput[] = state.features.map(
      ({ item, activeRevision }) => ({
        featureId: item.id,
        title: activeRevision.title,
        conciseOutcome: activeRevision.conciseOutcome,
        targetUsers: activeRevision.targetUsers,
        deterministicMatches: state.deterministicMatchesByFeatureId.get(item.id) ?? []
      })
    );

    let lastProvider: string | undefined;
    let lastModel: string | undefined;

    for (let i = 0; i < promptInputs.length; i += ALIGNMENT_BATCH_SIZE) {
      context.assertActive();
      const batch = promptInputs.slice(i, i + ALIGNMENT_BATCH_SIZE);
      const prompt = buildCapabilityAlignmentPrompt({
        snapshot,
        snapshotAvailability: state.snapshotAvailability,
        features: batch
      });
      const genResult = await this.generationGateway.generate({ prompt });
      lastProvider = genResult.metadata?.provider;
      lastModel = genResult.metadata?.model;
      const parsed = parseProposedAlignmentBatchOutput(genResult.text);
      const proposedByFeatureId = new Map(parsed.alignments.map((a) => [a.featureId, a]));

      for (const featureInput of batch) {
        const grounded = groundProposedFeatureAlignment({
          feature: featureInput,
          proposed: proposedByFeatureId.get(featureInput.featureId),
          snapshot,
          snapshotAvailability: state.snapshotAvailability
        });
        state.proposalsByFeatureId.set(createFeatureId(featureInput.featureId), grounded);
      }
    }

    state.modelMetadata = {
      analysisMode:
        lastProvider === 'deterministic-fallback' ? 'deterministic_fallback' : 'generation',
      ...(lastProvider ? { provider: lastProvider } : {}),
      ...(lastModel ? { model: lastModel } : {})
    };

    return {
      kind: 'completed',
      outputDigest: sha256(`proposed:${state.proposalsByFeatureId.size}`),
      resultRefs: [],
      summary: `Grounded ${state.proposalsByFeatureId.size} alignment proposals`
    };
  }

  private async runStage4PersistResults(
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    const state = await this.ensurePipelineState(context);
    if (state.shortCircuited) {
      this.stateByJobId.delete(context.job.id);
      return {
        kind: 'completed',
        outputDigest: sha256(`short-circuit:${state.run.id}`),
        resultRefs: [{ kind: 'capability-alignment-run', id: state.run.id }],
        summary: `Reused alignment run '${state.run.id}'`
      };
    }

    if (state.features.length > 0 && state.proposalsByFeatureId.size === 0) {
      if (state.deterministicMatchesByFeatureId.size === 0) {
        this.populateDeterministicMatches(state);
      }
      await this.runStage3ProposeAlignments(context);
    }

    await context.reportProgress('Persisting alignment revisions and tracker overlap links');

    const timestamp = now();
    const scope = createProductScope(state.productId);
    const repositoryId: RegisteredRepositoryId | undefined =
      state.repository?.id ?? state.snapshot?.repositoryId;
    const repositoryKey = resolveAlignmentRepositoryKey(repositoryId);

    let alignedCount = 0;
    let pendingProposalCount = 0;
    let unchangedCount = 0;
    let overlapCount = 0;
    let disagreementCount = 0;
    let unknownCount = 0;
    const resultRefs: { kind: 'capability-alignment-run' | 'feature-alignment'; id: string }[] = [
      { kind: 'capability-alignment-run', id: state.run.id }
    ];

    for (const { item, activeRevision } of state.features) {
      const proposal = state.proposalsByFeatureId.get(item.id);
      if (!proposal) {
        continue;
      }

      if (proposal.classification === 'unknown') {
        unknownCount += 1;
      }
      disagreementCount += proposal.disagreements.length;

      const pinnedCommitSha = state.snapshot?.commitSha;
      const pinnedIssuesSnapshotHash = state.snapshot?.manifest.mutableMetadata.issues.snapshotHash;
      const pinnedPullRequestsSnapshotHash =
        state.snapshot?.manifest.mutableMetadata.pullRequests.snapshotHash;

      const digestInput = buildFeatureAlignmentRevisionDigestInput({
        classification: proposal.classification,
        confidence: proposal.confidence,
        rationale: proposal.rationale,
        gaps: proposal.gaps,
        ...(proposal.suggestedDelta ? { suggestedDelta: proposal.suggestedDelta } : {}),
        uncertaintyReasons: proposal.uncertaintyReasons,
        citations: proposal.citations,
        disagreements: proposal.disagreements,
        alignedFeatureRevisionId: activeRevision.id,
        alignedFeatureContentDigest: activeRevision.contentDigest,
        ...(repositoryId ? { repositoryId } : {}),
        ...(state.snapshot ? { repositorySnapshotId: state.snapshot.id } : {}),
        ...(pinnedCommitSha ? { pinnedCommitSha } : {}),
        ...(pinnedIssuesSnapshotHash ? { pinnedIssuesSnapshotHash } : {}),
        ...(pinnedPullRequestsSnapshotHash ? { pinnedPullRequestsSnapshotHash } : {}),
        snapshotAvailability: state.snapshotAvailability
      });
      const contentDigest = sha256(digestInput);

      const existingRecord = await this.alignmentRepo.getAlignmentByFeatureAndRepo(
        state.productId,
        item.id,
        repositoryKey
      );

      let alignmentId = existingRecord?.id;
      if (!existingRecord) {
        alignmentId = createFeatureAlignmentId(`ALN-${crypto.randomUUID()}`);
        const initialRevision = createFeatureAlignmentRevision({
          id: createFeatureAlignmentRevisionId(`ALNREV-${crypto.randomUUID()}`),
          alignmentId,
          featureId: item.id,
          productId: state.productId,
          revisionNumber: 1,
          revisionOrigin: 'ai-aligned',
          authority: 'ai-advisory',
          classification: proposal.classification,
          confidence: proposal.confidence,
          rationale: proposal.rationale,
          gaps: proposal.gaps,
          ...(proposal.suggestedDelta ? { suggestedDelta: proposal.suggestedDelta } : {}),
          uncertaintyReasons: proposal.uncertaintyReasons,
          citations: proposal.citations,
          disagreements: proposal.disagreements,
          alignedFeatureRevisionId: activeRevision.id,
          alignedFeatureContentDigest: activeRevision.contentDigest,
          ...(repositoryId ? { repositoryId } : {}),
          ...(state.snapshot ? { repositorySnapshotId: state.snapshot.id } : {}),
          ...(pinnedCommitSha ? { pinnedCommitSha } : {}),
          ...(pinnedIssuesSnapshotHash ? { pinnedIssuesSnapshotHash } : {}),
          ...(pinnedPullRequestsSnapshotHash ? { pinnedPullRequestsSnapshotHash } : {}),
          snapshotAvailability: state.snapshotAvailability,
          alignmentRunId: state.run.id,
          contentDigest,
          createdBy: SYSTEM_ACTOR_ID,
          createdByActorType: 'system',
          createdAt: timestamp,
          changeSummary: 'Initial AI capability alignment proposal'
        });
        const newRecord = createFeatureAlignmentRecord({
          id: alignmentId,
          scope,
          featureId: item.id,
          ...(repositoryId ? { repositoryId } : {}),
          initialRevision,
          createdBy: SYSTEM_ACTOR_ID,
          createdAt: timestamp
        });
        await this.alignmentRepo.createAlignmentWithRevision(newRecord, initialRevision);
        alignedCount += 1;
      } else {
        const currentActive = await this.alignmentRepo.getAlignmentRevision(
          state.productId,
          existingRecord.activeRevisionId
        );
        const currentPending = existingRecord.pendingRevisionId
          ? await this.alignmentRepo.getAlignmentRevision(
              state.productId,
              existingRecord.pendingRevisionId
            )
          : undefined;

        if (
          currentActive?.contentDigest === contentDigest ||
          currentPending?.contentDigest === contentDigest
        ) {
          unchangedCount += 1;
        } else {
          const nextRev = createFeatureAlignmentRevision({
            id: createFeatureAlignmentRevisionId(`ALNREV-${crypto.randomUUID()}`),
            alignmentId: existingRecord.id,
            featureId: item.id,
            productId: state.productId,
            revisionNumber: existingRecord.latestRevisionNumber + 1,
            supersedesRevisionId: existingRecord.activeRevisionId,
            revisionOrigin: 'ai-aligned',
            authority: 'ai-advisory',
            classification: proposal.classification,
            confidence: proposal.confidence,
            rationale: proposal.rationale,
            gaps: proposal.gaps,
            ...(proposal.suggestedDelta ? { suggestedDelta: proposal.suggestedDelta } : {}),
            uncertaintyReasons: proposal.uncertaintyReasons,
            citations: proposal.citations,
            disagreements: proposal.disagreements,
            alignedFeatureRevisionId: activeRevision.id,
            alignedFeatureContentDigest: activeRevision.contentDigest,
            ...(repositoryId ? { repositoryId } : {}),
            ...(state.snapshot ? { repositorySnapshotId: state.snapshot.id } : {}),
            ...(pinnedCommitSha ? { pinnedCommitSha } : {}),
            ...(pinnedIssuesSnapshotHash ? { pinnedIssuesSnapshotHash } : {}),
            ...(pinnedPullRequestsSnapshotHash ? { pinnedPullRequestsSnapshotHash } : {}),
            snapshotAvailability: state.snapshotAvailability,
            alignmentRunId: state.run.id,
            contentDigest,
            createdBy: SYSTEM_ACTOR_ID,
            createdByActorType: 'system',
            createdAt: timestamp,
            changeSummary: 'Updated AI capability alignment proposal'
          });
          const nextRecord = applyAiRealignmentRevision(existingRecord, nextRev, {
            actorId: SYSTEM_ACTOR_ID,
            now: timestamp
          });
          await this.alignmentRepo.appendAlignmentRevisionAndUpdateRecord(
            nextRecord,
            nextRev,
            existingRecord.version
          );
          if (nextRecord.pendingRevisionId) {
            pendingProposalCount += 1;
          } else {
            alignedCount += 1;
          }
        }
      }

      if (alignmentId) {
        resultRefs.push({ kind: 'feature-alignment', id: alignmentId });
        if (repositoryId) {
          for (const overlap of proposal.trackerOverlaps) {
            const link = createFeatureTrackerOverlapLink({
              id: createTrackerOverlapLinkId(`OVLP-${crypto.randomUUID()}`),
              scope,
              featureId: item.id,
              repositoryId,
              alignmentId,
              alignmentRunId: state.run.id,
              trackerKind: overlap.trackerKind,
              trackerNumber: overlap.trackerItem.number,
              trackerTitle: overlap.trackerItem.title,
              trackerState: overlap.trackerItem.state,
              trackerUrl: overlap.trackerItem.htmlUrl,
              ...(overlap.trackerSnapshotHash
                ? { trackerSnapshotHash: overlap.trackerSnapshotHash }
                : {}),
              relationshipKind: overlap.relationshipKind,
              detectionSource: overlap.detectionSource,
              similarityScore: overlap.similarityScore,
              ambiguous: overlap.ambiguous,
              rationale: overlap.rationale,
              now: timestamp
            });
            await this.alignmentRepo.upsertTrackerOverlapLink(link);
            overlapCount += 1;
          }
        }
      }
    }

    const summary: AlignmentRunSummary = {
      alignedCount,
      pendingProposalCount,
      unchangedCount,
      overlapCount,
      disagreementCount,
      unknownCount
    };

    const completedRun: CapabilityAlignmentRun = Object.freeze({
      ...state.run,
      status: 'succeeded',
      summary,
      modelMetadata: state.modelMetadata,
      updatedAt: timestamp,
      completedAt: timestamp
    });
    await this.alignmentRepo.updateAlignmentRun(completedRun);
    state.run = completedRun;
    this.stateByJobId.delete(context.job.id);

    return {
      kind: 'completed',
      outputDigest: sha256(JSON.stringify(summary)),
      resultRefs,
      summary: `Aligned ${alignedCount} features (${pendingProposalCount} pending, ${unchangedCount} unchanged, ${overlapCount} tracker overlaps, ${unknownCount} unknown)`
    };
  }
}
