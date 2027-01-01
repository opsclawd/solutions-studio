import type {
  ArchitecturePolicyException,
  ArchitecturePolicyRevision
} from '../architecture-policy/index.js';
import type { RequirementRevision } from '../requirements/RequirementRevision.js';
import type { RequirementsBaseline } from '../requirements/RequirementsBaseline.js';
import type { Story } from '../requirements/Story.js';
import { validateStoryRichSpecification } from '../requirements/StoryAcceptanceCriteriaValidator.js';
import { buildStoryDependencyGraph } from '../requirements/StoryDependencyGraph.js';
import { evaluateStoryReadiness } from '../requirements/StoryReadiness.js';
import type { RequirementRevisionId, StoryId } from '../requirements/ids.js';
import { evaluateDesignBranchPolicy } from './DesignBranchPolicy.js';
import type { EpicArchitectureFoundationRevision } from './EpicArchitectureFoundation.js';
import type { EpicBehavioralSpecRevision } from './EpicBehavioralSpec.js';
import type {
  ArchitecturePolicyExceptionRef,
  EpicDesignBranchMode,
  PinnedDecisionRevisionRef
} from './EpicCompilationManifest.js';
import type { EpicCompilationTarget } from './EpicCompilationTarget.js';
import type { EpicConditionalArtifactPlanRevision } from './EpicConditionalArtifactPlan.js';
import type { EpicIndependentReview } from './EpicIndependentReview.js';
import type { EpicSharedSolutionDesignRevision } from './EpicSharedSolutionDesign.js';
import type { EpicStorySetRevision } from './EpicStorySet.js';
import type { EpicVisualIntentContractRevision } from './EpicVisualIntentContract.js';
import {
  identifyTerminalStoryIds,
  type EpicAcceptanceContractRevision,
  type FinalIntegrationStorySpec
} from './EpicAcceptanceContract.js';

export interface AcceptanceContractValidationIssue {
  readonly code: string;
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly field?: string;
}

export interface AcceptanceContractValidationResult {
  readonly isValid: boolean;
  readonly issues: readonly AcceptanceContractValidationIssue[];
  readonly terminalStoryIds: readonly StoryId[];
  readonly uncoveredVisualScreens: readonly string[];
  readonly uncoveredVisualStates: readonly string[];
}

export interface ValidateAcceptanceContractContext {
  readonly baseline?: RequirementsBaseline;
  readonly requirementRevisions: readonly RequirementRevision[];
  readonly inScopeRequirementRevisionIds: readonly RequirementRevisionId[];
  readonly implementationStories: readonly Story[];
  readonly excludedOperatorSeedTaskIds?: readonly string[];
  readonly architecturePolicy?: ArchitecturePolicyRevision;
  readonly effectivePolicyDigest?: string;
  readonly activePolicyExceptions?: readonly ArchitecturePolicyException[];
  readonly architectureFoundation?: EpicArchitectureFoundationRevision;
  readonly behavioralSpec?: EpicBehavioralSpecRevision;
  readonly sharedSolutionDesign?: EpicSharedSolutionDesignRevision;
  readonly visualIntentContract?: EpicVisualIntentContractRevision;
  readonly conditionalArtifactPlan?: EpicConditionalArtifactPlanRevision;
  readonly storySet?: EpicStorySetRevision;
  readonly independentReview?: EpicIndependentReview;
  readonly compilationTarget: EpicCompilationTarget;
}

const FENCED_CODE_BLOCK_REGEX = /```[\s\S]*?```/;
const COMPLETION_ONLY_AC_REGEX =
  /^(?:all\s+(?:stories|tasks|tickets)\s+(?:are\s+)?(?:done|completed?|finished)|epic\s+(?:is\s+)?(?:done|completed?|finished)|stories\s+completed?)\.?$/i;
const HUMAN_SIGNOFF_AC_REGEX =
  /\b(?:founder\s+(?:approves?|signs?\s*off)|human\s+(?:approves?|signs?\s*off|visual\s+approval|sign-off)|manual\s+(?:sign-off|approval\s+only)|qa\s+team\s+signs?\s*off)\b/i;
const GATE_EXECUTION_CLAIM_REGEX =
  /\b(?:ci\s+gates?\s+(?:already\s+)?(?:passed|executed)\s+in\s+studio|studio\s+(?:ran|executed)\s+(?:the\s+)?(?:ci|tests?|build|lint))\b/i;

function checkTextSafety(
  text: string,
  field: string,
  issues: AcceptanceContractValidationIssue[]
): void {
  if (FENCED_CODE_BLOCK_REGEX.test(text)) {
    issues.push({
      code: 'FORBIDDEN_IMPLEMENTATION_CODE_IN_PLANNING',
      severity: 'error',
      field,
      message: `Planning output '${field}' must not contain fenced implementation code blocks`
    });
  }
  if (COMPLETION_ONLY_AC_REGEX.test(text.trim())) {
    issues.push({
      code: 'COMPLETION_ONLY_ACCEPTANCE_CRITERION',
      severity: 'error',
      field,
      message: `Acceptance criterion '${field}' must verify executable epic behavior, not mere story completion`
    });
  }
  if (HUMAN_SIGNOFF_AC_REGEX.test(text)) {
    issues.push({
      code: 'HUMAN_SIGNOFF_AS_VERIFICATION',
      severity: 'error',
      field,
      message: `Acceptance criterion '${field}' must specify code/test verification work, not human sign-off`
    });
  }
}

export function validateFinalIntegrationStory(
  finalSpec: FinalIntegrationStorySpec,
  context: ValidateAcceptanceContractContext
): {
  readonly issues: readonly AcceptanceContractValidationIssue[];
  readonly terminalStoryIds: readonly StoryId[];
} {
  const issues: AcceptanceContractValidationIssue[] = [];
  const baselineId = context.baseline?.id ?? finalSpec.story.baselineId;

  // 1. Build implementation graph to identify relevant terminal stories
  const implGraph = buildStoryDependencyGraph({
    baselineId,
    stories: context.implementationStories,
    strict: false,
    requireRationale: true,
    excludedOperatorSeedTaskIds: context.excludedOperatorSeedTaskIds,
    createdAt: finalSpec.story.createdAt
  });

  if (!implGraph.validation.isValid) {
    issues.push({
      code: 'IMPLEMENTATION_STORY_GRAPH_INVALID',
      severity: 'error',
      field: 'implementationStories',
      message: `Implementation story dependency graph is invalid: ${implGraph.validation.errors.join('; ')}`
    });
  }

  const terminalStoryIds = identifyTerminalStoryIds(
    implGraph,
    context.excludedOperatorSeedTaskIds ?? []
  );

  if (terminalStoryIds.length === 0 && context.implementationStories.length > 0) {
    issues.push({
      code: 'NO_TERMINAL_IMPLEMENTATION_STORIES',
      severity: 'error',
      field: 'finalIntegrationStory.terminalPrerequisiteStoryIds',
      message: 'Could not identify any terminal implementation story (cyclic or empty graph)'
    });
  }

  // 2. Verify final integration story depends on every relevant terminal story
  const declaredDeps = new Set<StoryId>(finalSpec.story.dependencies);
  const linkByStory = new Map(finalSpec.prerequisiteLinks.map((l) => [l.storyId, l]));

  for (const termId of terminalStoryIds) {
    if (!declaredDeps.has(termId)) {
      issues.push({
        code: 'FINAL_INTEGRATION_MISSING_TERMINAL_DEPENDENCY',
        severity: 'error',
        field: 'finalIntegrationStory.story.dependencies',
        message: `Final integration story must depend on terminal story '${termId}'`
      });
    }
    const link = linkByStory.get(termId);
    if (!link || link.rationale.trim().length < 10) {
      issues.push({
        code: 'FINAL_INTEGRATION_MISSING_PREREQUISITE_RATIONALE',
        severity: 'error',
        field: 'finalIntegrationStory.prerequisiteLinks',
        message: `Final integration story must declare substantive prerequisite rationale for terminal story '${termId}'`
      });
    }
  }

  // 3. Validate combined graph (implementationStories + [finalIntegrationStory])
  const combinedStories = [...context.implementationStories, finalSpec.story];
  const combinedGraph = buildStoryDependencyGraph({
    baselineId,
    stories: combinedStories,
    strict: false,
    requireRationale: true,
    excludedOperatorSeedTaskIds: context.excludedOperatorSeedTaskIds,
    createdAt: finalSpec.story.createdAt
  });

  if (!combinedGraph.validation.isValid || combinedGraph.hasCycles) {
    issues.push({
      code: 'COMBINED_STORY_GRAPH_INVALID',
      severity: 'error',
      field: 'finalIntegrationStory.combinedExecutionOrder',
      message: `Combined epic story graph is invalid or cyclic: ${combinedGraph.validation.errors.join('; ')}`
    });
  }

  // Verify combinedExecutionOrder places finalIntegrationStory last
  const expectedLast = finalSpec.story.id;
  if (
    finalSpec.combinedExecutionOrder.length !== combinedStories.length ||
    finalSpec.combinedExecutionOrder[finalSpec.combinedExecutionOrder.length - 1] !== expectedLast
  ) {
    issues.push({
      code: 'FINAL_INTEGRATION_NOT_TERMINAL_IN_ORDER',
      severity: 'error',
      field: 'finalIntegrationStory.combinedExecutionOrder',
      message: `Final integration story '${expectedLast}' must be the final entry in combinedExecutionOrder`
    });
  }

  // 4. Validate Story Readiness & Rich Specification
  const isUiEpic = Boolean(
    context.visualIntentContract && context.visualIntentContract.applicability === 'applicable'
  );
  const richResult = validateStoryRichSpecification(finalSpec.story, {
    isUiStory: isUiEpic,
    architecturePolicy: context.architecturePolicy,
    activePolicyExceptions: context.activePolicyExceptions,
    architectureFoundation: context.architectureFoundation,
    visualIntentContract: context.visualIntentContract,
    excludedOperatorSeedTaskIds: context.excludedOperatorSeedTaskIds
  });

  for (const richIssue of richResult.issues) {
    if (richIssue.severity === 'error') {
      issues.push({
        code: `FINAL_STORY_RICH_AC_${richIssue.code}`,
        severity: 'error',
        field: richIssue.field,
        message: richIssue.message
      });
    }
  }

  const readinessReport = evaluateStoryReadiness(
    {
      story: finalSpec.story,
      baseline: context.baseline,
      requirementRevisions: context.requirementRevisions,
      baselineStoryIds: combinedStories.map((s) => s.id),
      baselineStories: combinedStories,
      isUiStory: isUiEpic,
      architecturePolicy: context.architecturePolicy,
      activePolicyExceptions: context.activePolicyExceptions,
      architectureFoundation: context.architectureFoundation,
      visualIntentContract: context.visualIntentContract,
      excludedOperatorSeedTaskIds: context.excludedOperatorSeedTaskIds
    },
    {
      requireRichAcceptanceCriteria: true,
      requireArchitectureAc: Boolean(context.architecturePolicy),
      requireVisualAcForUi: isUiEpic,
      requireDependencyRationale: true
    }
  );

  if (!readinessReport.isReady) {
    for (const failure of readinessReport.failures) {
      issues.push({
        code: `FINAL_STORY_READINESS_${failure.ruleId.toUpperCase()}`,
        severity: 'error',
        field: 'finalIntegrationStory.story',
        message: failure.message
      });
    }
  }

  // 5. Reject completion-only, human-signoff, and implementation code leakage in final story
  const richSpec = finalSpec.story.richSpecification;
  if (richSpec) {
    checkTextSafety(richSpec.objective, 'finalIntegrationStory.objective', issues);
    for (const ac of richSpec.behavioralAc) {
      checkTextSafety(ac.statement, `finalIntegrationStory.behavioralAc.${ac.acId}`, issues);
      checkTextSafety(
        ac.verificationMethod,
        `finalIntegrationStory.behavioralAc.${ac.acId}.verificationMethod`,
        issues
      );
    }
    for (const neg of richSpec.negativeCases) {
      checkTextSafety(neg.trigger, `finalIntegrationStory.negativeCase.${neg.caseId}`, issues);
      checkTextSafety(
        neg.expectedOutcome,
        `finalIntegrationStory.negativeCase.${neg.caseId}.expectedOutcome`,
        issues
      );
    }
    if (richSpec.architectureAc) {
      for (const rule of richSpec.architectureAc.normativeRules) {
        checkTextSafety(rule.normativeText, `finalIntegrationStory.archAc.${rule.ruleKey}`, issues);
        if (GATE_EXECUTION_CLAIM_REGEX.test(rule.normativeText)) {
          issues.push({
            code: 'CLAIMS_ACTUAL_GATE_EXECUTION',
            severity: 'error',
            field: `finalIntegrationStory.archAc.${rule.ruleKey}`,
            message:
              'Final integration story must not claim actual gate execution occurred inside Studio'
          });
        }
      }
    }
  }

  return { issues: Object.freeze(issues), terminalStoryIds };
}

export function validateEpicAcceptanceContract(
  contract: EpicAcceptanceContractRevision,
  context: ValidateAcceptanceContractContext
): AcceptanceContractValidationResult {
  const issues: AcceptanceContractValidationIssue[] = [];

  // 1. Validate Final Integration Story + terminal dependencies + combined graph
  const storyResult = validateFinalIntegrationStory(contract.finalIntegrationStory, context);
  issues.push(...storyResult.issues);

  // 2. Measurable outcomes & E2E journeys
  if (contract.measurableOutcomes.length === 0) {
    issues.push({
      code: 'MISSING_MEASURABLE_OUTCOMES',
      severity: 'error',
      field: 'measurableOutcomes',
      message: 'Epic acceptance contract must declare at least one measurable epic-level outcome'
    });
  }
  for (const outcome of contract.measurableOutcomes) {
    checkTextSafety(outcome.statement, `measurableOutcomes.${outcome.outcomeId}`, issues);
    checkTextSafety(
      outcome.measurableTarget,
      `measurableOutcomes.${outcome.outcomeId}.measurableTarget`,
      issues
    );
  }

  if (contract.endToEndJourneys.length === 0) {
    issues.push({
      code: 'MISSING_E2E_JOURNEYS',
      severity: 'error',
      field: 'endToEndJourneys',
      message: 'Epic acceptance contract must declare at least one end-to-end journey verification'
    });
  }
  for (const journey of contract.endToEndJourneys) {
    checkTextSafety(
      journey.expectedEndToEndOutcome,
      `endToEndJourneys.${journey.journeyId}`,
      issues
    );
  }

  // 3. Shared contract verifications when shared solution design defines contracts
  const sharedContractCount = context.sharedSolutionDesign?.integrationContracts.length ?? 0;
  if (sharedContractCount > 0 && contract.sharedContractVerifications.length === 0) {
    issues.push({
      code: 'MISSING_SHARED_CONTRACT_VERIFICATIONS',
      severity: 'error',
      field: 'sharedContractVerifications',
      message:
        'Shared solution design declares shared contracts, so acceptance contract must include sharedContractVerifications'
    });
  }

  // 4. Failure and regression checks
  if (contract.failureAndRegressionChecks.length === 0) {
    issues.push({
      code: 'MISSING_FAILURE_REGRESSION_CHECKS',
      severity: 'error',
      field: 'failureAndRegressionChecks',
      message:
        'Epic acceptance contract must include failure behavior and regression checks against the original spec'
    });
  }

  // 5. Requirement coverage across implementation stories + final integration story
  const coveredReqIds = new Set<RequirementRevisionId>();
  for (const story of context.implementationStories) {
    for (const reqId of story.requirementRevisionIds) {
      coveredReqIds.add(reqId);
    }
  }
  const uncoveredReqs = context.inScopeRequirementRevisionIds.filter(
    (reqId) => !coveredReqIds.has(reqId)
  );
  if (uncoveredReqs.length > 0) {
    issues.push({
      code: 'UNCOVERED_IN_SCOPE_REQUIREMENTS',
      severity: 'error',
      field: 'pinnedInputs.inScopeRequirementRevisionIds',
      message: `In-scope requirements not covered by implementation story set: ${uncoveredReqs.join(', ')}`
    });
  }

  // 6. Architecture & Greenfield Seed Evidence verification
  if (context.architecturePolicy) {
    if (!contract.architectureVerification.applicable) {
      issues.push({
        code: 'MISSING_ARCHITECTURE_VERIFICATION_CONTRACT',
        severity: 'error',
        field: 'architectureVerification',
        message:
          'Architecture verification contract must be applicable when architecture policy is active'
      });
    } else if (
      contract.architectureVerification.policyDigest !== context.architecturePolicy.policyDigest
    ) {
      issues.push({
        code: 'STALE_ARCHITECTURE_POLICY_IN_CONTRACT',
        severity: 'error',
        field: 'architectureVerification.policyDigest',
        message:
          'Acceptance contract architecture verification policyDigest does not match active policy'
      });
    }
  }

  if (
    context.compilationTarget.mode === 'registered-execution' &&
    context.compilationTarget.architectureOrigin === 'greenfield-seeded'
  ) {
    const binding = contract.architectureVerification.seedEvidenceBinding;
    if (!binding) {
      issues.push({
        code: 'MISSING_SEED_EVIDENCE_BINDING',
        severity: 'error',
        field: 'architectureVerification.seedEvidenceBinding',
        message:
          'Greenfield-seeded execution target requires seedEvidenceBinding in architectureVerification'
      });
    } else {
      if (binding.claimsActualGateExecution !== false) {
        issues.push({
          code: 'CLAIMS_ACTUAL_GATE_EXECUTION',
          severity: 'error',
          field: 'architectureVerification.seedEvidenceBinding.claimsActualGateExecution',
          message: 'Seed evidence binding must not claim actual gate execution'
        });
      }
      if (
        binding.observedRepositoryFacts.length === 0 &&
        binding.operatorAttestations.length === 0
      ) {
        issues.push({
          code: 'EMPTY_SEED_EVIDENCE_BINDING',
          severity: 'error',
          field: 'architectureVerification.seedEvidenceBinding',
          message:
            'Seed evidence binding must explicitly record observedRepositoryFacts and/or operatorAttestations'
        });
      }
    }
  }

  // 7. Visual fidelity verification rules
  const uncoveredVisualScreens: string[] = [];
  const uncoveredVisualStates: string[] = [];
  const hasApplicableVisualIntentContract = Boolean(
    context.visualIntentContract && context.visualIntentContract.applicability === 'applicable'
  );
  const designPolicy = evaluateDesignBranchPolicy(
    {
      mode: contract.pinnedInputs.designBranchMode,
      required: contract.pinnedInputs.designRequired
    },
    {
      hasVisualIntentContract: hasApplicableVisualIntentContract
    }
  );

  if (!designPolicy.isDesignActive) {
    if (contract.visualVerification.applicable) {
      issues.push({
        code: 'UNEXPECTED_VISUAL_VERIFICATION_FOR_NO_DESIGN',
        severity: 'error',
        field: 'visualVerification',
        message: 'Non-UI (no-design) epic must have visualVerification.applicable = false'
      });
    }
  } else if (
    (designPolicy.requiresVisualIntentContract || hasApplicableVisualIntentContract) &&
    context.visualIntentContract
  ) {
    if (!contract.visualVerification.applicable) {
      issues.push({
        code: 'MISSING_VISUAL_VERIFICATION_CONTRACT',
        severity: 'error',
        field: 'visualVerification',
        message: 'UI/design epic requires visualVerification.applicable = true'
      });
    } else {
      if (contract.visualVerification.claimsHumanVisualSignOff !== false) {
        issues.push({
          code: 'INVENTED_HUMAN_VISUAL_APPROVAL',
          severity: 'error',
          field: 'visualVerification.claimsHumanVisualSignOff',
          message: 'Visual verification contract must not claim human visual sign-off'
        });
      }
      if (
        contract.visualVerification.visualIntentContractDigest !==
        context.visualIntentContract.contractContentDigest
      ) {
        issues.push({
          code: 'STALE_VISUAL_CONTRACT_DIGEST',
          severity: 'error',
          field: 'visualVerification.visualIntentContractDigest',
          message:
            'Visual verification contract digest does not match approved visual intent contract'
        });
      }
      // Check every approved screen & state in visualIntentContract is covered by storyScreenMappings
      const coveredScreenStates = new Map<string, Set<string>>();
      for (const mapping of contract.visualVerification.storyScreenMappings) {
        for (const screenId of mapping.screenIds) {
          const set = coveredScreenStates.get(screenId) ?? new Set<string>();
          for (const st of mapping.coveredStates) {
            set.add(st);
          }
          coveredScreenStates.set(screenId, set);
        }
      }
      for (const screen of context.visualIntentContract.screens) {
        const covered = coveredScreenStates.get(screen.screenId);
        if (!covered) {
          uncoveredVisualScreens.push(screen.screenId);
        } else {
          for (const st of screen.states) {
            if (!covered.has(st.stateLabel) && !covered.has(st.stateKind)) {
              uncoveredVisualStates.push(`${screen.screenId}:${st.stateLabel}`);
            }
          }
        }
      }
      if (uncoveredVisualScreens.length > 0 || uncoveredVisualStates.length > 0) {
        issues.push({
          code: 'UNCOVERED_VISUAL_REQUIREMENTS',
          severity: 'error',
          field: 'visualVerification.storyScreenMappings',
          message: `Uncovered approved visual screens/states: ${[
            ...uncoveredVisualScreens,
            ...uncoveredVisualStates
          ].join(', ')}`
        });
      }
    }
  }

  return Object.freeze({
    isValid: issues.every((i) => i.severity !== 'error'),
    issues: Object.freeze(issues),
    terminalStoryIds: storyResult.terminalStoryIds,
    uncoveredVisualScreens: Object.freeze(uncoveredVisualScreens),
    uncoveredVisualStates: Object.freeze(uncoveredVisualStates)
  });
}

export interface EvaluateAcceptanceContractStalenessInput {
  readonly contract: EpicAcceptanceContractRevision;
  readonly approvedBaselineId?: string;
  readonly approvedBaselineDigest?: string;
  readonly inScopeRequirementRevisionIds: readonly string[];
  readonly pinnedSourceRevisionIds: readonly string[];
  readonly pinnedDecisionRefs: readonly PinnedDecisionRevisionRef[];
  readonly contextManifestId?: string;
  readonly contextManifestHash?: string;
  readonly compilationTarget: EpicCompilationTarget;
  readonly behavioralSpecRevisionId?: string;
  readonly behavioralSpecDigest?: string;
  readonly architecturePolicyRevisionId?: string;
  readonly architecturePolicyDigest?: string;
  readonly effectivePolicyDigest?: string;
  readonly approvedExceptionRefs: readonly ArchitecturePolicyExceptionRef[];
  readonly architectureFoundationRevisionId?: string;
  readonly architectureFoundationDigest?: string;
  readonly sharedSolutionDesignRevisionId?: string;
  readonly sharedSolutionDesignDigest?: string;
  readonly designBranchMode: EpicDesignBranchMode;
  readonly visualIntentContractRevisionId?: string;
  readonly visualIntentContractDigest?: string;
  readonly productDesignSystemRevisionId?: string;
  readonly productDesignSystemDigest?: string;
  readonly initiativeDesignPackageRevisionId?: string;
  readonly initiativeDesignPackageDigest?: string;
  readonly approvedVisualAssetHashes: readonly string[];
  readonly conditionalArtifactPlanRevisionId?: string;
  readonly conditionalArtifactPlanDigest?: string;
  readonly storySetRevisionId?: string;
  readonly storySetContentDigest?: string;
  readonly independentReviewId?: string;
  readonly independentReviewDigest?: string;
}

export function evaluateAcceptanceContractStaleness(
  input: EvaluateAcceptanceContractStalenessInput
): { readonly isStale: boolean; readonly reasons: readonly string[] } {
  const reasons: string[] = [];
  const pinned = input.contract.pinnedInputs;

  if (pinned.approvedBaselineId !== input.approvedBaselineId) {
    reasons.push(
      `Approved baseline changed (${pinned.approvedBaselineId} -> ${input.approvedBaselineId ?? 'none'})`
    );
  }
  if (pinned.approvedBaselineDigest !== input.approvedBaselineDigest) {
    reasons.push('Approved baseline digest changed');
  }
  if (
    JSON.stringify([...pinned.inScopeRequirementRevisionIds].sort()) !==
    JSON.stringify([...input.inScopeRequirementRevisionIds].sort())
  ) {
    reasons.push('In-scope requirement revisions changed');
  }
  if (
    JSON.stringify([...pinned.pinnedSourceRevisionIds].sort()) !==
    JSON.stringify([...input.pinnedSourceRevisionIds].sort())
  ) {
    reasons.push('Pinned source revisions changed');
  }
  if (JSON.stringify(pinned.pinnedDecisionRefs) !== JSON.stringify(input.pinnedDecisionRefs)) {
    reasons.push('Pinned decisions changed');
  }
  if (
    pinned.contextManifestId !== input.contextManifestId ||
    pinned.contextManifestHash !== input.contextManifestHash
  ) {
    reasons.push('Context manifest changed');
  }
  if (JSON.stringify(pinned.compilationTarget) !== JSON.stringify(input.compilationTarget)) {
    reasons.push('Compilation target or repository snapshot/seed evidence changed');
  }
  if (
    pinned.behavioralSpecRevisionId !== input.behavioralSpecRevisionId ||
    pinned.behavioralSpecDigest !== input.behavioralSpecDigest
  ) {
    reasons.push('Behavioral specification revision or digest changed');
  }
  if (
    pinned.architecturePolicyRevisionId !== input.architecturePolicyRevisionId ||
    pinned.architecturePolicyDigest !== input.architecturePolicyDigest ||
    pinned.effectivePolicyDigest !== input.effectivePolicyDigest
  ) {
    reasons.push('Architecture policy or effective policy digest changed');
  }
  if (
    JSON.stringify(pinned.approvedExceptionRefs) !== JSON.stringify(input.approvedExceptionRefs)
  ) {
    reasons.push('Approved architecture policy exceptions changed');
  }
  if (
    pinned.architectureFoundationRevisionId !== input.architectureFoundationRevisionId ||
    pinned.architectureFoundationDigest !== input.architectureFoundationDigest
  ) {
    reasons.push('Architecture foundation revision or digest changed');
  }
  if (
    pinned.sharedSolutionDesignRevisionId !== input.sharedSolutionDesignRevisionId ||
    pinned.sharedSolutionDesignDigest !== input.sharedSolutionDesignDigest
  ) {
    reasons.push('Shared solution design revision or digest changed');
  }
  if (
    pinned.designBranchMode !== input.designBranchMode ||
    pinned.visualIntentContractRevisionId !== input.visualIntentContractRevisionId ||
    pinned.visualIntentContractDigest !== input.visualIntentContractDigest ||
    pinned.productDesignSystemRevisionId !== input.productDesignSystemRevisionId ||
    pinned.productDesignSystemDigest !== input.productDesignSystemDigest ||
    pinned.initiativeDesignPackageRevisionId !== input.initiativeDesignPackageRevisionId ||
    pinned.initiativeDesignPackageDigest !== input.initiativeDesignPackageDigest ||
    JSON.stringify([...pinned.approvedVisualAssetHashes].sort()) !==
      JSON.stringify([...input.approvedVisualAssetHashes].sort())
  ) {
    reasons.push('Visual intent contract, design revisions, or asset hashes changed');
  }
  if (
    pinned.conditionalArtifactPlanRevisionId !== input.conditionalArtifactPlanRevisionId ||
    pinned.conditionalArtifactPlanDigest !== input.conditionalArtifactPlanDigest
  ) {
    reasons.push('Conditional artifact plan revision or digest changed');
  }
  if (
    pinned.storySetRevisionId !== input.storySetRevisionId ||
    pinned.storySetContentDigest !== input.storySetContentDigest
  ) {
    reasons.push('Epic story set revision or digest changed');
  }
  if (
    pinned.independentReviewId !== input.independentReviewId ||
    pinned.independentReviewDigest !== input.independentReviewDigest
  ) {
    reasons.push('Independent epic review changed');
  }

  return Object.freeze({
    isStale: reasons.length > 0,
    reasons: Object.freeze(reasons)
  });
}
