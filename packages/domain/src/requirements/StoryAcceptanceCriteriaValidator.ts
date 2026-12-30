import type {
  ArchitecturePolicyException,
  ArchitecturePolicyRevision
} from '../architecture-policy/index.js';
import type { EpicArchitectureFoundationRevision } from '../epic-compilation/EpicArchitectureFoundation.js';
import type { EpicVisualIntentContractRevision } from '../epic-compilation/EpicVisualIntentContract.js';
import type { Story, StoryRichSpecification } from './Story.js';

const SHA256_64_REGEX = /^[0-9a-f]{64}$/;

export const STORY_AC_VALIDATION_ISSUE_CODES = [
  'MISSING_OBJECTIVE',
  'MISSING_SCOPE_OR_EXCLUSIONS',
  'PLACEHOLDER_ACCEPTANCE_CRITERIA',
  'BARE_REFERENCE_WITHOUT_NORMATIVE_TEXT',
  'MISSING_BEHAVIORAL_AC',
  'MISSING_NEGATIVE_OR_FAILURE_CASE',
  'UNTRACEABLE_AC_REFERENCE',
  'FORBIDDEN_PLANNING_ARTIFACT',
  'MISSING_ARCHITECTURE_POLICY_REF',
  'GENERIC_ARCHITECTURE_CHECKLIST',
  'MISSING_ARCHITECTURE_VERIFICATION',
  'MISSING_SEEDED_VS_STORY_WORK_DISTINCTION',
  'OPERATOR_TASK_AS_EXECUTABLE_WORK',
  'MISSING_VISUAL_CONTRACT_REF',
  'MISSING_UI_SCREEN_STATE_OR_VIEWPORT',
  'MISSING_UI_RESPONSIVE_OR_A11Y_EXPECTATION',
  'ARBITRARY_PIXEL_IDENTITY_CHECK',
  'NON_EXECUTABLE_PREREQUISITE',
  'MISSING_PREREQUISITE_RATIONALE'
] as const;

export type StoryAcValidationIssueCode = (typeof STORY_AC_VALIDATION_ISSUE_CODES)[number];

export interface StoryAcValidationIssue {
  readonly code: StoryAcValidationIssueCode;
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly field?: string;
}

export interface StoryAcValidationResult {
  readonly isValid: boolean;
  readonly issues: readonly StoryAcValidationIssue[];
}

export interface StoryAcValidationContext {
  readonly isUiStory?: boolean;
  readonly architecturePolicy?: ArchitecturePolicyRevision;
  readonly activePolicyExceptions?: readonly ArchitecturePolicyException[];
  readonly architectureFoundation?: EpicArchitectureFoundationRevision;
  readonly visualIntentContract?: EpicVisualIntentContractRevision;
  readonly excludedOperatorSeedTaskIds?: readonly string[];
  readonly nonExecutableDependencyIds?: readonly string[];
}

const PLACEHOLDER_REGEX =
  /^(?:todo|tbd|placeholder|ac\s*\d+|works as expected|handles errors? appropriately|meets requirements?|implement feature|to be determined|n\/a|none|fix me|fixme)\.?$/i;

const PLACEHOLDER_SUBSTRING_REGEX =
  /\b(?:todo|tbd|placeholder|works as expected|handles errors? appropriately|meets all requirements)\b/i;

const HOUR_OR_ESTIMATE_REGEX =
  /(?:\b\d+(?:\.\d+)?\s*(?:story\s*points?|pts?|man[- ]?(?:hours?|days?)|person[- ]?(?:hours?|days?)|dev[- ]?(?:hours?|days?)|engineer(?:ing)?[- ]?(?:hours?|days?))\b|\b(?:estimate(?:d|s)?|effort|sizing|loe|level\s+of\s+effort|takes?|taking|spend|budget(?:ed)?|complete(?:\s+in)?|implement(?:ed)?(?:\s+[^.;,\n]{0,40})?\s+in|deliver(?:ed)?(?:\s+[^.;,\n]{0,40})?\s+in|build(?:\s+[^.;,\n]{0,40})?\s+in)\s+(?:~|about|approx\.?|roughly)?\s*\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?\s*(?:hours?|hrs?|days?|weeks?)\b|\b\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?\s*(?:hours?|hrs?|days?|weeks?)\s+(?:of\s+)?(?:effort|work|dev(?:elopment)?|engineering|estimate)\b)/i;

const FILE_PATH_REGEX =
  /(?:^|\s)(?:apps|packages|src)\/[A-Za-z0-9_./-]+\.(?:ts|tsx|js|jsx|sql|py|go)\b/i;

const FENCED_CODE_REGEX = /```[\s\S]*?```/;

const GITHUB_ISSUE_REGEX = /(?:^|\s)#\d+\b|github\.com\/[^/\s]+\/[^/\s]+\/issues\/\d+/i;

const CROSS_REPO_BATCH_REGEX = /\b(?:cross-repo\s*batch|multi-repo\s*batch)\b/i;

const GENERIC_ARCH_CHECKLIST_REGEX =
  /^(?:follow clean architecture|apply ddd|use solid(?: principles)?|follow best practices|use hexagonal architecture|write clean code)\.?$/i;

const OPERATOR_SEED_PHRASE_REGEX =
  /\b(?:create github repository|configure branch protection|register sdlc repository|setup ci required checks|bootstrap operator pre-admission)\b/i;

const PIXEL_IDENTITY_REGEX =
  /\b(?:pixel-perfect|pixel perfect|0\s*px\s*diff|zero\s*px\s*diff|exact pixel match|byte-identical screenshot|zero pixel difference|100%\s*pixel\s*match)\b/i;

const TRACKER_OR_ISSUE_ID_REGEX = /^(?:#\d+|EPIC-\d+|TRACKER-[A-Za-z0-9_-]+)$/i;

function isPlaceholderText(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length === 0) return true;
  if (PLACEHOLDER_REGEX.test(trimmed)) return true;
  if (PLACEHOLDER_SUBSTRING_REGEX.test(trimmed) && trimmed.length < 60) return true;
  return false;
}

function hasSubstantiveNormativeText(text: string): boolean {
  const stripped = text
    .replace(/\b(?:REQ|POL|ADR|INV|BR|NFR|AC|DEC|ED|CASE|RULE)-[A-Za-z0-9_.-]+\b/g, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = stripped.split(' ').filter((w) => w.length >= 2);
  return stripped.length >= 12 && words.length >= 3;
}

function checkPlanningLeakage(text: string, field: string, issues: StoryAcValidationIssue[]): void {
  if (FENCED_CODE_REGEX.test(text)) {
    issues.push({
      code: 'FORBIDDEN_PLANNING_ARTIFACT',
      severity: 'error',
      field,
      message: `${field} must not contain fenced implementation code blocks`
    });
  }
  if (FILE_PATH_REGEX.test(text)) {
    issues.push({
      code: 'FORBIDDEN_PLANNING_ARTIFACT',
      severity: 'error',
      field,
      message: `${field} must not contain implementation file-path task lists`
    });
  }
  if (HOUR_OR_ESTIMATE_REGEX.test(text)) {
    issues.push({
      code: 'FORBIDDEN_PLANNING_ARTIFACT',
      severity: 'error',
      field,
      message: `${field} must not contain hour/day/story-point estimates`
    });
  }
  if (GITHUB_ISSUE_REGEX.test(text)) {
    issues.push({
      code: 'FORBIDDEN_PLANNING_ARTIFACT',
      severity: 'error',
      field,
      message: `${field} must not reference GitHub issue numbers`
    });
  }
  if (CROSS_REPO_BATCH_REGEX.test(text)) {
    issues.push({
      code: 'FORBIDDEN_PLANNING_ARTIFACT',
      severity: 'error',
      field,
      message: `${field} must not reference cross-repo batches`
    });
  }
}

export function isNonExecutableDependencyId(
  dependencyId: string,
  context?: Pick<
    StoryAcValidationContext,
    'excludedOperatorSeedTaskIds' | 'nonExecutableDependencyIds'
  >
): string | undefined {
  const trimmed = dependencyId.trim();
  if (TRACKER_OR_ISSUE_ID_REGEX.test(trimmed)) {
    return `parent tracker or issue reference '${trimmed}' is not an executable story prerequisite`;
  }
  if (context?.excludedOperatorSeedTaskIds?.includes(trimmed)) {
    return `operator-only seed task '${trimmed}' cannot be an executable story prerequisite`;
  }
  if (context?.nonExecutableDependencyIds?.includes(trimmed)) {
    return `non-executable task '${trimmed}' cannot be an executable story prerequisite`;
  }
  return undefined;
}

export function validateStoryRichSpecification(
  story: Story,
  context: StoryAcValidationContext = {}
): StoryAcValidationResult {
  const issues: StoryAcValidationIssue[] = [];
  const spec: StoryRichSpecification | undefined = story.richSpecification;

  if (!spec) {
    issues.push({
      code: 'MISSING_OBJECTIVE',
      severity: 'error',
      field: 'richSpecification',
      message: `Story '${story.id}' is missing richSpecification`
    });
    return Object.freeze({ isValid: false, issues: Object.freeze(issues) });
  }

  // 1. Objective & Scope
  if (
    !spec.objective ||
    isPlaceholderText(spec.objective) ||
    !hasSubstantiveNormativeText(spec.objective)
  ) {
    issues.push({
      code: 'MISSING_OBJECTIVE',
      severity: 'error',
      field: 'richSpecification.objective',
      message: 'Story objective must be substantive and non-placeholder'
    });
  } else {
    checkPlanningLeakage(spec.objective, 'richSpecification.objective', issues);
  }

  if (spec.inScope.length === 0 || spec.outOfScope.length === 0) {
    issues.push({
      code: 'MISSING_SCOPE_OR_EXCLUSIONS',
      severity: 'error',
      field: 'richSpecification.inScope',
      message: 'Story must declare both non-empty inScope and outOfScope boundaries'
    });
  }
  for (const item of [...spec.inScope, ...spec.outOfScope]) {
    checkPlanningLeakage(item, 'richSpecification.scope', issues);
    if (OPERATOR_SEED_PHRASE_REGEX.test(item)) {
      issues.push({
        code: 'OPERATOR_TASK_AS_EXECUTABLE_WORK',
        severity: 'error',
        field: 'richSpecification.inScope',
        message: `Operator-only task '${item}' cannot be scoped as executable story work`
      });
    }
  }

  // 2. Business Rules
  for (const rule of spec.businessRules) {
    if (rule.sourceRefIds.length === 0) {
      issues.push({
        code: 'UNTRACEABLE_AC_REFERENCE',
        severity: 'error',
        field: `richSpecification.businessRules[${rule.ruleId}]`,
        message: `Business rule '${rule.ruleId}' must reference at least one sourceRefId`
      });
    }
    if (isPlaceholderText(rule.normativeText) || !hasSubstantiveNormativeText(rule.normativeText)) {
      issues.push({
        code: 'BARE_REFERENCE_WITHOUT_NORMATIVE_TEXT',
        severity: 'error',
        field: `richSpecification.businessRules[${rule.ruleId}]`,
        message: `Business rule '${rule.ruleId}' must include substantive normative text beyond bare IDs`
      });
    }
    checkPlanningLeakage(
      rule.normativeText,
      `richSpecification.businessRules[${rule.ruleId}]`,
      issues
    );
  }

  // 2b. NFRs & Shared Contracts (when present)
  for (const nfr of spec.nfrs) {
    if (nfr.sourceRefIds.length === 0) {
      issues.push({
        code: 'UNTRACEABLE_AC_REFERENCE',
        severity: 'error',
        field: `richSpecification.nfrs[${nfr.nfrId}]`,
        message: `NFR '${nfr.nfrId}' must reference at least one sourceRefId`
      });
    }
    if (
      isPlaceholderText(nfr.normativeText) ||
      !hasSubstantiveNormativeText(nfr.normativeText) ||
      isPlaceholderText(nfr.measurableTarget)
    ) {
      issues.push({
        code: 'BARE_REFERENCE_WITHOUT_NORMATIVE_TEXT',
        severity: 'error',
        field: `richSpecification.nfrs[${nfr.nfrId}]`,
        message: `NFR '${nfr.nfrId}' must include substantive normativeText and measurableTarget`
      });
    }
    checkPlanningLeakage(
      `${nfr.normativeText} ${nfr.measurableTarget}`,
      `richSpecification.nfrs[${nfr.nfrId}]`,
      issues
    );
  }

  for (const contract of spec.sharedContractInputsOutputs) {
    if (
      isPlaceholderText(contract.normativeSummary) ||
      !hasSubstantiveNormativeText(contract.normativeSummary)
    ) {
      issues.push({
        code: 'BARE_REFERENCE_WITHOUT_NORMATIVE_TEXT',
        severity: 'error',
        field: `richSpecification.sharedContractInputsOutputs[${contract.contractKey}]`,
        message: `Shared contract '${contract.contractKey}' must include substantive normativeSummary`
      });
    }
    checkPlanningLeakage(
      contract.normativeSummary,
      `richSpecification.sharedContractInputsOutputs[${contract.contractKey}]`,
      issues
    );
  }

  // 3. Behavioral AC
  const storyReqSet = new Set<string>(story.requirementRevisionIds);
  if (spec.behavioralAc.length === 0) {
    issues.push({
      code: 'MISSING_BEHAVIORAL_AC',
      severity: 'error',
      field: 'richSpecification.behavioralAc',
      message: 'Story must define at least one measurable behavioral acceptance criterion'
    });
  }
  for (const ac of spec.behavioralAc) {
    if (isPlaceholderText(ac.statement)) {
      issues.push({
        code: 'PLACEHOLDER_ACCEPTANCE_CRITERIA',
        severity: 'error',
        field: `richSpecification.behavioralAc[${ac.acId}]`,
        message: `Behavioral AC '${ac.acId}' must not use placeholder text`
      });
    } else if (!hasSubstantiveNormativeText(ac.statement)) {
      issues.push({
        code: 'BARE_REFERENCE_WITHOUT_NORMATIVE_TEXT',
        severity: 'error',
        field: `richSpecification.behavioralAc[${ac.acId}]`,
        message: `Behavioral AC '${ac.acId}' must contain substantive measurable outcome text`
      });
    }
    if (!ac.verificationMethod || isPlaceholderText(ac.verificationMethod)) {
      issues.push({
        code: 'PLACEHOLDER_ACCEPTANCE_CRITERIA',
        severity: 'error',
        field: `richSpecification.behavioralAc[${ac.acId}].verificationMethod`,
        message: `Behavioral AC '${ac.acId}' must specify an objective verificationMethod`
      });
    }
    if (
      ac.requirementRevisionIds.length === 0 ||
      ac.requirementRevisionIds.some((id) => !storyReqSet.has(id))
    ) {
      issues.push({
        code: 'UNTRACEABLE_AC_REFERENCE',
        severity: 'error',
        field: `richSpecification.behavioralAc[${ac.acId}].requirementRevisionIds`,
        message: `Behavioral AC '${ac.acId}' must reference valid requirementRevisionIds declared on the story`
      });
    }
    checkPlanningLeakage(ac.statement, `richSpecification.behavioralAc[${ac.acId}]`, issues);
  }

  // 4. Negative / Failure Cases
  if (spec.negativeCases.length === 0) {
    issues.push({
      code: 'MISSING_NEGATIVE_OR_FAILURE_CASE',
      severity: 'error',
      field: 'richSpecification.negativeCases',
      message:
        'Story must include at least one negative/auth/validation/error case (or explicit not-applicable rationale)'
    });
  }
  for (const nc of spec.negativeCases) {
    if (
      nc.requirementRevisionIds.length === 0 ||
      nc.requirementRevisionIds.some((id) => !storyReqSet.has(id))
    ) {
      issues.push({
        code: 'UNTRACEABLE_AC_REFERENCE',
        severity: 'error',
        field: `richSpecification.negativeCases[${nc.caseId}]`,
        message: `Negative case '${nc.caseId}' must reference valid story requirementRevisionIds`
      });
    }
    if (nc.category === 'not-applicable') {
      if (!hasSubstantiveNormativeText(nc.expectedOutcome)) {
        issues.push({
          code: 'MISSING_NEGATIVE_OR_FAILURE_CASE',
          severity: 'error',
          field: `richSpecification.negativeCases[${nc.caseId}]`,
          message: `not-applicable negative case '${nc.caseId}' must provide a substantive rationale`
        });
      }
    } else {
      if (isPlaceholderText(nc.trigger) || isPlaceholderText(nc.expectedOutcome)) {
        issues.push({
          code: 'PLACEHOLDER_ACCEPTANCE_CRITERIA',
          severity: 'error',
          field: `richSpecification.negativeCases[${nc.caseId}]`,
          message: `Negative case '${nc.caseId}' must not use placeholder trigger or expectedOutcome`
        });
      }
    }
    checkPlanningLeakage(
      `${nc.trigger} ${nc.expectedOutcome}`,
      `richSpecification.negativeCases[${nc.caseId}]`,
      issues
    );
  }

  // 5. Gherkin Then steps anti-placeholder
  for (const sc of story.scenarios) {
    for (const step of sc.steps) {
      if (step.keyword === 'Then' && isPlaceholderText(step.text)) {
        issues.push({
          code: 'PLACEHOLDER_ACCEPTANCE_CRITERIA',
          severity: 'error',
          field: `scenarios[${sc.title}]`,
          message: `Scenario '${sc.title}' has placeholder Then step '${step.text}'`
        });
      }
    }
  }

  // 6. Prerequisite Links
  for (const link of spec.prerequisiteLinks) {
    const nonExecReason = isNonExecutableDependencyId(link.storyId, context);
    if (nonExecReason) {
      issues.push({
        code: 'NON_EXECUTABLE_PREREQUISITE',
        severity: 'error',
        field: 'richSpecification.prerequisiteLinks',
        message: nonExecReason
      });
    }
    if (!link.rationale || isPlaceholderText(link.rationale)) {
      issues.push({
        code: 'MISSING_PREREQUISITE_RATIONALE',
        severity: 'error',
        field: `richSpecification.prerequisiteLinks[${link.storyId}]`,
        message: `Prerequisite link '${link.storyId}' requires a non-empty producer-consumer rationale`
      });
    }
  }

  // 7. Architecture AC (proportionality + conditional invariants)
  const archRequired =
    Boolean(context.architecturePolicy) &&
    context.architecturePolicy?.profileKind !== 'lightweight-layered';

  if (archRequired && !spec.architectureAc) {
    issues.push({
      code: 'MISSING_ARCHITECTURE_POLICY_REF',
      severity: 'error',
      field: 'richSpecification.architectureAc',
      message:
        'Applicable architecture policy requires story architectureAc with exact policy revision'
    });
  }

  if (spec.architectureAc) {
    const arch = spec.architectureAc;
    if (!arch.policyRevisionId.trim() || !SHA256_64_REGEX.test(arch.policyDigest)) {
      issues.push({
        code: 'MISSING_ARCHITECTURE_POLICY_REF',
        severity: 'error',
        field: 'richSpecification.architectureAc',
        message: 'architectureAc must pin exact policyRevisionId and 64-char SHA-256 policyDigest'
      });
    }
    if (
      arch.architectureFoundationRevisionId &&
      (!arch.architectureFoundationContentDigest ||
        !SHA256_64_REGEX.test(arch.architectureFoundationContentDigest))
    ) {
      issues.push({
        code: 'MISSING_ARCHITECTURE_POLICY_REF',
        severity: 'error',
        field: 'richSpecification.architectureAc.architectureFoundationContentDigest',
        message:
          'architectureAc with architectureFoundationRevisionId must pin 64-char SHA-256 architectureFoundationContentDigest'
      });
    }

    // Conserve approved active policy exceptions
    const approvedExceptions = (context.activePolicyExceptions ?? []).filter(
      (e) => e.status === 'APPROVED'
    );
    if (approvedExceptions.length > 0) {
      const appliedIds = new Set(arch.appliedExceptionRefs.map((r) => r.exceptionId));
      for (const exc of approvedExceptions) {
        if (!appliedIds.has(exc.id)) {
          issues.push({
            code: 'MISSING_ARCHITECTURE_POLICY_REF',
            severity: 'error',
            field: 'richSpecification.architectureAc.appliedExceptionRefs',
            message: `Approved policy exception '${exc.id}' must be conserved in architectureAc.appliedExceptionRefs`
          });
        }
      }
    }

    if (arch.normativeRules.length === 0) {
      issues.push({
        code: 'BARE_REFERENCE_WITHOUT_NORMATIVE_TEXT',
        severity: 'error',
        field: 'richSpecification.architectureAc.normativeRules',
        message: 'architectureAc must include substantive normativeRules'
      });
    }
    for (const rule of arch.normativeRules) {
      if (GENERIC_ARCH_CHECKLIST_REGEX.test(rule.normativeText.trim())) {
        issues.push({
          code: 'GENERIC_ARCHITECTURE_CHECKLIST',
          severity: 'error',
          field: `richSpecification.architectureAc.normativeRules[${rule.ruleKey}]`,
          message: `Generic architecture checklist item '${rule.normativeText}' is not an actionable normative rule`
        });
      } else if (
        isPlaceholderText(rule.normativeText) ||
        !hasSubstantiveNormativeText(rule.normativeText)
      ) {
        issues.push({
          code: 'BARE_REFERENCE_WITHOUT_NORMATIVE_TEXT',
          severity: 'error',
          field: `richSpecification.architectureAc.normativeRules[${rule.ruleKey}]`,
          message: `Architecture rule '${rule.ruleKey}' must provide substantive normative text`
        });
      }
      if (OPERATOR_SEED_PHRASE_REGEX.test(rule.normativeText)) {
        issues.push({
          code: 'OPERATOR_TASK_AS_EXECUTABLE_WORK',
          severity: 'error',
          field: `richSpecification.architectureAc.normativeRules[${rule.ruleKey}]`,
          message: `Operator-only task cannot appear in architectureAc.normativeRules`
        });
      }
    }

    if (arch.verificationCommandsOrTests.length === 0) {
      issues.push({
        code: 'MISSING_ARCHITECTURE_VERIFICATION',
        severity: 'error',
        field: 'richSpecification.architectureAc.verificationCommandsOrTests',
        message:
          'architectureAc must specify objective verification commands or boundary/invariant tests'
      });
    }

    const excludedSeedIds = new Set(context.excludedOperatorSeedTaskIds ?? []);
    for (const workItem of arch.storyAdditionalWork) {
      if (excludedSeedIds.has(workItem.trim()) || OPERATOR_SEED_PHRASE_REGEX.test(workItem)) {
        issues.push({
          code: 'OPERATOR_TASK_AS_EXECUTABLE_WORK',
          severity: 'error',
          field: 'richSpecification.architectureAc.storyAdditionalWork',
          message: `Operator-only seed task '${workItem}' cannot be included in storyAdditionalWork`
        });
      }
    }

    if (
      (context.architectureFoundation || arch.seededGateEvidenceNote) &&
      arch.storyAdditionalWork.length === 0 &&
      !arch.seededGateEvidenceNote
    ) {
      issues.push({
        code: 'MISSING_SEEDED_VS_STORY_WORK_DISTINCTION',
        severity: 'error',
        field: 'richSpecification.architectureAc.storyAdditionalWork',
        message:
          'architectureAc must distinguish pre-existing seeded gate evidence from storyAdditionalWork'
      });
    }
  }

  // 8. Visual AC (UI vs Non-UI proportionality + conditional invariants)
  const isUiWithContract = Boolean(context.isUiStory && context.visualIntentContract);
  if (isUiWithContract && !spec.visualAc) {
    issues.push({
      code: 'MISSING_VISUAL_CONTRACT_REF',
      severity: 'error',
      field: 'richSpecification.visualAc',
      message: 'UI story with active visual intent contract must include visualAc'
    });
  }

  if (spec.visualAc) {
    const vis = spec.visualAc;
    if (
      !vis.visualIntentContractRevisionId.trim() ||
      !SHA256_64_REGEX.test(vis.visualIntentContractDigest)
    ) {
      issues.push({
        code: 'MISSING_VISUAL_CONTRACT_REF',
        severity: 'error',
        field: 'richSpecification.visualAc',
        message:
          'visualAc must pin exact visualIntentContractRevisionId and 64-char SHA-256 visualIntentContractDigest'
      });
    }

    const pinnedPds = context.visualIntentContract?.pinnedInputs.productDesignSystem;
    if (pinnedPds && (!vis.productDesignSystemRevisionId || !vis.productDesignSystemDigest)) {
      issues.push({
        code: 'MISSING_VISUAL_CONTRACT_REF',
        severity: 'error',
        field: 'richSpecification.visualAc.productDesignSystemRevisionId',
        message:
          'visualAc must pin productDesignSystemRevisionId and productDesignSystemDigest when contract pins a product design system'
      });
    }

    const pinnedIdp = context.visualIntentContract?.pinnedInputs.initiativeDesignPackage;
    if (
      pinnedIdp &&
      (!vis.initiativeDesignPackageRevisionId || !vis.initiativeDesignPackageDigest)
    ) {
      issues.push({
        code: 'MISSING_VISUAL_CONTRACT_REF',
        severity: 'error',
        field: 'richSpecification.visualAc.initiativeDesignPackageRevisionId',
        message:
          'visualAc must pin initiativeDesignPackageRevisionId and initiativeDesignPackageDigest when contract pins an initiative design package'
      });
    }

    const requireScreenRevRef = Boolean(
      vis.productDesignSystemRevisionId || vis.initiativeDesignPackageRevisionId
    );
    if (vis.screenTargets.length === 0) {
      issues.push({
        code: 'MISSING_UI_SCREEN_STATE_OR_VIEWPORT',
        severity: 'error',
        field: 'richSpecification.visualAc.screenTargets',
        message: 'visualAc must declare at least one screenTarget'
      });
    }
    for (const target of vis.screenTargets) {
      if (!target.route.trim() || target.viewports.length === 0 || target.states.length === 0) {
        issues.push({
          code: 'MISSING_UI_SCREEN_STATE_OR_VIEWPORT',
          severity: 'error',
          field: `richSpecification.visualAc.screenTargets[${target.screenId}]`,
          message: `Screen target '${target.screenId}' must include route, non-empty viewports, and non-empty states`
        });
      }
      if (requireScreenRevRef && !target.screenRevisionRef?.trim()) {
        issues.push({
          code: 'MISSING_VISUAL_CONTRACT_REF',
          severity: 'error',
          field: `richSpecification.visualAc.screenTargets[${target.screenId}].screenRevisionRef`,
          message: `Screen target '${target.screenId}' must pin screenRevisionRef when design system/package revision is pinned`
        });
      }
      for (const asset of target.assetRefs) {
        if (
          !asset.locator.trim() ||
          !asset.assetRelativePath.trim() ||
          !SHA256_64_REGEX.test(asset.contentHash)
        ) {
          issues.push({
            code: 'MISSING_VISUAL_CONTRACT_REF',
            severity: 'error',
            field: `richSpecification.visualAc.screenTargets[${target.screenId}].assetRefs`,
            message: `Asset reference in screen '${target.screenId}' must include locator, assetRelativePath, and 64-char SHA-256 contentHash`
          });
        }
      }
    }

    if (
      vis.responsiveExpectations.length === 0 ||
      vis.interactionExpectations.length === 0 ||
      vis.accessibilityExpectations.length === 0
    ) {
      issues.push({
        code: 'MISSING_UI_RESPONSIVE_OR_A11Y_EXPECTATION',
        severity: 'error',
        field: 'richSpecification.visualAc',
        message:
          'visualAc must declare responsiveExpectations, interactionExpectations, and accessibilityExpectations'
      });
    }

    if (vis.visualVerificationChecks.length === 0) {
      issues.push({
        code: 'MISSING_UI_RESPONSIVE_OR_A11Y_EXPECTATION',
        severity: 'error',
        field: 'richSpecification.visualAc.visualVerificationChecks',
        message: 'visualAc must include at least one objective visualVerificationCheck'
      });
    }

    const visualTexts = [
      ...vis.responsiveExpectations,
      ...vis.interactionExpectations,
      ...vis.accessibilityExpectations,
      ...vis.visualVerificationChecks.map((c) => `${c.expectation} ${c.meaningfulRationale}`)
    ];
    for (const vt of visualTexts) {
      if (PIXEL_IDENTITY_REGEX.test(vt)) {
        issues.push({
          code: 'ARBITRARY_PIXEL_IDENTITY_CHECK',
          severity: 'error',
          field: 'richSpecification.visualAc',
          message: `Visual AC must not require arbitrary pixel-identity matching: '${vt}'`
        });
      }
    }
  }

  return Object.freeze({
    isValid: !issues.some((i) => i.severity === 'error'),
    issues: Object.freeze(issues)
  });
}
