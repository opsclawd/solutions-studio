import { createHash, randomUUID } from 'node:crypto';
import {
  applyAiReprioritizationRevision,
  assertNonLegacyProductScope,
  buildCanonicalContextHashInput,
  buildFeatureDependencyEdgeRevisionDigestInput,
  buildFeaturePriorityRevisionDigestInput,
  createClarificationProposal,
  createClarificationProposalId,
  createContextManifest,
  createContextManifestId,
  createFeatureDependencyEdge,
  createFeatureDependencyEdgeId,
  createFeatureDependencyEdgeRevision,
  createFeatureDependencyEdgeRevisionId,
  createFeaturePriorityId,
  createFeaturePriorityRecord,
  createFeaturePriorityRevision,
  createFeaturePriorityRevisionId,
  createInstant,
  createPriorityConflictRecord,
  createPriorityProposalRunId,
  createProductScope,
  createSourceRevisionId,
  DEFAULT_VISUAL_INSPECTION_DISCLOSURE,
  validateAndBuildFeatureDependencyGraph,
  type BusinessGoalId,
  type ClarificationProposal,
  type ClarificationProposalId,
  type ContextDesignPin,
  type ContextManifest,
  type ContextSourceEntry,
  type EvidenceReference,
  type FeatureAlignmentRecord,
  type FeatureAlignmentRevision,
  type FeatureDependencyEdge,
  type FeatureDependencyEdgeRevision,
  type FeatureId,
  type FeatureRevision,
  type FeatureRevisionId,
  type Instant,
  type JobResultReference,
  type PriorityConflictRecord,
  type PriorityProposalRun,
  type ProductBusinessGoal,
  type SourceRevisionId
} from '@solutions-studio/domain';
import type { ICapabilityAlignmentRepository } from '../ports/persistence/ICapabilityAlignmentRepository.js';
import type { IFeatureInventoryRepository } from '../ports/persistence/IFeatureInventoryRepository.js';
import type { IFeaturePrioritizationRepository } from '../ports/persistence/IFeaturePrioritizationRepository.js';
import type { IRequirementsRepository } from '../ports/persistence/IRequirementsRepository.js';
import type { IGenerationGateway } from '../ports/generation/IGenerationGateway.js';
import type {
  IJobStagePipeline,
  JobStageDescriptor,
  JobStageExecutionContext,
  JobStageOutcome
} from './IJobStagePipeline.js';
import {
  buildFeaturePrioritizationPrompt,
  parseAndGroundPrioritizationOutput,
  type GroundedPrioritizationBatch,
  type PrioritizationFeaturePromptInput,
  type PrioritizationStrategySourcePromptInput
} from '../use-cases/roadmap/FeaturePrioritizationPrompt.js';

function sha256(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

function nowInstant(): Instant {
  return createInstant(new Date().toISOString());
}

export const FEATURE_PRIORITIZATION_STAGES: readonly JobStageDescriptor[] = Object.freeze([
  {
    stageKey: 'assemble-pinned-inputs',
    stageLabel: 'Assemble pinned goals, features, sources, and alignments',
    stageOrder: 1
  },
  {
    stageKey: 'generate-advisory-proposals',
    stageLabel: 'Generate advisory priority and dependency proposals',
    stageOrder: 2
  },
  {
    stageKey: 'ground-and-validate-graph',
    stageLabel: 'Ground citations, check anti-fabrication, and validate dependency graph',
    stageOrder: 3
  },
  {
    stageKey: 'persist-proposals-and-decisions',
    stageLabel: 'Persist priority revisions, dependency edges, and decision queue proposals',
    stageOrder: 4
  }
]);

interface PipelineState {
  run: PriorityProposalRun;
  goals: readonly ProductBusinessGoal[];
  strategySources: readonly PrioritizationStrategySourcePromptInput[];
  features: readonly PrioritizationFeaturePromptInput[];
  fallbackEvidenceBySourceRevisionId: ReadonlyMap<SourceRevisionId, EvidenceReference>;
  shortCircuited: boolean;
  rawGenerationText?: string;
  modelProvider?: string;
  modelId?: string;
  groundedBatch?: GroundedPrioritizationBatch;
  candidateEdges: {
    edge: FeatureDependencyEdge;
    revision: FeatureDependencyEdgeRevision;
  }[];
  conflicts: PriorityConflictRecord[];
  tradeoffProposals: ClarificationProposal[];
  graphDigest?: string;
}

export class FeaturePrioritizationStagePipeline implements IJobStagePipeline {
  readonly stages: readonly JobStageDescriptor[] = FEATURE_PRIORITIZATION_STAGES;
  private readonly stateByJobId = new Map<string, PipelineState>();

  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly featureRepo: IFeatureInventoryRepository,
    private readonly alignmentRepo: ICapabilityAlignmentRepository,
    private readonly prioritizationRepo: IFeaturePrioritizationRepository,
    private readonly generationGateway: IGenerationGateway
  ) {}

  async executeStage(
    stage: JobStageDescriptor,
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    context.assertActive();
    try {
      switch (stage.stageKey) {
        case 'assemble-pinned-inputs':
          return await this.runStage1AssemblePinnedInputs(context);
        case 'generate-advisory-proposals':
          return await this.runStage2GenerateProposals(context);
        case 'ground-and-validate-graph':
          return await this.runStage3GroundAndValidate(context);
        case 'persist-proposals-and-decisions':
          return await this.runStage4Persist(context);
        default:
          throw new Error(`Unknown feature prioritization stage: '${stage.stageKey}'`);
      }
    } catch (err) {
      const state = this.stateByJobId.get(context.job.id);
      if (state && !state.shortCircuited && state.run.status === 'running') {
        const failedAt = nowInstant();
        const isCancelled = context.signal.aborted;
        const failedRun: PriorityProposalRun = Object.freeze({
          ...state.run,
          status: isCancelled ? 'cancelled' : 'failed',
          summary: err instanceof Error ? err.message.slice(0, 500) : String(err),
          updatedAt: failedAt,
          ...(isCancelled ? { completedAt: failedAt } : {})
        });
        await this.prioritizationRepo.updateProposalRun(failedRun).catch(() => {});
      }
      this.stateByJobId.delete(context.job.id);
      throw err;
    }
  }

  private async runStage1AssemblePinnedInputs(
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    const productScope = assertNonLegacyProductScope(
      createProductScope(context.job.inputManifest.scope.productId)
    );
    const productId = productScope.productId;
    const product = await this.requirementsRepo.getProduct(productId);
    if (!product || product.lifecycleState === 'ARCHIVED') {
      throw new Error(`Active product '${productId}' not found`);
    }

    const config =
      context.job.inputManifest.roadmapConfig?.operation ===
      'feature-priority-and-dependency-proposal'
        ? context.job.inputManifest.roadmapConfig
        : undefined;

    // 1. Load active business goals
    const allGoals = await this.prioritizationRepo.listBusinessGoals(productId, {
      lifecycleState: 'active'
    });
    const goals =
      config?.goalIds && config.goalIds.length > 0
        ? allGoals.filter((g) => config.goalIds!.includes(g.id))
        : allGoals;

    // 2. Load active product sources & build/load ContextManifest
    const sources = await this.requirementsRepo.listSourcesInProduct(productId, {
      includeArchived: false
    });
    const strategySources: PrioritizationStrategySourcePromptInput[] = [];
    const fallbackEvidenceBySourceRevisionId = new Map<SourceRevisionId, EvidenceReference>();
    const contextSourceEntries: ContextSourceEntry[] = [];

    for (const src of sources) {
      if (src.archivedAt) continue;
      const rev = await this.requirementsRepo.getLatestSourceRevision(src.id, productScope);
      if (!rev || !rev.sourceType) continue;
      const contentHash = sha256(rev.rawText);
      const revId = createSourceRevisionId(rev.revision.id);
      const byteCount = Buffer.byteLength(rev.rawText, 'utf8');
      contextSourceEntries.push({
        sourceId: src.id,
        revisionId: revId,
        revisionNumber: rev.revision.revision,
        sourceType: rev.sourceType,
        category: src.category,
        scope: productScope,
        title: src.title,
        contentHash,
        locator: rev.locatorIndex[0]?.locator ?? 'section:1',
        required: false,
        relevanceScore: 1,
        selectionRationale: 'Active product source pinned for roadmap prioritization',
        authorityClassification: 'untrusted-product-evidence',
        includedByteCount: byteCount,
        originalByteCount: byteCount,
        truncated: false
      });
      strategySources.push({
        sourceId: src.id,
        sourceRevisionId: revId,
        kind: src.category,
        title: src.title,
        excerpt: rev.rawText
      });
      fallbackEvidenceBySourceRevisionId.set(revId, {
        sourceRevisionId: revId,
        locator: rev.locatorIndex[0]?.locator ?? 'section:1'
      });
    }

    let manifest: ContextManifest | undefined;
    if (context.job.inputManifest.contextManifestId) {
      manifest = await this.requirementsRepo.getContextManifest(
        context.job.inputManifest.contextManifestId,
        productId
      );
    }
    if (!manifest) {
      const now = nowInstant();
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
      const contextHash = sha256(
        buildCanonicalContextHashInput({
          productId,
          scope: productScope,
          operationType: 'roadmap-planning',
          bounds,
          sources: contextSourceEntries,
          designContext,
          exclusions: [],
          truncations: []
        })
      );
      manifest = createContextManifest({
        id: createContextManifestId(`ctx-${randomUUID()}`),
        productId,
        scope: productScope,
        operationType: 'roadmap-planning',
        createdAt: now,
        createdBy: context.job.createdBy,
        sources: contextSourceEntries,
        designContext,
        exclusions: [],
        truncations: [],
        modelRuntime: {
          requestedMode: 'advisory',
          effectiveMode: 'advisory',
          advisoryApplied: true,
          recordedAt: now
        },
        bounds,
        contextHash
      });
      await this.requirementsRepo.saveContextManifest(manifest);
    }

    // 3. Load eligible features and #135 alignments
    const allFeatures = await this.featureRepo.listFeatures(productId, { includeArchived: false });
    const eligibleFeatures = allFeatures.filter((f) => {
      if (f.lifecycleState === 'rejected') return false;
      if (config?.featureIds && config.featureIds.length > 0) {
        return config.featureIds.includes(f.id);
      }
      return true;
    });

    const alignments = await this.alignmentRepo.listAlignments(productId);
    const alignmentByFeatureId = new Map<
      FeatureId,
      { record: FeatureAlignmentRecord; rev: FeatureAlignmentRevision }
    >();
    for (const record of alignments) {
      if (alignmentByFeatureId.has(record.featureId)) continue;
      const rev = await this.alignmentRepo.getAlignmentRevision(productId, record.activeRevisionId);
      if (rev) {
        alignmentByFeatureId.set(record.featureId, { record, rev });
      }
    }

    const features: PrioritizationFeaturePromptInput[] = [];
    const pinnedFeatureRevisionMap: Record<string, FeatureRevisionId> = {};
    for (const item of eligibleFeatures) {
      const rev: FeatureRevision | undefined = await this.featureRepo.getFeatureRevision(
        productId,
        item.activeRevisionId
      );
      if (!rev) continue;
      const align = alignmentByFeatureId.get(item.id);
      pinnedFeatureRevisionMap[item.id] = rev.id;
      features.push({
        featureId: item.id,
        featureRevisionId: rev.id,
        featureContentDigest: rev.contentDigest,
        title: rev.title,
        conciseOutcome: rev.conciseOutcome,
        targetUsers: rev.targetUsers,
        ...(rev.sourcePriority ? { sourcePriority: rev.sourcePriority } : {}),
        ...(align
          ? {
              alignmentRevisionId: align.rev.id,
              alignmentClassification: align.rev.classification,
              alignmentSummary: align.rev.rationale
            }
          : {})
      });
    }

    const inputDigest = sha256(
      JSON.stringify({
        productId,
        contextHash: manifest.contextHash,
        goals: goals.map((g) => ({ id: g.id, version: g.version })),
        features: features.map((f) => ({
          id: f.featureId,
          rev: f.featureRevisionId,
          align: f.alignmentRevisionId ?? null
        }))
      })
    );

    const existingRun = !config?.forceRepropose
      ? await this.prioritizationRepo.findLatestSucceededProposalRunByInputDigest(
          productId,
          inputDigest
        )
      : undefined;

    if (existingRun) {
      this.stateByJobId.set(context.job.id, {
        run: existingRun,
        goals,
        strategySources,
        features,
        fallbackEvidenceBySourceRevisionId,
        shortCircuited: true,
        candidateEdges: [],
        conflicts: [],
        tradeoffProposals: []
      });
      return {
        kind: 'completed',
        outputDigest: inputDigest,
        resultRefs: [
          {
            kind: 'priority-proposal-run',
            id: existingRun.id,
            digest: existingRun.inputDigest,
            label: 'Reused idempotent priority proposal run'
          }
        ],
        summary: `Reused succeeded priority proposal run '${existingRun.id}' for identical inputs`
      };
    }

    const now = nowInstant();
    const missingEvidenceDisclosures: string[] = [];
    if (goals.length === 0) {
      missingEvidenceDisclosures.push(
        'No active founder-supplied ProductBusinessGoal records found; proposals will note missing goal evidence'
      );
    }
    if (alignmentByFeatureId.size === 0) {
      missingEvidenceDisclosures.push(
        'No capability alignment records (#135) found; capability gap impact relies on feature descriptions only'
      );
    }

    const run: PriorityProposalRun = Object.freeze({
      id: createPriorityProposalRunId(`prun-${randomUUID()}`),
      scope: productScope,
      productId,
      backgroundJobId: context.job.id,
      contextManifestId: manifest.id,
      contextManifestHash: manifest.contextHash,
      pinnedGoalIds: Object.freeze(goals.map((g) => g.id as BusinessGoalId)),
      pinnedFeatureRevisionMap: Object.freeze(pinnedFeatureRevisionMap),
      inputDigest,
      status: 'running',
      summary: `Assembled ${goals.length} business goals and ${features.length} features`,
      omissionDisclosures: Object.freeze([]),
      missingEvidenceDisclosures: Object.freeze(missingEvidenceDisclosures),
      emittedProposalIds: Object.freeze([]),
      createdBy: context.job.createdBy,
      createdAt: now,
      updatedAt: now
    });
    await this.prioritizationRepo.saveProposalRun(run);

    this.stateByJobId.set(context.job.id, {
      run,
      goals,
      strategySources,
      features,
      fallbackEvidenceBySourceRevisionId,
      shortCircuited: false,
      candidateEdges: [],
      conflicts: [],
      tradeoffProposals: []
    });

    return {
      kind: 'completed',
      outputDigest: inputDigest,
      resultRefs: [{ kind: 'priority-proposal-run', id: run.id, digest: inputDigest }],
      summary: run.summary
    };
  }

  private async runStage2GenerateProposals(
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    const state = this.stateByJobId.get(context.job.id);
    if (!state) {
      throw new Error(`Missing pipeline state for job '${context.job.id}'`);
    }
    if (state.shortCircuited) {
      return {
        kind: 'completed',
        outputDigest: state.run.inputDigest,
        resultRefs: [{ kind: 'priority-proposal-run', id: state.run.id }],
        summary: 'Short-circuited generation (idempotent reuse)'
      };
    }

    if (state.features.length === 0) {
      state.rawGenerationText = JSON.stringify({
        priorities: [],
        dependencies: [],
        materialTradeoffs: []
      });
      return {
        kind: 'completed',
        outputDigest: sha256(state.rawGenerationText),
        resultRefs: [{ kind: 'priority-proposal-run', id: state.run.id }],
        summary: 'No eligible features to prioritize'
      };
    }

    const prompt = buildFeaturePrioritizationPrompt({
      productId: state.run.productId,
      goals: state.goals,
      strategySources: state.strategySources,
      features: state.features
    });

    const genResult = await this.generationGateway.generate({
      prompt
    });

    state.rawGenerationText = genResult.text;
    state.modelProvider = genResult.metadata?.provider;
    state.modelId = genResult.metadata?.model;

    return {
      kind: 'completed',
      outputDigest: sha256(genResult.text),
      resultRefs: [{ kind: 'priority-proposal-run', id: state.run.id }],
      summary: `Generated advisory priority proposals via ${genResult.metadata?.provider ?? 'deterministic'}`
    };
  }

  private async runStage3GroundAndValidate(
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    const state = this.stateByJobId.get(context.job.id);
    if (!state) {
      throw new Error(`Missing pipeline state for job '${context.job.id}'`);
    }
    if (state.shortCircuited) {
      return {
        kind: 'completed',
        outputDigest: state.run.inputDigest,
        resultRefs: [{ kind: 'priority-proposal-run', id: state.run.id }],
        summary: 'Short-circuited grounding (idempotent reuse)'
      };
    }

    const grounded = parseAndGroundPrioritizationOutput({
      rawText: state.rawGenerationText ?? '{}',
      pinnedGoals: state.goals,
      pinnedSources: state.strategySources,
      pinnedFeatures: state.features,
      fallbackEvidenceBySourceRevisionId: state.fallbackEvidenceBySourceRevisionId
    });
    state.groundedBatch = grounded;

    const now = nowInstant();
    const productId = state.run.productId;
    const scope = state.run.scope;
    const existingEdges = await this.prioritizationRepo.listDependencyEdges(productId);
    const activeExistingEdges = existingEdges.filter(
      (e) => e.status === 'accepted' || e.status === 'proposed'
    );
    const existingEdgeTuples = new Set(
      activeExistingEdges.map(
        (e) => `${e.prerequisiteFeatureId}->${e.dependentFeatureId}:${e.edgeType}`
      )
    );

    const candidateEdges: {
      edge: FeatureDependencyEdge;
      revision: FeatureDependencyEdgeRevision;
    }[] = [];

    for (const dep of grounded.dependencies) {
      const tupleKey = `${dep.prerequisiteFeatureId}->${dep.dependentFeatureId}:${dep.edgeType}`;
      if (existingEdgeTuples.has(tupleKey)) {
        continue;
      }
      const edgeId = createFeatureDependencyEdgeId(`fedge-${randomUUID()}`);
      const revId = createFeatureDependencyEdgeRevisionId(`fedgerev-${randomUUID()}`);
      const digest = sha256(
        buildFeatureDependencyEdgeRevisionDigestInput({
          edgeId,
          productId,
          revisionNumber: 1,
          edgeType: dep.edgeType,
          status: 'proposed',
          rationale: dep.rationale,
          evidence: dep.evidence,
          missingEvidence: dep.missingEvidence
        })
      );
      try {
        const revision = createFeatureDependencyEdgeRevision({
          id: revId,
          edgeId,
          productId,
          revisionNumber: 1,
          revisionOrigin: 'ai-proposed',
          authority: 'ai-advisory',
          status: 'proposed',
          edgeType: dep.edgeType,
          rationale: dep.rationale,
          evidence: dep.evidence,
          missingEvidence: dep.missingEvidence,
          confidence: dep.confidence,
          proposalRunId: state.run.id,
          contentDigest: digest,
          createdBy: context.job.createdBy,
          createdByActorType: 'system',
          createdAt: now
        });
        const edge = createFeatureDependencyEdge({
          id: edgeId,
          scope,
          prerequisiteFeatureId: dep.prerequisiteFeatureId,
          dependentFeatureId: dep.dependentFeatureId,
          edgeType: dep.edgeType,
          activeRevision: revision
        });
        candidateEdges.push({ edge, revision });
      } catch (err) {
        // Self-edge or invalid identifier -> record conflict
        state.conflicts.push(
          createPriorityConflictRecord({
            id: `pconf-${randomUUID()}`,
            scope,
            proposalRunId: state.run.id,
            conflictKind: 'prerequisite-ordering-conflict',
            affectedFeatureIds: state.features.slice(0, 1).map((f) => f.featureId),
            title: `Rejected invalid dependency edge ${dep.prerequisiteFeatureId} -> ${dep.dependentFeatureId}`,
            rationale: (err as Error).message,
            remediationOptions: ['Discard invalid edge'],
            createdBy: context.job.createdBy,
            now
          })
        );
      }
    }

    const rankByFeatureId = new Map<string, number>();
    for (const p of grounded.priorities) {
      if (p.proposedRank !== undefined) {
        rankByFeatureId.set(p.featureId, p.proposedRank);
      }
    }

    const graph = validateAndBuildFeatureDependencyGraph({
      scope,
      nodes: state.features.map((f) => ({
        featureId: f.featureId,
        productId,
        title: f.title,
        effectiveRank: rankByFeatureId.get(f.featureId)
      })),
      edges: [...activeExistingEdges, ...candidateEdges.map((c) => c.edge)],
      strict: false
    });
    state.graphDigest = graph.graphDigest;

    const quarantinedIds = new Set(graph.quarantinedEdges.map((e) => e.id));
    state.candidateEdges = candidateEdges.filter((c) => !quarantinedIds.has(c.edge.id));

    // Create conflicts & decision proposals for graph validation issues
    for (const conflict of graph.validation.conflicts) {
      const affected = [
        ...(conflict.prerequisiteFeatureId ? [conflict.prerequisiteFeatureId] : []),
        ...(conflict.dependentFeatureId ? [conflict.dependentFeatureId] : []),
        ...(conflict.cyclePath ?? [])
      ];
      const uniqueAffected = Array.from(new Set(affected));
      const fallbackAffected =
        uniqueAffected.length > 0
          ? uniqueAffected
          : state.features.slice(0, 1).map((f) => f.featureId);

      let linkedProposalId: ClarificationProposalId | undefined;
      if (conflict.kind === 'cycle' && fallbackAffected.length > 0) {
        const proposalId = createClarificationProposalId(`cprop-${randomUUID()}`);
        const groupKey = sha256(`cycle:${productId}:${(conflict.cyclePath ?? []).join('->')}`);
        const fallbackRef = state.fallbackEvidenceBySourceRevisionId.values().next().value;
        const evidenceList: EvidenceReference[] = fallbackRef ? [fallbackRef] : [];
        if (evidenceList.length > 0) {
          linkedProposalId = proposalId;
          state.tradeoffProposals.push(
            createClarificationProposal({
              id: proposalId,
              scope,
              contextManifestId: state.run.contextManifestId,
              contextManifestHash: state.run.contextManifestHash,
              inputDigest: state.run.inputDigest,
              groupKey,
              authorityClass: 'material-product-decision',
              requiresFounderDecision: true,
              findingIds: [],
              affectedFeatureIds: fallbackAffected,
              affectedRequirementRevisionIds: [],
              affectedScopeSummary: `Dependency cycle among ${fallbackAffected.join(', ')}`,
              question: `How should the dependency cycle (${(conflict.cyclePath ?? []).join(' -> ')}) be resolved?`,
              whyMaterial: conflict.message,
              alternatives: [
                {
                  id: 'break-cycle-soft-synergy',
                  label: 'Downgrade one edge to soft-synergy',
                  description: 'Treat one dependency as advisory rather than a hard blocker.',
                  tradeoffs: ['Allows independent scheduling but requires coordination']
                },
                {
                  id: 'reject-conflicting-edge',
                  label: 'Reject the weakest prerequisite edge',
                  description: 'Remove the conflicting prerequisite edge from the roadmap graph.',
                  tradeoffs: ['Restores acyclic ordering cleanly']
                }
              ],
              recommendedAlternativeId: 'break-cycle-soft-synergy',
              recommendationRationale:
                'Preserves acyclic prerequisite ordering without blocking both features.',
              recommendationTradeoffs: ['Requires manual verification of integration order'],
              evidence: evidenceList,
              establishedFacts: [
                {
                  statement: conflict.message,
                  evidence: evidenceList
                }
              ],
              explicitAssumptions: [],
              isDesignRelated: false,
              createdBy: context.job.createdBy,
              createdAt: now,
              updatedAt: now
            })
          );
        }
      }

      state.conflicts.push(
        createPriorityConflictRecord({
          id: `pconf-${randomUUID()}`,
          scope,
          proposalRunId: state.run.id,
          conflictKind:
            conflict.kind === 'cycle' ? 'cycle-detected' : 'prerequisite-ordering-conflict',
          affectedFeatureIds: fallbackAffected,
          affectedEdgeIds: conflict.edgeId ? [conflict.edgeId] : [],
          cyclePath: conflict.cyclePath,
          title: `Dependency graph ${conflict.kind} detected`,
          rationale: conflict.message,
          remediationOptions: conflict.remediationOptions,
          linkedDecisionProposalId: linkedProposalId,
          createdBy: context.job.createdBy,
          now
        })
      );
    }

    // Record conflicts for stripped financial/schedule fabrications
    if (grounded.fabricationDisclosures.length > 0 && state.features.length > 0) {
      state.conflicts.push(
        createPriorityConflictRecord({
          id: `pconf-${randomUUID()}`,
          scope,
          proposalRunId: state.run.id,
          conflictKind: 'unsupported-financial-assumption',
          affectedFeatureIds: grounded.priorities
            .filter((p) => p.fabricationViolations.length > 0)
            .map((p) => p.featureId),
          title: 'Unsupported financial or schedule claims stripped from AI proposal',
          rationale: grounded.fabricationDisclosures.join(' | '),
          remediationOptions: [
            'Supply grounded qualitative business goal rationale or source evidence',
            'Override priority manually with explicit founder rationale'
          ],
          createdBy: context.job.createdBy,
          now
        })
      );
    }

    // Record conflicts & decision queue proposals for material tradeoffs
    const fallbackRef = state.fallbackEvidenceBySourceRevisionId.values().next().value;
    for (const tradeoff of grounded.materialTradeoffs) {
      const validAffected = tradeoff.affectedFeatureIds.filter((id) =>
        state.features.some((f) => f.featureId === id)
      ) as FeatureId[];
      if (validAffected.length === 0) continue;

      let linkedProposalId: ClarificationProposalId | undefined;
      if (fallbackRef) {
        const proposalId = createClarificationProposalId(`cprop-${randomUUID()}`);
        linkedProposalId = proposalId;
        const groupKey = sha256(
          `tradeoff:${productId}:${tradeoff.kind}:${[...validAffected].sort().join(',')}`
        );
        state.tradeoffProposals.push(
          createClarificationProposal({
            id: proposalId,
            scope,
            contextManifestId: state.run.contextManifestId,
            contextManifestHash: state.run.contextManifestHash,
            inputDigest: state.run.inputDigest,
            groupKey,
            authorityClass: 'material-product-decision',
            requiresFounderDecision: true,
            findingIds: [],
            affectedFeatureIds: validAffected,
            affectedRequirementRevisionIds: [],
            affectedScopeSummary: tradeoff.title,
            question: tradeoff.question,
            whyMaterial: tradeoff.whyMaterial,
            alternatives: tradeoff.alternatives,
            recommendedAlternativeId: tradeoff.recommendedAlternativeId,
            recommendationRationale: tradeoff.recommendationRationale,
            recommendationTradeoffs: tradeoff.recommendationTradeoffs,
            evidence: [fallbackRef],
            establishedFacts: [
              {
                statement: tradeoff.whyMaterial,
                evidence: [fallbackRef]
              }
            ],
            explicitAssumptions: [],
            isDesignRelated: false,
            createdBy: context.job.createdBy,
            createdAt: now,
            updatedAt: now
          })
        );
      }

      state.conflicts.push(
        createPriorityConflictRecord({
          id: `pconf-${randomUUID()}`,
          scope,
          proposalRunId: state.run.id,
          conflictKind: tradeoff.kind,
          affectedFeatureIds: validAffected,
          title: tradeoff.title,
          rationale: tradeoff.whyMaterial,
          remediationOptions: tradeoff.alternatives.map((a) => a.label),
          linkedDecisionProposalId: linkedProposalId,
          createdBy: context.job.createdBy,
          now
        })
      );
    }

    return {
      kind: 'completed',
      outputDigest: graph.graphDigest,
      resultRefs: [{ kind: 'priority-proposal-run', id: state.run.id, digest: graph.graphDigest }],
      summary: `Grounded ${grounded.priorities.length} priorities, ${state.candidateEdges.length} valid edges, ${state.conflicts.length} conflicts`
    };
  }

  private async runStage4Persist(context: JobStageExecutionContext): Promise<JobStageOutcome> {
    const state = this.stateByJobId.get(context.job.id);
    if (!state) {
      throw new Error(`Missing pipeline state for job '${context.job.id}'`);
    }
    if (state.shortCircuited) {
      this.stateByJobId.delete(context.job.id);
      return {
        kind: 'completed',
        outputDigest: state.run.inputDigest,
        resultRefs: [{ kind: 'priority-proposal-run', id: state.run.id }],
        summary: 'Short-circuited persistence (idempotent reuse)'
      };
    }

    const now = nowInstant();
    const productId = state.run.productId;
    const scope = state.run.scope;
    const resultRefs: JobResultReference[] = [
      { kind: 'priority-proposal-run', id: state.run.id, digest: state.graphDigest }
    ];

    const featureMap = new Map(state.features.map((f) => [f.featureId, f]));

    // 1. Persist priorities
    for (const item of state.groundedBatch?.priorities ?? []) {
      const featureInfo = featureMap.get(item.featureId);
      if (!featureInfo) continue;

      const existing = await this.prioritizationRepo.getFeaturePriorityByFeatureId(
        productId,
        item.featureId
      );

      if (!existing) {
        const priorityId = createFeaturePriorityId(`fprio-${randomUUID()}`);
        const revId = createFeaturePriorityRevisionId(`fpriorev-${randomUUID()}`);
        const contentDigest = sha256(
          buildFeaturePriorityRevisionDigestInput({
            priorityId,
            featureId: item.featureId,
            productId,
            revisionNumber: 1,
            priorityTier: item.priorityTier,
            proposedRank: item.proposedRank,
            qualitativeEffort: item.qualitativeEffort,
            uncertaintyLevel: item.uncertaintyLevel,
            confidence: item.confidence,
            rationale: item.rationale,
            scoringDimensions: item.scoringDimensions,
            missingEvidence: item.missingEvidence,
            explicitAssumptions: item.explicitAssumptions,
            pinnedFeatureRevisionId: featureInfo.featureRevisionId,
            pinnedFeatureContentDigest: featureInfo.featureContentDigest
          })
        );
        const rev = createFeaturePriorityRevision({
          id: revId,
          priorityId,
          featureId: item.featureId,
          productId,
          revisionNumber: 1,
          revisionOrigin: 'ai-recommended',
          authority: 'ai-advisory',
          priorityTier: item.priorityTier,
          proposedRank: item.proposedRank,
          qualitativeEffort: item.qualitativeEffort,
          uncertaintyLevel: item.uncertaintyLevel,
          confidence: item.confidence,
          rationale: item.rationale,
          scoringDimensions: item.scoringDimensions,
          missingEvidence: item.missingEvidence,
          explicitAssumptions: item.explicitAssumptions,
          sourcePrioritySnapshot: featureInfo.sourcePriority,
          pinnedFeatureRevisionId: featureInfo.featureRevisionId,
          pinnedFeatureContentDigest: featureInfo.featureContentDigest,
          pinnedAlignmentRevisionId: featureInfo.alignmentRevisionId,
          contextManifestId: state.run.contextManifestId,
          proposalRunId: state.run.id,
          contentDigest,
          createdBy: context.job.createdBy,
          createdByActorType: 'system',
          createdAt: now
        });
        const record = createFeaturePriorityRecord({
          id: priorityId,
          scope,
          activeRevision: rev
        });
        await this.prioritizationRepo.saveFeaturePriority(record, rev);
        resultRefs.push({
          kind: 'feature-priority',
          id: record.id,
          digest: rev.contentDigest,
          revision: rev.revisionNumber
        });
      } else {
        const nextRevNum = existing.record.latestRevisionNumber + 1;
        const revId = createFeaturePriorityRevisionId(`fpriorev-${randomUUID()}`);
        const contentDigest = sha256(
          buildFeaturePriorityRevisionDigestInput({
            priorityId: existing.record.id,
            featureId: item.featureId,
            productId,
            revisionNumber: nextRevNum,
            priorityTier: item.priorityTier,
            proposedRank: item.proposedRank,
            qualitativeEffort: item.qualitativeEffort,
            uncertaintyLevel: item.uncertaintyLevel,
            confidence: item.confidence,
            rationale: item.rationale,
            scoringDimensions: item.scoringDimensions,
            missingEvidence: item.missingEvidence,
            explicitAssumptions: item.explicitAssumptions,
            pinnedFeatureRevisionId: featureInfo.featureRevisionId,
            pinnedFeatureContentDigest: featureInfo.featureContentDigest
          })
        );
        const rev = createFeaturePriorityRevision({
          id: revId,
          priorityId: existing.record.id,
          featureId: item.featureId,
          productId,
          revisionNumber: nextRevNum,
          supersedesRevisionId: existing.activeRevision.id,
          revisionOrigin: 'ai-recommended',
          authority: 'ai-advisory',
          priorityTier: item.priorityTier,
          proposedRank: item.proposedRank,
          qualitativeEffort: item.qualitativeEffort,
          uncertaintyLevel: item.uncertaintyLevel,
          confidence: item.confidence,
          rationale: item.rationale,
          scoringDimensions: item.scoringDimensions,
          missingEvidence: item.missingEvidence,
          explicitAssumptions: item.explicitAssumptions,
          sourcePrioritySnapshot: featureInfo.sourcePriority,
          pinnedFeatureRevisionId: featureInfo.featureRevisionId,
          pinnedFeatureContentDigest: featureInfo.featureContentDigest,
          pinnedAlignmentRevisionId: featureInfo.alignmentRevisionId,
          contextManifestId: state.run.contextManifestId,
          proposalRunId: state.run.id,
          contentDigest,
          createdBy: context.job.createdBy,
          createdByActorType: 'system',
          createdAt: now
        });
        const updatedRecord = applyAiReprioritizationRevision(existing.record, rev);
        await this.prioritizationRepo.updateFeaturePriorityWithRevision({
          record: updatedRecord,
          newRevision: rev,
          expectedVersion: existing.record.version
        });
        resultRefs.push({
          kind: 'feature-priority',
          id: updatedRecord.id,
          digest: rev.contentDigest,
          revision: rev.revisionNumber
        });
      }
    }

    // 2. Persist valid dependency edges
    for (const { edge, revision } of state.candidateEdges) {
      await this.prioritizationRepo.saveDependencyEdge(edge, revision);
      resultRefs.push({
        kind: 'feature-dependency-edge',
        id: edge.id,
        digest: revision.contentDigest,
        revision: revision.revisionNumber
      });
    }

    // 3. Persist decision proposals (deduplicating by groupKey against open product proposals)
    const existingProposals = await this.requirementsRepo.listClarificationProposals(scope, {
      includeHistory: false
    });
    const openProposalIdByGroupKey = new Map<string, ClarificationProposalId>(
      existingProposals.map((p) => [p.groupKey, p.id])
    );
    const proposalIdRemap = new Map<ClarificationProposalId, ClarificationProposalId>();
    const emittedProposalIds: ClarificationProposalId[] = [];
    for (const proposal of state.tradeoffProposals) {
      const existingProposalId = openProposalIdByGroupKey.get(proposal.groupKey);
      if (existingProposalId) {
        proposalIdRemap.set(proposal.id, existingProposalId);
        continue;
      }
      openProposalIdByGroupKey.set(proposal.groupKey, proposal.id);
      await this.requirementsRepo.saveClarificationProposal(proposal);
      emittedProposalIds.push(proposal.id);
      resultRefs.push({
        kind: 'clarification-proposal',
        id: proposal.id,
        digest: proposal.inputDigest
      });
    }

    // 4. Persist conflicts
    for (const conflict of state.conflicts) {
      const resolvedLinkedProposalId = conflict.linkedDecisionProposalId
        ? (proposalIdRemap.get(conflict.linkedDecisionProposalId) ??
          conflict.linkedDecisionProposalId)
        : undefined;
      const conflictToSave =
        resolvedLinkedProposalId !== conflict.linkedDecisionProposalId
          ? Object.freeze({ ...conflict, linkedDecisionProposalId: resolvedLinkedProposalId })
          : conflict;
      await this.prioritizationRepo.savePriorityConflict(conflictToSave);
    }

    // 5. Complete run
    const completedRun: PriorityProposalRun = Object.freeze({
      ...state.run,
      status: 'succeeded',
      summary: `Proposed ${state.groundedBatch?.priorities.length ?? 0} priorities, ${state.candidateEdges.length} dependency edges, and ${emittedProposalIds.length} decision queue tradeoffs`,
      ...(state.modelProvider ? { modelProvider: state.modelProvider } : {}),
      ...(state.modelId ? { modelId: state.modelId } : {}),
      missingEvidenceDisclosures: Object.freeze([
        ...state.run.missingEvidenceDisclosures,
        ...(state.groundedBatch?.fabricationDisclosures ?? [])
      ]),
      emittedProposalIds: Object.freeze(emittedProposalIds),
      ...(state.graphDigest ? { graphDigest: state.graphDigest } : {}),
      updatedAt: now,
      completedAt: now
    });
    await this.prioritizationRepo.updateProposalRun(completedRun);
    this.stateByJobId.delete(context.job.id);

    return {
      kind: 'completed',
      outputDigest: state.graphDigest ?? state.run.inputDigest,
      resultRefs,
      summary: completedRun.summary
    };
  }
}
