import crypto from 'node:crypto';
import {
  applyAiReextractionRevision,
  buildFeatureRevisionDigestInput,
  classifyDeterministicOverlap,
  createActorId,
  createFeatureExtractionRunId,
  createFeatureId,
  createFeatureOverlapCandidate,
  createFeatureOverlapId,
  createFeatureRevision,
  createFeatureRevisionId,
  createFeatureInventoryItem,
  createProductScope,
  deriveFeatureStableKey,
  normalizeFeatureText,
  now,
  type BackgroundJobId,
  type ContextManifest,
  type FeatureExtractionRun,
  type FeatureId,
  type FeatureInventoryItem,
  type FeatureOverlapCandidate,
  type FeatureOverlapKind,
  type FeatureRevision,
  type JobResultReference,
  type ProductId,
  type SourceRevisionId
} from '@solutions-studio/domain';
import type { IGenerationGateway } from '../ports/generation/IGenerationGateway.js';
import type { IFeatureInventoryRepository } from '../ports/persistence/IFeatureInventoryRepository.js';
import type {
  IRequirementsRepository,
  SourceRevisionRecord
} from '../ports/persistence/IRequirementsRepository.js';
import type { AssembleProductContextUseCase } from '../use-cases/product/ContextAssemblyUseCases.js';
import {
  chunkSourceRevisionsForExtraction,
  type FeatureExtractionChunk
} from '../use-cases/roadmap/FeatureExtractionChunker.js';
import {
  buildFeatureExtractionPrompt,
  FEATURE_EXTRACTION_EXTRACTOR_VERSION,
  FEATURE_EXTRACTION_PROMPT_VERSION,
  parseAndGroundExtractedBatch,
  type ExistingFeatureSummaryForPrompt,
  type GroundedExtractedCandidate,
  type GroundedExtractedOverlap
} from '../use-cases/roadmap/FeatureExtractionPrompt.js';
import { EmptyFeatureExtractionSourcesError } from '../use-cases/roadmap/FeatureInventoryErrors.js';
import type {
  IJobStagePipeline,
  JobStageDescriptor,
  JobStageExecutionContext,
  JobStageOutcome
} from './IJobStagePipeline.js';

function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

interface PendingCandidateOverlap {
  readonly sourceCandidateIndex: number;
  readonly targetCandidateIndex?: number;
  readonly targetExistingFeatureId?: FeatureId;
  readonly relationshipKind: FeatureOverlapKind;
  readonly detectionSource: 'deterministic-lexical' | 'ai-semantic' | 'hybrid';
  readonly similarityScore?: number;
  readonly rationale: string;
}

interface ExtractionPipelineState {
  readonly productId: ProductId;
  readonly shortCircuited: boolean;
  readonly run: FeatureExtractionRun;
  readonly manifest?: ContextManifest;
  readonly pinnedRevisionsById?: ReadonlyMap<SourceRevisionId, SourceRevisionRecord>;
  readonly chunks?: readonly FeatureExtractionChunk[];
  readonly existingItems?: readonly FeatureInventoryItem[];
  readonly existingRevisionsById?: ReadonlyMap<string, FeatureRevision>;
  readonly existingSummaries?: readonly ExistingFeatureSummaryForPrompt[];
  readonly extractedCandidates: GroundedExtractedCandidate[];
  readonly aiOverlaps: GroundedExtractedOverlap[];
  readonly warnings: string[];
  readonly deduplicatedCandidates: GroundedExtractedCandidate[];
  readonly detectedOverlaps: PendingCandidateOverlap[];
}

export class FeatureInventoryExtractionStagePipeline implements IJobStagePipeline {
  static readonly STAGES: readonly JobStageDescriptor[] = Object.freeze([
    {
      stageKey: 'assemble-and-validate-context',
      stageLabel: 'Assemble & validate wish list context',
      stageOrder: 0
    },
    {
      stageKey: 'extract-feature-candidates',
      stageLabel: 'Extract grounded feature candidates',
      stageOrder: 1
    },
    {
      stageKey: 'deduplicate-and-detect-overlaps',
      stageLabel: 'Deduplicate & detect overlaps/conflicts',
      stageOrder: 2
    },
    {
      stageKey: 'persist-inventory-revisions',
      stageLabel: 'Persist feature inventory & revisions',
      stageOrder: 3
    }
  ]);

  readonly stages = FeatureInventoryExtractionStagePipeline.STAGES;
  private readonly stateByJobId = new Map<BackgroundJobId, ExtractionPipelineState>();

  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly featureRepo: IFeatureInventoryRepository,
    private readonly assembleContext: AssembleProductContextUseCase,
    private readonly generationGateway: IGenerationGateway
  ) {}

  async executeStage(
    stage: JobStageDescriptor,
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    context.assertActive();

    try {
      switch (stage.stageKey) {
        case 'assemble-and-validate-context':
          return await this.runStage0AssembleContext(context);
        case 'extract-feature-candidates':
          return await this.runStage1ExtractCandidates(context);
        case 'deduplicate-and-detect-overlaps':
          return await this.runStage2DeduplicateAndDetectOverlaps(context);
        case 'persist-inventory-revisions':
          return await this.runStage3PersistInventory(context);
        default:
          throw new Error(`Unknown stageKey '${stage.stageKey}'`);
      }
    } catch (err) {
      const state = this.stateByJobId.get(context.job.id);
      if (state && !state.shortCircuited && state.run.status === 'running') {
        const isCancelled = context.signal.aborted;
        const failedRun: FeatureExtractionRun = {
          ...state.run,
          status: isCancelled ? 'cancelled' : 'failed',
          updatedAt: now(),
          ...(isCancelled ? { completedAt: now() } : {}),
          errorMessage: err instanceof Error ? err.message.slice(0, 1000) : String(err)
        };
        await this.featureRepo.updateExtractionRun(failedRun).catch(() => {});
      }
      this.stateByJobId.delete(context.job.id);
      throw err;
    }
  }

  private async loadPinnedContextAndInventory(
    productId: ProductId,
    manifest: ContextManifest,
    maxChunkBytes?: number
  ) {
    const pinnedRevisionsById = new Map<SourceRevisionId, SourceRevisionRecord>();
    const pinnedRevisions: SourceRevisionRecord[] = [];
    for (const src of manifest.sources) {
      const rev = await this.requirementsRepo.getSourceRevision(
        src.revisionId,
        createProductScope(productId)
      );
      if (rev) {
        pinnedRevisionsById.set(rev.revision.id, rev);
        pinnedRevisions.push(rev);
      }
    }

    const chunks = chunkSourceRevisionsForExtraction(pinnedRevisions, { maxChunkBytes });
    if (chunks.length === 0) {
      throw new EmptyFeatureExtractionSourcesError(productId);
    }

    const existingItems = await this.featureRepo.listFeatures(productId, {
      includeArchived: false,
      limit: 500
    });
    const existingRevisionsById = new Map<string, FeatureRevision>();
    const existingSummaries: ExistingFeatureSummaryForPrompt[] = [];
    for (const item of existingItems) {
      const rev = await this.featureRepo.getFeatureRevision(productId, item.activeRevisionId);
      if (rev) {
        existingRevisionsById.set(rev.id, rev);
        existingSummaries.push({
          featureId: item.id,
          title: rev.title,
          conciseOutcome: rev.conciseOutcome
        });
      }
      if (item.pendingRevisionId) {
        const pendingRev = await this.featureRepo.getFeatureRevision(
          productId,
          item.pendingRevisionId
        );
        if (pendingRev) {
          existingRevisionsById.set(pendingRev.id, pendingRev);
        }
      }
    }

    return {
      pinnedRevisionsById,
      pinnedRevisions,
      chunks,
      existingItems,
      existingRevisionsById,
      existingSummaries
    };
  }

  private async ensurePipelineState(
    context: JobStageExecutionContext
  ): Promise<ExtractionPipelineState> {
    const existingState = this.stateByJobId.get(context.job.id);
    if (existingState) {
      return existingState;
    }

    const productId = context.job.scope.productId;
    const allRefs = [
      ...context.completedCheckpoints.flatMap((c) => c.resultRefs),
      ...context.job.checkpoints.flatMap((c) => c.resultRefs)
    ];
    const runRef = allRefs.find((r) => r.kind === 'feature-extraction-run');
    if (!runRef) {
      throw new Error(
        `Missing pipeline state and feature-extraction-run checkpoint for job '${context.job.id}'`
      );
    }

    const run = await this.featureRepo.getExtractionRun(
      productId,
      createFeatureExtractionRunId(runRef.id)
    );
    if (!run) {
      throw new Error(`Missing FeatureExtractionRun '${runRef.id}' for job '${context.job.id}'`);
    }

    const isReplay =
      run.status === 'succeeded' &&
      (run.backgroundJobId !== context.job.id ||
        allRefs.some(
          (r) =>
            r.kind === 'feature-extraction-run' &&
            r.id === run.id &&
            r.label?.includes('Idempotent replay')
        ));

    if (isReplay) {
      const replayState: ExtractionPipelineState = {
        productId,
        shortCircuited: true,
        run,
        extractedCandidates: [],
        aiOverlaps: [],
        warnings: [],
        deduplicatedCandidates: [],
        detectedOverlaps: []
      };
      this.stateByJobId.set(context.job.id, replayState);
      return replayState;
    }

    const manifest = await this.requirementsRepo.getContextManifest(
      run.contextManifestId,
      productId
    );
    if (!manifest) {
      throw new Error(
        `Missing ContextManifest '${run.contextManifestId}' for job '${context.job.id}'`
      );
    }

    const rawRoadmapConfig = context.job.inputManifest.roadmapConfig;
    const roadmapConfig =
      rawRoadmapConfig?.operation === 'feature-inventory-extraction' ? rawRoadmapConfig : undefined;
    const loaded = await this.loadPinnedContextAndInventory(
      productId,
      manifest,
      roadmapConfig?.maxChunkBytes
    );

    const reconstructed: ExtractionPipelineState = {
      productId,
      shortCircuited: false,
      run,
      manifest,
      pinnedRevisionsById: loaded.pinnedRevisionsById,
      chunks: loaded.chunks,
      existingItems: loaded.existingItems,
      existingRevisionsById: loaded.existingRevisionsById,
      existingSummaries: loaded.existingSummaries,
      extractedCandidates: [],
      aiOverlaps: [],
      warnings: [],
      deduplicatedCandidates: [],
      detectedOverlaps: []
    };
    this.stateByJobId.set(context.job.id, reconstructed);
    return reconstructed;
  }

  private async runStage0AssembleContext(
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    const productId = context.job.scope.productId;
    const rawConfig = context.job.inputManifest.roadmapConfig;
    const config = rawConfig?.operation === 'feature-inventory-extraction' ? rawConfig : undefined;

    await context.reportProgress('Assembling pinned wish list context');

    const assembled = await this.assembleContext.execute({
      productId,
      actorId: context.job.createdBy,
      persist: true,
      request: {
        operationType: 'roadmap-planning',
        requireDesignArtifacts: false,
        requireRepositorySnapshot: false,
        relevanceMode: 'deterministic',
        requiredSourceIds: config?.sourceIds ? [...config.sourceIds] : undefined,
        excludedSourceIds: config?.excludedSourceIds ? [...config.excludedSourceIds] : undefined,
        selectedSourceRevisionIds: config?.selectedSourceRevisionIds
          ? { ...config.selectedSourceRevisionIds }
          : undefined
      }
    });

    const manifest = assembled.manifest;
    const runInputDigest = sha256Hex(
      JSON.stringify({
        productId,
        contextManifestHash: manifest.contextHash,
        extractorVersion: FEATURE_EXTRACTION_EXTRACTOR_VERSION,
        promptVersion: FEATURE_EXTRACTION_PROMPT_VERSION
      })
    );

    if (!config?.forceReextract) {
      const existingSucceeded = await this.featureRepo.findSucceededExtractionRunByInputDigest(
        productId,
        runInputDigest
      );
      if (existingSucceeded) {
        this.stateByJobId.set(context.job.id, {
          productId,
          shortCircuited: true,
          run: existingSucceeded,
          extractedCandidates: [],
          aiOverlaps: [],
          warnings: [],
          deduplicatedCandidates: [],
          detectedOverlaps: []
        });
        return {
          kind: 'completed',
          outputDigest: runInputDigest,
          resultRefs: [
            {
              kind: 'context-manifest',
              id: manifest.id,
              digest: manifest.contextHash
            },
            {
              kind: 'feature-extraction-run',
              id: existingSucceeded.id,
              digest: existingSucceeded.inputDigest,
              label: 'Idempotent replay of existing extraction run'
            }
          ],
          summary: `Idempotent replay: reused extraction run ${existingSucceeded.id}`
        };
      }
    }

    const {
      pinnedRevisionsById,
      pinnedRevisions,
      chunks,
      existingItems,
      existingRevisionsById,
      existingSummaries
    } = await this.loadPinnedContextAndInventory(productId, manifest, config?.maxChunkBytes);

    const omissionDisclosures: string[] = [
      ...manifest.exclusions.map((e) => `Excluded ${e.itemKind} ${e.itemId}: ${e.reason}`),
      ...manifest.truncations.map(
        (t) =>
          `Truncated ${t.itemKind} '${t.itemId}' to ${t.includedByteCount} of ${t.originalByteCount} bytes`
      )
    ];

    const timestamp = now();
    const run: FeatureExtractionRun = {
      id: createFeatureExtractionRunId(`FERUN-${crypto.randomUUID()}`),
      productId,
      backgroundJobId: context.job.id,
      contextManifestId: manifest.id,
      contextManifestHash: manifest.contextHash,
      inputDigest: runInputDigest,
      status: 'running',
      chunkCount: chunks.length,
      processedChunks: 0,
      omissionDisclosures,
      incompleteEvidenceWarnings: [],
      summary: {
        createdCount: 0,
        updatedCount: 0,
        pendingProposalCount: 0,
        unchangedCount: 0,
        overlapCount: 0,
        conflictCount: 0
      },
      extractorVersion: FEATURE_EXTRACTION_EXTRACTOR_VERSION,
      promptVersion: FEATURE_EXTRACTION_PROMPT_VERSION,
      createdBy: context.job.createdBy,
      createdAt: timestamp,
      updatedAt: timestamp
    };
    await this.featureRepo.createExtractionRun(run);

    this.stateByJobId.set(context.job.id, {
      productId,
      shortCircuited: false,
      run,
      manifest,
      pinnedRevisionsById,
      chunks,
      existingItems,
      existingRevisionsById,
      existingSummaries,
      extractedCandidates: [],
      aiOverlaps: [],
      warnings: [],
      deduplicatedCandidates: [],
      detectedOverlaps: []
    });

    return {
      kind: 'completed',
      outputDigest: runInputDigest,
      resultRefs: [
        { kind: 'context-manifest', id: manifest.id, digest: manifest.contextHash },
        { kind: 'feature-extraction-run', id: run.id, digest: runInputDigest }
      ],
      summary: `Pinned ${pinnedRevisions.length} source revision(s) across ${chunks.length} chunk(s)`
    };
  }

  private async runStage1ExtractCandidates(
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    const state = await this.ensurePipelineState(context);
    if (state.shortCircuited) {
      return {
        kind: 'completed',
        outputDigest: state.run.inputDigest,
        resultRefs: [],
        summary: 'Skipped extraction (idempotent replay)'
      };
    }

    state.extractedCandidates.length = 0;
    state.aiOverlaps.length = 0;
    state.warnings.length = 0;

    const chunks = state.chunks!;
    const pinnedRevisionsById = state.pinnedRevisionsById!;
    let updatedRun: FeatureExtractionRun =
      state.run.status === 'running'
        ? state.run
        : {
            ...state.run,
            status: 'running',
            processedChunks: 0,
            completedAt: undefined,
            errorMessage: undefined,
            updatedAt: now()
          };
    if (updatedRun !== state.run) {
      await this.featureRepo.updateExtractionRun(updatedRun);
      this.stateByJobId.set(context.job.id, { ...state, run: updatedRun });
    }
    let modelRuntime = updatedRun.modelRuntime;

    for (const chunk of chunks) {
      context.assertActive();
      await context.reportProgress(
        `Extracting feature candidates from chunk ${chunk.chunkIndex + 1} of ${chunks.length}`
      );

      const prompt = buildFeatureExtractionPrompt({
        chunk,
        existingFeatures: state.existingSummaries ?? [],
        totalChunks: chunks.length
      });

      const genResult = await this.generationGateway.generate({ prompt });
      if (genResult.metadata?.provider || genResult.metadata?.model) {
        modelRuntime = {
          ...(genResult.metadata.provider ? { providerId: genResult.metadata.provider } : {}),
          ...(genResult.metadata.model ? { modelId: genResult.metadata.model } : {})
        };
      }

      const grounded = parseAndGroundExtractedBatch({
        rawText: genResult.text,
        pinnedRevisionsById
      });

      const offset = state.extractedCandidates.length;
      for (const c of grounded.candidates) {
        state.extractedCandidates.push({
          ...c,
          candidateIndex: offset + c.candidateIndex
        });
      }
      for (const ov of grounded.overlaps) {
        state.aiOverlaps.push({
          ...ov,
          sourceCandidateIndex: offset + ov.sourceCandidateIndex,
          ...(ov.targetCandidateIndex !== undefined
            ? { targetCandidateIndex: offset + ov.targetCandidateIndex }
            : {})
        });
      }
      state.warnings.push(...grounded.warnings);

      updatedRun = {
        ...updatedRun,
        processedChunks: chunk.chunkIndex + 1,
        incompleteEvidenceWarnings: [...state.warnings],
        ...(modelRuntime ? { modelRuntime } : {}),
        updatedAt: now()
      };
      await this.featureRepo.updateExtractionRun(updatedRun);
    }

    this.stateByJobId.set(context.job.id, { ...state, run: updatedRun });

    return {
      kind: 'completed',
      outputDigest: sha256Hex(JSON.stringify(state.extractedCandidates.map((c) => c.title))),
      resultRefs: [{ kind: 'feature-extraction-run', id: updatedRun.id }],
      summary: `Extracted ${state.extractedCandidates.length} candidate(s) from ${chunks.length} chunk(s)`
    };
  }

  private async runStage2DeduplicateAndDetectOverlaps(
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    let state = await this.ensurePipelineState(context);
    if (state.shortCircuited) {
      return {
        kind: 'completed',
        outputDigest: state.run.inputDigest,
        resultRefs: [],
        summary: 'Skipped deduplication (idempotent replay)'
      };
    }

    if (state.extractedCandidates.length === 0 && (state.chunks?.length ?? 0) > 0) {
      await this.runStage1ExtractCandidates(context);
      state = await this.ensurePipelineState(context);
    }

    state.deduplicatedCandidates.length = 0;
    state.detectedOverlaps.length = 0;

    await context.reportProgress('Running deterministic & semantic deduplication');

    // 1. Collapse verbatim-identical duplicates from the exact same sourceRevisionId + locator
    const deduped: GroundedExtractedCandidate[] = [];
    const oldToNewIndex = new Map<number, number>();
    const seenExactKeys = new Map<string, number>();

    for (const c of state.extractedCandidates) {
      const firstEv = c.evidence[0]!;
      const exactKey = `${firstEv.evidenceRef.sourceRevisionId}::${firstEv.evidenceRef.locator}::${normalizeFeatureText(c.title)}`;
      const existingIdx = seenExactKeys.get(exactKey);
      if (existingIdx !== undefined) {
        oldToNewIndex.set(c.candidateIndex, existingIdx);
        continue;
      }
      const newIdx = deduped.length;
      seenExactKeys.set(exactKey, newIdx);
      oldToNewIndex.set(c.candidateIndex, newIdx);
      deduped.push({ ...c, candidateIndex: newIdx });
    }

    const overlapMap = new Map<string, PendingCandidateOverlap>();
    const addOverlap = (ov: PendingCandidateOverlap) => {
      if (ov.targetCandidateIndex !== undefined) {
        if (ov.sourceCandidateIndex === ov.targetCandidateIndex) {
          return;
        }
        const a = Math.min(ov.sourceCandidateIndex, ov.targetCandidateIndex);
        const b = Math.max(ov.sourceCandidateIndex, ov.targetCandidateIndex);
        const key = `cand:${a}:${b}:${ov.relationshipKind}`;
        const existing = overlapMap.get(key);
        overlapMap.set(key, {
          ...ov,
          sourceCandidateIndex: a,
          targetCandidateIndex: b,
          detectionSource:
            existing && existing.detectionSource !== ov.detectionSource
              ? 'hybrid'
              : ov.detectionSource
        });
      } else if (ov.targetExistingFeatureId) {
        const key = `exist:${ov.sourceCandidateIndex}:${ov.targetExistingFeatureId}:${ov.relationshipKind}`;
        const existing = overlapMap.get(key);
        overlapMap.set(key, {
          ...ov,
          detectionSource:
            existing && existing.detectionSource !== ov.detectionSource
              ? 'hybrid'
              : ov.detectionSource
        });
      }
    };

    // 2. Deterministic cross-candidate overlap & conflict detection
    for (let i = 0; i < deduped.length; i += 1) {
      for (let j = i + 1; j < deduped.length; j += 1) {
        const match = classifyDeterministicOverlap(deduped[i]!, deduped[j]!);
        if (match) {
          addOverlap({
            sourceCandidateIndex: i,
            targetCandidateIndex: j,
            relationshipKind: match.relationshipKind,
            detectionSource: 'deterministic-lexical',
            similarityScore: match.similarityScore,
            rationale: match.rationale
          });
        }
      }
    }

    // 3. Deterministic candidate-vs-existing inventory overlap & conflict detection
    for (const cand of deduped) {
      for (const existingItem of state.existingItems ?? []) {
        const existingRev = state.existingRevisionsById?.get(existingItem.activeRevisionId);
        if (!existingRev) {
          continue;
        }
        const candKey = cand.candidateKey ?? deriveFeatureStableKey(cand.title);
        if (existingItem.stableKey === candKey) {
          continue;
        }
        const match = classifyDeterministicOverlap(cand, existingRev);
        if (match) {
          addOverlap({
            sourceCandidateIndex: cand.candidateIndex,
            targetExistingFeatureId: existingItem.id,
            relationshipKind: match.relationshipKind,
            detectionSource: 'deterministic-lexical',
            similarityScore: match.similarityScore,
            rationale: match.rationale
          });
        }
      }
    }

    // 4. Merge AI semantic overlaps
    const validExistingFeatureIds = new Set((state.existingItems ?? []).map((item) => item.id));
    for (const aiOv of state.aiOverlaps) {
      const mappedSource = oldToNewIndex.get(aiOv.sourceCandidateIndex);
      if (mappedSource === undefined) {
        continue;
      }
      let targetExistingFeatureId: FeatureId | undefined;
      if (aiOv.targetExistingFeatureId) {
        let candidateTargetId: FeatureId;
        try {
          candidateTargetId = createFeatureId(aiOv.targetExistingFeatureId);
        } catch {
          state.warnings.push(
            `Dropped AI overlap citing malformed targetExistingFeatureId '${aiOv.targetExistingFeatureId}'`
          );
          continue;
        }
        if (!validExistingFeatureIds.has(candidateTargetId)) {
          state.warnings.push(
            `Dropped AI overlap citing unknown or out-of-scope targetExistingFeatureId '${aiOv.targetExistingFeatureId}'`
          );
          continue;
        }
        targetExistingFeatureId = candidateTargetId;
      }
      const mappedTarget =
        aiOv.targetCandidateIndex !== undefined
          ? oldToNewIndex.get(aiOv.targetCandidateIndex)
          : undefined;
      addOverlap({
        sourceCandidateIndex: mappedSource,
        ...(mappedTarget !== undefined ? { targetCandidateIndex: mappedTarget } : {}),
        ...(targetExistingFeatureId ? { targetExistingFeatureId } : {}),
        relationshipKind: aiOv.relationshipKind,
        detectionSource: 'ai-semantic',
        ...(aiOv.similarityScore !== undefined ? { similarityScore: aiOv.similarityScore } : {}),
        rationale: aiOv.rationale
      });
    }

    // 5. Annotate conflicting-intent candidates with explicit unknowns
    const conflictNotes = new Map<number, string[]>();
    for (const ov of overlapMap.values()) {
      if (ov.relationshipKind === 'conflicting-intent') {
        const note = `Conflicting feature intent flagged: ${ov.rationale}`;
        const listA = conflictNotes.get(ov.sourceCandidateIndex) ?? [];
        listA.push(note);
        conflictNotes.set(ov.sourceCandidateIndex, listA);
        if (ov.targetCandidateIndex !== undefined) {
          const listB = conflictNotes.get(ov.targetCandidateIndex) ?? [];
          listB.push(note);
          conflictNotes.set(ov.targetCandidateIndex, listB);
        }
      }
    }

    const finalCandidates = deduped.map((c) => {
      const extraUnknowns = conflictNotes.get(c.candidateIndex);
      if (!extraUnknowns || extraUnknowns.length === 0) {
        return c;
      }
      return {
        ...c,
        unknowns: [...c.unknowns, ...extraUnknowns]
      };
    });

    state.deduplicatedCandidates.push(...finalCandidates);
    state.detectedOverlaps.push(...overlapMap.values());

    return {
      kind: 'completed',
      outputDigest: sha256Hex(
        JSON.stringify({
          candidates: finalCandidates.length,
          overlaps: state.detectedOverlaps.length
        })
      ),
      resultRefs: [{ kind: 'feature-extraction-run', id: state.run.id }],
      summary: `Deduplicated to ${finalCandidates.length} candidate(s) and flagged ${state.detectedOverlaps.length} overlap/conflict(s)`
    };
  }

  private async runStage3PersistInventory(
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    let state = await this.ensurePipelineState(context);
    if (state.shortCircuited) {
      this.stateByJobId.delete(context.job.id);
      return {
        kind: 'completed',
        outputDigest: state.run.inputDigest,
        resultRefs: [],
        summary: `Reused extraction run ${state.run.id}`
      };
    }

    if (state.deduplicatedCandidates.length === 0 && (state.chunks?.length ?? 0) > 0) {
      await this.runStage2DeduplicateAndDetectOverlaps(context);
      state = await this.ensurePipelineState(context);
    }

    await context.reportProgress('Persisting feature inventory and overlap candidates');

    const productId = state.productId;
    const scope = createProductScope(productId);
    const actorId = createActorId(context.job.createdBy);
    const timestamp = now();

    let createdCount = 0;
    let updatedCount = 0;
    let pendingProposalCount = 0;
    let unchangedCount = 0;
    let overlapCount = 0;
    let conflictCount = 0;

    const candidateIndexToFeatureId = new Map<number, FeatureId>();
    const candidateIndexToEvidence = new Map<
      number,
      readonly GroundedExtractedCandidate['evidence'][number][]
    >();
    const resultRefs: JobResultReference[] = [
      { kind: 'feature-extraction-run', id: state.run.id, digest: state.run.inputDigest }
    ];

    for (const cand of state.deduplicatedCandidates) {
      context.assertActive();
      const stableKey = cand.candidateKey ?? deriveFeatureStableKey(cand.title);
      const contentDigest = sha256Hex(
        buildFeatureRevisionDigestInput({
          title: cand.title,
          conciseOutcome: cand.conciseOutcome,
          targetUsers: cand.targetUsers,
          proposedGroup: cand.proposedGroup,
          sourcePriority: cand.sourcePriority,
          confidence: cand.confidence,
          unknowns: cand.unknowns,
          evidence: cand.evidence
        })
      );

      const existing = await this.featureRepo.getFeatureByStableKey(productId, stableKey);
      if (!existing) {
        const featureId = createFeatureId(`FEAT-${crypto.randomUUID()}`);
        const revisionId = createFeatureRevisionId(`FREV-${crypto.randomUUID()}`);
        const rev = createFeatureRevision({
          id: revisionId,
          featureId,
          productId,
          revisionNumber: 1,
          revisionOrigin: 'ai-extracted',
          authority: 'ai-advisory',
          title: cand.title,
          conciseOutcome: cand.conciseOutcome,
          targetUsers: cand.targetUsers,
          proposedGroup: cand.proposedGroup,
          sourcePriority: cand.sourcePriority,
          confidence: cand.confidence,
          unknowns: cand.unknowns,
          evidence: cand.evidence,
          extractionRunId: state.run.id,
          contextManifestId: state.run.contextManifestId,
          contentDigest,
          createdBy: actorId,
          createdByActorType: 'agent',
          createdAt: timestamp,
          changeSummary: `Extracted in run ${state.run.id}`
        });
        const item = createFeatureInventoryItem({
          id: featureId,
          scope,
          stableKey,
          initialRevision: rev
        });
        await this.featureRepo.createFeatureWithRevision(item, rev);
        createdCount += 1;
        candidateIndexToFeatureId.set(cand.candidateIndex, featureId);
        candidateIndexToEvidence.set(cand.candidateIndex, cand.evidence);
        resultRefs.push({
          kind: 'feature-candidate',
          id: featureId,
          digest: contentDigest,
          revision: 1,
          label: cand.title
        });
        continue;
      }

      candidateIndexToFeatureId.set(cand.candidateIndex, existing.id);
      candidateIndexToEvidence.set(cand.candidateIndex, cand.evidence);

      const activeRev = await this.featureRepo.getFeatureRevision(
        productId,
        existing.activeRevisionId
      );
      const pendingRev = existing.pendingRevisionId
        ? await this.featureRepo.getFeatureRevision(productId, existing.pendingRevisionId)
        : undefined;

      if (
        activeRev?.contentDigest === contentDigest ||
        pendingRev?.contentDigest === contentDigest
      ) {
        unchangedCount += 1;
        continue;
      }

      const nextRevisionNumber = existing.latestRevisionNumber + 1;
      const newRev = createFeatureRevision({
        id: createFeatureRevisionId(`FREV-${crypto.randomUUID()}`),
        featureId: existing.id,
        productId,
        revisionNumber: nextRevisionNumber,
        supersedesRevisionId: existing.activeRevisionId,
        revisionOrigin: 'ai-extracted',
        authority: 'ai-advisory',
        title: cand.title,
        conciseOutcome: cand.conciseOutcome,
        targetUsers: cand.targetUsers,
        proposedGroup: cand.proposedGroup,
        sourcePriority: cand.sourcePriority,
        confidence: cand.confidence,
        unknowns: cand.unknowns,
        evidence: cand.evidence,
        extractionRunId: state.run.id,
        contextManifestId: state.run.contextManifestId,
        contentDigest,
        createdBy: actorId,
        createdByActorType: 'agent',
        createdAt: timestamp,
        changeSummary: `Re-extracted in run ${state.run.id}`
      });

      const updatedItem = applyAiReextractionRevision(
        existing,
        newRev,
        activeRev?.revisionOrigin ?? 'ai-extracted'
      );
      await this.featureRepo.appendFeatureRevisionAndUpdateItem(
        updatedItem,
        newRev,
        existing.version
      );

      if (updatedItem.pendingRevisionId === newRev.id) {
        pendingProposalCount += 1;
      } else {
        updatedCount += 1;
      }
      resultRefs.push({
        kind: 'feature-candidate',
        id: existing.id,
        digest: contentDigest,
        revision: nextRevisionNumber,
        label: cand.title
      });
    }

    for (const ov of state.detectedOverlaps) {
      const sourceFeatureId = candidateIndexToFeatureId.get(ov.sourceCandidateIndex);
      const targetFeatureId =
        ov.targetCandidateIndex !== undefined
          ? candidateIndexToFeatureId.get(ov.targetCandidateIndex)
          : ov.targetExistingFeatureId;

      if (!sourceFeatureId || !targetFeatureId || sourceFeatureId === targetFeatureId) {
        continue;
      }

      const evSource = candidateIndexToEvidence.get(ov.sourceCandidateIndex) ?? [];
      const evTarget =
        ov.targetCandidateIndex !== undefined
          ? (candidateIndexToEvidence.get(ov.targetCandidateIndex) ?? [])
          : [];
      const combinedEvidence = [...evSource, ...evTarget];

      const overlap: FeatureOverlapCandidate = createFeatureOverlapCandidate({
        id: createFeatureOverlapId(`FOVL-${crypto.randomUUID()}`),
        productId,
        sourceFeatureId,
        targetFeatureId,
        relationshipKind: ov.relationshipKind,
        detectionSource: ov.detectionSource,
        similarityScore: ov.similarityScore,
        rationale: ov.rationale,
        evidence: combinedEvidence,
        extractionRunId: state.run.id,
        detectedAt: timestamp
      });

      await this.featureRepo.upsertOverlapCandidate(overlap);
      overlapCount += 1;
      if (ov.relationshipKind === 'conflicting-intent') {
        conflictCount += 1;
      }
    }

    const completedRun: FeatureExtractionRun = {
      ...state.run,
      status: 'succeeded',
      incompleteEvidenceWarnings: [...state.warnings],
      summary: {
        createdCount,
        updatedCount,
        pendingProposalCount,
        unchangedCount,
        overlapCount,
        conflictCount
      },
      updatedAt: timestamp,
      completedAt: timestamp
    };
    await this.featureRepo.updateExtractionRun(completedRun);
    this.stateByJobId.delete(context.job.id);

    return {
      kind: 'completed',
      outputDigest: sha256Hex(JSON.stringify(completedRun.summary)),
      resultRefs,
      summary: `Created ${createdCount}, updated ${updatedCount}, pending ${pendingProposalCount}, unchanged ${unchangedCount}, overlaps ${overlapCount}`
    };
  }
}
