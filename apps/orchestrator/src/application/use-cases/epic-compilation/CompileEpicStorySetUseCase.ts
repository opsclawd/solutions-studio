import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  computeSliceInputDigest,
  computeStorySetInputDigest,
  computeStorySetCoverageReport,
  createEpicStorySetRevision,
  createEpicStorySetRevisionId,
  createInitiativeScope,
  createRequirementRevisionId,
  createStory,
  DEFAULT_STORY_SET_SIZING_THRESHOLDS,
  deriveEpicStorySetId,
  deriveEpicStorySetProjectionId,
  deriveEpicStorySetStoryId,
  detectTargetRepoLayoutGaps,
  EpicCompilationCandidateNotFoundError,
  EpicStorySetValidationError,
  extractObservedTargetRepoLayout,
  filterStackConstraintsByLayerScope,
  FOUNDATION_LAYER_KINDS,
  now as nowInstant,
  reconcileSliceWithLayoutGaps,
  resolveLayerScopedStackConstraints,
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
  type ObservedTargetRepoLayout,
  type ProductId,
  type RequirementRevision,
  type StagedCompiledStory,
  type Story,
  type StoryArchitectureAcceptanceCriteria,
  type StoryArchitectureStackConstraint,
  type StoryArchitectureTraceability,
  type StoryId,
  type StoryPrerequisiteLink,
  type StoryRichSpecification,
  type StorySetPinnedInputs,
  type TargetRepoLayoutGap,
  type StorySetSlicingStrategy,
  type StorySharedDesignRefs,
  type StorySliceKind,
  type StoryUiDesignRefs,
  type StoryVisualAcceptanceCriteria
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IGenerationGateway } from '../../ports/generation/IGenerationGateway.js';
import type { IOperationalLogger } from '../../ports/observability/index.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import {
  StructuredGenerationExhaustedError,
  StructuredGenerationRunner
} from '../../generation/index.js';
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

const DecompositionPlanGenerationSchema = z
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

type DecompositionPlanPayload = z.infer<typeof DecompositionPlanGenerationSchema>;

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

function buildDecompositionPlanFromParsed(params: {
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

const NEGATIVE_SCENARIO_REGEX =
  /\b(fail(?:ed|ure)?|error|invalid|unauthori[sz]ed|forbidden|reject(?:ed)?|denied|missing|not\s+found|empty|timeout|offline|retry|fallback|conflict|stale|corrupt|malformed|exceed(?:s|ed)?|overflow|boundary|unavailable|cannot|unable)\b/i;

function inferNegativeCategory(
  text: string
): 'authorization' | 'validation' | 'error-handling' | 'concurrency' | 'boundary-failure' {
  if (/\b(unauthori[sz]ed|forbidden|permission|role|auth|denied)\b/i.test(text)) {
    return 'authorization';
  }
  if (/\b(conflict|concurrent|stale|race|lock)\b/i.test(text)) {
    return 'concurrency';
  }
  if (/\b(boundary|exceed|overflow|limit|max|min|quota|timeout)\b/i.test(text)) {
    return 'boundary-failure';
  }
  if (/\b(invalid|malformed|validation|missing|empty|required|format)\b/i.test(text)) {
    return 'validation';
  }
  return 'error-handling';
}

function deriveStoryNegativeCases(params: {
  readonly slice: EpicStorySliceSpec;
  readonly domainStory: Story;
  readonly behavioralSpec?: EpicBehavioralSpecRevision;
}): StoryRichSpecification['negativeCases'] {
  const { slice, domainStory, behavioralSpec } = params;
  const sliceReqSet = new Set<string>(slice.requirementRevisionIds as readonly string[]);

  const fromScenarios: NonNullable<StoryRichSpecification['negativeCases'][number]>[] = [];
  for (const sc of domainStory.scenarios) {
    const scenarioText = `${sc.title} ${sc.steps.map((s) => `${s.keyword} ${s.text}`).join(' ')}`;
    if (!NEGATIVE_SCENARIO_REGEX.test(scenarioText)) {
      continue;
    }
    const triggerSteps: string[] = [];
    const outcomeSteps: string[] = [];
    let inThen = false;
    for (const step of sc.steps) {
      if (step.keyword === 'Then') {
        inThen = true;
        outcomeSteps.push(`${step.keyword} ${step.text}`);
      } else if (!inThen) {
        triggerSteps.push(`${step.keyword} ${step.text}`);
      } else {
        outcomeSteps.push(`${step.keyword} ${step.text}`);
      }
    }
    const linkedReqs = sc.requirementRevisionIds.filter((id) => sliceReqSet.has(id as string));
    fromScenarios.push({
      caseId: `NEG-${fromScenarios.length + 1}`,
      category: inferNegativeCategory(scenarioText),
      trigger: triggerSteps.length > 0 ? triggerSteps.join('; ') : sc.title,
      expectedOutcome:
        outcomeSteps.length > 0
          ? outcomeSteps.join('; ')
          : `Fails deterministically with explicit error handling for scenario: ${sc.title}`,
      requirementRevisionIds: linkedReqs.length > 0 ? linkedReqs : slice.requirementRevisionIds
    });
  }
  if (fromScenarios.length > 0) {
    return fromScenarios;
  }

  if (behavioralSpec) {
    const fromSpec: NonNullable<StoryRichSpecification['negativeCases'][number]>[] = [];
    for (const section of behavioralSpec.sections) {
      if (section.applicability !== 'applicable') {
        continue;
      }
      for (const clause of section.clauses) {
        if (
          clause.isExplicitExclusion ||
          !clause.failureAndRecoveryPaths ||
          clause.failureAndRecoveryPaths.length === 0
        ) {
          continue;
        }
        const linkedReqs = clause.requirementRevisionIds.filter((id) =>
          sliceReqSet.has(id as string)
        );
        if (linkedReqs.length === 0) {
          continue;
        }
        for (const path of clause.failureAndRecoveryPaths) {
          fromSpec.push({
            caseId: `NEG-${fromSpec.length + 1}`,
            category: inferNegativeCategory(path),
            trigger: `Failure or recovery path triggered for ${clause.clauseId}: ${path}`,
            expectedOutcome: `${path} (per behavioral spec clause ${clause.clauseId})`,
            requirementRevisionIds: linkedReqs
          });
        }
      }
    }
    if (fromSpec.length > 0) {
      return fromSpec;
    }
  }

  return [
    {
      caseId: 'NEG-1',
      category: 'not-applicable',
      trigger: `Pure-domain / non-failing capability scope for '${slice.title}' (${slice.objective})`,
      expectedOutcome: `No separate failure or rejection path is applicable for '${slice.title}' beyond deterministic domain invariant enforcement across requirements (${slice.requirementRevisionIds.join(', ')})`,
      requirementRevisionIds: slice.requirementRevisionIds
    }
  ];
}

function resolveConfiguredBoundaryCommand(
  architectureFoundation?: EpicArchitectureFoundationRevision
): string {
  const configured =
    architectureFoundation?.bootstrapSpecification.recommendedTooling?.recommendedCommands
      .boundaryCheck;
  if (configured && configured.trim() && !configured.includes('<boundary-check-command>')) {
    return configured.trim();
  }
  return 'pnpm boundaries';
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
        conditionalArtifactPlan: latestArtifactPlan,
        observedLayout,
        layoutGaps
      });
    }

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
          maxScenarios: DEFAULT_STORY_SET_SIZING_THRESHOLDS.maxScenariosPerStory,
          scope
        });
        const baseDomainStory = mapStoryRecordToDomainStory(result.story);
        const richSpecification = this.buildSliceRichSpecification({
          slice,
          allSlices: orderedSlices,
          layoutGaps,
          allStackConstraints,
          domainStory: baseDomainStory,
          revisions: revisions.filter((r): r is RequirementRevision => Boolean(r)),
          architecturePolicy: liveState.effectivePolicy,
          activePolicyExceptions: liveState.activePolicyExceptions,
          architectureFoundation: latestFoundation,
          sharedSolutionDesign: latestSharedDesign,
          visualIntentContract: latestVisualContract,
          behavioralSpec: latestSpec
        });
        const authoritativeDependencies =
          richSpecification.prerequisiteLinks.length > 0
            ? richSpecification.prerequisiteLinks.map((link) => link.storyId)
            : baseDomainStory.dependencies;
        const enrichedStory = createStory({
          id: baseDomainStory.id,
          baselineId: baseDomainStory.baselineId,
          title: baseDomainStory.title,
          narrative: baseDomainStory.narrative,
          requirementRevisionIds: baseDomainStory.requirementRevisionIds,
          policyConstraintRevisionIds: baseDomainStory.policyConstraintRevisionIds,
          scenarios: baseDomainStory.scenarios,
          acceptanceCriteria: baseDomainStory.acceptanceCriteria,
          gherkinText: baseDomainStory.gherkinText,
          dependencies: authoritativeDependencies,
          richSpecification,
          version: baseDomainStory.version,
          createdAt: baseDomainStory.createdAt
        });
        nextStaged = {
          sliceKey: slice.sliceKey,
          storyId: slice.storyId,
          projectionId: result.projectionId,
          sliceInputDigest: sliceDigest,
          status: 'generated',
          story: enrichedStory,
          contentHash: result.metadata.measuredVerification.contentHash,
          ...(enrichedStory.normativeContentHash
            ? { normativeContentHash: enrichedStory.normativeContentHash }
            : {}),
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
    readonly observedLayout?: ObservedTargetRepoLayout;
    readonly layoutGaps?: readonly TargetRepoLayoutGap[];
  }): Promise<EpicDecompositionPlan> {
    const prompt = this.buildDecompositionPrompt(params);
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
      const initialResult = await this.structuredRunner.run({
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
      try {
        const refinedResult = await this.structuredRunner.run({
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

  private buildDecompositionPrompt(params: {
    readonly candidate: EpicCompilationCandidate;
    readonly pinnedInputs: StorySetPinnedInputs;
    readonly revisions: readonly RequirementRevision[];
    readonly behavioralSpec?: EpicBehavioralSpecRevision;
    readonly architecturePolicy?: ReturnType<typeof Object>;
    readonly architectureFoundation?: EpicArchitectureFoundationRevision;
    readonly sharedSolutionDesign?: EpicSharedSolutionDesignRevision;
    readonly visualIntentContract?: EpicVisualIntentContractRevision;
    readonly observedLayout?: ObservedTargetRepoLayout;
    readonly layoutGaps?: readonly TargetRepoLayoutGap[];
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
    if (params.sharedSolutionDesign) {
      lines.push(
        '',
        `Shared Solution Design (${params.sharedSolutionDesign.id}, rev ${params.sharedSolutionDesign.revisionNumber}):`,
        `Boundaries: ${params.sharedSolutionDesign.sharedBoundaries.map((b) => `${b.boundaryKey} (${b.name}${b.boundedContextName ? `, context=${b.boundedContextName}` : ''}): ${b.responsibility}`).join(' | ')}`,
        `Integration Contracts: ${params.sharedSolutionDesign.integrationContracts.map((c) => `${c.contractKey} [${c.kind}] ${c.producerBoundary} -> ${c.consumerBoundaries.join(',')}: ${c.contractSummary}`).join(' | ')}`
      );
    }
    if (params.behavioralSpec) {
      const applicableSections = params.behavioralSpec.sections.filter(
        (s) => s.applicability === 'applicable'
      );
      if (applicableSections.length > 0) {
        lines.push(
          '',
          `Behavioral Spec Sections (${params.behavioralSpec.id}):`,
          ...applicableSections.map(
            (s) => `* [${s.sectionKey}] ${s.title}: ${s.summary.slice(0, 220)}`
          )
        );
      }
    }

    const policyObj = params.architecturePolicy as
      | {
          readonly id?: string;
          readonly profileKind?: string;
          readonly specification?: {
            readonly decisions?: { readonly deploymentTopology?: string };
          };
        }
      | undefined;
    if (policyObj?.id) {
      lines.push(
        '',
        `Architecture Policy: id=${policyObj.id}, profile=${policyObj.profileKind ?? 'unknown'}, topology=${policyObj.specification?.decisions?.deploymentTopology ?? 'unknown'}`
      );
    }

    if (params.observedLayout?.hasSnapshot) {
      lines.push(
        '',
        `Observed Target Repo Workspace Layout: packages=[${params.observedLayout.topLevelPackages.join(', ')}], apps=[${params.observedLayout.topLevelApps.join(', ')}], workspaceGlobs=[${params.observedLayout.workspaceGlobs.join(', ')}], boundaryRoots=[${params.observedLayout.boundaryCheckedRoots.join(', ')}], rootScripts=[${Object.keys(params.observedLayout.rootScripts).join(', ')}]`
      );
    }

    if (params.layoutGaps && params.layoutGaps.length > 0) {
      lines.push(
        '',
        'Detected Target Repo Gaps (MUST be assigned to owning slice inScope and NEVER placed in outOfScope):',
        ...params.layoutGaps.map(
          (g) => `- [${g.ownerRole}] ${g.summary} -> REQUIRED inScope: ${g.requiredInScopeItem}`
        )
      );
    }

    lines.push(
      '',
      'Return ONLY a single valid JSON object (no markdown fences, no commentary) with: strategy, slicingRationale, slices[], uncoveredRequirements[], excludedOperatorSeedTaskIds[], splitDecisions[] (each splitDecision: {"originalSliceKey": "...", "resultingSliceKeys": ["..."], "rationale": "..."}).',
      `Allowed strategy values: ${STORY_SET_SLICING_STRATEGIES.join(' | ')}`,
      `Allowed sliceKind values: ${STORY_SLICE_KINDS.join(' | ')}`,
      `Allowed architectureTraceability.layerScope values: ${FOUNDATION_LAYER_KINDS.join(' | ')}`,
      '',
      'Exact slice object shape:',
      '{',
      '  "sliceKey": "unique-kebab-case-key",',
      '  "title": "Clear story title",',
      '  "sliceKind": "foundation | domain-capability | ui-capability | integration-boundary | crud-capability",',
      '  "postSeedOnly": true, // REQUIRED true on greenfield foundation slices',
      '  "objective": "Unique single-sentence verifiable objective",',
      '  "inScope": ["Bullet 1"],',
      '  "outOfScope": ["Explicit exclusion"],',
      '  "requirementRevisionIds": ["1 to 8 exact requirement IDs from In-Scope Requirements above"],',
      '  "prerequisiteSliceKeys": ["earlier sliceKey values forming a DAG"],',
      '  "independentVerificationSummary": "How this slice is independently verified",',
      '  "architectureTraceability": {',
      '    "executableFoundationStoryKey": "exact storyKey from Executable Foundation Stories (for foundation slices)",',
      '    "boundedContextKey": "bounded-context-key",',
      '    "layerScope": ["domain", "application"],',
      '    "requiredPolicyRuleKeys": ["clean-architecture-boundaries"]',
      '  },',
      '  "sharedDesignRefs": {',
      '    "contractKeys": ["matching Shared Solution Design contractKey"],',
      '    "dataModelKeys": [],',
      '    "integrationBoundaryKeys": ["matching boundaryKey"],',
      '    "adrKeys": []',
      '  },',
      '  "uiDesignRefs": {',
      '    "screenRefs": [{"screenId": "exact screenId from Visual Intent Screens", "coveredStates": ["state1"]}],',
      '    "sharedComponentTokenRuleKeys": []',
      '  }',
      '}',
      '',
      'STRICT VALIDATION RULES:',
      '1. Every single in-scope requirementRevisionId MUST be assigned to at least one slice, with ZERO out-of-scope IDs and ZERO overlap between non-foundation slices (max 8 requirements per slice).',
      '2. Every Executable Foundation Story MUST have a corresponding "foundation" slice (with postSeedOnly: true and matching executableFoundationStoryKey) ordered BEFORE consumer slices, with NO non-foundation prerequisites.',
      '3. excludedOperatorSeedTaskIds MUST include EVERY stepId from Excluded Operator Seed Tasks, and NO slice may include operator bootstrap tasks (creating GitHub repo, branch protection, CI checks).',
      '4. If Visual Intent Screens are listed, assign ALL screens and ALL their states across "ui-capability" slices (max 5 screens per slice, no duplicate screen+state across slices).',
      '5. NEVER include fenced code blocks (```), source file paths (apps/...ts, src/...ts, packages/...ts), or microservice/separate-service proposals under modular-monolith topology.',
      '6. Every slice must have a unique sliceKey and unique objective.'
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
    if (slice.sharedDesignRefs) {
      lines.push(
        `Shared Solution Design Refs: boundaries=[${slice.sharedDesignRefs.integrationBoundaryKeys.join(', ')}], contracts=[${slice.sharedDesignRefs.contractKeys.join(', ')}]`
      );
    }
    if (slice.uiDesignRefs) {
      lines.push(
        `UI Design Refs (visual-intent-only-not-business-authority): ${slice.uiDesignRefs.screenRefs.map((sr) => `${sr.screenId}(${sr.coveredStates.join(',')})`).join('; ')}`
      );
    }
    return lines.join('\n');
  }

  private buildSliceRichSpecification(params: {
    readonly slice: EpicStorySliceSpec;
    readonly allSlices?: readonly EpicStorySliceSpec[];
    readonly layoutGaps?: readonly TargetRepoLayoutGap[];
    readonly allStackConstraints?: readonly StoryArchitectureStackConstraint[];
    readonly domainStory: Story;
    readonly revisions: readonly RequirementRevision[];
    readonly architecturePolicy?: Awaited<
      ReturnType<typeof resolveStorySetLiveState>
    >['effectivePolicy'];
    readonly activePolicyExceptions: readonly Awaited<
      ReturnType<typeof resolveStorySetLiveState>
    >['activePolicyExceptions'][number][];
    readonly architectureFoundation?: EpicArchitectureFoundationRevision;
    readonly sharedSolutionDesign?: EpicSharedSolutionDesignRevision;
    readonly visualIntentContract?: EpicVisualIntentContractRevision;
    readonly behavioralSpec?: EpicBehavioralSpecRevision;
  }): StoryRichSpecification {
    const {
      slice,
      domainStory,
      revisions,
      architecturePolicy,
      activePolicyExceptions,
      architectureFoundation,
      sharedSolutionDesign,
      visualIntentContract,
      behavioralSpec
    } = params;
    const reconciled =
      params.layoutGaps && params.layoutGaps.length > 0
        ? reconcileSliceWithLayoutGaps({
            slice,
            allSlices: params.allSlices ?? [slice],
            gaps: params.layoutGaps
          })
        : undefined;
    const effectiveSlice = reconciled?.slice ?? slice;
    const revById = new Map(revisions.map((r) => [r.id as string, r]));
    const sliceRevs = slice.requirementRevisionIds
      .map((id) => revById.get(id as string))
      .filter((r): r is RequirementRevision => Boolean(r));

    const businessRules = sliceRevs.map((rev, idx) => ({
      ruleId: `RULE-${slice.storyId}-${idx + 1}`,
      normativeText: rev.statement,
      sourceRefIds: [rev.id],
      authorityKind: 'requirement-revision' as const
    }));

    const sharedContractInputsOutputs = (slice.sharedDesignRefs?.contractKeys ?? []).map(
      (contractKey) => ({
        contractKey,
        direction: 'both' as const,
        normativeSummary: `Implements and validates shared contract '${contractKey}' for ${slice.title}`,
        ...(sharedSolutionDesign
          ? {
              sharedSolutionDesignRevisionId: sharedSolutionDesign.id,
              sharedSolutionDesignDigest: sharedSolutionDesign.contentDigest
            }
          : {})
      })
    );

    const behavioralAc = [
      ...slice.requirementRevisionIds.map((reqId, idx) => {
        const rev = revById.get(reqId as string);
        return {
          acId: `AC-BEH-${idx + 1}`,
          statement:
            rev?.statement ??
            domainStory.acceptanceCriteria[idx] ??
            `Verify ${slice.objective} for ${reqId}`,
          verificationMethod: slice.independentVerificationSummary,
          requirementRevisionIds: [reqId],
          ...(domainStory.policyConstraintRevisionIds?.length
            ? { policyConstraintRevisionIds: domainStory.policyConstraintRevisionIds }
            : {})
        };
      }),
      ...(reconciled?.extraBehavioralAcs ?? [])
    ];

    const negativeCases = deriveStoryNegativeCases({
      slice,
      domainStory,
      behavioralSpec
    });

    const prerequisiteLinks: StoryPrerequisiteLink[] =
      slice.prerequisiteLinks && slice.prerequisiteLinks.length > 0
        ? [...slice.prerequisiteLinks]
        : slice.prerequisiteStoryIds.map((depId) => ({
            storyId: depId,
            dependencyKind: 'contract-producer' as const,
            rationale: `Consumes domain contracts or shared state produced by ${depId} for ${slice.title}`
          }));

    let architectureAc: StoryArchitectureAcceptanceCriteria | undefined;
    if (slice.architectureTraceability || architecturePolicy) {
      const trace = slice.architectureTraceability;
      const policyRevId = trace?.policyRevisionId ?? architecturePolicy?.id ?? 'POL-REV-1';
      const policyDigest =
        trace?.policyDigest ?? architecturePolicy?.policyDigest ?? '0'.repeat(64);
      const foundationRevId = trace?.architectureFoundationRevisionId ?? architectureFoundation?.id;
      const foundationDigest =
        trace?.architectureFoundationContentDigest ??
        architectureFoundation?.foundationContentDigest;
      const rawLayerScope = trace?.layerScope ?? ['domain', 'application', 'infrastructure'];
      const effectiveLayerScope =
        slice.sliceKind === 'ui-capability' && !rawLayerScope.includes('presentation')
          ? [...rawLayerScope, 'presentation' as const]
          : rawLayerScope;
      const applicableStackConstraints = filterStackConstraintsByLayerScope(
        params.allStackConstraints ?? [],
        effectiveLayerScope,
        {
          hasVisualCriteria: slice.sliceKind === 'ui-capability' && Boolean(visualIntentContract)
        }
      );

      architectureAc = {
        policyRevisionId: policyRevId,
        policyDigest,
        ...(foundationRevId ? { architectureFoundationRevisionId: foundationRevId } : {}),
        ...(foundationDigest ? { architectureFoundationContentDigest: foundationDigest } : {}),
        ...(trace?.executableFoundationStoryKey
          ? { executableFoundationStoryKey: trace.executableFoundationStoryKey }
          : {}),
        ...(trace?.boundedContextKey ? { boundedContextKey: trace.boundedContextKey } : {}),
        layerScope: effectiveLayerScope,
        requiredInvariantIds: trace?.requiredInvariantIds ?? [],
        allowedInteractionContractKeys: trace?.allowedInteractionContractKeys ?? [],
        adrKeys: trace?.adrKeys ?? [],
        appliedExceptionRefs:
          trace?.appliedExceptionRefs ??
          activePolicyExceptions.map((e) => ({
            exceptionId: e.id,
            exceptionDigest: e.exceptionDigest
          })),
        normativeRules: (trace?.requiredPolicyRuleKeys ?? ['dependency-direction']).map(
          (ruleKey) => ({
            ruleKey,
            normativeText: `Enforce ${ruleKey} under architecture policy ${policyRevId} without cross-layer boundary violations.`,
            verificationMechanism: 'pnpm boundaries && unit/integration boundary assertions'
          })
        ),
        verificationCommandsOrTests: [
          {
            kind: 'boundary-check',
            target: resolveConfiguredBoundaryCommand(architectureFoundation),
            description: `Verify Clean Architecture dependency direction and contract boundaries for ${slice.title}`
          },
          ...(reconciled?.extraVerificationCommands ?? [])
        ],
        ...(architectureFoundation
          ? {
              seededGateEvidenceNote:
                'Pre-existing operator-seeded repository bootstrap and CI gates are already verified outside this story.'
            }
          : {}),
        storyAdditionalWork: [
          `Implement and test domain, application, and adapter behavior for ${slice.title}`
        ],
        ...(applicableStackConstraints.length > 0
          ? { stackConstraints: applicableStackConstraints }
          : {})
      };
    }

    let visualAc: StoryVisualAcceptanceCriteria | undefined;
    if (slice.sliceKind === 'ui-capability' && visualIntentContract) {
      const screensById = new Map(visualIntentContract.screens.map((s) => [s.screenId, s]));
      const screenTargets = (slice.uiDesignRefs?.screenRefs ?? []).map((sr) => {
        const spec = screensById.get(sr.screenId);
        const screenRevisionRef =
          spec?.sourceReferences[0]?.locator ??
          visualIntentContract.pinnedInputs.initiativeDesignPackage?.revisionId ??
          visualIntentContract.pinnedInputs.productDesignSystem?.revisionId;
        return {
          screenId: sr.screenId,
          ...(screenRevisionRef ? { screenRevisionRef } : {}),
          route: spec?.route ?? `/${sr.screenId.toLowerCase()}`,
          viewports: spec && spec.viewports.length > 0 ? spec.viewports : ['desktop-1440x900'],
          states:
            sr.coveredStates.length > 0
              ? sr.coveredStates
              : (spec?.states.map((st) => st.stateLabel) ?? ['default']),
          assetRefs:
            spec?.sourceReferences.map((ref) => ({
              locator: ref.locator,
              assetRelativePath: ref.assetRelativePath,
              contentHash: ref.contentHash
            })) ?? []
        };
      });

      visualAc = {
        visualIntentContractRevisionId: visualIntentContract.id,
        visualIntentContractDigest: visualIntentContract.contractContentDigest,
        ...(visualIntentContract.pinnedInputs.productDesignSystem
          ? {
              productDesignSystemRevisionId:
                visualIntentContract.pinnedInputs.productDesignSystem.revisionId,
              productDesignSystemDigest:
                visualIntentContract.pinnedInputs.productDesignSystem.manifestDigest
            }
          : {}),
        ...(visualIntentContract.pinnedInputs.initiativeDesignPackage
          ? {
              initiativeDesignPackageRevisionId:
                visualIntentContract.pinnedInputs.initiativeDesignPackage.revisionId,
              initiativeDesignPackageDigest:
                visualIntentContract.pinnedInputs.initiativeDesignPackage.manifestDigest
            }
          : {}),
        designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
        screenTargets,
        componentAndTokenReuse: ['Reuse existing product design system tokens and components'],
        responsiveExpectations: [
          'Layout adapts cleanly across pinned viewports without horizontal overflow or clipped controls'
        ],
        interactionExpectations: [
          'Interactive controls update visible state deterministically and preserve keyboard focus'
        ],
        accessibilityExpectations: [
          'All interactive controls expose accessible names, roles, and keyboard navigation'
        ],
        visualVerificationChecks:
          screenTargets.length > 0
            ? screenTargets.map((target, idx) => ({
                checkId: `VIS-CHECK-${idx + 1}`,
                kind: 'playwright-screenshot-inspection' as const,
                target: `${target.route} (${target.screenId}; states: ${target.states.join(', ')})`,
                expectation: `Playwright screenshot inspection of '${target.screenId}' at route '${target.route}' across viewports [${target.viewports.join(', ')}] confirms layout hierarchy, states (${target.states.join(', ')}), and responsive alignment match visual intent`,
                meaningfulRationale: `Verifies layout structure, state visibility, and accessibility for screen '${target.screenId}' rather than arbitrary pixel identity`
              }))
            : [
                {
                  checkId: 'VIS-CHECK-1',
                  kind: 'playwright-screenshot-inspection' as const,
                  target: '/app',
                  expectation:
                    'Playwright screenshot inspection confirms layout hierarchy, states, and responsive alignment match visual intent',
                  meaningfulRationale:
                    'Verifies layout structure, state visibility, and accessibility rather than arbitrary pixel identity'
                }
              ]
      };
    }

    return {
      objective: effectiveSlice.objective,
      inScope: effectiveSlice.inScope,
      outOfScope: effectiveSlice.outOfScope,
      businessRules,
      nfrs: [],
      sharedContractInputsOutputs,
      behavioralAc,
      negativeCases,
      prerequisiteLinks,
      ...(architectureAc ? { architectureAc } : {}),
      ...(visualAc ? { visualAc } : {})
    };
  }
}
