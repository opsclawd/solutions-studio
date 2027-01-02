import {
  FOUNDATION_LAYER_KINDS,
  now as nowInstant,
  STORY_SET_SLICING_STRATEGIES,
  STORY_SLICE_KINDS,
  EpicStorySetValidationError,
  validateEpicDecompositionPlan,
  type EpicArchitectureFoundationRevision,
  type EpicBehavioralSpecRevision,
  type EpicCompilationCandidate,
  type EpicConditionalArtifactPlanRevision,
  type EpicDecompositionPlan,
  type EpicSharedSolutionDesignRevision,
  type EpicVisualIntentContractRevision,
  type ObservedTargetRepoLayout,
  type RequirementRevision,
  type StorySetPinnedInputs,
  type TargetRepoLayoutGap
} from '@solutions-studio/domain';
import {
  StructuredGenerationExhaustedError,
  type StructuredGenerationRunner
} from '../../../generation/index.js';
import type { resolveStorySetLiveState } from '../resolveStorySetLiveState.js';
import {
  buildStorySetDecompositionPrompt,
  buildStorySetRefinementPrompt
} from './buildStorySetPrompts.js';
import {
  buildDecompositionPlanFromParsed,
  DecompositionPlanGenerationSchema,
  type DecompositionPlanPayload
} from './normalizeDecompositionPlan.js';

export async function proposeAndRefineDecompositionPlan(params: {
  readonly structuredRunner: StructuredGenerationRunner;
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
  readonly observedLayout?: ObservedTargetRepoLayout;
  readonly layoutGaps?: readonly TargetRepoLayoutGap[];
}): Promise<EpicDecompositionPlan> {
  const prompt = buildStorySetDecompositionPrompt(params);
  const validatePlanPayload = (payload: DecompositionPlanPayload) => {
    try {
      const built = buildDecompositionPlanFromParsed({
        payload,
        candidateId: params.candidate.id,
        pinnedInputs: params.pinnedInputs,
        architectureFoundation: params.architectureFoundation,
        sharedSolutionDesign: params.sharedSolutionDesign,
        visualIntentContract: params.visualIntentContract
      });
      return { ok: true as const, value: built };
    } catch (err) {
      return {
        ok: false as const,
        errors: [err instanceof Error ? err.message : String(err)],
        retryable: true,
        cause: err instanceof Error ? err : undefined
      };
    }
  };

  let plan: EpicDecompositionPlan;
  try {
    const initialResult = await params.structuredRunner.run({
      operation: 'epic-story-set-decomposition',
      prompt,
      maxRepairAttempts: 1,
      repairHints: [
        `Allowed strategy values: ${STORY_SET_SLICING_STRATEGIES.join(', ')}`,
        `Allowed sliceKind values: ${STORY_SLICE_KINDS.join(', ')}`,
        `Allowed layerScope values: ${FOUNDATION_LAYER_KINDS.join(', ')}`,
        'Each uncoveredRequirements entry must explicitly include requirementRevisionId, reason, and boolean blocking.'
      ],
      schema: DecompositionPlanGenerationSchema,
      validateSemantic: validatePlanPayload
    });
    if (initialResult.status !== 'ok') {
      throw new EpicStorySetValidationError(
        'Decomposition plan generation was unexpectedly bypassed'
      );
    }
    plan = initialResult.data;
  } catch (err) {
    if (err instanceof StructuredGenerationExhaustedError) {
      if (err.lastCause instanceof EpicStorySetValidationError) {
        throw err.lastCause;
      }
      throw new EpicStorySetValidationError(err.message);
    }
    throw err;
  }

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
    const repairPrompt = buildStorySetRefinementPrompt({
      basePrompt: prompt,
      errorSummary,
      previousPlan: plan
    });
    try {
      const refinedResult = await params.structuredRunner.run({
        operation: 'epic-story-set-refinement',
        prompt: repairPrompt,
        maxRepairAttempts: 0,
        schema: DecompositionPlanGenerationSchema,
        validateSemantic: validatePlanPayload
      });
      if (refinedResult.status === 'ok') {
        plan = refinedResult.data;
      }
    } catch (err) {
      if (!(err instanceof StructuredGenerationExhaustedError)) {
        throw err;
      }
      // Keep last parseable plan if refinement returned unparseable output
    }
  }

  return plan;
}
