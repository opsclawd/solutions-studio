import type { ArchitecturePolicyRevision } from '../architecture-policy/ArchitecturePolicy.js';
import type { ArchitecturePolicyException } from '../architecture-policy/ArchitecturePolicyException.js';
import type { Instant, RequirementRevisionId, StoryId } from '../requirements/ids.js';
import { evaluateDesignBranchPolicy } from './DesignBranchPolicy.js';
import type { EpicArchitectureFoundationRevision } from './EpicArchitectureFoundation.js';
import type { EpicDesignBranchMode } from './EpicCompilationManifest.js';
import type {
  CreateEpicReviewFindingInput,
  EpicIndependentReview,
  EpicReviewConvergenceStatus,
  EpicReviewEscalation,
  EpicReviewFinding,
  EpicReviewPinnedInputs,
  EpicReviewStatus
} from './EpicIndependentReview.js';
import { computeReviewInputDigest } from './EpicIndependentReview.js';
import type { EpicSharedSolutionDesignRevision } from './EpicSharedSolutionDesign.js';
import type {
  EpicStorySetRevision,
  EpicStorySliceSpec,
  StagedCompiledStory
} from './EpicStorySet.js';
import {
  DEFAULT_STORY_SET_SIZING_THRESHOLDS,
  validateEpicStorySet
} from './EpicStorySetValidator.js';
import type { EpicVisualIntentContractRevision } from './EpicVisualIntentContract.js';
import { EpicRemediationAuthorityViolationError } from './errors.js';

export interface DeterministicEpicReviewInput {
  readonly storySet: EpicStorySetRevision;
  readonly inScopeRequirementRevisionIds: readonly RequirementRevisionId[];
  readonly architecturePolicy?: ArchitecturePolicyRevision;
  readonly activePolicyExceptions?: readonly ArchitecturePolicyException[];
  readonly architectureFoundation?: EpicArchitectureFoundationRevision;
  readonly sharedSolutionDesign?: EpicSharedSolutionDesignRevision;
  readonly visualIntentContract?: EpicVisualIntentContractRevision;
  readonly visualIntentContractStale?: boolean;
  readonly designBranchMode: EpicDesignBranchMode;
  readonly designRequired: boolean;
  readonly attemptNumber: number;
  readonly evaluatedAt: Instant;
}

export interface DeterministicEpicReviewResult {
  readonly findings: readonly CreateEpicReviewFindingInput[];
  readonly blockingCount: number;
}

export interface IndependentReviewLiveInputs {
  readonly latestStorySetRevisionId?: string;
  readonly latestStorySetContentDigest?: string;
  readonly approvedBaselineId?: string;
  readonly approvedBaselineDigest?: string;
  readonly inScopeRequirementRevisionIds?: readonly RequirementRevisionId[];
  readonly behavioralSpecRevisionId?: string;
  readonly behavioralSpecDigest?: string;
  readonly architecturePolicyRevisionId?: string;
  readonly architecturePolicyDigest?: string;
  readonly effectivePolicyDigest?: string;
  readonly architectureFoundationRevisionId?: string;
  readonly architectureFoundationDigest?: string;
  readonly sharedSolutionDesignRevisionId?: string;
  readonly sharedSolutionDesignDigest?: string;
  readonly visualIntentContractRevisionId?: string;
  readonly visualIntentContractDigest?: string;
  readonly conditionalArtifactPlanRevisionId?: string;
  readonly conditionalArtifactPlanDigest?: string;
  readonly repositorySnapshotId?: string;
  readonly repositoryCommitSha?: string;
}

export interface IndependentReviewStalenessResult {
  readonly isStale: boolean;
  readonly staleReasons: readonly string[];
}

export interface IndependentReviewReadinessResult {
  readonly exists: boolean;
  readonly isPassed: boolean;
  readonly isStale: boolean;
  readonly staleReasons: readonly string[];
  readonly openBlockingFindingsCount: number;
  readonly openEscalationsCount: number;
  readonly awaitingRerunEscalationsCount: number;
  readonly isRemediationExhausted: boolean;
  readonly blockerMessages: readonly string[];
}

const FENCED_CODE_REGEX = /```[\s\S]*?```/;
const FILE_LEVEL_TASK_REGEX =
  /(?:^|\s)(?:apps|packages|src)\/[A-Za-z0-9_./-]+\.(?:ts|tsx|js|jsx|sql)\b/i;
const MICROSERVICE_SLICE_REGEX =
  /\b(?:microservice|separate service|dedicated service|standalone service|independent deployment unit)\b/i;
const DESIGN_OVERRIDE_BEHAVIOR_REGEX =
  /\b(?:visual design overrides|design overrides canonical|ui overrides business rule|ignore canonical behavior)\b/i;

function isUiSlice(slice: EpicStorySliceSpec): boolean {
  return slice.sliceKind === 'ui-capability' || Boolean(slice.uiDesignRefs);
}

function collectTransitiveDependencies(
  sliceKey: string,
  bySliceKey: ReadonlyMap<string, EpicStorySliceSpec>
): Set<string> {
  const visited = new Set<string>();
  const stack = [...(bySliceKey.get(sliceKey)?.prerequisiteSliceKeys ?? [])];
  while (stack.length > 0) {
    const cur = stack.pop();
    if (!cur || visited.has(cur)) continue;
    visited.add(cur);
    const depSlice = bySliceKey.get(cur);
    if (depSlice) {
      for (const next of depSlice.prerequisiteSliceKeys) {
        if (!visited.has(next)) {
          stack.push(next);
        }
      }
    }
  }
  return visited;
}

export function runDeterministicEpicReview(
  input: DeterministicEpicReviewInput
): DeterministicEpicReviewResult {
  const findings: CreateEpicReviewFindingInput[] = [];
  const { storySet, attemptNumber } = input;
  const slices = storySet.decompositionPlan.slices;
  const sliceByKey = new Map<string, EpicStorySliceSpec>(slices.map((s) => [s.sliceKey, s]));
  const stagedBySlice = new Map<string, StagedCompiledStory>(
    storySet.stagedStories.map((st) => [st.sliceKey, st])
  );

  // 1. Reuse core story-set / rich-spec / dependency-graph validation
  const coreReport = validateEpicStorySet(storySet, {
    inScopeRequirementRevisionIds: input.inScopeRequirementRevisionIds,
    architecturePolicy: input.architecturePolicy,
    activePolicyExceptions: input.activePolicyExceptions,
    architectureFoundation: input.architectureFoundation,
    sharedSolutionDesign: input.sharedSolutionDesign,
    visualIntentContract: input.visualIntentContract,
    designBranchMode: input.designBranchMode,
    sizingThresholds: DEFAULT_STORY_SET_SIZING_THRESHOLDS,
    validatedAt: input.evaluatedAt
  });

  for (const issue of coreReport.issues) {
    if (issue.severity !== 'error') continue;
    const mapped = mapCoreIssueToReviewFinding(issue, attemptNumber, storySet);
    findings.push(mapped);
  }

  // 2. Scope creep (fenced code blocks / file-level paths in story text)
  for (const staged of storySet.stagedStories) {
    const story = staged.story;
    if (!story) continue;
    const combinedText = [
      story.title,
      story.gherkinText,
      ...story.acceptanceCriteria,
      story.richSpecification?.objective ?? '',
      ...(story.richSpecification?.inScope ?? [])
    ].join('\n');

    if (FENCED_CODE_REGEX.test(combinedText) || FILE_LEVEL_TASK_REGEX.test(combinedText)) {
      findings.push({
        category: 'scope-creep',
        origin: 'deterministic-structural',
        visualEvidenceMode: 'deterministic-check',
        ruleCode: 'DET_SCOPE_CREEP_CODE_LEAKAGE',
        severity: 'blocking',
        materiality: 'minor',
        remediationEligibility: 'auto-remediable-in-scope',
        title: `Implementation code or file path leakage in story '${staged.storyId}'`,
        description: `Story '${staged.storyId}' contains fenced code blocks or implementation file paths in planning outputs.`,
        evidence: [
          {
            artifactKind: 'epic-story-set',
            artifactId: storySet.id,
            fieldPath: `stagedStories[${staged.sliceKey}].story`,
            excerpt: issueExcerpt(combinedText)
          }
        ],
        targetStoryIds: [staged.storyId],
        targetSliceKeys: [staged.sliceKey],
        recommendedAction:
          'Strip implementation code blocks and file-level task paths from planning output.',
        attemptNumber
      });
    }
  }

  // 3. Architecture policy & greenfield/brownfield structural checks
  const foundation = input.architectureFoundation;
  const policy = input.architecturePolicy;
  const activeExceptions = input.activePolicyExceptions ?? [];
  const approvedExceptionIds = new Set<string>(
    activeExceptions.filter((e) => e.status === 'APPROVED').map((e) => String(e.id))
  );

  // 3a. Unauthorized architecture change
  for (const slice of slices) {
    const staged = stagedBySlice.get(slice.sliceKey);
    const storyText = [
      slice.title,
      slice.objective,
      ...slice.inScope,
      staged?.story?.title ?? '',
      staged?.story?.gherkinText ?? ''
    ].join(' ');

    const isMonolithPolicy =
      policy &&
      (policy.profileKind === 'clean-architecture-pragmatic-ddd-modular-monolith' ||
        policy.profileKind === 'lightweight-layered');

    const appliedExceptions = slice.architectureTraceability?.appliedExceptionRefs ?? [];
    for (const excRef of appliedExceptions) {
      if (!approvedExceptionIds.has(String(excRef.exceptionId))) {
        findings.push({
          category: 'unauthorized-architecture-change',
          origin: 'deterministic-structural',
          visualEvidenceMode: 'deterministic-check',
          ruleCode: 'DET_UNAUTHORIZED_ARCH_CHANGE',
          severity: 'blocking',
          materiality: 'material',
          remediationEligibility: 'founder-decision-required',
          title: `Unapproved or unknown architecture exception on slice '${slice.sliceKey}'`,
          description: `Slice '${slice.sliceKey}' references architecture exception '${excRef.exceptionId}' which is not an active approved exception.`,
          evidence: [
            {
              artifactKind: 'epic-story-set',
              artifactId: storySet.id,
              fieldPath: `decompositionPlan.slices[${slice.sliceKey}].architectureTraceability.appliedExceptionRefs`,
              excerpt: `exceptionId=${excRef.exceptionId}`
            }
          ],
          targetStoryIds: [slice.storyId],
          targetSliceKeys: [slice.sliceKey],
          targetPolicyRuleKeys: slice.architectureTraceability?.requiredPolicyRuleKeys ?? [],
          recommendedAction:
            'Obtain an approved architecture policy exception or remove the unauthorized architecture deviation.',
          attemptNumber
        });
      }
    }

    if (
      isMonolithPolicy &&
      MICROSERVICE_SLICE_REGEX.test(storyText) &&
      appliedExceptions.length === 0
    ) {
      findings.push({
        category: 'unauthorized-architecture-change',
        origin: 'deterministic-structural',
        visualEvidenceMode: 'deterministic-check',
        ruleCode: 'DET_UNAUTHORIZED_ARCH_CHANGE',
        severity: 'blocking',
        materiality: 'material',
        remediationEligibility: 'founder-decision-required',
        title: `Unauthorized service topology change in slice '${slice.sliceKey}'`,
        description: `Slice '${slice.sliceKey}' introduces separate-service/microservice architecture contradicting policy profile '${policy.profileKind}' without an approved exception.`,
        evidence: [
          {
            artifactKind: 'epic-story-set',
            artifactId: storySet.id,
            fieldPath: `decompositionPlan.slices[${slice.sliceKey}]`,
            excerpt: issueExcerpt(storyText)
          }
        ],
        targetStoryIds: [slice.storyId],
        targetSliceKeys: [slice.sliceKey],
        targetPolicyRuleKeys: slice.architectureTraceability?.requiredPolicyRuleKeys ?? [],
        recommendedAction:
          'Align the slice with the approved modular-monolith/single-service policy or obtain a founder-approved topology exception.',
        attemptNumber
      });
    }
  }

  // 3b. Invalid cross-context dependency
  if (foundation && foundation.boundedContexts.length > 1) {
    const knownContextKeys = new Set(foundation.boundedContexts.map((c) => c.contextKey));
    const contractsByKey = new Map(foundation.interactionContracts.map((c) => [c.contractKey, c]));

    for (const slice of slices) {
      const fromContext = slice.architectureTraceability?.boundedContextKey;
      if (!fromContext || !knownContextKeys.has(fromContext)) continue;

      const declaredContracts = new Set([
        ...(slice.architectureTraceability?.allowedInteractionContractKeys ?? []),
        ...(stagedBySlice.get(slice.sliceKey)?.story?.richSpecification?.architectureAc
          ?.allowedInteractionContractKeys ?? [])
      ]);

      for (const contractKey of declaredContracts) {
        if (!contractsByKey.has(contractKey)) {
          findings.push({
            category: 'invalid-cross-context-dependency',
            origin: 'deterministic-structural',
            visualEvidenceMode: 'deterministic-check',
            ruleCode: 'DET_INVALID_CROSS_CONTEXT_DEP',
            severity: 'blocking',
            materiality: 'material',
            remediationEligibility: 'founder-decision-required',
            title: `Unknown interaction contract '${contractKey}' on slice '${slice.sliceKey}'`,
            description: `Slice '${slice.sliceKey}' declares interaction contract '${contractKey}' which is not defined in the approved architecture foundation.`,
            evidence: [
              {
                artifactKind: 'epic-story-set',
                artifactId: storySet.id,
                fieldPath: `decompositionPlan.slices[${slice.sliceKey}].architectureTraceability.allowedInteractionContractKeys`,
                excerpt: contractKey
              }
            ],
            targetStoryIds: [slice.storyId],
            targetSliceKeys: [slice.sliceKey],
            recommendedAction:
              'Define and approve the interaction contract in the architecture foundation or use an existing approved contract.',
            attemptNumber
          });
        }
      }

      for (const prereqKey of slice.prerequisiteSliceKeys) {
        const prereqSlice = sliceByKey.get(prereqKey);
        if (!prereqSlice || prereqSlice.sliceKind === 'foundation') continue;
        const toContext = prereqSlice.architectureTraceability?.boundedContextKey;
        if (!toContext || toContext === fromContext) continue;

        const matchingContracts = foundation.interactionContracts.filter(
          (c) =>
            (c.fromContextKey === fromContext && c.toContextKey === toContext) ||
            (c.fromContextKey === toContext && c.toContextKey === fromContext)
        );
        const prereqDeclaredContracts =
          prereqSlice.architectureTraceability?.allowedInteractionContractKeys ?? [];
        const hasDeclaredContract = matchingContracts.some(
          (c) =>
            declaredContracts.has(c.contractKey) || prereqDeclaredContracts.includes(c.contractKey)
        );

        if (!hasDeclaredContract) {
          findings.push({
            category: 'invalid-cross-context-dependency',
            origin: 'deterministic-structural',
            visualEvidenceMode: 'deterministic-check',
            ruleCode: 'DET_INVALID_CROSS_CONTEXT_DEP',
            severity: 'blocking',
            materiality: 'material',
            remediationEligibility: 'founder-decision-required',
            title: `Invalid cross-context dependency from '${fromContext}' to '${toContext}'`,
            description: `Slice '${slice.sliceKey}' (${fromContext}) depends on non-foundation slice '${prereqSlice.sliceKey}' (${toContext}) without an approved interaction contract.`,
            evidence: [
              {
                artifactKind: 'epic-story-set',
                artifactId: storySet.id,
                fieldPath: `decompositionPlan.slices[${slice.sliceKey}].prerequisiteSliceKeys`,
                excerpt: `${slice.sliceKey} (${fromContext}) -> ${prereqSlice.sliceKey} (${toContext})`
              }
            ],
            targetStoryIds: [slice.storyId, prereqSlice.storyId],
            targetSliceKeys: [slice.sliceKey, prereqSlice.sliceKey],
            recommendedAction:
              'Introduce an approved context interaction contract in the architecture foundation or decouple the cross-context dependency.',
            attemptNumber
          });
        }
      }
    }
  }

  // 3c. Missing foundation prerequisite in greenfield-foundation mode
  if (
    foundation &&
    foundation.planningMode === 'greenfield-foundation' &&
    foundation.foundationWorkPlan.executableFoundationStories.length > 0
  ) {
    const foundationSlices = slices.filter((s) => s.sliceKind === 'foundation');
    const foundationSliceKeys = new Set(foundationSlices.map((s) => s.sliceKey));

    for (const reqFoundation of foundation.foundationWorkPlan.executableFoundationStories) {
      const matchingSlice = foundationSlices.find(
        (s) =>
          s.architectureTraceability?.executableFoundationStoryKey === reqFoundation.storyKey &&
          s.postSeedOnly === true
      );
      if (!matchingSlice) {
        findings.push({
          category: 'missing-foundation-prerequisite',
          origin: 'deterministic-structural',
          visualEvidenceMode: 'deterministic-check',
          ruleCode: 'DET_MISSING_FOUNDATION_PREREQ',
          severity: 'blocking',
          materiality: 'material',
          remediationEligibility: 'founder-decision-required',
          title: `Missing executable foundation slice for '${reqFoundation.storyKey}'`,
          description: `Greenfield foundation work plan requires postSeedOnly foundation story '${reqFoundation.storyKey}', which is missing from the compiled story set.`,
          evidence: [
            {
              artifactKind: 'epic-architecture-foundation',
              artifactId: foundation.id,
              fieldPath: `foundationWorkPlan.executableFoundationStories[${reqFoundation.storyKey}]`,
              excerpt: reqFoundation.title
            }
          ],
          targetPolicyRuleKeys: reqFoundation.requiredPolicyRuleKeys,
          recommendedAction: 'Include the required postSeedOnly foundation slice in the story set.',
          attemptNumber
        });
      }
    }

    if (foundationSliceKeys.size > 0) {
      for (const slice of slices) {
        if (slice.sliceKind === 'foundation') continue;
        const transitive = collectTransitiveDependencies(slice.sliceKey, sliceByKey);
        const dependsOnAnyFoundation = [...foundationSliceKeys].some((fk) => transitive.has(fk));
        if (!dependsOnAnyFoundation) {
          findings.push({
            category: 'missing-foundation-prerequisite',
            origin: 'deterministic-structural',
            visualEvidenceMode: 'deterministic-check',
            ruleCode: 'DET_MISSING_FOUNDATION_PREREQ',
            severity: 'blocking',
            materiality: 'minor',
            remediationEligibility: 'auto-remediable-in-scope',
            title: `Missing foundation prerequisite on slice '${slice.sliceKey}'`,
            description: `Non-foundation slice '${slice.sliceKey}' in greenfield-foundation mode does not depend (directly or transitively) on any executable foundation slice.`,
            evidence: [
              {
                artifactKind: 'epic-story-set',
                artifactId: storySet.id,
                fieldPath: `decompositionPlan.slices[${slice.sliceKey}].prerequisiteSliceKeys`,
                excerpt: `prerequisiteSliceKeys=[${slice.prerequisiteSliceKeys.join(', ')}]`
              }
            ],
            targetStoryIds: [slice.storyId],
            targetSliceKeys: [slice.sliceKey],
            recommendedAction:
              'Add the required foundation slice as a prerequisite edge on this slice and its story.',
            attemptNumber
          });
        }
      }
    }
  }

  // 3d. Missing boundary AC on architecture-traceable stories
  for (const slice of slices) {
    if (!slice.architectureTraceability) continue;
    const staged = stagedBySlice.get(slice.sliceKey);
    const story = staged?.story;
    if (!story) continue;

    const archAc = story.richSpecification?.architectureAc;
    const missingParts: string[] = [];
    if (!archAc) {
      missingParts.push('architectureAc');
    } else {
      if (archAc.layerScope.length === 0) missingParts.push('layerScope');
      if (archAc.normativeRules.length === 0) missingParts.push('normativeRules');
      if (archAc.verificationCommandsOrTests.length === 0) {
        missingParts.push('verificationCommandsOrTests');
      }
      if (
        (slice.architectureTraceability.requiredInvariantIds.length > 0 ||
          slice.architectureTraceability.allowedInteractionContractKeys.length > 0) &&
        archAc.requiredInvariantIds.length === 0 &&
        archAc.allowedInteractionContractKeys.length === 0
      ) {
        missingParts.push('requiredInvariantIds/allowedInteractionContractKeys');
      }
    }

    if (missingParts.length > 0) {
      findings.push({
        category: 'missing-boundary-ac',
        origin: 'deterministic-structural',
        visualEvidenceMode: 'deterministic-check',
        ruleCode: 'DET_MISSING_BOUNDARY_AC',
        severity: 'blocking',
        materiality: 'minor',
        remediationEligibility: 'auto-remediable-in-scope',
        title: `Missing boundary/invariant AC on story '${staged.storyId}'`,
        description: `Story '${staged.storyId}' has architecture traceability but lacks required boundary AC fields: ${missingParts.join(', ')}.`,
        evidence: [
          {
            artifactKind: 'epic-story-set',
            artifactId: storySet.id,
            fieldPath: `stagedStories[${slice.sliceKey}].story.richSpecification.architectureAc`,
            excerpt: `missing: ${missingParts.join(', ')}`
          }
        ],
        targetStoryIds: [staged.storyId],
        targetSliceKeys: [slice.sliceKey],
        targetPolicyRuleKeys: slice.architectureTraceability.requiredPolicyRuleKeys,
        recommendedAction:
          'Populate architectureAc normativeRules, verificationCommandsOrTests, layerScope, and invariant/contract refs from the pinned architecture policy and foundation.',
        attemptNumber
      });
    }
  }

  // 3e. Incompatible shared contract references
  if (input.sharedSolutionDesign) {
    const validBoundaryKeys = new Set(
      input.sharedSolutionDesign.sharedBoundaries.map((b) => b.boundaryKey)
    );
    const validIntegrationKeys = new Set(
      input.sharedSolutionDesign.integrationContracts.map((c) => c.contractKey)
    );
    const allKnownContracts = new Set([...validBoundaryKeys, ...validIntegrationKeys]);

    for (const slice of slices) {
      const refs = slice.sharedDesignRefs;
      if (!refs) continue;
      for (const ck of [...refs.contractKeys, ...refs.integrationBoundaryKeys]) {
        if (allKnownContracts.size > 0 && !allKnownContracts.has(ck)) {
          findings.push({
            category: 'incompatible-shared-contract',
            origin: 'deterministic-structural',
            visualEvidenceMode: 'deterministic-check',
            ruleCode: 'DET_INCOMPATIBLE_SHARED_CONTRACT',
            severity: 'blocking',
            materiality: 'material',
            remediationEligibility: 'founder-decision-required',
            title: `Undefined shared contract key '${ck}' on slice '${slice.sliceKey}'`,
            description: `Slice '${slice.sliceKey}' references shared contract key '${ck}' which is not present in the approved shared solution design.`,
            evidence: [
              {
                artifactKind: 'epic-story-set',
                artifactId: storySet.id,
                fieldPath: `decompositionPlan.slices[${slice.sliceKey}].sharedDesignRefs`,
                excerpt: ck
              }
            ],
            targetStoryIds: [slice.storyId],
            targetSliceKeys: [slice.sliceKey],
            recommendedAction:
              'Update the shared solution design or align the slice with an approved shared contract key.',
            attemptNumber
          });
        }
      }
    }
  }

  // 4. External Design / Visual Intent checks
  const designPolicy = evaluateDesignBranchPolicy(
    {
      mode: input.designBranchMode,
      required: input.designRequired
    },
    {
      hasVisualIntentContract: Boolean(input.visualIntentContract)
    }
  );
  if (designPolicy.isDesignActive) {
    const vic = input.visualIntentContract;
    const isRequiredAndInvalid =
      (designPolicy.requiresVisualIntentContract || designPolicy.isWaitingForDesignReturn) &&
      (!vic ||
        vic.status !== 'APPROVED' ||
        Boolean(input.visualIntentContractStale) ||
        vic.reconciliationSummary.unverifiedVisualClaims.length > 0);

    if (isRequiredAndInvalid) {
      findings.push({
        category: 'invalid-required-design-artifact',
        origin: 'deterministic-structural',
        visualEvidenceMode: 'deterministic-check',
        ruleCode: 'DET_INVALID_REQUIRED_DESIGN_ARTIFACT',
        severity: 'blocking',
        materiality: 'material',
        remediationEligibility: 'founder-decision-required',
        title:
          'Required visual intent contract is missing, unapproved, stale, or has unverified claims',
        description: !vic
          ? 'Design branch is active/required, but no EpicVisualIntentContractRevision is available.'
          : `Visual intent contract '${vic.id}' is status='${vic.status}', stale=${Boolean(input.visualIntentContractStale)}, unverifiedClaims=${vic.reconciliationSummary.unverifiedVisualClaims.length}.`,
        evidence: [
          {
            artifactKind: 'epic-visual-intent-contract',
            artifactId: vic?.id ?? 'missing',
            fieldPath: 'status',
            excerpt: !vic ? 'missing' : `status=${vic.status}`
          }
        ],
        recommendedAction:
          'Compile, reconcile, and obtain founder approval for the visual intent contract before readiness.',
        attemptNumber
      });
    }

    if (vic) {
      // 4a. Design vs behavior conflicts
      const unresolvedConflicts = vic.deviationsAndUnknowns.filter(
        (d) => d.resolutionStatus === 'unresolved'
      );
      if (unresolvedConflicts.length > 0) {
        findings.push({
          category: 'design-behavior-conflict',
          origin: 'deterministic-structural',
          visualEvidenceMode: 'deterministic-check',
          ruleCode: 'DET_DESIGN_BEHAVIOR_CONFLICT',
          severity: 'blocking',
          materiality: 'material',
          remediationEligibility: 'founder-decision-required',
          title: 'Unresolved design-vs-behavior conflict in visual intent contract',
          description: `Visual intent contract '${vic.id}' has ${unresolvedConflicts.length} unresolved deviation/conflict(s): ${unresolvedConflicts.map((d) => d.deviationKey).join(', ')}.`,
          evidence: unresolvedConflicts.map((d) => ({
            artifactKind: 'epic-visual-intent-contract',
            artifactId: vic.id,
            fieldPath: `deviationsAndUnknowns[${d.deviationKey}]`,
            excerpt: d.description
          })),
          recommendedAction:
            'Resolve the design-vs-behavior conflict via founder decision before proceeding.',
          attemptNumber
        });
      }

      // Check story-level design-authority violations
      for (const slice of slices) {
        const staged = stagedBySlice.get(slice.sliceKey);
        const story = staged?.story;
        if (
          slice.uiDesignRefs &&
          slice.uiDesignRefs.designAuthorityDisclaimer !==
            'visual-intent-only-not-business-authority'
        ) {
          findings.push({
            category: 'design-behavior-conflict',
            origin: 'deterministic-structural',
            visualEvidenceMode: 'deterministic-check',
            ruleCode: 'DET_DESIGN_BEHAVIOR_CONFLICT',
            severity: 'blocking',
            materiality: 'material',
            remediationEligibility: 'founder-decision-required',
            title: `Invalid design authority disclaimer on slice '${slice.sliceKey}'`,
            description: `Slice '${slice.sliceKey}' violates visual-intent-only-not-business-authority.`,
            evidence: [
              {
                artifactKind: 'epic-story-set',
                artifactId: storySet.id,
                fieldPath: `decompositionPlan.slices[${slice.sliceKey}].uiDesignRefs.designAuthorityDisclaimer`,
                excerpt: String(slice.uiDesignRefs.designAuthorityDisclaimer)
              }
            ],
            targetStoryIds: [slice.storyId],
            targetSliceKeys: [slice.sliceKey],
            recommendedAction: 'Enforce visual-intent-only-not-business-authority on UI slices.',
            attemptNumber
          });
        }
        if (story) {
          const text = `${story.title} ${story.gherkinText} ${story.acceptanceCriteria.join(' ')}`;
          if (DESIGN_OVERRIDE_BEHAVIOR_REGEX.test(text)) {
            findings.push({
              category: 'design-behavior-conflict',
              origin: 'deterministic-structural',
              visualEvidenceMode: 'deterministic-check',
              ruleCode: 'DET_DESIGN_BEHAVIOR_CONFLICT',
              severity: 'blocking',
              materiality: 'material',
              remediationEligibility: 'founder-decision-required',
              title: `Story '${story.id}' asserts visual design overrides canonical behavior`,
              description: `Story '${story.id}' contains text asserting that visual design overrides canonical behavioral requirements.`,
              evidence: [
                {
                  artifactKind: 'epic-story-set',
                  artifactId: storySet.id,
                  fieldPath: `stagedStories[${slice.sliceKey}].story`,
                  excerpt: issueExcerpt(text)
                }
              ],
              targetStoryIds: [story.id],
              targetSliceKeys: [slice.sliceKey],
              recommendedAction:
                'Escalate design-vs-behavior conflict to founder; visual design cannot silently override canonical requirements.',
              attemptNumber
            });
          }
        }
      }

      // 4b. Omitted UI screen or state
      const coveredStatesByScreen = new Map<string, Set<string>>();
      const addCovered = (screenId: string, states: readonly string[]) => {
        let set = coveredStatesByScreen.get(screenId);
        if (!set) {
          set = new Set();
          coveredStatesByScreen.set(screenId, set);
        }
        for (const st of states) {
          set.add(st.trim().toLowerCase());
        }
      };

      for (const slice of slices) {
        for (const sr of slice.uiDesignRefs?.screenRefs ?? []) {
          addCovered(sr.screenId, sr.coveredStates);
        }
        const story = stagedBySlice.get(slice.sliceKey)?.story;
        for (const st of story?.richSpecification?.visualAc?.screenTargets ?? []) {
          addCovered(st.screenId, st.states);
        }
      }

      for (const screen of vic.screens) {
        const covered = coveredStatesByScreen.get(screen.screenId);
        if (!covered) {
          findings.push({
            category: 'omitted-ui-screen-or-state',
            origin: 'deterministic-structural',
            visualEvidenceMode: 'deterministic-check',
            ruleCode: 'DET_OMITTED_UI_SCREEN_OR_STATE',
            severity: 'blocking',
            materiality: 'material',
            remediationEligibility: 'founder-decision-required',
            title: `Omitted UI screen '${screen.screenId}' in story set`,
            description: `Approved visual intent screen '${screen.screenId}' (${screen.label}) is not covered by any UI slice or story visual AC.`,
            evidence: [
              {
                artifactKind: 'epic-visual-intent-contract',
                artifactId: vic.id,
                fieldPath: `screens[${screen.screenId}]`,
                excerpt: screen.label
              }
            ],
            targetScreenIds: [screen.screenId],
            recommendedAction:
              'Add a UI slice covering the omitted screen or reconcile the visual intent contract.',
            attemptNumber
          });
          continue;
        }

        for (const stateSpec of screen.states) {
          if (stateSpec.coverageStatus === 'not-applicable') continue;
          const labelNorm = stateSpec.stateLabel.trim().toLowerCase();
          const kindNorm = stateSpec.stateKind.trim().toLowerCase();
          if (!covered.has(labelNorm) && !covered.has(kindNorm)) {
            findings.push({
              category: 'omitted-ui-screen-or-state',
              origin: 'deterministic-structural',
              visualEvidenceMode: 'deterministic-check',
              ruleCode: 'DET_OMITTED_UI_SCREEN_OR_STATE',
              severity: 'blocking',
              materiality: 'material',
              remediationEligibility: 'founder-decision-required',
              title: `Omitted UI state '${stateSpec.stateLabel}' for screen '${screen.screenId}'`,
              description: `Screen '${screen.screenId}' requires state '${stateSpec.stateLabel}' (${stateSpec.stateKind}), which is omitted from story coverage.`,
              evidence: [
                {
                  artifactKind: 'epic-visual-intent-contract',
                  artifactId: vic.id,
                  fieldPath: `screens[${screen.screenId}].states`,
                  excerpt: `${stateSpec.stateKind}:${stateSpec.stateLabel}`
                }
              ],
              targetScreenIds: [screen.screenId],
              recommendedAction: 'Add state coverage and visual AC for the omitted UI state.',
              attemptNumber
            });
          }
        }
      }

      // 4c. Missing or invalid exact design reference & UI constraint gaps
      const validAssetHashes = new Set<string>();
      for (const screen of vic.screens) {
        for (const sr of screen.sourceReferences) {
          if (sr.contentHash) validAssetHashes.add(sr.contentHash);
        }
      }

      for (const slice of slices) {
        if (!isUiSlice(slice)) continue;
        const staged = stagedBySlice.get(slice.sliceKey);
        const story = staged?.story;
        const refs = slice.uiDesignRefs;
        const visualAc = story?.richSpecification?.visualAc;

        const missingExactRef =
          !refs ||
          !refs.visualIntentContractRevisionId ||
          refs.visualIntentContractRevisionId !== vic.id ||
          refs.visualIntentContractDigest !== vic.contractContentDigest ||
          refs.screenRefs.length === 0 ||
          refs.screenRefs.some((sr) => sr.assetHashes.length === 0) ||
          (visualAc &&
            (visualAc.visualIntentContractRevisionId !== vic.id ||
              visualAc.visualIntentContractDigest !== vic.contractContentDigest));

        const unknownAssetHash = refs?.screenRefs.some((sr) =>
          sr.assetHashes.some((h) => validAssetHashes.size > 0 && !validAssetHashes.has(h))
        );

        if (missingExactRef || unknownAssetHash) {
          findings.push({
            category: 'missing-exact-design-ref',
            origin: 'deterministic-structural',
            visualEvidenceMode: 'deterministic-check',
            ruleCode: 'DET_MISSING_EXACT_DESIGN_REF',
            severity: 'blocking',
            materiality: 'minor',
            remediationEligibility: 'auto-remediable-in-scope',
            title: `Missing or invalid exact design reference on UI slice '${slice.sliceKey}'`,
            description: `UI slice '${slice.sliceKey}' is missing exact visualIntentContractRevisionId/digest or valid asset hashes matching approved contract '${vic.id}'.`,
            evidence: [
              {
                artifactKind: 'epic-story-set',
                artifactId: storySet.id,
                fieldPath: `decompositionPlan.slices[${slice.sliceKey}].uiDesignRefs`,
                excerpt: refs
                  ? `rev=${refs.visualIntentContractRevisionId}, digest=${refs.visualIntentContractDigest}`
                  : 'missing uiDesignRefs'
              }
            ],
            targetStoryIds: [slice.storyId],
            targetSliceKeys: [slice.sliceKey],
            targetScreenIds: refs?.screenRefs.map((sr) => sr.screenId) ?? [],
            recommendedAction:
              'Populate exact visualIntentContractRevisionId, contractContentDigest, and verified assetHashes from the approved visual intent contract.',
            attemptNumber
          });
        }

        if (story && visualAc) {
          const missingUiConstraints: string[] = [];
          if (visualAc.responsiveExpectations.length === 0) {
            missingUiConstraints.push('responsiveExpectations');
          }
          if (visualAc.accessibilityExpectations.length === 0) {
            missingUiConstraints.push('accessibilityExpectations');
          }
          if (
            vic.componentAndTokenRules.rules.length > 0 &&
            visualAc.componentAndTokenReuse.length === 0 &&
            (refs?.sharedComponentTokenRuleKeys.length ?? 0) === 0
          ) {
            missingUiConstraints.push('componentAndTokenReuse');
          }
          if (missingUiConstraints.length > 0) {
            findings.push({
              category: 'ui-constraint-gap',
              origin: 'deterministic-structural',
              visualEvidenceMode: 'deterministic-check',
              ruleCode: 'DET_UI_CONSTRAINT_GAP',
              severity: 'blocking',
              materiality: 'minor',
              remediationEligibility: 'auto-remediable-in-scope',
              title: `Missing UI constraint expectations on story '${story.id}'`,
              description: `UI story '${story.id}' lacks required visual constraints: ${missingUiConstraints.join(', ')}.`,
              evidence: [
                {
                  artifactKind: 'epic-story-set',
                  artifactId: storySet.id,
                  fieldPath: `stagedStories[${slice.sliceKey}].story.richSpecification.visualAc`,
                  excerpt: missingUiConstraints.join(', ')
                }
              ],
              targetStoryIds: [story.id],
              targetSliceKeys: [slice.sliceKey],
              recommendedAction:
                'Populate responsiveExpectations, accessibilityExpectations, and componentAndTokenReuse from the approved visual intent contract.',
              attemptNumber
            });
          }
        }
      }
    }
  }

  return Object.freeze({
    findings: Object.freeze(findings),
    blockingCount: findings.filter((f) => f.severity === 'blocking').length
  });
}

function issueExcerpt(text: string): string {
  const trimmed = text.replace(/\s+/g, ' ').trim();
  return trimmed.length > 180 ? `${trimmed.slice(0, 177)}...` : trimmed;
}

function mapCoreIssueToReviewFinding(
  issue: {
    readonly code: string;
    readonly message: string;
    readonly sliceKey?: string;
    readonly storyId?: StoryId;
    readonly requirementRevisionId?: RequirementRevisionId;
  },
  attemptNumber: number,
  storySet: EpicStorySetRevision
): CreateEpicReviewFindingInput {
  const code = issue.code;
  let category: CreateEpicReviewFindingInput['category'] = 'missing-ac';
  let remediationEligibility: CreateEpicReviewFindingInput['remediationEligibility'] =
    'auto-remediable-in-scope';
  let materiality: CreateEpicReviewFindingInput['materiality'] = 'minor';

  if (code.includes('DEPENDENCY') || code.includes('CYCLE') || code.includes('PREREQUISITE')) {
    category = 'dependency-error';
    remediationEligibility = 'founder-decision-required';
    materiality = 'material';
  } else if (code.includes('UNCOVERED') || code.includes('SLICE_REQUIREMENT_MISMATCH')) {
    category = 'missing-ac';
    remediationEligibility = 'auto-remediable-in-scope';
  } else if (code.includes('OVERLAP') || code.includes('DUPLICATE')) {
    category = 'duplicate-work';
    remediationEligibility = 'founder-decision-required';
    materiality = 'material';
  } else if (code.includes('OVERSIZED')) {
    category = 'granularity-issue';
    remediationEligibility = 'founder-decision-required';
    materiality = 'material';
  } else if (code.includes('SCOPE_EXPANSION') || code.includes('OUT_OF_SCOPE')) {
    category = 'scope-creep';
    remediationEligibility = 'auto-remediable-in-scope';
  } else if (code.includes('NEGATIVE_CASE')) {
    category = 'untestable-ac';
    remediationEligibility = 'auto-remediable-in-scope';
  }

  return {
    category,
    origin: 'deterministic-structural',
    visualEvidenceMode: 'deterministic-check',
    ruleCode: `DET_${code}`,
    severity: 'blocking',
    materiality,
    remediationEligibility,
    title: `Deterministic validation failure: ${code}`,
    description: issue.message,
    evidence: [
      {
        artifactKind: 'epic-story-set',
        artifactId: storySet.id,
        fieldPath: issue.sliceKey ? `slices[${issue.sliceKey}]` : 'decompositionPlan',
        excerpt: issue.message
      }
    ],
    targetStoryIds: issue.storyId ? [issue.storyId] : [],
    targetSliceKeys: issue.sliceKey ? [issue.sliceKey] : [],
    targetRequirementRevisionIds: issue.requirementRevisionId ? [issue.requirementRevisionId] : [],
    recommendedAction: 'Resolve the structural validation error in the story set.',
    attemptNumber
  };
}

export function assertRemediationAuthorityGuard(params: {
  readonly sourceStorySet: EpicStorySetRevision;
  readonly remediatedStorySet: EpicStorySetRevision;
  readonly pinnedInputs: EpicReviewPinnedInputs;
}): void {
  const { sourceStorySet, remediatedStorySet, pinnedInputs } = params;

  if (remediatedStorySet.status === 'APPROVED' || remediatedStorySet.approvalRecord) {
    throw new EpicRemediationAuthorityViolationError(
      'Bounded remediation cannot self-approve a story set revision'
    );
  }
  if (remediatedStorySet.promotionStatus !== 'staged') {
    throw new EpicRemediationAuthorityViolationError(
      `Bounded remediation must produce a 'staged' story set, got '${remediatedStorySet.promotionStatus}'`
    );
  }
  if (remediatedStorySet.id === sourceStorySet.id) {
    throw new EpicRemediationAuthorityViolationError(
      'Bounded remediation must create a new successor story set revision instead of mutating in place'
    );
  }
  if (remediatedStorySet.supersedesRevisionId !== sourceStorySet.id) {
    throw new EpicRemediationAuthorityViolationError(
      'Remediated story set revision must supersede the source story set revision'
    );
  }
  if (remediatedStorySet.revisionNumber !== sourceStorySet.revisionNumber + 1) {
    throw new EpicRemediationAuthorityViolationError(
      'Remediated story set revision must increment revisionNumber by 1'
    );
  }

  const rp = remediatedStorySet.pinnedInputs;
  if (
    rp.approvedBaselineId !== pinnedInputs.approvedBaselineId ||
    rp.approvedBaselineDigest !== pinnedInputs.approvedBaselineDigest
  ) {
    throw new EpicRemediationAuthorityViolationError(
      'Bounded remediation cannot mutate approved baseline ID or digest'
    );
  }

  const expectedReqs = [...pinnedInputs.inScopeRequirementRevisionIds].sort();
  const actualReqs = [...rp.inScopeRequirementRevisionIds].sort();
  if (
    expectedReqs.length !== actualReqs.length ||
    expectedReqs.some((id, idx) => id !== actualReqs[idx])
  ) {
    throw new EpicRemediationAuthorityViolationError(
      'Bounded remediation cannot alter in-scope requirement revision IDs'
    );
  }

  if (
    rp.behavioralSpecRevisionId !== pinnedInputs.behavioralSpecRevisionId ||
    rp.behavioralSpecDigest !== pinnedInputs.behavioralSpecDigest
  ) {
    throw new EpicRemediationAuthorityViolationError(
      'Bounded remediation cannot alter behavioral specification revision or digest'
    );
  }

  if (
    rp.architecturePolicyRevisionId !== pinnedInputs.architecturePolicyRevisionId ||
    rp.effectivePolicyDigest !== pinnedInputs.effectivePolicyDigest
  ) {
    throw new EpicRemediationAuthorityViolationError(
      'Bounded remediation cannot alter architecture policy revision or effective digest'
    );
  }

  if (
    rp.visualIntentContractRevisionId !== pinnedInputs.visualIntentContractRevisionId ||
    rp.visualIntentContractDigest !== pinnedInputs.visualIntentContractDigest
  ) {
    throw new EpicRemediationAuthorityViolationError(
      'Bounded remediation cannot alter visual intent contract revision or digest'
    );
  }
}

export interface ConvergenceEvaluationResult {
  readonly status: EpicReviewStatus;
  readonly convergenceStatus: EpicReviewConvergenceStatus;
  readonly shouldContinueRemediation: boolean;
  readonly newEscalations: readonly {
    readonly reason: EpicReviewEscalation['reason'];
    readonly summary: string;
    readonly linkedFindingFingerprints: readonly string[];
  }[];
}

export function evaluateConvergenceAndEscalation(params: {
  readonly previousBlockingFingerprints: readonly string[];
  readonly targetedFingerprints: readonly string[];
  readonly currentFindings: readonly EpicReviewFinding[];
  readonly remediationAttemptsUsed: number;
  readonly maxRemediationAttempts: number;
}): ConvergenceEvaluationResult {
  const openBlocking = params.currentFindings.filter(
    (f) => f.status === 'open' && f.severity === 'blocking'
  );

  if (openBlocking.length === 0) {
    return Object.freeze({
      status: 'PASSED',
      convergenceStatus: 'converged',
      shouldContinueRemediation: false,
      newEscalations: Object.freeze([])
    });
  }

  const founderRequired = openBlocking.filter(
    (f) => f.remediationEligibility === 'founder-decision-required'
  );
  if (founderRequired.length > 0) {
    return Object.freeze({
      status: 'ESCALATED_TO_FOUNDER',
      convergenceStatus: 'escalated-material',
      shouldContinueRemediation: false,
      newEscalations: Object.freeze([
        {
          reason: 'founder-decision-required' as const,
          summary: `${founderRequired.length} material/authority finding(s) require founder decision or upstream resolution.`,
          linkedFindingFingerprints: founderRequired.map((f) => f.fingerprint)
        }
      ])
    });
  }

  const targetedSet = new Set(params.targetedFingerprints);
  const repeatedTargeted = openBlocking.filter((f) => targetedSet.has(f.fingerprint));
  const nonDecreasing = openBlocking.length >= params.previousBlockingFingerprints.length;

  if (repeatedTargeted.length > 0 || nonDecreasing) {
    const linked = repeatedTargeted.length > 0 ? repeatedTargeted : openBlocking;
    return Object.freeze({
      status: 'ESCALATED_TO_FOUNDER',
      convergenceStatus: 'nonconvergent-repeated-findings',
      shouldContinueRemediation: false,
      newEscalations: Object.freeze([
        {
          reason: 'nonconvergent-repeated-findings' as const,
          summary:
            repeatedTargeted.length > 0
              ? `Remediation did not resolve ${repeatedTargeted.length} targeted blocking finding(s); halting to prevent oscillation.`
              : `Open blocking findings did not decrease (${params.previousBlockingFingerprints.length} -> ${openBlocking.length}); halting remediation.`,
          linkedFindingFingerprints: linked.map((f) => f.fingerprint)
        }
      ])
    });
  }

  if (params.remediationAttemptsUsed >= params.maxRemediationAttempts) {
    return Object.freeze({
      status: 'BLOCKED_EXHAUSTED',
      convergenceStatus: 'exhausted',
      shouldContinueRemediation: false,
      newEscalations: Object.freeze([
        {
          reason: 'remediation-exhausted' as const,
          summary: `Bounded remediation exhausted (${params.remediationAttemptsUsed}/${params.maxRemediationAttempts}) with ${openBlocking.length} blocking finding(s) remaining.`,
          linkedFindingFingerprints: openBlocking.map((f) => f.fingerprint)
        }
      ])
    });
  }

  return Object.freeze({
    status: 'BLOCKED_FINDINGS',
    convergenceStatus: 'in-progress',
    shouldContinueRemediation: true,
    newEscalations: Object.freeze([])
  });
}

export function evaluateIndependentReviewStaleness(
  review: EpicIndependentReview,
  liveInputs: IndependentReviewLiveInputs
): IndependentReviewStalenessResult {
  const reasons: string[] = [];

  if (
    liveInputs.latestStorySetRevisionId &&
    liveInputs.latestStorySetRevisionId !== review.finalStorySetRevisionId
  ) {
    reasons.push(
      `Story set revision changed from '${review.finalStorySetRevisionId}' to '${liveInputs.latestStorySetRevisionId}'`
    );
  }
  if (
    liveInputs.latestStorySetContentDigest &&
    liveInputs.latestStorySetContentDigest !== review.finalStorySetContentDigest
  ) {
    reasons.push('Story set content digest changed since independent review');
  }

  if (
    liveInputs.latestStorySetRevisionId &&
    liveInputs.latestStorySetContentDigest &&
    liveInputs.approvedBaselineId &&
    liveInputs.approvedBaselineDigest &&
    liveInputs.inScopeRequirementRevisionIds
  ) {
    const liveReviewInputDigest = computeReviewInputDigest({
      storySetRevisionId: review.finalStorySetRevisionId,
      storySetContentDigest: liveInputs.latestStorySetContentDigest,
      pinnedInputs: {
        ...review.pinnedInputs,
        approvedBaselineId:
          liveInputs.approvedBaselineId as EpicReviewPinnedInputs['approvedBaselineId'],
        approvedBaselineDigest: liveInputs.approvedBaselineDigest,
        inScopeRequirementRevisionIds: liveInputs.inScopeRequirementRevisionIds,
        behavioralSpecRevisionId: (liveInputs.behavioralSpecRevisionId ??
          review.pinnedInputs
            .behavioralSpecRevisionId) as EpicReviewPinnedInputs['behavioralSpecRevisionId'],
        behavioralSpecDigest:
          liveInputs.behavioralSpecDigest ?? review.pinnedInputs.behavioralSpecDigest,
        architecturePolicyRevisionId: (liveInputs.architecturePolicyRevisionId ??
          review.pinnedInputs
            .architecturePolicyRevisionId) as EpicReviewPinnedInputs['architecturePolicyRevisionId'],
        architecturePolicyDigest:
          liveInputs.architecturePolicyDigest ?? review.pinnedInputs.architecturePolicyDigest,
        effectivePolicyDigest:
          liveInputs.effectivePolicyDigest ?? review.pinnedInputs.effectivePolicyDigest,
        architectureFoundationRevisionId: (liveInputs.architectureFoundationRevisionId ??
          review.pinnedInputs
            .architectureFoundationRevisionId) as EpicReviewPinnedInputs['architectureFoundationRevisionId'],
        architectureFoundationDigest:
          liveInputs.architectureFoundationDigest ??
          review.pinnedInputs.architectureFoundationDigest,
        sharedSolutionDesignRevisionId: (liveInputs.sharedSolutionDesignRevisionId ??
          review.pinnedInputs
            .sharedSolutionDesignRevisionId) as EpicReviewPinnedInputs['sharedSolutionDesignRevisionId'],
        sharedSolutionDesignDigest:
          liveInputs.sharedSolutionDesignDigest ?? review.pinnedInputs.sharedSolutionDesignDigest,
        visualIntentContractRevisionId: (liveInputs.visualIntentContractRevisionId ??
          review.pinnedInputs
            .visualIntentContractRevisionId) as EpicReviewPinnedInputs['visualIntentContractRevisionId'],
        visualIntentContractDigest:
          liveInputs.visualIntentContractDigest ?? review.pinnedInputs.visualIntentContractDigest,
        conditionalArtifactPlanRevisionId: (liveInputs.conditionalArtifactPlanRevisionId ??
          review.pinnedInputs
            .conditionalArtifactPlanRevisionId) as EpicReviewPinnedInputs['conditionalArtifactPlanRevisionId'],
        conditionalArtifactPlanDigest:
          liveInputs.conditionalArtifactPlanDigest ??
          review.pinnedInputs.conditionalArtifactPlanDigest,
        repositorySnapshotId: (liveInputs.repositorySnapshotId ??
          review.pinnedInputs
            .repositorySnapshotId) as EpicReviewPinnedInputs['repositorySnapshotId'],
        repositoryCommitSha:
          liveInputs.repositoryCommitSha ?? review.pinnedInputs.repositoryCommitSha
      },
      pinnedVisualInspectionRecordIds: review.pinnedVisualInspectionRecordIds,
      pinnedConfirmedObservationIds: review.pinnedConfirmedObservationIds
    });

    if (
      liveInputs.latestStorySetRevisionId === review.finalStorySetRevisionId &&
      liveReviewInputDigest !== review.finalReviewInputDigest
    ) {
      reasons.push('Pinned upstream inputs changed since independent review');
    }
  }

  return Object.freeze({
    isStale: reasons.length > 0,
    staleReasons: Object.freeze(reasons)
  });
}

export function evaluateIndependentReviewReadiness(
  review: EpicIndependentReview | undefined,
  liveInputs: IndependentReviewLiveInputs
): IndependentReviewReadinessResult {
  if (!review) {
    return Object.freeze({
      exists: false,
      isPassed: false,
      isStale: false,
      staleReasons: Object.freeze([]),
      openBlockingFindingsCount: 0,
      openEscalationsCount: 0,
      awaitingRerunEscalationsCount: 0,
      isRemediationExhausted: false,
      blockerMessages: Object.freeze(['Independent epic review has not been executed'])
    });
  }

  const staleness = evaluateIndependentReviewStaleness(review, liveInputs);
  const openBlocking = review.findings.filter(
    (f) => f.status === 'open' && f.severity === 'blocking'
  );
  const openEscalations = review.escalations.filter((e) => e.status === 'open');
  const awaitingRerun = review.escalations.filter(
    (e) => e.status === 'acknowledged-awaiting-rerun'
  );
  const isRemediationExhausted = review.status === 'BLOCKED_EXHAUSTED';

  const blockerMessages: string[] = [];
  if (staleness.isStale) {
    blockerMessages.push(...staleness.staleReasons);
  }
  if (openBlocking.length > 0) {
    blockerMessages.push(`${openBlocking.length} unresolved blocking review finding(s)`);
  }
  if (openEscalations.length > 0) {
    blockerMessages.push(`${openEscalations.length} open founder escalation(s)`);
  }
  if (awaitingRerun.length > 0) {
    blockerMessages.push(
      `${awaitingRerun.length} escalation(s) awaiting upstream fix and fresh independent review rerun`
    );
  }
  if (isRemediationExhausted) {
    blockerMessages.push('Bounded remediation attempts exhausted without convergence');
  }

  const isPassed =
    review.status === 'PASSED' &&
    !staleness.isStale &&
    openBlocking.length === 0 &&
    openEscalations.length === 0 &&
    awaitingRerun.length === 0;

  return Object.freeze({
    exists: true,
    isPassed,
    isStale: staleness.isStale,
    staleReasons: staleness.staleReasons,
    openBlockingFindingsCount: openBlocking.length,
    openEscalationsCount: openEscalations.length,
    awaitingRerunEscalationsCount: awaitingRerun.length,
    isRemediationExhausted,
    blockerMessages: Object.freeze(blockerMessages)
  });
}
