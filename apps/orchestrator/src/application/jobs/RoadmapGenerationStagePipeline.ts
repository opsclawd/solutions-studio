import { createHash, randomUUID } from 'node:crypto';
import {
  applyAiGeneratedRoadmapRevision,
  assertNonLegacyProductScope,
  buildCanonicalContextHashInput,
  buildRoadmapRevisionContentDigest,
  createClarificationProposal,
  createClarificationProposalId,
  createContextManifest,
  createContextManifestId,
  createInstant,
  createProductRoadmap,
  createProductScope,
  createRoadmapConflict,
  createRoadmapGenerationRun,
  createRoadmapGenerationRunId,
  createRoadmapId,
  createRoadmapRevision,
  createRoadmapRevisionId,
  createSourceId,
  DEFAULT_VISUAL_INSPECTION_DISCLOSURE,
  validateAndBuildRoadmapEpicGraph,
  validateEpicFeatureAlignmentConsistency,
  validateRoadmapFeatureCoverage,
  validateSingleRepoEpicTargets,
  type BusinessGoalId,
  type CapabilityAlignmentRunId,
  type ClarificationProposal,
  type ClarificationProposalId,
  type ContextDesignPin,
  type ContextManifest,
  type ContextSourceEntry,
  type EvidenceReference,
  type FeatureAlignmentRevisionId,
  type FeatureDependencyEdge,
  type FeatureDependencyEdgeRevisionId,
  type FeatureId,
  type FeaturePriorityRevisionId,
  type FeatureRevisionId,
  type Instant,
  type JobResultReference,
  type ProductRoadmap,
  type RegisteredRepository,
  type RegisteredRepositoryId,
  type RoadmapConflict,
  type RoadmapCoverageSummary,
  type RoadmapEpic,
  type RoadmapEpicDependency,
  type RoadmapGenerationRun,
  type RoadmapRevision,
  type CrossRepoWorkFlag,
  type RoadmapUnassignedFeature
} from '@solutions-studio/domain';
import type { ICapabilityAlignmentRepository } from '../ports/persistence/ICapabilityAlignmentRepository.js';
import type { IFeatureInventoryRepository } from '../ports/persistence/IFeatureInventoryRepository.js';
import type { IFeaturePrioritizationRepository } from '../ports/persistence/IFeaturePrioritizationRepository.js';
import type { IRequirementsRepository } from '../ports/persistence/IRequirementsRepository.js';
import type { IRoadmapRepository } from '../ports/persistence/IRoadmapRepository.js';
import type { IGenerationGateway } from '../ports/generation/IGenerationGateway.js';
import type {
  IJobStagePipeline,
  JobStageDescriptor,
  JobStageExecutionContext,
  JobStageOutcome
} from './IJobStagePipeline.js';
import {
  buildRoadmapGenerationPrompt,
  parseAndGroundRoadmapGenerationOutput,
  type GroundedRoadmapOutput,
  type RoadmapFeatureAlignmentSignal,
  type RoadmapFeaturePromptInput,
  type RoadmapGoalPromptInput,
  type RoadmapInitiativePromptInput
} from '../use-cases/roadmap/RoadmapGenerationPrompt.js';
import { EmptyAcceptedFeatureInventoryError } from '../use-cases/roadmap/RoadmapGenerationErrors.js';

function sha256(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

function nowInstant(): Instant {
  return createInstant(new Date().toISOString());
}

export const ROADMAP_GENERATION_STAGES: readonly JobStageDescriptor[] = Object.freeze([
  {
    stageKey: 'assemble-pinned-inputs',
    stageLabel: 'Assemble pinned features, priorities, alignments, repositories, and initiatives',
    stageOrder: 1
  },
  {
    stageKey: 'generate-advisory-roadmap',
    stageLabel: 'Generate advisory roadmap epics and release waves',
    stageOrder: 2
  },
  {
    stageKey: 'validate-grouping-and-graph',
    stageLabel: 'Validate feature coverage, single-repo targets, and epic dependency graph',
    stageOrder: 3
  },
  {
    stageKey: 'persist-roadmap-revision',
    stageLabel: 'Persist immutable roadmap revision and decision queue proposals',
    stageOrder: 4
  }
]);

interface PipelineState {
  run: RoadmapGenerationRun;
  contextManifest: ContextManifest;
  features: readonly RoadmapFeaturePromptInput[];
  repositories: readonly RegisteredRepository[];
  existingInitiatives: readonly RoadmapInitiativePromptInput[];
  goals: readonly RoadmapGoalPromptInput[];
  featureDependencyEdges: readonly FeatureDependencyEdge[];
  targetWaveCount?: number;
  idempotentShortCircuit?: {
    readonly existingRun: RoadmapGenerationRun;
    readonly existingRevision: RoadmapRevision;
  };
  rawGenerationText?: string;
  modelProvider?: string;
  modelId?: string;
  grounded?: GroundedRoadmapOutput;
  validatedGraph?: {
    readonly epics: readonly RoadmapEpic[];
    readonly unassignedFeatures: readonly RoadmapUnassignedFeature[];
    readonly epicDependencies: readonly RoadmapEpicDependency[];
    readonly crossRepoFlags: readonly CrossRepoWorkFlag[];
    readonly conflicts: readonly RoadmapConflict[];
    readonly coverageSummary: RoadmapCoverageSummary;
    readonly graphDigest: string;
  };
  savedRoadmap?: ProductRoadmap;
  savedRevision?: RoadmapRevision;
}

export class RoadmapGenerationStagePipeline implements IJobStagePipeline {
  readonly stages: readonly JobStageDescriptor[] = ROADMAP_GENERATION_STAGES;
  private readonly stateByJobId = new Map<string, PipelineState>();

  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly featureInventoryRepo: IFeatureInventoryRepository,
    private readonly alignmentRepo: ICapabilityAlignmentRepository,
    private readonly prioritizationRepo: IFeaturePrioritizationRepository,
    private readonly roadmapRepo: IRoadmapRepository,
    private readonly generationGateway: IGenerationGateway
  ) {}

  async executeStage(
    stage: JobStageDescriptor,
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    await context.assertActive();
    if (context.signal.aborted) {
      throw new Error('Roadmap generation job aborted');
    }

    switch (stage.stageKey) {
      case 'assemble-pinned-inputs':
        return this.executeAssemblePinnedInputs(context);
      case 'generate-advisory-roadmap':
        return this.executeGenerateAdvisoryRoadmap(context);
      case 'validate-grouping-and-graph':
        return this.executeValidateGroupingAndGraph(context);
      case 'persist-roadmap-revision':
        return this.executePersistRoadmapRevision(context);
      default:
        throw new Error(`Unknown roadmap generation stage '${stage.stageKey}'`);
    }
  }

  private async executeAssemblePinnedInputs(
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    const scope = assertNonLegacyProductScope(
      createProductScope(context.job.inputManifest.scope.productId)
    );
    const productId = scope.productId;
    const config = context.job.inputManifest.roadmapConfig;
    const requestedFeatureIds =
      config?.operation === 'roadmap-generation' && config.featureIds
        ? new Set(config.featureIds)
        : undefined;
    const requestedRepoIds =
      config?.operation === 'roadmap-generation' && config.repositoryIds
        ? new Set(config.repositoryIds)
        : undefined;
    const forceRegenerate =
      config?.operation === 'roadmap-generation' ? Boolean(config.forceRegenerate) : false;
    const targetWaveCount =
      config?.operation === 'roadmap-generation' ? config.targetWaveCount : undefined;

    const allFeatures = await this.featureInventoryRepo.listFeatures(productId, {
      includeArchived: false
    });
    const relevantFeatures = allFeatures.filter((f) => {
      if (f.archivedAt !== undefined) return false;
      if (f.lifecycleState !== 'accepted' && f.lifecycleState !== 'deferred') {
        return false;
      }
      if (requestedFeatureIds && !requestedFeatureIds.has(f.id)) {
        return false;
      }
      return true;
    });

    const acceptedFeatures = relevantFeatures.filter((f) => f.lifecycleState === 'accepted');
    if (acceptedFeatures.length === 0) {
      throw new EmptyAcceptedFeatureInventoryError(productId);
    }

    const allRepos = (
      await this.requirementsRepo.listRegisteredRepositories(productId, {
        includeArchived: false
      })
    ).filter((r) => r.status === 'ACTIVE');
    const repositories = requestedRepoIds
      ? allRepos.filter((r) => requestedRepoIds.has(r.id))
      : allRepos;

    const allInitiatives = await this.requirementsRepo.listInitiatives(productId);
    const existingInitiatives: RoadmapInitiativePromptInput[] = allInitiatives
      .filter((i) => i.lifecycleState !== 'ARCHIVED')
      .map((i) => ({
        initiativeId: i.id,
        slug: i.slug,
        name: i.name,
        lifecycleState: i.lifecycleState,
        ...(i.selectedRepositoryId ? { selectedRepositoryId: i.selectedRepositoryId } : {})
      }));

    const goals = (
      await this.prioritizationRepo.listBusinessGoals(productId, { lifecycleState: 'active' })
    ).map((g) => ({
      goalId: g.id,
      title: g.title,
      targetOutcome: g.targetOutcome,
      importance: g.importance,
      rank: g.rank
    }));

    const priorities = await this.prioritizationRepo.listFeaturePriorities(productId);
    const priorityByFeature = new Map(priorities.map((p) => [p.record.featureId, p]));

    const allEdges = await this.prioritizationRepo.listDependencyEdges(productId);
    const featureDependencyEdges = allEdges.filter(
      (e) => e.status === 'accepted' || e.status === 'proposed'
    );

    const alignmentRecords = await this.alignmentRepo.listAlignments(productId);
    const alignmentByFeature = new Map<string, RoadmapFeatureAlignmentSignal[]>();
    const pinnedAlignmentRunIdSet = new Set<CapabilityAlignmentRunId>();
    const pinnedAlignmentRevisionMap: Record<string, FeatureAlignmentRevisionId> = {};

    for (const record of alignmentRecords) {
      const rev = await this.alignmentRepo.getAlignmentRevision(productId, record.activeRevisionId);
      if (!rev) continue;
      if (rev.alignmentRunId) {
        pinnedAlignmentRunIdSet.add(rev.alignmentRunId);
      }
      pinnedAlignmentRevisionMap[record.featureId] = rev.id;
      const list = alignmentByFeature.get(record.featureId) ?? [];
      list.push({
        alignmentId: record.id,
        alignmentRevisionId: rev.id,
        ...(record.repositoryId ? { repositoryId: record.repositoryId } : {}),
        ...(record.repositoryKey ? { repositorySlug: record.repositoryKey } : {}),
        classification: rev.classification
      });
      alignmentByFeature.set(record.featureId, list);
    }

    const pinnedFeatureRevisionMap: Record<string, FeatureRevisionId> = {};
    const pinnedPriorityRevisionMap: Record<string, FeaturePriorityRevisionId> = {};
    const pinnedDependencyEdgeRevisionMap: Record<string, FeatureDependencyEdgeRevisionId> = {};

    for (const edge of featureDependencyEdges) {
      pinnedDependencyEdgeRevisionMap[edge.id] = edge.activeRevisionId;
    }

    const missingEvidenceDisclosures: string[] = [];
    const features: RoadmapFeaturePromptInput[] = [];
    for (const item of relevantFeatures) {
      const activeRevision = await this.featureInventoryRepo.getFeatureRevision(
        productId,
        item.activeRevisionId
      );
      if (!activeRevision) continue;

      pinnedFeatureRevisionMap[item.id] = activeRevision.id;
      const prio = priorityByFeature.get(item.id);
      if (prio) {
        pinnedPriorityRevisionMap[item.id] = prio.activeRevision.id;
      } else if (item.lifecycleState === 'accepted') {
        missingEvidenceDisclosures.push(
          `Feature '${activeRevision.title}' (${item.id}) has no active priority revision.`
        );
      }
      const featureAlignments = alignmentByFeature.get(item.id) ?? [];
      if (featureAlignments.length === 0 && item.lifecycleState === 'accepted') {
        missingEvidenceDisclosures.push(
          `Feature '${activeRevision.title}' (${item.id}) has no capability alignment record.`
        );
      }
      features.push({
        featureId: item.id,
        featureRevisionId: activeRevision.id,
        featureContentDigest: activeRevision.contentDigest,
        title: activeRevision.title,
        summary: activeRevision.conciseOutcome,
        lifecycleState: item.lifecycleState,
        ...(prio
          ? {
              priorityTier: prio.activeRevision.priorityTier,
              ...(prio.activeRevision.proposedRank !== undefined
                ? { proposedRank: prio.activeRevision.proposedRank }
                : {})
            }
          : {}),
        alignments: featureAlignments,
        evidenceRefs: activeRevision.evidence.map((e) => ({
          sourceRevisionId: e.evidenceRef.sourceRevisionId,
          locator: e.evidenceRef.locator
        }))
      });
    }

    const contextSources: ContextSourceEntry[] = [];
    const seenSourceRevs = new Set<string>();
    for (const f of features) {
      for (const ref of f.evidenceRefs) {
        if (!seenSourceRevs.has(ref.sourceRevisionId)) {
          seenSourceRevs.add(ref.sourceRevisionId);
          contextSources.push({
            sourceId: createSourceId(ref.sourceRevisionId),
            revisionId: ref.sourceRevisionId,
            revisionNumber: 1,
            sourceType: 'knowledge-document',
            category: 'other',
            scope,
            title: `Evidence ${ref.sourceRevisionId}`,
            contentHash: sha256(ref.sourceRevisionId),
            locator: ref.locator,
            required: false,
            relevanceScore: 1,
            selectionRationale: 'Pinned feature evidence source for roadmap generation',
            authorityClassification: 'untrusted-product-evidence',
            includedByteCount: 0,
            originalByteCount: 0,
            truncated: false
          });
        }
      }
    }

    const bounds = {
      maxTotalBytes: 256 * 1024,
      maxItemBytes: 64 * 1024,
      maxSourceRevisions: 50,
      maxRepoFiles: 40,
      maxDesignTextBytes: 128 * 1024
    };
    const designContext: ContextDesignPin = {
      hasDesignArtifacts: false,
      requireDesignArtifacts: false,
      pinnedArtifacts: [],
      visualInspectionDisclosure: DEFAULT_VISUAL_INSPECTION_DISCLOSURE,
      conflicts: []
    };
    const manifestHash = sha256(
      buildCanonicalContextHashInput({
        productId,
        scope,
        operationType: 'roadmap-planning',
        bounds,
        sources: contextSources,
        designContext,
        exclusions: [],
        truncations: []
      })
    );
    const nowTime = nowInstant();
    const contextManifest = createContextManifest({
      id: createContextManifestId(`cm-roadmap-${randomUUID()}`),
      productId,
      scope,
      operationType: 'roadmap-planning',
      createdAt: nowTime,
      createdBy: context.job.createdBy,
      sources: contextSources,
      designContext,
      exclusions: [],
      truncations: [],
      modelRuntime: {
        requestedMode: 'advisory',
        effectiveMode: 'advisory',
        advisoryApplied: true,
        recordedAt: nowTime
      },
      bounds,
      contextHash: manifestHash
    });
    await this.requirementsRepo.saveContextManifest(contextManifest);

    const pinnedAlignmentRunIds = [...pinnedAlignmentRunIdSet].sort();
    const pinnedGoalIds: readonly BusinessGoalId[] = goals.map((g) => g.goalId).sort();
    const pinnedRepositoryIds = repositories.map((r) => r.id).sort();
    const pinnedExistingInitiativeIds = existingInitiatives.map((i) => i.initiativeId).sort();

    const inputDigest = sha256(
      JSON.stringify({
        productId,
        pinnedFeatureRevisionMap,
        pinnedPriorityRevisionMap,
        pinnedDependencyEdgeRevisionMap,
        pinnedAlignmentRunIds,
        pinnedAlignmentRevisionMap,
        pinnedGoalIds,
        pinnedRepositoryIds,
        pinnedExistingInitiativeIds,
        targetWaveCount: targetWaveCount ?? null
      })
    );

    const existingRun = !forceRegenerate
      ? await this.roadmapRepo.findLatestSucceededGenerationRunByInputDigest(productId, inputDigest)
      : undefined;

    if (existingRun?.producedRevisionId) {
      const existingRevision = await this.roadmapRepo.getRoadmapRevision(
        productId,
        existingRun.producedRevisionId
      );
      if (existingRevision) {
        this.stateByJobId.set(context.job.id, {
          run: existingRun,
          contextManifest,
          features,
          repositories,
          existingInitiatives,
          goals,
          featureDependencyEdges,
          ...(targetWaveCount !== undefined ? { targetWaveCount } : {}),
          idempotentShortCircuit: { existingRun, existingRevision }
        });
        return {
          kind: 'completed',
          outputDigest: existingRun.inputDigest,
          resultRefs: [
            { kind: 'roadmap-generation-run', id: existingRun.id, digest: existingRun.inputDigest },
            {
              kind: 'roadmap-revision',
              id: existingRevision.id,
              digest: existingRevision.contentDigest
            }
          ],
          summary: `Idempotent reuse of succeeded roadmap generation run '${existingRun.id}'`
        };
      }
    }

    const run = createRoadmapGenerationRun({
      id: createRoadmapGenerationRunId(`rgr-${randomUUID()}`),
      productId,
      backgroundJobId: context.job.id,
      contextManifestId: contextManifest.id,
      contextManifestHash: contextManifest.contextHash,
      pinnedFeatureRevisionMap,
      pinnedPriorityRevisionMap,
      pinnedDependencyEdgeRevisionMap,
      pinnedAlignmentRunIds,
      pinnedAlignmentRevisionMap,
      pinnedGoalIds,
      pinnedRepositoryIds,
      pinnedExistingInitiativeIds,
      inputDigest,
      status: 'running',
      summary: `Generating advisory roadmap for ${acceptedFeatures.length} accepted feature(s)`,
      missingEvidenceDisclosures,
      createdBy: context.job.createdBy,
      createdAt: nowInstant()
    });
    await this.roadmapRepo.saveGenerationRun(run);

    this.stateByJobId.set(context.job.id, {
      run,
      contextManifest,
      features,
      repositories,
      existingInitiatives,
      goals,
      featureDependencyEdges,
      ...(targetWaveCount !== undefined ? { targetWaveCount } : {})
    });

    return {
      kind: 'completed',
      outputDigest: inputDigest,
      resultRefs: [{ kind: 'roadmap-generation-run', id: run.id, digest: inputDigest }],
      summary: `Pinned ${features.length} feature(s), ${repositories.length} repo(s), ${goals.length} goal(s)`
    };
  }

  private async executeGenerateAdvisoryRoadmap(
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    const state = this.stateByJobId.get(context.job.id);
    if (!state) {
      throw new Error(`Missing pipeline state for job '${context.job.id}'`);
    }
    if (state.idempotentShortCircuit) {
      return {
        kind: 'completed',
        outputDigest: state.idempotentShortCircuit.existingRun.inputDigest,
        resultRefs: [],
        summary: 'Skipped generation due to idempotent match'
      };
    }

    const product = await this.requirementsRepo.getProduct(state.run.productId);
    const prompt = buildRoadmapGenerationPrompt({
      productId: state.run.productId,
      productName: product?.name ?? state.run.productId,
      features: state.features,
      repositories: state.repositories,
      existingInitiatives: state.existingInitiatives,
      goals: state.goals,
      featureDependencyEdges: state.featureDependencyEdges,
      ...(state.targetWaveCount !== undefined ? { targetWaveCount: state.targetWaveCount } : {})
    });

    try {
      const result = await this.generationGateway.generate({
        prompt,
        temperature: 0.1
      });
      state.rawGenerationText = result.text;
      if (result.metadata?.provider) state.modelProvider = result.metadata.provider;
      if (result.metadata?.model) state.modelId = result.metadata.model;

      const grounded = parseAndGroundRoadmapGenerationOutput({
        rawText: result.text,
        productId: state.run.productId,
        features: state.features,
        repositories: state.repositories,
        existingInitiatives: state.existingInitiatives,
        idPrefix: state.run.id
      });
      state.grounded = grounded;

      return {
        kind: 'completed',
        outputDigest: sha256(result.text),
        resultRefs: [],
        summary: `Generated ${grounded.epics.length} proposed epic(s) and ${grounded.unassignedFeatures.length} unassigned item(s)`
      };
    } catch (err) {
      await this.markRunFailed(state, (err as Error).message);
      this.stateByJobId.delete(context.job.id);
      throw err;
    }
  }

  private async executeValidateGroupingAndGraph(
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    const state = this.stateByJobId.get(context.job.id);
    if (!state) {
      throw new Error(`Missing pipeline state for job '${context.job.id}'`);
    }
    if (state.idempotentShortCircuit) {
      return {
        kind: 'completed',
        outputDigest: state.idempotentShortCircuit.existingRevision.graphDigest,
        resultRefs: [],
        summary: 'Skipped validation due to idempotent match'
      };
    }
    if (!state.grounded) {
      throw new Error('Missing grounded roadmap output');
    }

    try {
      const scope = createProductScope(state.run.productId);
      const priorityTierByFeature = new Map(
        state.features.map((f) => [f.featureId, f.priorityTier])
      );

      const baseCoverage = validateRoadmapFeatureCoverage({
        productId: state.run.productId,
        inputFeatures: state.features.map((f) => ({
          id: f.featureId,
          productId: state.run.productId,
          lifecycleState: f.lifecycleState,
          revisionId: f.featureRevisionId,
          contentDigest: f.featureContentDigest,
          isDeferredByPriority: priorityTierByFeature.get(f.featureId) === 'deferred'
        })),
        epics: state.grounded.epics,
        unassignedFeatures: state.grounded.unassignedFeatures
      });

      validateSingleRepoEpicTargets(state.grounded.epics, state.repositories, state.run.productId);

      const activeRepoIds = new Set(state.repositories.map((r) => r.id));
      const featureGapReposByFeatureId = new Map<FeatureId, readonly RegisteredRepositoryId[]>();
      for (const f of state.features) {
        const gapRepos = [
          ...new Set(
            f.alignments
              .filter(
                (a) =>
                  a.repositoryId !== undefined &&
                  activeRepoIds.has(a.repositoryId) &&
                  (a.classification === 'new' || a.classification === 'partial')
              )
              .map((a) => a.repositoryId!)
          )
        ];
        if (gapRepos.length > 0) {
          featureGapReposByFeatureId.set(f.featureId, gapRepos);
        }
      }
      validateEpicFeatureAlignmentConsistency(state.grounded.epics, featureGapReposByFeatureId);

      const graph = validateAndBuildRoadmapEpicGraph({
        scope,
        epics: state.grounded.epics,
        unassignedFeatures: state.grounded.unassignedFeatures,
        explicitEpicDependencies: state.grounded.explicitEpicDependencies,
        featureDependencyEdges: state.featureDependencyEdges,
        strict: false
      });

      const allConflicts = [...state.grounded.conflicts, ...graph.conflicts];
      const crossRepoDependencyCount = graph.epicDependencies.filter(
        (d) => d.isCrossRepository
      ).length;
      const blockingConflictCount = allConflicts.filter((c) => c.severity === 'blocking').length;

      const coverageSummary: RoadmapCoverageSummary = Object.freeze({
        ...baseCoverage,
        crossRepoDependencyCount,
        blockingConflictCount
      });

      state.validatedGraph = {
        epics: state.grounded.epics,
        unassignedFeatures: state.grounded.unassignedFeatures,
        epicDependencies: graph.epicDependencies,
        crossRepoFlags: state.grounded.crossRepoFlags,
        conflicts: allConflicts,
        coverageSummary,
        graphDigest: graph.graphDigest
      };

      return {
        kind: 'completed',
        outputDigest: graph.graphDigest,
        resultRefs: [],
        summary: `Validated ${graph.epics.length} epic(s), ${graph.epicDependencies.length} epic edge(s), ${blockingConflictCount} blocking conflict(s)`
      };
    } catch (err) {
      await this.markRunFailed(state, (err as Error).message);
      this.stateByJobId.delete(context.job.id);
      throw err;
    }
  }

  private async executePersistRoadmapRevision(
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    const state = this.stateByJobId.get(context.job.id);
    if (!state) {
      throw new Error(`Missing pipeline state for job '${context.job.id}'`);
    }
    if (state.idempotentShortCircuit) {
      const { existingRun, existingRevision } = state.idempotentShortCircuit;
      this.stateByJobId.delete(context.job.id);
      return {
        kind: 'completed',
        outputDigest: existingRevision.contentDigest,
        resultRefs: [
          { kind: 'roadmap-generation-run', id: existingRun.id, digest: existingRun.inputDigest },
          {
            kind: 'roadmap-revision',
            id: existingRevision.id,
            digest: existingRevision.contentDigest
          }
        ],
        summary: `Reused existing roadmap revision '${existingRevision.id}'`
      };
    }
    if (!state.validatedGraph || !state.grounded) {
      this.stateByJobId.delete(context.job.id);
      throw new Error('Missing validated roadmap graph');
    }

    try {
      const scope = createProductScope(state.run.productId);
      const createdAt = nowInstant();
      const emittedProposalIds: ClarificationProposalId[] = [];
      const updatedConflicts: RoadmapConflict[] = [];

      // Emit product-scoped ClarificationProposal records for blocking conflicts
      for (const conflict of state.validatedGraph.conflicts) {
        if (conflict.severity !== 'blocking') {
          updatedConflicts.push(conflict);
          continue;
        }
        const affectedFeatureIdSet = new Set(conflict.affectedFeatureIds);
        const affectedEvidence = state.features
          .filter((f) => affectedFeatureIdSet.has(f.featureId) && f.evidenceRefs.length > 0)
          .flatMap((f) => f.evidenceRefs);
        const fallbackEvidence: EvidenceReference[] =
          affectedEvidence.length > 0
            ? affectedEvidence.slice(0, 5)
            : (() => {
                const firstWithEvidence = state.features.find((f) => f.evidenceRefs.length > 0);
                return firstWithEvidence ? [firstWithEvidence.evidenceRefs[0]!] : [];
              })();

        if (fallbackEvidence.length === 0) {
          updatedConflicts.push(conflict);
          continue;
        }

        const proposalId = createClarificationProposalId(`cp-roadmap-${randomUUID()}`);
        const proposal: ClarificationProposal = createClarificationProposal({
          id: proposalId,
          scope,
          contextManifestId: state.run.contextManifestId,
          contextManifestHash: state.run.contextManifestHash,
          inputDigest: state.run.inputDigest,
          groupKey: sha256(`roadmap-conflict:${conflict.kind}:${conflict.id}`),
          authorityClass: 'material-product-decision',
          requiresFounderDecision: true,
          findingIds: [],
          affectedFeatureIds: conflict.affectedFeatureIds,
          affectedRequirementRevisionIds: [],
          affectedScopeSummary: conflict.message.slice(0, 240),
          question: `How should roadmap conflict '${conflict.kind}' be resolved?`,
          whyMaterial: conflict.message,
          alternatives: conflict.remediationOptions.map((opt, idx) => ({
            id: `option-${idx + 1}`,
            label: opt.slice(0, 120),
            description: opt,
            tradeoffs: ['Requires founder confirmation before roadmap approval']
          })),
          recommendedAlternativeId: 'option-1',
          recommendationRationale:
            conflict.remediationOptions[0] ?? 'Resolve conflict before approval.',
          recommendationTradeoffs: ['Requires founder confirmation'],
          evidence: fallbackEvidence,
          establishedFacts: [
            {
              statement: conflict.message,
              evidence: fallbackEvidence
            }
          ],
          explicitAssumptions: [],
          isDesignRelated: false,
          createdBy: context.job.createdBy,
          createdAt,
          updatedAt: createdAt
        });
        await this.requirementsRepo.saveClarificationProposal(proposal);
        emittedProposalIds.push(proposalId);
        updatedConflicts.push(
          createRoadmapConflict({
            ...conflict,
            clarificationProposalId: proposalId
          })
        );
      }

      const existingRoadmap = await this.roadmapRepo.getProductRoadmap(state.run.productId);
      const roadmapId = existingRoadmap?.id ?? createRoadmapId(`roadmap-${state.run.productId}`);
      const latestRevision = existingRoadmap
        ? await this.roadmapRepo.getLatestRoadmapRevision(state.run.productId)
        : undefined;

      const revisionNumber = existingRoadmap ? existingRoadmap.latestRevisionNumber + 1 : 1;
      const revisionId = createRoadmapRevisionId(`rrev-${randomUUID()}`);

      const contentDigest = buildRoadmapRevisionContentDigest({
        epics: state.validatedGraph.epics,
        unassignedFeatures: state.validatedGraph.unassignedFeatures,
        epicDependencies: state.validatedGraph.epicDependencies,
        crossRepoFlags: state.validatedGraph.crossRepoFlags,
        conflicts: updatedConflicts
      });

      const newRevision = createRoadmapRevision({
        id: revisionId,
        roadmapId,
        productId: state.run.productId,
        revisionNumber,
        ...(revisionNumber > 1 && latestRevision
          ? { supersedesRevisionId: latestRevision.id }
          : {}),
        revisionOrigin: 'ai-generated',
        authority: 'ai-advisory',
        generationRunId: state.run.id,
        contextManifestId: state.run.contextManifestId,
        contextManifestHash: state.run.contextManifestHash,
        inputDigest: state.run.inputDigest,
        contentDigest,
        graphDigest: state.validatedGraph.graphDigest,
        pinnedPriorityRevisionMap: state.run.pinnedPriorityRevisionMap,
        pinnedDependencyEdgeRevisionMap: state.run.pinnedDependencyEdgeRevisionMap,
        pinnedAlignmentRevisionMap: state.run.pinnedAlignmentRevisionMap,
        epics: state.validatedGraph.epics,
        unassignedFeatures: state.validatedGraph.unassignedFeatures,
        epicDependencies: state.validatedGraph.epicDependencies,
        crossRepoFlags: state.validatedGraph.crossRepoFlags,
        conflicts: updatedConflicts,
        coverageSummary: state.validatedGraph.coverageSummary,
        createdBy: context.job.createdBy,
        createdByActorType: 'system',
        createdAt,
        changeSummary: `AI-generated advisory roadmap revision ${revisionNumber}`
      });

      let savedRoadmap: ProductRoadmap;
      if (!existingRoadmap) {
        savedRoadmap = createProductRoadmap({
          id: roadmapId,
          productId: state.run.productId,
          initialRevision: newRevision,
          createdBy: context.job.createdBy,
          createdAt
        });
        await this.roadmapRepo.saveProductRoadmapWithInitialRevision(savedRoadmap, newRevision);
      } else {
        savedRoadmap = applyAiGeneratedRoadmapRevision(existingRoadmap, newRevision);
        await this.roadmapRepo.appendRoadmapRevision({
          roadmap: savedRoadmap,
          newRevision,
          expectedVersion: existingRoadmap.version
        });
      }

      const completedRun = createRoadmapGenerationRun({
        ...state.run,
        status: 'succeeded',
        summary: `Generated advisory roadmap revision ${newRevision.revisionNumber} with ${newRevision.epics.length} epic(s)`,
        ...(state.modelProvider ? { modelProvider: state.modelProvider } : {}),
        ...(state.modelId ? { modelId: state.modelId } : {}),
        omissionDisclosures: state.grounded.omissionDisclosures,
        missingEvidenceDisclosures: state.run.missingEvidenceDisclosures,
        emittedProposalIds,
        producedRevisionId: newRevision.id,
        updatedAt: createdAt,
        completedAt: createdAt
      });
      await this.roadmapRepo.updateGenerationRun(completedRun);

      state.savedRoadmap = savedRoadmap;
      state.savedRevision = newRevision;

      const resultRefs: JobResultReference[] = [
        { kind: 'roadmap-generation-run', id: completedRun.id, digest: completedRun.inputDigest },
        {
          kind: 'roadmap-revision',
          id: newRevision.id,
          digest: newRevision.contentDigest,
          revision: newRevision.revisionNumber
        },
        ...newRevision.epics.map((e) => ({
          kind: 'roadmap-epic' as const,
          id: e.id,
          label: e.title
        })),
        ...emittedProposalIds.map((pid) => ({
          kind: 'clarification-proposal' as const,
          id: pid
        }))
      ];

      return {
        kind: 'completed',
        outputDigest: newRevision.contentDigest,
        resultRefs,
        summary: `Persisted immutable roadmap revision ${newRevision.revisionNumber}`
      };
    } catch (err) {
      await this.markRunFailed(state, (err as Error).message);
      throw err;
    } finally {
      this.stateByJobId.delete(context.job.id);
    }
  }

  private async markRunFailed(state: PipelineState, message: string): Promise<void> {
    const failedAt = nowInstant();
    const failedRun = createRoadmapGenerationRun({
      ...state.run,
      status: 'failed',
      summary: `Roadmap generation failed: ${message}`.slice(0, 1900),
      updatedAt: failedAt,
      completedAt: failedAt
    });
    await this.roadmapRepo.updateGenerationRun(failedRun);
  }
}
