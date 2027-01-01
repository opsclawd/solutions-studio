import type {
  ArchitecturePolicyException,
  ArchitecturePolicyProfileKind,
  ArchitecturePolicyRevision,
  DeploymentTopology
} from '../architecture-policy/index.js';
import type { Instant, RequirementRevisionId, StoryId } from '../requirements/ids.js';
import { validateStoryRichSpecification } from '../requirements/StoryAcceptanceCriteriaValidator.js';
import { validateStoryDependencies } from '../requirements/StoryDependencyGraph.js';
import type { Story } from '../requirements/Story.js';
import { evaluateDesignBranchPolicy } from './DesignBranchPolicy.js';
import type { EpicArchitectureFoundationRevision } from './EpicArchitectureFoundation.js';
import type { EpicDesignBranchMode } from './EpicCompilationManifest.js';
import type { EpicSharedSolutionDesignRevision } from './EpicSharedSolutionDesign.js';
import type { EpicVisualIntentContractRevision } from './EpicVisualIntentContract.js';
import type {
  EpicDecompositionPlan,
  EpicStorySetRevision,
  EpicStorySliceSpec,
  StagedCompiledStory,
  StorySetCoverageReport,
  StorySetValidationIssue,
  StorySetValidationReport
} from './EpicStorySet.js';
import { computeSliceInputDigest } from './EpicStorySet.js';

export interface StorySetSizingThresholds {
  readonly maxRequirementsPerSlice: number;
  readonly maxScreensPerSlice: number;
  readonly maxScenariosPerStory: number;
  readonly maxBoundedContextsPerSlice: number;
}

export const DEFAULT_STORY_SET_SIZING_THRESHOLDS: StorySetSizingThresholds = Object.freeze({
  maxRequirementsPerSlice: 8,
  maxScreensPerSlice: 5,
  maxScenariosPerStory: 12,
  maxBoundedContextsPerSlice: 1
});

export interface StorySetValidationContext {
  readonly inScopeRequirementRevisionIds: readonly RequirementRevisionId[];
  readonly architecturePolicy?: ArchitecturePolicyRevision;
  readonly activePolicyExceptions?: readonly ArchitecturePolicyException[];
  readonly architectureFoundation?: EpicArchitectureFoundationRevision;
  readonly sharedSolutionDesign?: EpicSharedSolutionDesignRevision;
  readonly visualIntentContract?: EpicVisualIntentContractRevision;
  readonly designBranchMode: EpicDesignBranchMode;
  readonly sizingThresholds?: Partial<StorySetSizingThresholds>;
  readonly validatedAt: Instant;
}

export interface EpicStorySetLiveInputs {
  readonly approvedBaselineId?: string;
  readonly approvedBaselineDigest?: string;
  readonly behavioralSpecRevisionId?: string;
  readonly behavioralSpecDigest?: string;
  readonly architecturePolicyRevisionId?: string;
  readonly architecturePolicyDigest?: string;
  readonly effectivePolicyDigest?: string;
  readonly approvedExceptionDigests?: readonly string[];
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
  readonly promotedStoryLiveStates?: readonly {
    readonly storyId: StoryId;
    readonly exists: boolean;
    readonly version?: number;
    readonly normativeContentHash?: string;
  }[];
}

export interface EpicStorySetStalenessResult {
  readonly isStale: boolean;
  readonly staleReasons: readonly string[];
}

export interface EpicStorySetReadinessResult {
  readonly exists: boolean;
  readonly isApproved: boolean;
  readonly isStale: boolean;
  readonly staleReasons: readonly string[];
  readonly isPartialOrInvalid: boolean;
  readonly uncoveredCount: number;
  readonly hasOverlapOrOversized: boolean;
  readonly blockerMessages: readonly string[];
}

const FENCED_CODE_REGEX = /```[\s\S]*?```/;
const FILE_LEVEL_TASK_REGEX =
  /(?:^|\s)(?:apps|packages|src)\/[A-Za-z0-9_./-]+\.(?:ts|tsx|js|jsx|sql)\b/i;
const OPERATOR_SEED_PHRASE_REGEX =
  /\b(?:create github repository|configure branch protection|register sdlc repository|setup ci required checks|bootstrap operator pre-admission)\b/i;
const MICROSERVICE_SLICE_REGEX =
  /\b(?:microservice|separate service|dedicated service|standalone service|independent deployment unit)\b/i;

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isSubset<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): boolean {
  for (const item of a) {
    if (!b.has(item)) return false;
  }
  return true;
}

function canShareFoundationalRequirement(
  sliceA: EpicStorySliceSpec,
  sliceB: EpicStorySliceSpec
): boolean {
  const isFoundationA = sliceA.sliceKind === 'foundation';
  const isFoundationB = sliceB.sliceKind === 'foundation';
  if (isFoundationA && isFoundationB) {
    const keyA = sliceA.architectureTraceability?.executableFoundationStoryKey?.trim();
    const keyB = sliceB.architectureTraceability?.executableFoundationStoryKey?.trim();
    return Boolean(keyA && keyB && keyA !== keyB);
  }
  if (isFoundationA === isFoundationB) {
    return false;
  }
  const setA = new Set(sliceA.requirementRevisionIds);
  const setB = new Set(sliceB.requirementRevisionIds);
  if (isSubset(setA, setB) || isSubset(setB, setA)) {
    return false;
  }
  return true;
}

function detectDependencyCycles(slices: readonly EpicStorySliceSpec[]): readonly string[] {
  const adj = new Map<string, readonly string[]>();
  for (const s of slices) {
    adj.set(s.sliceKey, s.prerequisiteSliceKeys);
  }
  const state = new Map<string, 'visiting' | 'visited'>();
  const cycleKeys: string[] = [];

  function dfs(key: string): boolean {
    const current = state.get(key);
    if (current === 'visiting') {
      cycleKeys.push(key);
      return true;
    }
    if (current === 'visited') return false;
    state.set(key, 'visiting');
    for (const dep of adj.get(key) ?? []) {
      if (adj.has(dep) && dfs(dep)) {
        return true;
      }
    }
    state.set(key, 'visited');
    return false;
  }

  for (const s of slices) {
    if (!state.has(s.sliceKey)) {
      dfs(s.sliceKey);
    }
  }
  return cycleKeys;
}

function getEffectiveTopology(
  policy: ArchitecturePolicyRevision | undefined
): DeploymentTopology | undefined {
  return policy?.specification?.decisions?.deploymentTopology;
}

function getPolicyProfileKind(
  policy: ArchitecturePolicyRevision | undefined
): ArchitecturePolicyProfileKind | undefined {
  return policy?.profileKind;
}

function hasApprovedMicroserviceException(
  exceptions: readonly ArchitecturePolicyException[] | undefined
): boolean {
  if (!exceptions || exceptions.length === 0) return false;
  return exceptions.some(
    (exc) =>
      exc.status === 'APPROVED' &&
      exc.overrides.some(
        (ov) =>
          ov.ruleKey.toLowerCase().includes('topology') ||
          ov.ruleKey.toLowerCase().includes('microservice') ||
          ov.ruleKey.toLowerCase().includes('monolith')
      )
  );
}

export function validateEpicDecompositionPlan(
  plan: EpicDecompositionPlan,
  context: StorySetValidationContext
): StorySetValidationReport {
  const issues: StorySetValidationIssue[] = [];
  const thresholds: StorySetSizingThresholds = {
    ...DEFAULT_STORY_SET_SIZING_THRESHOLDS,
    ...(context.sizingThresholds ?? {})
  };

  const inScopeSet = new Set<string>(context.inScopeRequirementRevisionIds);
  const sliceByKey = new Map<string, EpicStorySliceSpec>();
  const seenStoryIds = new Set<string>();
  const seenObjectives = new Map<string, string>();
  const reqToSlices = new Map<string, EpicStorySliceSpec[]>();
  const screenStateToSlice = new Map<string, string>();

  if (plan.slices.length === 0) {
    issues.push({
      code: 'EMPTY_STORY_SET',
      severity: 'error',
      message: 'Decomposition plan must contain at least one story slice'
    });
  }

  // 1. Per-slice uniqueness, scope, code-leak, and sizing checks
  for (const slice of plan.slices) {
    if (sliceByKey.has(slice.sliceKey)) {
      issues.push({
        code: 'DUPLICATE_SLICE_KEY',
        severity: 'error',
        message: `Duplicate sliceKey '${slice.sliceKey}'`,
        sliceKey: slice.sliceKey
      });
    } else {
      sliceByKey.set(slice.sliceKey, slice);
    }

    if (seenStoryIds.has(slice.storyId)) {
      issues.push({
        code: 'DUPLICATE_STORY_ID',
        severity: 'error',
        message: `Duplicate storyId '${slice.storyId}'`,
        sliceKey: slice.sliceKey,
        storyId: slice.storyId
      });
    } else {
      seenStoryIds.add(slice.storyId);
    }

    const normObj = normalizeText(slice.objective);
    if (normObj.length > 0 && seenObjectives.has(normObj)) {
      issues.push({
        code: 'DUPLICATE_SLICE_OBJECTIVE',
        severity: 'error',
        message: `Slice '${slice.sliceKey}' duplicates objective of '${seenObjectives.get(normObj)}'`,
        sliceKey: slice.sliceKey,
        storyId: slice.storyId
      });
    } else if (normObj.length > 0) {
      seenObjectives.set(normObj, slice.sliceKey);
    }

    if (slice.requirementRevisionIds.length === 0) {
      issues.push({
        code: 'EMPTY_SLICE_REQUIREMENTS',
        severity: 'error',
        message: `Slice '${slice.sliceKey}' must cover at least one in-scope requirement revision`,
        sliceKey: slice.sliceKey,
        storyId: slice.storyId
      });
    }

    for (const reqId of slice.requirementRevisionIds) {
      if (!inScopeSet.has(reqId)) {
        issues.push({
          code: 'SILENT_SCOPE_EXPANSION',
          severity: 'error',
          message: `Slice '${slice.sliceKey}' references out-of-scope requirement '${reqId}'`,
          sliceKey: slice.sliceKey,
          storyId: slice.storyId,
          refId: reqId
        });
      } else {
        const list = reqToSlices.get(reqId) ?? [];
        list.push(slice);
        reqToSlices.set(reqId, list);
      }
    }

    // Oversized slice checks
    if (slice.requirementRevisionIds.length > thresholds.maxRequirementsPerSlice) {
      issues.push({
        code: 'OVERSIZED_SLICE',
        severity: 'error',
        message: `Slice '${slice.sliceKey}' covers ${slice.requirementRevisionIds.length} requirements (max ${thresholds.maxRequirementsPerSlice})`,
        sliceKey: slice.sliceKey,
        storyId: slice.storyId
      });
    }
    if (
      slice.uiDesignRefs &&
      slice.uiDesignRefs.screenRefs.length > thresholds.maxScreensPerSlice
    ) {
      issues.push({
        code: 'OVERSIZED_SLICE',
        severity: 'error',
        message: `Slice '${slice.sliceKey}' spans ${slice.uiDesignRefs.screenRefs.length} UI screens (max ${thresholds.maxScreensPerSlice})`,
        sliceKey: slice.sliceKey,
        storyId: slice.storyId
      });
    }

    // No implementation code or file-level task lists in planning outputs
    const textFields = [
      slice.title,
      slice.objective,
      slice.independentVerificationSummary,
      ...slice.inScope,
      ...slice.outOfScope
    ];
    for (const field of textFields) {
      if (FENCED_CODE_REGEX.test(field) || FILE_LEVEL_TASK_REGEX.test(field)) {
        issues.push({
          code: 'IMPLEMENTATION_CODE_IN_PLAN',
          severity: 'error',
          message: `Slice '${slice.sliceKey}' contains implementation code or file-level task paths`,
          sliceKey: slice.sliceKey,
          storyId: slice.storyId
        });
        break;
      }
      if (OPERATOR_SEED_PHRASE_REGEX.test(field)) {
        issues.push({
          code: 'OPERATOR_SEED_TASK_IN_STORY_SET',
          severity: 'error',
          message: `Slice '${slice.sliceKey}' assigns or duplicates an operator pre-admission bootstrap task`,
          sliceKey: slice.sliceKey,
          storyId: slice.storyId
        });
        break;
      }
    }
  }

  // 2. Coverage & uncovered requirement checks
  const explicitlyUncoveredMap = new Map<string, string>();
  for (const unc of plan.uncoveredRequirements) {
    if (!inScopeSet.has(unc.requirementRevisionId)) {
      issues.push({
        code: 'SILENT_SCOPE_EXPANSION',
        severity: 'error',
        message: `Uncovered requirement '${unc.requirementRevisionId}' is not in the approved baseline scope`,
        refId: unc.requirementRevisionId
      });
    } else {
      explicitlyUncoveredMap.set(unc.requirementRevisionId, unc.reason);
    }
  }

  for (const reqId of context.inScopeRequirementRevisionIds) {
    const assigned = reqToSlices.get(reqId);
    if (!assigned || assigned.length === 0) {
      const reason = explicitlyUncoveredMap.get(reqId);
      issues.push({
        code: 'UNCOVERED_IN_SCOPE_REQUIREMENT',
        severity: 'error',
        message: reason
          ? `In-scope requirement '${reqId}' is uncovered: ${reason}`
          : `In-scope requirement '${reqId}' is neither assigned to a slice nor explicitly reported`,
        refId: reqId
      });
    }
  }

  // 3. Overlap detection across slices
  for (const [reqId, slices] of reqToSlices.entries()) {
    if (slices.length > 1) {
      const allowed =
        slices.length === 2 && canShareFoundationalRequirement(slices[0]!, slices[1]!);
      if (!allowed) {
        issues.push({
          code: 'REQUIREMENT_OVERLAP',
          severity: 'error',
          message: `Requirement '${reqId}' is assigned to multiple overlapping slices (${slices.map((s) => s.sliceKey).join(', ')})`,
          refId: reqId
        });
      }
    }
  }

  // 4. Dependency references & DAG acyclicity
  for (const slice of plan.slices) {
    for (const prereqKey of slice.prerequisiteSliceKeys) {
      if (prereqKey === slice.sliceKey) {
        issues.push({
          code: 'STORY_SET_DEPENDENCY_CYCLE',
          severity: 'error',
          message: `Slice '${slice.sliceKey}' cannot depend on itself`,
          sliceKey: slice.sliceKey,
          storyId: slice.storyId
        });
      } else if (!sliceByKey.has(prereqKey)) {
        issues.push({
          code: 'UNKNOWN_PREREQUISITE_SLICE',
          severity: 'error',
          message: `Slice '${slice.sliceKey}' references unknown prerequisite sliceKey '${prereqKey}'`,
          sliceKey: slice.sliceKey,
          storyId: slice.storyId,
          refId: prereqKey
        });
      }
    }
  }
  const cycleKeys = detectDependencyCycles(plan.slices);
  if (cycleKeys.length > 0) {
    issues.push({
      code: 'STORY_SET_DEPENDENCY_CYCLE',
      severity: 'error',
      message: `Story slice dependency graph contains a cycle involving: ${cycleKeys.join(', ')}`
    });
  }

  // 5. Architecture policy, greenfield foundation, and operator seed exclusion
  const foundation = context.architectureFoundation;
  const policy = context.architecturePolicy;
  const profileKind = getPolicyProfileKind(policy);
  const topology = getEffectiveTopology(policy);

  if (foundation) {
    // Operator seed checklist exclusion
    const excludedSet = new Set(plan.excludedOperatorSeedTaskIds);
    for (const item of foundation.bootstrapSpecification.checklistItems) {
      if (!excludedSet.has(item.stepId)) {
        issues.push({
          code: 'OPERATOR_SEED_TASK_IN_STORY_SET',
          severity: 'error',
          message: `Operator seed checklist step '${item.stepId}' must be explicitly excluded in excludedOperatorSeedTaskIds`,
          refId: item.stepId
        });
      }
      for (const slice of plan.slices) {
        if (
          slice.sliceKey === item.stepId ||
          slice.title.includes(item.stepId) ||
          slice.objective.includes(item.stepId)
        ) {
          issues.push({
            code: 'OPERATOR_SEED_TASK_IN_STORY_SET',
            severity: 'error',
            message: `Operator seed checklist step '${item.stepId}' must not be assigned to executable slice '${slice.sliceKey}'`,
            sliceKey: slice.sliceKey,
            refId: item.stepId
          });
        }
      }
    }

    // Greenfield foundation slices & ordering
    if (
      foundation.planningMode === 'greenfield-foundation' &&
      foundation.foundationWorkPlan.executableFoundationStories.length > 0
    ) {
      const foundationSlices = plan.slices.filter((s) => s.sliceKind === 'foundation');
      const foundByExecKey = new Map<string, EpicStorySliceSpec>();
      for (const fs of foundationSlices) {
        if (fs.postSeedOnly !== true) {
          issues.push({
            code: 'MISSING_ARCHITECTURE_TRACEABILITY',
            severity: 'error',
            message: `Greenfield foundation slice '${fs.sliceKey}' must declare postSeedOnly: true`,
            sliceKey: fs.sliceKey
          });
        }
        const execKey = fs.architectureTraceability?.executableFoundationStoryKey;
        if (execKey) {
          foundByExecKey.set(execKey, fs);
        }
      }

      for (const execStory of foundation.foundationWorkPlan.executableFoundationStories) {
        const matched = foundByExecKey.get(execStory.storyKey);
        if (!matched) {
          issues.push({
            code: 'MISSING_FOUNDATION_SLICE',
            severity: 'error',
            message: `Executable foundation story '${execStory.storyKey}' from approved ArchitectureFoundation is missing from the story set`,
            refId: execStory.storyKey
          });
        } else {
          // Verify foundation slice precedes consumer slices in plan order and has no consumer prereqs
          const matchedIndex = plan.slices.findIndex((s) => s.sliceKey === matched.sliceKey);
          for (const prereqKey of matched.prerequisiteSliceKeys) {
            const prereq = sliceByKey.get(prereqKey);
            if (prereq && prereq.sliceKind !== 'foundation') {
              issues.push({
                code: 'FOUNDATION_ORDERING_VIOLATION',
                severity: 'error',
                message: `Foundation slice '${matched.sliceKey}' cannot depend on non-foundation consumer slice '${prereq.sliceKey}'`,
                sliceKey: matched.sliceKey
              });
            }
          }
          for (let i = 0; i < matchedIndex; i++) {
            const earlier = plan.slices[i]!;
            if (
              earlier.sliceKind !== 'foundation' &&
              earlier.architectureTraceability?.boundedContextKey === execStory.boundedContextKey
            ) {
              issues.push({
                code: 'FOUNDATION_ORDERING_VIOLATION',
                severity: 'error',
                message: `Consumer slice '${earlier.sliceKey}' appears before foundation slice '${matched.sliceKey}' for bounded context '${execStory.boundedContextKey}'`,
                sliceKey: earlier.sliceKey
              });
            }
          }
        }
      }
    }

    // Speculative ceremony check for brownfield / lightweight CRUD
    if (profileKind === 'lightweight-layered' || profileKind === 'preserve-existing') {
      const hasFoundationSlices = plan.slices.some((s) => s.sliceKind === 'foundation');
      if (
        hasFoundationSlices &&
        foundation.foundationWorkPlan.executableFoundationStories.length === 0
      ) {
        issues.push({
          code: 'SPECULATIVE_ARCHITECTURE_CEREMONY',
          severity: 'error',
          message: `Profile '${profileKind}' does not require greenfield foundation slices when no executable foundation stories are specified`
        });
      }
    }
  }

  // Architecture traceability & premature microservices check
  if (policy) {
    const allowMicroservices = hasApprovedMicroserviceException(context.activePolicyExceptions);
    for (const slice of plan.slices) {
      if (!slice.architectureTraceability) {
        issues.push({
          code: 'MISSING_ARCHITECTURE_TRACEABILITY',
          severity: 'error',
          message: `Slice '${slice.sliceKey}' is missing architectureTraceability`,
          sliceKey: slice.sliceKey,
          storyId: slice.storyId
        });
      } else {
        if (slice.architectureTraceability.policyRevisionId !== policy.id) {
          issues.push({
            code: 'MISSING_ARCHITECTURE_TRACEABILITY',
            severity: 'error',
            message: `Slice '${slice.sliceKey}' architectureTraceability.policyRevisionId does not match pinned policy '${policy.id}'`,
            sliceKey: slice.sliceKey,
            storyId: slice.storyId
          });
        }
        if (
          foundation &&
          slice.architectureTraceability.architectureFoundationRevisionId !== foundation.id
        ) {
          issues.push({
            code: 'MISSING_ARCHITECTURE_TRACEABILITY',
            severity: 'error',
            message: `Slice '${slice.sliceKey}' architectureTraceability.architectureFoundationRevisionId does not match pinned foundation '${foundation.id}'`,
            sliceKey: slice.sliceKey,
            storyId: slice.storyId
          });
        }
      }

      if (
        (topology === 'modular-monolith' || topology === 'single-service') &&
        !allowMicroservices &&
        (MICROSERVICE_SLICE_REGEX.test(slice.objective) ||
          MICROSERVICE_SLICE_REGEX.test(slice.title))
      ) {
        issues.push({
          code: 'PREMATURE_MICROSERVICES_SLICE',
          severity: 'error',
          message: `Slice '${slice.sliceKey}' proposes microservice/separate-service slicing under '${topology}' topology without an approved ArchitecturePolicyException`,
          sliceKey: slice.sliceKey,
          storyId: slice.storyId
        });
      }
    }
  }

  // 6. External design / UI contract mapping
  const visual = context.visualIntentContract;
  const designPolicy = evaluateDesignBranchPolicy({
    mode: context.designBranchMode,
    required: false
  });
  if (designPolicy.isDesignActive && visual && visual.screens.length > 0) {
    const validAssetHashes = new Set<string>();
    const expectedStatesByScreen = new Map<string, Set<string>>();

    for (const screen of visual.screens) {
      const stateSet = new Set<string>();
      for (const st of screen.states) {
        if (st.coverageStatus !== 'not-applicable') {
          stateSet.add(st.stateLabel);
        }
      }
      expectedStatesByScreen.set(screen.screenId, stateSet);
      for (const ref of screen.sourceReferences) {
        validAssetHashes.add(ref.contentHash);
      }
    }
    for (const asset of visual.referenceOnlyAssets) {
      validAssetHashes.add(asset.contentHash);
    }

    const coveredStatesByScreen = new Map<string, Set<string>>();
    for (const slice of plan.slices) {
      const isUiSlice = slice.sliceKind === 'ui-capability' || slice.uiDesignRefs !== undefined;
      if (!isUiSlice) continue;

      if (!slice.uiDesignRefs) {
        issues.push({
          code: 'MISSING_DESIGN_CONTRACT_REFS',
          severity: 'error',
          message: `UI slice '${slice.sliceKey}' must include uiDesignRefs pinning the approved visual intent contract`,
          sliceKey: slice.sliceKey,
          storyId: slice.storyId
        });
        continue;
      }

      if (
        slice.uiDesignRefs.designAuthorityDisclaimer !== 'visual-intent-only-not-business-authority'
      ) {
        issues.push({
          code: 'DESIGN_AUTHORITY_VIOLATION',
          severity: 'error',
          message: `UI slice '${slice.sliceKey}' must declare visual-intent-only-not-business-authority`,
          sliceKey: slice.sliceKey
        });
      }

      if (
        slice.uiDesignRefs.visualIntentContractRevisionId !== visual.id ||
        slice.uiDesignRefs.visualIntentContractDigest !== visual.contractContentDigest
      ) {
        issues.push({
          code: 'INVALID_DESIGN_REF',
          severity: 'error',
          message: `UI slice '${slice.sliceKey}' references stale or mismatched visualIntentContractRevisionId/digest`,
          sliceKey: slice.sliceKey
        });
      }

      for (const sr of slice.uiDesignRefs.screenRefs) {
        if (!expectedStatesByScreen.has(sr.screenId)) {
          issues.push({
            code: 'INVALID_DESIGN_REF',
            severity: 'error',
            message: `UI slice '${slice.sliceKey}' references unknown screenId '${sr.screenId}'`,
            sliceKey: slice.sliceKey,
            refId: sr.screenId
          });
          continue;
        }
        for (const h of sr.assetHashes) {
          if (validAssetHashes.size > 0 && !validAssetHashes.has(h)) {
            issues.push({
              code: 'INVALID_DESIGN_REF',
              severity: 'error',
              message: `UI slice '${slice.sliceKey}' references unknown assetHash '${h}'`,
              sliceKey: slice.sliceKey,
              refId: h
            });
          }
        }
        const coveredSet = coveredStatesByScreen.get(sr.screenId) ?? new Set<string>();
        for (const stateLabel of sr.coveredStates) {
          const key = `${sr.screenId}::${stateLabel}`;
          const existingOwner = screenStateToSlice.get(key);
          if (existingOwner && existingOwner !== slice.sliceKey) {
            issues.push({
              code: 'UI_SCREEN_STATE_OVERLAP',
              severity: 'error',
              message: `Screen '${sr.screenId}' state '${stateLabel}' is duplicated across slices '${existingOwner}' and '${slice.sliceKey}'`,
              sliceKey: slice.sliceKey,
              refId: key
            });
          } else {
            screenStateToSlice.set(key, slice.sliceKey);
          }
          coveredSet.add(stateLabel);
        }
        coveredStatesByScreen.set(sr.screenId, coveredSet);
      }
    }

    for (const [screenId, expectedStates] of expectedStatesByScreen.entries()) {
      const covered = coveredStatesByScreen.get(screenId);
      if (!covered) {
        issues.push({
          code: 'UNMAPPED_UI_SCREEN_OR_STATE',
          severity: 'error',
          message: `Applicable UI screen '${screenId}' is not mapped to any UI slice`,
          refId: screenId
        });
      } else {
        for (const st of expectedStates) {
          if (!covered.has(st)) {
            issues.push({
              code: 'UNMAPPED_UI_SCREEN_OR_STATE',
              severity: 'error',
              message: `Applicable UI screen '${screenId}' state '${st}' is not covered by any UI slice`,
              refId: `${screenId}::${st}`
            });
          }
        }
      }
    }
  }

  return Object.freeze({
    isValid: issues.every((i) => i.severity !== 'error'),
    issues: Object.freeze(issues),
    validatedAt: context.validatedAt
  });
}

export function computeStorySetCoverageReport(
  inScopeRequirementRevisionIds: readonly RequirementRevisionId[],
  plan: EpicDecompositionPlan,
  visualIntentContract?: EpicVisualIntentContractRevision
): StorySetCoverageReport {
  const inScopeSet = new Set<string>(inScopeRequirementRevisionIds);
  const assignedSet = new Set<RequirementRevisionId>();
  const expansionSet = new Set<RequirementRevisionId>();
  const reqToSlices = new Map<string, EpicStorySliceSpec[]>();

  for (const slice of plan.slices) {
    for (const reqId of slice.requirementRevisionIds) {
      if (!inScopeSet.has(reqId)) {
        expansionSet.add(reqId);
      } else {
        assignedSet.add(reqId);
        const list = reqToSlices.get(reqId) ?? [];
        list.push(slice);
        reqToSlices.set(reqId, list);
      }
    }
  }

  const uncovered = inScopeRequirementRevisionIds.filter((id) => !assignedSet.has(id));
  const overlapping: RequirementRevisionId[] = [];
  for (const [reqId, slices] of reqToSlices.entries()) {
    if (slices.length > 1) {
      const allowed =
        slices.length === 2 && canShareFoundationalRequirement(slices[0]!, slices[1]!);
      if (!allowed) {
        overlapping.push(reqId as RequirementRevisionId);
      }
    }
  }

  const coveredUiScreensSet = new Set<string>();
  const coveredStatesByScreen = new Map<string, Set<string>>();
  for (const slice of plan.slices) {
    for (const sr of slice.uiDesignRefs?.screenRefs ?? []) {
      coveredUiScreensSet.add(sr.screenId);
      const set = coveredStatesByScreen.get(sr.screenId) ?? new Set<string>();
      for (const st of sr.coveredStates) {
        set.add(st);
      }
      coveredStatesByScreen.set(sr.screenId, set);
    }
  }

  const uncoveredUiScreens: string[] = [];
  const uncoveredUiStates: string[] = [];
  if (visualIntentContract) {
    for (const screen of visualIntentContract.screens) {
      const covered = coveredStatesByScreen.get(screen.screenId);
      if (!covered) {
        uncoveredUiScreens.push(screen.screenId);
      } else {
        for (const st of screen.states) {
          if (st.coverageStatus !== 'not-applicable' && !covered.has(st.stateLabel)) {
            uncoveredUiStates.push(`${screen.screenId}::${st.stateLabel}`);
          }
        }
      }
    }
  }

  const total = inScopeRequirementRevisionIds.length;
  const coveragePercentage = total === 0 ? 100 : Math.round((assignedSet.size / total) * 100);

  return Object.freeze({
    inScopeRequirementRevisionIds: Object.freeze([...inScopeRequirementRevisionIds].sort()),
    assignedRequirementRevisionIds: Object.freeze([...assignedSet].sort()),
    uncoveredRequirementRevisionIds: Object.freeze([...uncovered].sort()),
    silentScopeExpansionIds: Object.freeze([...expansionSet].sort()),
    overlappingRequirementIds: Object.freeze([...overlapping].sort()),
    coveredUiScreens: Object.freeze([...coveredUiScreensSet].sort()),
    uncoveredUiScreens: Object.freeze(uncoveredUiScreens.sort()),
    uncoveredUiStates: Object.freeze(uncoveredUiStates.sort()),
    coveragePercentage,
    isComplete:
      uncovered.length === 0 &&
      expansionSet.size === 0 &&
      uncoveredUiScreens.length === 0 &&
      uncoveredUiStates.length === 0
  });
}

export function validateEpicStorySet(
  revision: Pick<EpicStorySetRevision, 'pinnedInputs' | 'decompositionPlan' | 'stagedStories'>,
  context: StorySetValidationContext
): StorySetValidationReport {
  const planReport = validateEpicDecompositionPlan(revision.decompositionPlan, context);
  const issues: StorySetValidationIssue[] = [...planReport.issues];
  const thresholds: StorySetSizingThresholds = {
    ...DEFAULT_STORY_SET_SIZING_THRESHOLDS,
    ...(context.sizingThresholds ?? {})
  };

  const stagedBySlice = new Map<string, StagedCompiledStory>();
  for (const st of revision.stagedStories) {
    stagedBySlice.set(st.sliceKey, st);
  }

  for (const slice of revision.decompositionPlan.slices) {
    const staged = stagedBySlice.get(slice.sliceKey);
    if (!staged) {
      issues.push({
        code: 'PARTIAL_OR_INVALID_STORY_SET',
        severity: 'error',
        message: `Slice '${slice.sliceKey}' has no staged compiled story`,
        sliceKey: slice.sliceKey,
        storyId: slice.storyId
      });
      continue;
    }

    if (staged.storyId !== slice.storyId) {
      issues.push({
        code: 'PARTIAL_OR_INVALID_STORY_SET',
        severity: 'error',
        message: `Staged storyId '${staged.storyId}' does not match slice storyId '${slice.storyId}'`,
        sliceKey: slice.sliceKey,
        storyId: slice.storyId
      });
    }

    const expectedDigest = computeSliceInputDigest(slice, revision.pinnedInputs);
    if (staged.sliceInputDigest !== expectedDigest) {
      issues.push({
        code: 'PARTIAL_OR_INVALID_STORY_SET',
        severity: 'error',
        message: `Staged story for slice '${slice.sliceKey}' has stale sliceInputDigest`,
        sliceKey: slice.sliceKey,
        storyId: slice.storyId
      });
    }

    if (staged.status !== 'generated' || !staged.story || staged.validationErrors.length > 0) {
      issues.push({
        code: 'PARTIAL_OR_INVALID_STORY_SET',
        severity: 'error',
        message: `Staged story for slice '${slice.sliceKey}' is in status '${staged.status}' with ${staged.validationErrors.length} validation error(s)`,
        sliceKey: slice.sliceKey,
        storyId: slice.storyId
      });
      continue;
    }

    const sliceReqs = new Set(slice.requirementRevisionIds);
    const storyReqs = new Set(staged.story.requirementRevisionIds);
    if (sliceReqs.size !== storyReqs.size || !isSubset(sliceReqs, storyReqs)) {
      issues.push({
        code: 'SLICE_REQUIREMENT_MISMATCH',
        severity: 'error',
        message: `Generated story '${staged.storyId}' declared requirements do not exactly match slice '${slice.sliceKey}'`,
        sliceKey: slice.sliceKey,
        storyId: staged.storyId
      });
    }

    if (staged.story.scenarios.length > thresholds.maxScenariosPerStory) {
      issues.push({
        code: 'OVERSIZED_SLICE',
        severity: 'error',
        message: `Generated story '${staged.storyId}' has ${staged.story.scenarios.length} scenarios (max ${thresholds.maxScenariosPerStory})`,
        sliceKey: slice.sliceKey,
        storyId: staged.storyId
      });
    }

    if (
      staged.normativeContentHash &&
      staged.story.normativeContentHash &&
      staged.normativeContentHash !== staged.story.normativeContentHash
    ) {
      issues.push({
        code: 'PARTIAL_OR_INVALID_STORY_SET',
        severity: 'error',
        message: `Generated story '${staged.storyId}' normativeContentHash mismatch`,
        sliceKey: slice.sliceKey,
        storyId: staged.storyId
      });
    }

    if (staged.story.richSpecification) {
      const richRes = validateStoryRichSpecification(staged.story, {
        isUiStory: slice.sliceKind === 'ui-capability' || Boolean(slice.uiDesignRefs),
        architecturePolicy: context.architecturePolicy,
        activePolicyExceptions: context.activePolicyExceptions,
        architectureFoundation: context.architectureFoundation,
        visualIntentContract: context.visualIntentContract,
        excludedOperatorSeedTaskIds: revision.decompositionPlan.excludedOperatorSeedTaskIds
      });
      for (const issue of richRes.issues) {
        issues.push({
          code: issue.code,
          severity: issue.severity,
          message: issue.message,
          sliceKey: slice.sliceKey,
          storyId: staged.storyId
        });
      }
    }
  }

  const generatedStories: Story[] = revision.stagedStories
    .filter((s): s is StagedCompiledStory & { story: Story } => Boolean(s.story))
    .map((s) => s.story);
  if (generatedStories.length > 0) {
    const depValidation = validateStoryDependencies(generatedStories, {
      excludedOperatorSeedTaskIds: revision.decompositionPlan.excludedOperatorSeedTaskIds
    });
    if (!depValidation.isValid) {
      for (const err of depValidation.errors) {
        issues.push({
          code: 'INVALID_STORY_DEPENDENCY_GRAPH',
          severity: 'error',
          message: err
        });
      }
    }
  }

  return Object.freeze({
    isValid: issues.every((i) => i.severity !== 'error'),
    issues: Object.freeze(issues),
    validatedAt: context.validatedAt
  });
}

export function evaluateEpicStorySetStaleness(
  revision: EpicStorySetRevision,
  liveInputs: EpicStorySetLiveInputs
): EpicStorySetStalenessResult {
  const reasons: string[] = [];
  const p = revision.pinnedInputs;

  if (
    liveInputs.approvedBaselineId !== undefined &&
    liveInputs.approvedBaselineId !== p.approvedBaselineId
  ) {
    reasons.push(
      `Approved baseline changed from '${p.approvedBaselineId}' to '${liveInputs.approvedBaselineId}'`
    );
  }
  if (
    liveInputs.approvedBaselineDigest !== undefined &&
    liveInputs.approvedBaselineDigest !== p.approvedBaselineDigest
  ) {
    reasons.push('Approved baseline content digest changed');
  }
  if (
    liveInputs.behavioralSpecRevisionId !== undefined &&
    liveInputs.behavioralSpecRevisionId !== p.behavioralSpecRevisionId
  ) {
    reasons.push(
      p.behavioralSpecRevisionId
        ? `Behavioral spec revision changed from '${p.behavioralSpecRevisionId}' to '${liveInputs.behavioralSpecRevisionId}'`
        : `Behavioral spec revision '${liveInputs.behavioralSpecRevisionId}' was added after story set compilation`
    );
  }
  if (
    liveInputs.behavioralSpecDigest !== undefined &&
    liveInputs.behavioralSpecDigest !== p.behavioralSpecDigest
  ) {
    reasons.push('Behavioral spec digest changed');
  }
  if (
    liveInputs.architecturePolicyRevisionId !== undefined &&
    liveInputs.architecturePolicyRevisionId !== p.architecturePolicyRevisionId
  ) {
    reasons.push(
      p.architecturePolicyRevisionId
        ? `Architecture policy revision changed from '${p.architecturePolicyRevisionId}' to '${liveInputs.architecturePolicyRevisionId}'`
        : `Architecture policy revision '${liveInputs.architecturePolicyRevisionId}' was added after story set compilation`
    );
  }
  if (
    liveInputs.architecturePolicyDigest !== undefined &&
    liveInputs.architecturePolicyDigest !== p.architecturePolicyDigest
  ) {
    reasons.push('Architecture policy digest changed');
  }
  if (
    liveInputs.effectivePolicyDigest !== undefined &&
    liveInputs.effectivePolicyDigest !== p.effectivePolicyDigest
  ) {
    reasons.push('Effective architecture policy or approved exceptions changed');
  }
  if (liveInputs.approvedExceptionDigests !== undefined) {
    const pinnedExceptions = [...p.approvedExceptionRefs.map((e) => e.exceptionDigest)].sort();
    const liveExceptions = [...liveInputs.approvedExceptionDigests].sort();
    if (
      pinnedExceptions.length !== liveExceptions.length ||
      pinnedExceptions.some((d, idx) => d !== liveExceptions[idx])
    ) {
      reasons.push('Approved architecture policy exceptions changed');
    }
  }
  if (
    liveInputs.architectureFoundationRevisionId !== undefined &&
    liveInputs.architectureFoundationRevisionId !== p.architectureFoundationRevisionId
  ) {
    reasons.push(
      p.architectureFoundationRevisionId
        ? `Architecture foundation revision changed from '${p.architectureFoundationRevisionId}' to '${liveInputs.architectureFoundationRevisionId}'`
        : `Architecture foundation revision '${liveInputs.architectureFoundationRevisionId}' was added after story set compilation`
    );
  }
  if (
    liveInputs.architectureFoundationDigest !== undefined &&
    liveInputs.architectureFoundationDigest !== p.architectureFoundationDigest
  ) {
    reasons.push('Architecture foundation digest changed');
  }
  if (
    liveInputs.sharedSolutionDesignRevisionId !== undefined &&
    liveInputs.sharedSolutionDesignRevisionId !== p.sharedSolutionDesignRevisionId
  ) {
    reasons.push(
      p.sharedSolutionDesignRevisionId
        ? `Shared solution design revision changed from '${p.sharedSolutionDesignRevisionId}' to '${liveInputs.sharedSolutionDesignRevisionId}'`
        : `Shared solution design revision '${liveInputs.sharedSolutionDesignRevisionId}' was added after story set compilation`
    );
  }
  if (
    liveInputs.sharedSolutionDesignDigest !== undefined &&
    liveInputs.sharedSolutionDesignDigest !== p.sharedSolutionDesignDigest
  ) {
    reasons.push('Shared solution design digest changed');
  }
  if (
    liveInputs.visualIntentContractRevisionId !== undefined &&
    liveInputs.visualIntentContractRevisionId !== p.visualIntentContractRevisionId
  ) {
    reasons.push(
      p.visualIntentContractRevisionId
        ? `Visual intent contract revision changed from '${p.visualIntentContractRevisionId}' to '${liveInputs.visualIntentContractRevisionId}'`
        : `Visual intent contract revision '${liveInputs.visualIntentContractRevisionId}' was added after story set compilation`
    );
  }
  if (
    liveInputs.visualIntentContractDigest !== undefined &&
    liveInputs.visualIntentContractDigest !== p.visualIntentContractDigest
  ) {
    reasons.push('Visual intent contract digest changed');
  }
  if (
    liveInputs.conditionalArtifactPlanRevisionId !== undefined &&
    liveInputs.conditionalArtifactPlanRevisionId !== p.conditionalArtifactPlanRevisionId
  ) {
    reasons.push(
      p.conditionalArtifactPlanRevisionId
        ? `Conditional artifact plan revision changed from '${p.conditionalArtifactPlanRevisionId}' to '${liveInputs.conditionalArtifactPlanRevisionId}'`
        : `Conditional artifact plan revision '${liveInputs.conditionalArtifactPlanRevisionId}' was added after story set compilation`
    );
  }
  if (
    liveInputs.conditionalArtifactPlanDigest !== undefined &&
    liveInputs.conditionalArtifactPlanDigest !== p.conditionalArtifactPlanDigest
  ) {
    reasons.push('Conditional artifact plan digest changed');
  }
  if (
    liveInputs.repositoryCommitSha !== undefined &&
    liveInputs.repositoryCommitSha !== p.repositoryCommitSha
  ) {
    reasons.push(
      p.repositoryCommitSha
        ? `Repository commit changed from '${p.repositoryCommitSha}' to '${liveInputs.repositoryCommitSha}'`
        : `Repository commit '${liveInputs.repositoryCommitSha}' was added after story set compilation`
    );
  }

  if (
    revision.promotedStorySnapshots &&
    revision.promotedStorySnapshots.length > 0 &&
    liveInputs.promotedStoryLiveStates
  ) {
    const liveById = new Map(
      liveInputs.promotedStoryLiveStates.map((s) => [s.storyId as string, s])
    );
    for (const snap of revision.promotedStorySnapshots) {
      const live = liveById.get(snap.storyId);
      if (
        !live ||
        !live.exists ||
        live.version !== snap.version ||
        live.normativeContentHash !== snap.normativeContentHash
      ) {
        reasons.push(
          `Promoted story '${snap.storyId}' was modified after approval (version/normativeContentHash changed)`
        );
      }
    }
  }

  return Object.freeze({
    isStale: reasons.length > 0,
    staleReasons: Object.freeze(reasons)
  });
}

export function evaluateEpicStorySetReadiness(
  revision: EpicStorySetRevision | undefined,
  staleness: EpicStorySetStalenessResult
): EpicStorySetReadinessResult {
  if (!revision) {
    return Object.freeze({
      exists: false,
      isApproved: false,
      isStale: false,
      staleReasons: Object.freeze([]),
      isPartialOrInvalid: false,
      uncoveredCount: 0,
      hasOverlapOrOversized: false,
      blockerMessages: Object.freeze(['Epic story set has not been compiled'])
    });
  }

  const isStale = revision.status === 'STALE' || staleness.isStale;
  const staleReasons =
    revision.staleReasons.length > 0 ? revision.staleReasons : staleness.staleReasons;
  const isApproved = revision.status === 'APPROVED' && revision.promotionStatus === 'promoted';
  const uncoveredCount = revision.coverageReport.uncoveredRequirementRevisionIds.length;
  const hasOverlapOrOversized = revision.validationReport.issues.some(
    (i) =>
      i.code === 'REQUIREMENT_OVERLAP' ||
      i.code === 'UI_SCREEN_STATE_OVERLAP' ||
      i.code === 'OVERSIZED_SLICE' ||
      i.code === 'DUPLICATE_SLICE_OBJECTIVE'
  );
  const isPartialOrInvalid =
    !revision.validationReport.isValid ||
    revision.stagedStories.some((s) => s.status !== 'generated' || s.validationErrors.length > 0);

  const blockerMessages = revision.validationReport.issues
    .filter((i) => i.severity === 'error')
    .map((i) => i.message);

  return Object.freeze({
    exists: true,
    isApproved,
    isStale,
    staleReasons: Object.freeze([...staleReasons]),
    isPartialOrInvalid,
    uncoveredCount,
    hasOverlapOrOversized,
    blockerMessages: Object.freeze(blockerMessages)
  });
}
