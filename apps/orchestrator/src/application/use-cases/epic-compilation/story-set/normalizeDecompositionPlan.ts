import { z } from 'zod';
import {
  createRequirementRevisionId,
  deriveEpicStorySetStoryId,
  EpicStorySetValidationError,
  FOUNDATION_LAYER_KINDS,
  STORY_SET_SLICING_STRATEGIES,
  STORY_SLICE_KINDS,
  type EpicArchitectureFoundationRevision,
  type EpicCompilationCandidateId,
  type EpicDecompositionPlan,
  type EpicSharedSolutionDesignRevision,
  type EpicStorySliceSpec,
  type EpicVisualIntentContractRevision,
  type StoryArchitectureTraceability,
  type StoryId,
  type StorySetPinnedInputs,
  type StorySetSlicingStrategy,
  type StorySharedDesignRefs,
  type StorySliceKind,
  type StoryUiDesignRefs
} from '@solutions-studio/domain';

export const DecompositionPlanGenerationSchema = z
  .object({
    strategy: z
      .string()
      .refine(
        (val) => (STORY_SET_SLICING_STRATEGIES as readonly string[]).includes(val),
        (val) => ({ message: `Invalid decomposition strategy '${val}'` })
      )
      .optional(),
    slicingRationale: z.string().optional(),
    slices: z
      .array(z.record(z.unknown()))
      .min(1, 'Decomposition plan JSON must contain at least one slice'),
    uncoveredRequirements: z
      .array(
        z
          .object({
            requirementRevisionId: z.string().trim().min(1),
            reason: z.string().trim().min(1),
            blocking: z.boolean()
          })
          .passthrough()
      )
      .optional(),
    excludedOperatorSeedTaskIds: z.array(z.unknown()).optional(),
    splitDecisions: z.array(z.unknown()).optional()
  })
  .passthrough();

export type DecompositionPlanPayload = z.infer<typeof DecompositionPlanGenerationSchema>;

export function topologicallySortSlices(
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

export function coerceStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
}

export function buildDecompositionPlanFromParsed(params: {
  readonly payload: DecompositionPlanPayload;
  readonly candidateId: EpicCompilationCandidateId;
  readonly pinnedInputs: StorySetPinnedInputs;
  readonly architectureFoundation?: EpicArchitectureFoundationRevision;
  readonly sharedSolutionDesign?: EpicSharedSolutionDesignRevision;
  readonly visualIntentContract?: EpicVisualIntentContractRevision;
}): EpicDecompositionPlan {
  const obj = params.payload;
  const strategy: StorySetSlicingStrategy =
    (obj.strategy as StorySetSlicingStrategy | undefined) ??
    'greenfield-foundation-then-capabilities';
  const slicingRationale =
    typeof obj.slicingRationale === 'string' && obj.slicingRationale.trim().length > 0
      ? obj.slicingRationale.trim()
      : 'Coherent capability decomposition aligned with pinned architecture and requirements.';

  const rawSlices = obj.slices;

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
        params.pinnedInputs.architecturePolicyRevisionId ??
        (typeof at.policyRevisionId === 'string' ? at.policyRevisionId : undefined);
      const policyDigest =
        params.pinnedInputs.architecturePolicyDigest ??
        (typeof at.policyDigest === 'string' ? at.policyDigest : undefined);
      if (policyRevisionId && policyDigest) {
        const rawLayerScope = coerceStringArray(at.layerScope).map((l) => l.toLowerCase());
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
          ...(typeof at.executableFoundationStoryKey === 'string' &&
          at.executableFoundationStoryKey.trim().length > 0
            ? { executableFoundationStoryKey: at.executableFoundationStoryKey.trim() }
            : {}),
          ...(typeof at.boundedContextKey === 'string' && at.boundedContextKey.trim().length > 0
            ? { boundedContextKey: at.boundedContextKey.trim() }
            : {}),
          layerScope: rawLayerScope as StoryArchitectureTraceability['layerScope'],
          requiredPolicyRuleKeys: coerceStringArray(at.requiredPolicyRuleKeys),
          requiredInvariantIds: coerceStringArray(at.requiredInvariantIds),
          allowedInteractionContractKeys: coerceStringArray(at.allowedInteractionContractKeys),
          adrKeys: coerceStringArray(at.adrKeys),
          appliedExceptionRefs: params.pinnedInputs.approvedExceptionRefs
        };
      }
    } else if (
      params.pinnedInputs.architecturePolicyRevisionId &&
      params.pinnedInputs.architecturePolicyDigest
    ) {
      architectureTraceability = {
        policyRevisionId: params.pinnedInputs.architecturePolicyRevisionId,
        policyDigest: params.pinnedInputs.architecturePolicyDigest,
        ...(params.architectureFoundation
          ? {
              architectureFoundationRevisionId: params.architectureFoundation.id,
              architectureFoundationContentDigest:
                params.architectureFoundation.foundationContentDigest
            }
          : {}),
        layerScope: ['domain', 'application'],
        requiredPolicyRuleKeys: ['clean-architecture-boundaries'],
        requiredInvariantIds: [],
        allowedInteractionContractKeys: [],
        adrKeys: [],
        appliedExceptionRefs: params.pinnedInputs.approvedExceptionRefs
      };
    }

    let sharedDesignRefs: StorySharedDesignRefs | undefined;
    if (r.sharedDesignRefs && typeof r.sharedDesignRefs === 'object') {
      const sd = r.sharedDesignRefs as Record<string, unknown>;
      const contractKeys = coerceStringArray(sd.contractKeys);
      const dataModelKeys = coerceStringArray(sd.dataModelKeys);
      const integrationBoundaryKeys = coerceStringArray(sd.integrationBoundaryKeys);
      const adrKeys = coerceStringArray(sd.adrKeys);
      if (
        contractKeys.length > 0 ||
        dataModelKeys.length > 0 ||
        integrationBoundaryKeys.length > 0 ||
        adrKeys.length > 0
      ) {
        sharedDesignRefs = {
          ...(params.sharedSolutionDesign
            ? {
                sharedSolutionDesignRevisionId: params.sharedSolutionDesign.id,
                sharedSolutionDesignDigest: params.sharedSolutionDesign.contentDigest
              }
            : {}),
          contractKeys,
          dataModelKeys,
          integrationBoundaryKeys,
          adrKeys
        };
      }
    }

    let uiDesignRefs: StoryUiDesignRefs | undefined;
    if (
      params.visualIntentContract &&
      (sliceKind === 'ui-capability' || (r.uiDesignRefs && typeof r.uiDesignRefs === 'object'))
    ) {
      const ud =
        r.uiDesignRefs && typeof r.uiDesignRefs === 'object'
          ? (r.uiDesignRefs as Record<string, unknown>)
          : {};
      const rawScreenRefs = Array.isArray(ud.screenRefs) ? ud.screenRefs : [];
      const defaultScreen = params.visualIntentContract.screens[0];
      const defaultHash =
        defaultScreen?.sourceReferences[0]?.contentHash ??
        params.visualIntentContract.screensDigest;
      const mappedScreenRefs =
        rawScreenRefs.length > 0
          ? rawScreenRefs.map((sr) => {
              const s = (sr && typeof sr === 'object' ? sr : {}) as Record<string, unknown>;
              const screenId =
                typeof s.screenId === 'string' && s.screenId.trim().length > 0
                  ? s.screenId
                  : (defaultScreen?.screenId ?? 'unknown-screen');
              const matchedScreen =
                params.visualIntentContract?.screens.find((sc) => sc.screenId === screenId) ??
                defaultScreen;
              const coercedHashes = coerceStringArray(s.assetHashes);
              const fallbackHashes =
                matchedScreen?.sourceReferences.map((ref) => ref.contentHash) ??
                (defaultHash ? [defaultHash] : []);
              return {
                screenId,
                coveredStates:
                  coerceStringArray(s.coveredStates).length > 0
                    ? coerceStringArray(s.coveredStates)
                    : (matchedScreen?.states.map((st) => st.stateLabel) ?? ['default']),
                assetHashes: coercedHashes.length > 0 ? coercedHashes : fallbackHashes,
                ...(typeof s.slicingNote === 'string' ? { slicingNote: s.slicingNote } : {})
              };
            })
          : defaultScreen
            ? [
                {
                  screenId: defaultScreen.screenId,
                  coveredStates:
                    defaultScreen.states.length > 0
                      ? defaultScreen.states.map((st) => st.stateLabel)
                      : ['default'],
                  assetHashes:
                    defaultScreen.sourceReferences.length > 0
                      ? defaultScreen.sourceReferences.map((ref) => ref.contentHash)
                      : [defaultHash]
                }
              ]
            : [];
      uiDesignRefs = {
        visualIntentContractRevisionId: params.visualIntentContract.id,
        visualIntentContractDigest: params.visualIntentContract.contractContentDigest,
        designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
        screenRefs: mappedScreenRefs,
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
      ...(sharedDesignRefs ? { sharedDesignRefs } : {}),
      ...(uiDesignRefs ? { uiDesignRefs } : {}),
      ...(typeof r.postSeedOnly === 'boolean' ? { postSeedOnly: r.postSeedOnly } : {})
    };
  });

  const uncoveredRequirements = (obj.uncoveredRequirements ?? []).map((item) => ({
    requirementRevisionId: createRequirementRevisionId(item.requirementRevisionId.trim()),
    reason: item.reason.trim(),
    blocking: item.blocking === true
  }));

  const excludedOperatorSeedTaskIds = coerceStringArray(obj.excludedOperatorSeedTaskIds);
  const splitDecisions = (Array.isArray(obj.splitDecisions) ? obj.splitDecisions : [])
    .map((d) => {
      if (!d || typeof d !== 'object') return null;
      const item = d as Record<string, unknown>;
      const rawOrig =
        item.originalSliceKey ?? item.originalSlice ?? item.sourceSliceKey ?? item.sliceKey;
      const originalSliceKey = typeof rawOrig === 'string' ? rawOrig.trim() : '';
      if (!originalSliceKey) return null;
      const resultingSliceKeys = coerceStringArray(
        item.resultingSliceKeys ?? item.resultingSlices ?? item.slices
      );
      const rawRationale = item.rationale ?? item.reason;
      const rationale =
        typeof rawRationale === 'string' && rawRationale.trim().length > 0
          ? rawRationale.trim()
          : 'Split slice to satisfy decomposition sizing thresholds';
      return {
        originalSliceKey,
        resultingSliceKeys,
        rationale
      };
    })
    .filter((d): d is NonNullable<typeof d> => d !== null);

  return {
    strategy,
    slicingRationale,
    slices,
    uncoveredRequirements,
    excludedOperatorSeedTaskIds,
    splitDecisions
  };
}
