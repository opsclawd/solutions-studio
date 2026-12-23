import { createHash, randomUUID } from 'node:crypto';
import {
  computeSliceInputDigest,
  computeStorySetInputDigest,
  computeStorySetCoverageReport,
  createEpicStorySetRevision,
  createEpicStorySetRevisionId,
  createInitiativeScope,
  createRequirementRevisionId,
  deriveEpicStorySetId,
  deriveEpicStorySetProjectionId,
  deriveEpicStorySetStoryId,
  EpicCompilationCandidateNotFoundError,
  EpicStorySetValidationError,
  FOUNDATION_LAYER_KINDS,
  now as nowInstant,
  STORY_SET_SLICING_STRATEGIES,
  STORY_SLICE_KINDS,
  validateEpicDecompositionPlan,
  validateEpicStorySet,
  type AuthenticatedActor,
  type EpicArchitectureFoundationRevision,
  type EpicBehavioralSpecRevision,
  type EpicCompilationCandidate,
  type EpicCompilationCandidateId,
  type EpicConditionalArtifactPlanRevision,
  type EpicDecompositionPlan,
  type EpicSharedSolutionDesignRevision,
  type EpicStorySetReadinessResult,
  type EpicStorySetRevision,
  type EpicStorySliceSpec,
  type EpicVisualIntentContractRevision,
  type InitiativeId,
  type ProductId,
  type RequirementRevision,
  type StagedCompiledStory,
  type StoryArchitectureTraceability,
  type StoryId,
  type StorySetPinnedInputs,
  type StorySetSlicingStrategy,
  type StorySliceKind,
  type StoryUiDesignRefs
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IGenerationGateway } from '../../ports/generation/IGenerationGateway.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type {
  IRequirementsRepository,
  StoryRecord
} from '../../ports/persistence/IRequirementsRepository.js';
import { mapStoryRecordToDomainStory } from '../BuildStoryDependencyGraphUseCase.js';
import type { GenerateStoriesProjectionUseCase } from '../GenerateStoriesProjectionUseCase.js';
import { buildConditionalArtifactPinnedDecisionRefs } from './resolveConditionalArtifactPlanLiveState.js';
import { resolveStorySetLiveState } from './resolveStorySetLiveState.js';

export interface CompileEpicStorySetInput {
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly actor: AuthenticatedActor;
  readonly forceRecompile?: boolean;
}

export interface CompileEpicStorySetOutput {
  readonly storySetRevision: EpicStorySetRevision;
  readonly liveReport: EpicStorySetReadinessResult;
  readonly reusedExisting: boolean;
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1]!.trim() : trimmed;
  let parsed: unknown;
  try {
    parsed = JSON.parse(body) as unknown;
  } catch (err) {
    throw new EpicStorySetValidationError(
      `Decomposition plan output is not valid JSON: ${err instanceof Error ? err.message : String(err)}`
    );
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new EpicStorySetValidationError('Decomposition plan output must be a JSON object');
  }
  return parsed as Record<string, unknown>;
}

function topologicallySortSlices(
  slices: readonly EpicStorySliceSpec[]
): readonly EpicStorySliceSpec[] {
  const byKey = new Map(slices.map((s) => [s.sliceKey, s]));
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const ordered: EpicStorySliceSpec[] = [];

  function visit(slice: EpicStorySliceSpec) {
    if (visited.has(slice.sliceKey)) return;
    if (visiting.has(slice.sliceKey)) return;
    visiting.add(slice.sliceKey);
    for (const prereqKey of slice.prerequisiteSliceKeys) {
      const prereq = byKey.get(prereqKey);
      if (prereq) visit(prereq);
    }
    visiting.delete(slice.sliceKey);
    visited.add(slice.sliceKey);
    ordered.push(slice);
  }

  // Visit foundation slices first, then others
  for (const s of slices) {
    if (s.sliceKind === 'foundation') visit(s);
  }
  for (const s of slices) {
    visit(s);
  }
  return ordered;
}

function coerceStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
}

function parseDecompositionPlanJson(params: {
  readonly rawText: string;
  readonly candidateId: EpicCompilationCandidateId;
  readonly pinnedInputs: StorySetPinnedInputs;
  readonly architectureFoundation?: EpicArchitectureFoundationRevision;
  readonly visualIntentContract?: EpicVisualIntentContractRevision;
}): EpicDecompositionPlan {
  const obj = extractJsonObject(params.rawText);
  let strategy: StorySetSlicingStrategy = 'greenfield-foundation-then-capabilities';
  if (obj.strategy !== undefined) {
    if (
      typeof obj.strategy !== 'string' ||
      !(STORY_SET_SLICING_STRATEGIES as readonly string[]).includes(obj.strategy)
    ) {
      throw new EpicStorySetValidationError(
        `Invalid decomposition strategy '${String(obj.strategy)}'`
      );
    }
    strategy = obj.strategy as StorySetSlicingStrategy;
  }
  const slicingRationale =
    typeof obj.slicingRationale === 'string' && obj.slicingRationale.trim().length > 0
      ? obj.slicingRationale.trim()
      : 'Coherent capability decomposition aligned with pinned architecture and requirements.';

  const rawSlices = Array.isArray(obj.slices) ? obj.slices : [];
  if (rawSlices.length === 0) {
    throw new EpicStorySetValidationError(
      'Decomposition plan JSON must contain at least one slice'
    );
  }

  const sliceKeyToStoryId = new Map<string, StoryId>();
  for (const raw of rawSlices) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const sliceKey = typeof r.sliceKey === 'string' ? r.sliceKey.trim() : '';
    if (sliceKey) {
      sliceKeyToStoryId.set(sliceKey, deriveEpicStorySetStoryId(params.candidateId, sliceKey));
    }
  }

  const slices: EpicStorySliceSpec[] = rawSlices.map((raw, idx) => {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const sliceKey =
      typeof r.sliceKey === 'string' && r.sliceKey.trim().length > 0
        ? r.sliceKey.trim()
        : `slice-${idx + 1}`;
    const storyId =
      sliceKeyToStoryId.get(sliceKey) ?? deriveEpicStorySetStoryId(params.candidateId, sliceKey);
    const title =
      typeof r.title === 'string' && r.title.trim().length > 0 ? r.title.trim() : sliceKey;
    let sliceKind: StorySliceKind = 'domain-capability';
    if (r.sliceKind !== undefined) {
      if (
        typeof r.sliceKind !== 'string' ||
        !(STORY_SLICE_KINDS as readonly string[]).includes(r.sliceKind)
      ) {
        throw new EpicStorySetValidationError(
          `Invalid sliceKind '${String(r.sliceKind)}' for slice '${sliceKey}'`
        );
      }
      sliceKind = r.sliceKind as StorySliceKind;
    }
    const objective =
      typeof r.objective === 'string' && r.objective.trim().length > 0 ? r.objective.trim() : title;
    const inScope = coerceStringArray(r.inScope);
    const outOfScope = coerceStringArray(r.outOfScope);
    const requirementRevisionIds = coerceStringArray(r.requirementRevisionIds).map(
      createRequirementRevisionId
    );
    const prerequisiteSliceKeys = coerceStringArray(r.prerequisiteSliceKeys);
    const prerequisiteStoryIds = prerequisiteSliceKeys
      .map((pk) => sliceKeyToStoryId.get(pk))
      .filter((id): id is NonNullable<typeof id> => Boolean(id));
    const independentVerificationSummary =
      typeof r.independentVerificationSummary === 'string' &&
      r.independentVerificationSummary.trim().length > 0
        ? r.independentVerificationSummary.trim()
        : `Independently verify ${title} against assigned requirement revisions.`;

    let architectureTraceability: StoryArchitectureTraceability | undefined;
    if (r.architectureTraceability && typeof r.architectureTraceability === 'object') {
      const at = r.architectureTraceability as Record<string, unknown>;
      const policyRevisionId =
        typeof at.policyRevisionId === 'string'
          ? at.policyRevisionId
          : params.pinnedInputs.architecturePolicyRevisionId;
      const policyDigest =
        typeof at.policyDigest === 'string'
          ? at.policyDigest
          : params.pinnedInputs.architecturePolicyDigest;
      if (policyRevisionId && policyDigest) {
        const rawLayerScope = coerceStringArray(at.layerScope);
        for (const layer of rawLayerScope) {
          if (!(FOUNDATION_LAYER_KINDS as readonly string[]).includes(layer)) {
            throw new EpicStorySetValidationError(
              `Invalid layerScope '${layer}' for slice '${sliceKey}'`
            );
          }
        }
        architectureTraceability = {
          policyRevisionId: policyRevisionId as StoryArchitectureTraceability['policyRevisionId'],
          policyDigest,
          ...(params.architectureFoundation
            ? {
                architectureFoundationRevisionId: params.architectureFoundation.id,
                architectureFoundationContentDigest:
                  params.architectureFoundation.foundationContentDigest
              }
            : {}),
          ...(typeof at.executableFoundationStoryKey === 'string'
            ? { executableFoundationStoryKey: at.executableFoundationStoryKey }
            : {}),
          ...(typeof at.boundedContextKey === 'string'
            ? { boundedContextKey: at.boundedContextKey }
            : {}),
          layerScope: rawLayerScope as StoryArchitectureTraceability['layerScope'],
          requiredPolicyRuleKeys: coerceStringArray(at.requiredPolicyRuleKeys),
          requiredInvariantIds: coerceStringArray(at.requiredInvariantIds),
          allowedInteractionContractKeys: coerceStringArray(at.allowedInteractionContractKeys),
          adrKeys: coerceStringArray(at.adrKeys),
          appliedExceptionRefs: params.pinnedInputs.approvedExceptionRefs
        };
      }
    }

    let uiDesignRefs: StoryUiDesignRefs | undefined;
    if (r.uiDesignRefs && typeof r.uiDesignRefs === 'object' && params.visualIntentContract) {
      const ud = r.uiDesignRefs as Record<string, unknown>;
      const rawScreenRefs = Array.isArray(ud.screenRefs) ? ud.screenRefs : [];
      uiDesignRefs = {
        visualIntentContractRevisionId: params.visualIntentContract.id,
        visualIntentContractDigest: params.visualIntentContract.contractContentDigest,
        designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
        screenRefs: rawScreenRefs.map((sr) => {
          const s = (sr && typeof sr === 'object' ? sr : {}) as Record<string, unknown>;
          return {
            screenId: typeof s.screenId === 'string' ? s.screenId : 'unknown-screen',
            coveredStates: coerceStringArray(s.coveredStates),
            assetHashes: coerceStringArray(s.assetHashes),
            ...(typeof s.slicingNote === 'string' ? { slicingNote: s.slicingNote } : {})
          };
        }),
        sharedComponentTokenRuleKeys: coerceStringArray(ud.sharedComponentTokenRuleKeys)
      };
    }

    return {
      sliceKey,
      storyId,
      title,
      sliceKind,
      objective,
      inScope: inScope.length > 0 ? inScope : [objective],
      outOfScope: outOfScope.length > 0 ? outOfScope : ['Other slices'],
      requirementRevisionIds,
      prerequisiteSliceKeys,
      prerequisiteStoryIds,
      independentVerificationSummary,
      ...(architectureTraceability ? { architectureTraceability } : {}),
      ...(uiDesignRefs ? { uiDesignRefs } : {}),
      ...(typeof r.postSeedOnly === 'boolean' ? { postSeedOnly: r.postSeedOnly } : {})
    };
  });

  const uncoveredRequirements = (
    Array.isArray(obj.uncoveredRequirements) ? obj.uncoveredRequirements : []
  ).map((u) => {
    const item = (u && typeof u === 'object' ? u : {}) as Record<string, unknown>;
    return {
      requirementRevisionId: createRequirementRevisionId(
        typeof item.requirementRevisionId === 'string' ? item.requirementRevisionId : 'UNKNOWN'
      ),
      reason:
        typeof item.reason === 'string' && item.reason.trim().length > 0
          ? item.reason.trim()
          : 'Reported uncovered by decomposition plan',
      blocking: item.blocking !== false
    };
  });

  const excludedOperatorSeedTaskIds = coerceStringArray(obj.excludedOperatorSeedTaskIds);
  const splitDecisions = (Array.isArray(obj.splitDecisions) ? obj.splitDecisions : []).map((d) => {
    const item = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>;
    return {
      originalSliceKey: typeof item.originalSliceKey === 'string' ? item.originalSliceKey : '',
      resultingSliceKeys: coerceStringArray(item.resultingSliceKeys),
      rationale: typeof item.rationale === 'string' ? item.rationale : ''
    };
  });

  return {
    strategy,
    slicingRationale,
    slices,
    uncoveredRequirements,
    excludedOperatorSeedTaskIds,
    splitDecisions
  };
}

export class CompileEpicStorySetUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly generateStoriesProjectionUseCase: GenerateStoriesProjectionUseCase,
    private readonly generationGateway: IGenerationGateway,
    private readonly authz: IAuthorizationPolicy,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
  ) {}

  async execute(input: CompileEpicStorySetInput): Promise<CompileEpicStorySetOutput> {
    this.authz.authorize(input.actor, 'product:manage');

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const scope = createInitiativeScope(candidate.productId, candidate.initiativeId);
    const baselines = await this.requirementsRepo.listRequirementsBaselines(scope);
    const sortedBaselines = [...baselines].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const activeBaseline = sortedBaselines[0];
    if (!activeBaseline) {
      throw new EpicStorySetValidationError(
        `No approved requirements baseline found for initiative '${candidate.initiativeId}'`
      );
    }

    const baselineDigest = createHash('sha256')
      .update(
        JSON.stringify({
          id: activeBaseline.id,
          requirementRevisions: [...activeBaseline.requirementRevisions].sort(),
          policyConstraintRevisions: [...activeBaseline.policyConstraintRevisions].sort()
        })
      )
      .digest('hex');

    const [
      revisions,
      decisions,
      policyIds,
      latestSpec,
      latestFoundation,
      latestSharedDesign,
      latestVisualContract,
      latestArtifactPlan,
      liveState
    ] = await Promise.all([
      Promise.all(
        activeBaseline.requirementRevisions.map((id) =>
          this.requirementsRepo.getRequirementRevision(id, scope)
        )
      ),
      this.requirementsRepo.listEngineeringDecisions({ scope }),
      this.requirementsRepo.listPolicyConstraintIds(scope),
      this.epicCompilationRepo.getLatestBehavioralSpecRevision(candidate.id, candidate.productId),
      this.epicCompilationRepo.getLatestArchitectureFoundationRevision(
        candidate.id,
        candidate.productId
      ),
      this.epicCompilationRepo.getLatestSharedSolutionDesignRevision(
        candidate.id,
        candidate.productId
      ),
      this.epicCompilationRepo.getLatestVisualIntentContractRevision(
        candidate.id,
        candidate.productId
      ),
      this.epicCompilationRepo.getLatestConditionalArtifactPlanRevision(
        candidate.id,
        candidate.productId
      ),
      resolveStorySetLiveState({
        candidate,
        requirementsRepo: this.requirementsRepo,
        epicCompilationRepo: this.epicCompilationRepo,
        architecturePolicyRepo: this.architecturePolicyRepo
      })
    ]);

    const validRevisions = revisions.filter((r): r is RequirementRevision => Boolean(r));
    const pinnedDecisionRefs = buildConditionalArtifactPinnedDecisionRefs({
      decisions,
      baselinePolicyConstraintRevisions: activeBaseline.policyConstraintRevisions,
      fallbackPolicyIds: policyIds
    });

    const pinnedInputs: StorySetPinnedInputs = {
      approvedBaselineId: activeBaseline.id,
      approvedBaselineDigest: baselineDigest,
      inScopeRequirementRevisionIds: activeBaseline.requirementRevisions,
      pinnedDecisionRefs,
      ...(latestSpec
        ? {
            behavioralSpecRevisionId: latestSpec.id,
            behavioralSpecDigest: latestSpec.specContentDigest
          }
        : {}),
      ...(liveState.effectivePolicy
        ? {
            architecturePolicyRevisionId: liveState.effectivePolicy.id,
            architecturePolicyDigest: liveState.effectivePolicy.policyDigest,
            effectivePolicyDigest: liveState.liveInputs.effectivePolicyDigest
          }
        : {}),
      approvedExceptionRefs: liveState.activePolicyExceptions.map((e) => ({
        exceptionId: e.id,
        exceptionDigest: e.exceptionDigest
      })),
      ...(latestFoundation
        ? {
            architectureFoundationRevisionId: latestFoundation.id,
            architectureFoundationDigest: latestFoundation.foundationContentDigest
          }
        : {}),
      ...(latestSharedDesign
        ? {
            sharedSolutionDesignRevisionId: latestSharedDesign.id,
            sharedSolutionDesignDigest: latestSharedDesign.contentDigest
          }
        : {}),
      ...(latestVisualContract
        ? {
            visualIntentContractRevisionId: latestVisualContract.id,
            visualIntentContractDigest: latestVisualContract.contractContentDigest
          }
        : {}),
      ...(latestArtifactPlan
        ? {
            conditionalArtifactPlanRevisionId: latestArtifactPlan.id,
            conditionalArtifactPlanDigest: latestArtifactPlan.planContentDigest
          }
        : {}),
      designBranchMode: candidate.inputManifest.designBranch.mode,
      designRequired: candidate.inputManifest.designBranch.required,
      ...(liveState.liveInputs.repositorySnapshotId
        ? {
            repositorySnapshotId: liveState.liveInputs
              .repositorySnapshotId as StorySetPinnedInputs['repositorySnapshotId']
          }
        : {}),
      ...(liveState.liveInputs.repositoryCommitSha
        ? { repositoryCommitSha: liveState.liveInputs.repositoryCommitSha }
        : {})
    };

    const storySetInputDigest = computeStorySetInputDigest(pinnedInputs);
    const existingRevisions = await this.epicCompilationRepo.listStorySetRevisions(
      candidate.id,
      candidate.productId
    );
    const latestExisting = existingRevisions[0];

    if (
      !input.forceRecompile &&
      latestExisting &&
      latestExisting.storySetInputDigest === storySetInputDigest &&
      (latestExisting.status === 'READY_FOR_APPROVAL' || latestExisting.status === 'APPROVED')
    ) {
      const checkState = await resolveStorySetLiveState({
        candidate,
        storySet: latestExisting,
        requirementsRepo: this.requirementsRepo,
        epicCompilationRepo: this.epicCompilationRepo,
        architecturePolicyRepo: this.architecturePolicyRepo
      });
      if (!checkState.staleness.isStale) {
        return {
          storySetRevision: latestExisting,
          liveReport: checkState.readiness,
          reusedExisting: true
        };
      }
    }

    // Resume checkpoint if a matching staged DRAFT or PENDING_DECISIONS revision exists
    const resumableDraft =
      !input.forceRecompile &&
      latestExisting &&
      (latestExisting.status === 'DRAFT' || latestExisting.status === 'PENDING_DECISIONS') &&
      latestExisting.promotionStatus === 'staged' &&
      latestExisting.storySetInputDigest === storySetInputDigest
        ? latestExisting
        : undefined;

    const checkpointedBySlice = new Map<string, StagedCompiledStory>();
    if (resumableDraft) {
      for (const st of resumableDraft.stagedStories) {
        checkpointedBySlice.set(st.sliceKey, st);
      }
    }

    let plan: EpicDecompositionPlan;
    if (resumableDraft) {
      plan = resumableDraft.decompositionPlan;
    } else {
      plan = await this.proposeAndRefineDecompositionPlan({
        candidate,
        pinnedInputs,
        revisions: validRevisions,
        behavioralSpec: latestSpec,
        architecturePolicy: liveState.effectivePolicy,
        activePolicyExceptions: liveState.activePolicyExceptions,
        architectureFoundation: latestFoundation,
        sharedSolutionDesign: latestSharedDesign,
        visualIntentContract: latestVisualContract,
        conditionalArtifactPlan: latestArtifactPlan
      });
    }

    const orderedSlices = topologicallySortSlices(plan.slices);
    const orderedPlan: EpicDecompositionPlan = {
      ...plan,
      slices: orderedSlices
    };

    const initialCoverage = computeStorySetCoverageReport(
      pinnedInputs.inScopeRequirementRevisionIds,
      orderedPlan,
      latestVisualContract
    );
    const nowTs = nowInstant();
    const storySetId = latestExisting?.storySetId ?? deriveEpicStorySetId(candidate.id);
    const nextRevisionNumber = (latestExisting?.revisionNumber ?? 0) + 1;

    let workingRevision =
      resumableDraft ??
      (await this.epicCompilationRepo.createStorySetRevision(
        createEpicStorySetRevision({
          id: createEpicStorySetRevisionId(`ess-rev-${randomUUID()}`),
          storySetId,
          productId: candidate.productId,
          initiativeId: candidate.initiativeId,
          candidateId: candidate.id,
          revisionNumber: nextRevisionNumber,
          ...(latestExisting ? { supersedesRevisionId: latestExisting.id } : {}),
          status: 'DRAFT',
          promotionStatus: 'staged',
          promotedStoryIds: [],
          pinnedInputs,
          decompositionPlan: orderedPlan,
          stagedStories: orderedSlices.map((slice) => ({
            sliceKey: slice.sliceKey,
            storyId: slice.storyId,
            projectionId: deriveEpicStorySetProjectionId(slice.storyId),
            sliceInputDigest: computeSliceInputDigest(slice, pinnedInputs),
            status: 'pending',
            attemptCount: 0,
            repairsNeeded: 0,
            declaredRequirementRevisionIds: [],
            declaredPolicyConstraintRevisionIds: [],
            declaredEngineeringDecisionIds: [],
            validationErrors: []
          })),
          coverageReport: initialCoverage,
          validationReport: {
            isValid: false,
            issues: [
              {
                code: 'PARTIAL_OR_INVALID_STORY_SET',
                severity: 'error',
                message: 'Story set compilation in progress'
              }
            ],
            validatedAt: nowTs
          },
          createdAt: nowTs,
          updatedAt: nowTs
        })
      ));

    // Per-slice generation with checkpointing
    const stagedStories: StagedCompiledStory[] = [...workingRevision.stagedStories];
    const additionalExistingStories: StoryRecord[] = [];

    for (let i = 0; i < orderedSlices.length; i++) {
      const slice = orderedSlices[i]!;
      const sliceDigest = computeSliceInputDigest(slice, pinnedInputs);
      const existingCheckpoint = checkpointedBySlice.get(slice.sliceKey);

      if (
        existingCheckpoint &&
        existingCheckpoint.status === 'generated' &&
        existingCheckpoint.sliceInputDigest === sliceDigest &&
        existingCheckpoint.story &&
        existingCheckpoint.validationErrors.length === 0
      ) {
        stagedStories[i] = existingCheckpoint;
        additionalExistingStories.push({
          id: existingCheckpoint.story.id,
          baselineId: existingCheckpoint.story.baselineId,
          projectionId: existingCheckpoint.projectionId,
          title: existingCheckpoint.story.title,
          narrative: existingCheckpoint.story.narrative,
          requirementRevisionIds: existingCheckpoint.story.requirementRevisionIds,
          policyConstraintRevisionIds: existingCheckpoint.story.policyConstraintRevisionIds,
          scenarios: existingCheckpoint.story.scenarios,
          acceptanceCriteria: existingCheckpoint.story.acceptanceCriteria,
          gherkinText: existingCheckpoint.story.gherkinText,
          metadata: {
            baselineId: activeBaseline.id,
            requirementRevisionIds: [...existingCheckpoint.story.requirementRevisionIds],
            artifactType: 'stories',
            declaredProvenance: {
              baselineId: activeBaseline.id,
              requirementRevisionIds: [...existingCheckpoint.declaredRequirementRevisionIds]
            },
            configuredExecution: {
              provider: existingCheckpoint.provider ?? 'story-set-compiler',
              model: existingCheckpoint.model,
              artifactType: 'stories'
            },
            measuredVerification: {
              repairsNeeded: existingCheckpoint.repairsNeeded,
              attemptCount: existingCheckpoint.attemptCount,
              contentHash: existingCheckpoint.contentHash ?? '',
              verifiedAt: existingCheckpoint.verifiedAt ?? nowTs
            }
          },
          dependencies: existingCheckpoint.story.dependencies,
          createdAt: existingCheckpoint.story.createdAt,
          scope
        });
        continue;
      }

      const slicePrompt = this.buildSliceGenerationPrompt(slice);
      let nextStaged: StagedCompiledStory;
      try {
        const result = await this.generateStoriesProjectionUseCase.execute({
          baselineId: activeBaseline.id,
          id: slice.storyId,
          prompt: slicePrompt,
          targetRequirementRevisionIds: slice.requirementRevisionIds,
          additionalExistingStories,
          persist: false,
          autoRecordDiscoveries: false,
          scope
        });
        const domainStory = mapStoryRecordToDomainStory(result.story);
        nextStaged = {
          sliceKey: slice.sliceKey,
          storyId: slice.storyId,
          projectionId: result.projectionId,
          sliceInputDigest: sliceDigest,
          status: 'generated',
          story: domainStory,
          contentHash: result.metadata.measuredVerification.contentHash,
          provider: result.metadata.configuredExecution.provider,
          model: result.metadata.configuredExecution.model,
          attemptCount: result.metadata.measuredVerification.attemptCount,
          repairsNeeded: result.metadata.measuredVerification.repairsNeeded,
          declaredBaselineId: activeBaseline.id,
          declaredRequirementRevisionIds: result.story.requirementRevisionIds,
          declaredPolicyConstraintRevisionIds: result.story.policyConstraintRevisionIds ?? [],
          declaredEngineeringDecisionIds:
            result.metadata.declaredProvenance.engineeringDecisionIds?.map(
              (id) => id as StagedCompiledStory['declaredEngineeringDecisionIds'][number]
            ) ?? [],
          validationErrors: [],
          verifiedAt: result.metadata.measuredVerification.verifiedAt
        };
        additionalExistingStories.push(result.story);
      } catch (err) {
        nextStaged = {
          sliceKey: slice.sliceKey,
          storyId: slice.storyId,
          projectionId: deriveEpicStorySetProjectionId(slice.storyId),
          sliceInputDigest: sliceDigest,
          status: 'generation-failed',
          attemptCount: 1,
          repairsNeeded: 0,
          declaredRequirementRevisionIds: [],
          declaredPolicyConstraintRevisionIds: [],
          declaredEngineeringDecisionIds: [],
          validationErrors: [err instanceof Error ? err.message : String(err)]
        };
      }

      stagedStories[i] = nextStaged;
      workingRevision = await this.epicCompilationRepo.updateStagedStorySetRevision({
        revisionId: workingRevision.id,
        productId: candidate.productId,
        updatedRevision: createEpicStorySetRevision({
          ...workingRevision,
          stagedStories,
          updatedAt: nowInstant()
        })
      });
    }

    const finalCoverage = computeStorySetCoverageReport(
      pinnedInputs.inScopeRequirementRevisionIds,
      orderedPlan,
      latestVisualContract
    );
    const finalValidation = validateEpicStorySet(
      {
        pinnedInputs,
        decompositionPlan: orderedPlan,
        stagedStories
      },
      {
        inScopeRequirementRevisionIds: pinnedInputs.inScopeRequirementRevisionIds,
        architecturePolicy: liveState.effectivePolicy,
        activePolicyExceptions: liveState.activePolicyExceptions,
        architectureFoundation: latestFoundation,
        sharedSolutionDesign: latestSharedDesign,
        visualIntentContract: latestVisualContract,
        designBranchMode: pinnedInputs.designBranchMode,
        validatedAt: nowInstant()
      }
    );

    const finalStatus = finalValidation.isValid ? 'READY_FOR_APPROVAL' : 'PENDING_DECISIONS';
    const finalizedRevision = await this.epicCompilationRepo.updateStagedStorySetRevision({
      revisionId: workingRevision.id,
      productId: candidate.productId,
      updatedRevision: createEpicStorySetRevision({
        ...workingRevision,
        status: finalStatus,
        stagedStories,
        coverageReport: finalCoverage,
        validationReport: finalValidation,
        updatedAt: nowInstant()
      })
    });

    const postState = await resolveStorySetLiveState({
      candidate,
      storySet: finalizedRevision,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      architecturePolicyRepo: this.architecturePolicyRepo
    });

    return {
      storySetRevision: finalizedRevision,
      liveReport: postState.readiness,
      reusedExisting: false
    };
  }

  private async proposeAndRefineDecompositionPlan(params: {
    readonly candidate: EpicCompilationCandidate;
    readonly pinnedInputs: StorySetPinnedInputs;
    readonly revisions: readonly RequirementRevision[];
    readonly behavioralSpec?: EpicBehavioralSpecRevision;
    readonly architecturePolicy?: ReturnType<typeof Object>;
    readonly activePolicyExceptions: readonly Awaited<
      ReturnType<typeof resolveStorySetLiveState>
    >['activePolicyExceptions'][number][];
    readonly architectureFoundation?: EpicArchitectureFoundationRevision;
    readonly sharedSolutionDesign?: EpicSharedSolutionDesignRevision;
    readonly visualIntentContract?: EpicVisualIntentContractRevision;
    readonly conditionalArtifactPlan?: EpicConditionalArtifactPlanRevision;
  }): Promise<EpicDecompositionPlan> {
    const prompt = this.buildDecompositionPrompt(params);
    const initial = await this.generationGateway.generate({ prompt });
    let plan = parseDecompositionPlanJson({
      rawText: initial.text,
      candidateId: params.candidate.id,
      pinnedInputs: params.pinnedInputs,
      architectureFoundation: params.architectureFoundation,
      visualIntentContract: params.visualIntentContract
    });

    const maxRefinements = 2;
    for (let attempt = 0; attempt < maxRefinements; attempt++) {
      const check = validateEpicDecompositionPlan(plan, {
        inScopeRequirementRevisionIds: params.pinnedInputs.inScopeRequirementRevisionIds,
        architecturePolicy: params.architecturePolicy as Parameters<
          typeof validateEpicDecompositionPlan
        >[1]['architecturePolicy'],
        activePolicyExceptions: params.activePolicyExceptions,
        architectureFoundation: params.architectureFoundation,
        sharedSolutionDesign: params.sharedSolutionDesign,
        visualIntentContract: params.visualIntentContract,
        designBranchMode: params.pinnedInputs.designBranchMode,
        validatedAt: nowInstant()
      });
      if (check.isValid) {
        return plan;
      }

      const errorSummary = check.issues.map((i) => `[${i.code}] ${i.message}`).join('\n');
      const repairPrompt = [
        prompt,
        '',
        'Previous decomposition plan failed deterministic validation:',
        errorSummary,
        '',
        'Previous JSON:',
        JSON.stringify(plan, null, 2),
        '',
        'Refine or split slices to resolve all errors. Return ONLY valid JSON.'
      ].join('\n');
      const refined = await this.generationGateway.generate({ prompt: repairPrompt });
      plan = parseDecompositionPlanJson({
        rawText: refined.text,
        candidateId: params.candidate.id,
        pinnedInputs: params.pinnedInputs,
        architectureFoundation: params.architectureFoundation,
        visualIntentContract: params.visualIntentContract
      });
    }

    return plan;
  }

  private buildDecompositionPrompt(params: {
    readonly candidate: EpicCompilationCandidate;
    readonly pinnedInputs: StorySetPinnedInputs;
    readonly revisions: readonly RequirementRevision[];
    readonly behavioralSpec?: EpicBehavioralSpecRevision;
    readonly architectureFoundation?: EpicArchitectureFoundationRevision;
    readonly visualIntentContract?: EpicVisualIntentContractRevision;
  }): string {
    const lines = [
      'EPIC_STORY_SET_DECOMPOSITION_V1',
      'Decompose this epic into an independently verifiable, non-overlapping Story Set JSON plan.',
      `Baseline ID: ${params.pinnedInputs.approvedBaselineId}`,
      `In-Scope Requirements (${params.revisions.length}):`,
      ...params.revisions.map((r) => `- ${r.id}: ${r.statement}`)
    ];
    if (params.architectureFoundation) {
      lines.push(
        `Architecture Foundation Mode: ${params.architectureFoundation.planningMode}`,
        `Excluded Operator Seed Tasks: ${params.architectureFoundation.bootstrapSpecification.checklistItems.map((i) => i.stepId).join(', ')}`,
        `Executable Foundation Stories: ${params.architectureFoundation.foundationWorkPlan.executableFoundationStories.map((s) => `${s.storyKey} (${s.boundedContextKey})`).join(', ')}`
      );
    }
    if (params.visualIntentContract && params.visualIntentContract.screens.length > 0) {
      lines.push(
        `Visual Intent Screens: ${params.visualIntentContract.screens.map((s) => `${s.screenId} [${s.states.map((st) => st.stateLabel).join(', ')}]`).join('; ')}`
      );
    }
    lines.push(
      'Return ONLY a JSON object with: strategy, slicingRationale, slices[], uncoveredRequirements[], excludedOperatorSeedTaskIds[], splitDecisions[].'
    );
    return lines.join('\n');
  }

  private buildSliceGenerationPrompt(slice: EpicStorySliceSpec): string {
    const lines = [
      `Slice Key: ${slice.sliceKey}`,
      `Story Title: ${slice.title}`,
      `Objective: ${slice.objective}`,
      `In Scope: ${slice.inScope.join('; ')}`,
      `Out of Scope: ${slice.outOfScope.join('; ')}`,
      `Independent Verification: ${slice.independentVerificationSummary}`
    ];
    if (slice.prerequisiteStoryIds.length > 0) {
      lines.push(
        `Required Prerequisites (# @depends-on): ${slice.prerequisiteStoryIds.join(', ')}`
      );
    }
    if (slice.architectureTraceability) {
      lines.push(
        `Architecture Constraints: policy=${slice.architectureTraceability.policyRevisionId}, rules=[${slice.architectureTraceability.requiredPolicyRuleKeys.join(', ')}]`
      );
    }
    if (slice.uiDesignRefs) {
      lines.push(
        `UI Design Refs (visual-intent-only-not-business-authority): ${slice.uiDesignRefs.screenRefs.map((sr) => `${sr.screenId}(${sr.coveredStates.join(',')})`).join('; ')}`
      );
    }
    return lines.join('\n');
  }
}
