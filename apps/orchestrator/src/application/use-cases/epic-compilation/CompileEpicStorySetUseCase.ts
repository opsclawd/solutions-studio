import { createHash } from 'node:crypto';
import {
  computeSliceInputDigest,
  computeStorySetCoverageReport,
  computeStorySetInputDigest,
  createEpicStorySetRevision,
  createInitiativeScope,
  DEFAULT_STORY_SET_SIZING_THRESHOLDS,
  detectTargetRepoLayoutGaps,
  EpicCompilationCandidateNotFoundError,
  EpicStorySetValidationError,
  extractObservedTargetRepoLayout,
  now as nowInstant,
  reconcileSliceWithLayoutGaps,
  resolveLayerScopedStackConstraints,
  validateEpicStorySet,
  type AuthenticatedActor,
  type EpicCompilationCandidateId,
  type EpicDecompositionPlan,
  type EpicStorySetReadinessResult,
  type EpicStorySetRevision,
  type InitiativeId,
  type ProductId,
  type RequirementRevision,
  type StagedCompiledStory
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IGenerationGateway } from '../../ports/generation/IGenerationGateway.js';
import type { IOperationalLogger } from '../../ports/observability/index.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import { StructuredGenerationRunner } from '../../generation/index.js';
import type {
  IRequirementsRepository,
  StoryRecord
} from '../../ports/persistence/IRequirementsRepository.js';
import type { GenerateStoriesProjectionUseCase } from '../GenerateStoriesProjectionUseCase.js';
import { buildConditionalArtifactPinnedDecisionRefs } from './resolveConditionalArtifactPlanLiveState.js';
import { resolveStorySetLiveState } from './resolveStorySetLiveState.js';
import {
  buildDraftStorySetRevision,
  buildFailedStagedStory,
  buildGeneratedStagedStory
} from './story-set/buildStagedStories.js';
import {
  buildCheckpointStoryRecord,
  buildStorySetPinnedInputs
} from './story-set/buildStorySetInputsAndCheckpoints.js';
import { buildStorySliceGenerationPrompt } from './story-set/buildStorySetPrompts.js';
import { topologicallySortSlices } from './story-set/normalizeDecompositionPlan.js';
import { proposeAndRefineDecompositionPlan } from './story-set/proposeAndRefineDecompositionPlan.js';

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

export class CompileEpicStorySetUseCase {
  private readonly structuredRunner: StructuredGenerationRunner;

  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly generateStoriesProjectionUseCase: GenerateStoriesProjectionUseCase,
    private readonly generationGateway: IGenerationGateway,
    private readonly authz: IAuthorizationPolicy,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository,
    private readonly operationalLogger?: IOperationalLogger
  ) {
    this.structuredRunner = new StructuredGenerationRunner(
      this.generationGateway,
      this.operationalLogger
    );
  }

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

    const pinnedInputs = buildStorySetPinnedInputs({
      activeBaseline,
      baselineDigest,
      pinnedDecisionRefs,
      candidate,
      latestSpec,
      latestFoundation,
      latestSharedDesign,
      latestVisualContract,
      latestArtifactPlan,
      liveState
    });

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

    const observedLayout = extractObservedTargetRepoLayout(liveState.repositorySnapshot);
    const layoutGaps = detectTargetRepoLayoutGaps({
      ...(liveState.repositorySnapshot ? { snapshot: liveState.repositorySnapshot } : {}),
      ...(liveState.effectivePolicy?.specification?.decisions?.stackConstraints
        ? { stackConstraints: liveState.effectivePolicy.specification.decisions.stackConstraints }
        : {}),
      ...(latestFoundation ? { architectureFoundation: latestFoundation } : {}),
      ...(latestSpec ? { behavioralSpec: latestSpec } : {}),
      requirements: validRevisions,
      ...(latestVisualContract ? { visualIntentContract: latestVisualContract } : {}),
      designRequired: candidate.inputManifest.designBranch.required
    });
    const allStackConstraints = resolveLayerScopedStackConstraints({
      ...(latestFoundation ? { architectureFoundation: latestFoundation } : {}),
      ...(liveState.effectivePolicy?.specification?.decisions?.stackConstraints
        ? { stackConstraints: liveState.effectivePolicy.specification.decisions.stackConstraints }
        : {}),
      requirements: validRevisions
    });

    const plan = resumableDraft
      ? resumableDraft.decompositionPlan
      : await proposeAndRefineDecompositionPlan({
          structuredRunner: this.structuredRunner,
          candidate,
          pinnedInputs,
          revisions: validRevisions,
          behavioralSpec: latestSpec,
          architecturePolicy: liveState.effectivePolicy,
          activePolicyExceptions: liveState.activePolicyExceptions,
          architectureFoundation: latestFoundation,
          sharedSolutionDesign: latestSharedDesign,
          visualIntentContract: latestVisualContract,
          conditionalArtifactPlan: latestArtifactPlan,
          observedLayout,
          layoutGaps
        });

    const sortedSlices = topologicallySortSlices(plan.slices);
    const orderedSlices = sortedSlices.map(
      (slice) =>
        reconcileSliceWithLayoutGaps({
          slice,
          allSlices: sortedSlices,
          gaps: layoutGaps
        }).slice
    );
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

    let workingRevision =
      resumableDraft ??
      (await this.epicCompilationRepo.createStorySetRevision(
        buildDraftStorySetRevision({
          candidate,
          latestExisting,
          pinnedInputs,
          orderedPlan,
          coverageReport: initialCoverage,
          nowTs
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
        additionalExistingStories.push(
          buildCheckpointStoryRecord({
            checkpoint: existingCheckpoint,
            baselineId: activeBaseline.id,
            scope,
            nowTs
          })
        );
        continue;
      }

      const slicePrompt = buildStorySliceGenerationPrompt(slice);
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
          maxScenarios: DEFAULT_STORY_SET_SIZING_THRESHOLDS.maxScenariosPerStory,
          scope
        });
        nextStaged = buildGeneratedStagedStory({
          result,
          slice,
          sliceInputDigest: sliceDigest,
          baselineId: activeBaseline.id,
          specificationContext: {
            allSlices: orderedSlices,
            layoutGaps,
            allStackConstraints,
            revisions: validRevisions,
            architecturePolicy: liveState.effectivePolicy,
            activePolicyExceptions: liveState.activePolicyExceptions,
            architectureFoundation: latestFoundation,
            sharedSolutionDesign: latestSharedDesign,
            visualIntentContract: latestVisualContract,
            behavioralSpec: latestSpec
          }
        });
        additionalExistingStories.push(result.story);
      } catch (err) {
        nextStaged = buildFailedStagedStory({ slice, sliceInputDigest: sliceDigest, error: err });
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
    const executionOrder = orderedPlan.slices.map((s) => s.storyId);
    const finalizedRevision = await this.epicCompilationRepo.updateStagedStorySetRevision({
      revisionId: workingRevision.id,
      productId: candidate.productId,
      updatedRevision: createEpicStorySetRevision({
        ...workingRevision,
        status: finalStatus,
        stagedStories,
        executionOrder,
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
}
