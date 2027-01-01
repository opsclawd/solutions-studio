import type {
  StoryId,
  RequirementsBaselineId,
  RequirementRevisionId,
  PolicyConstraintRevisionId,
  Instant
} from './ids.js';
import {
  now,
  createStoryId,
  createRequirementsBaselineId,
  createRequirementRevisionId
} from './ids.js';
import { DomainError } from './errors.js';
import type { InitiativeScope } from '../product/Scope.js';
import { resolveInitiativeScope } from '../product/Scope.js';
import { canonicalJsonStringify } from '../architecture-policy/ArchitecturePolicy.js';
import { sha256Hex } from '../roadmap/sha256.js';
import type { FoundationLayerKind } from '../epic-compilation/EpicArchitectureFoundation.js';

export class StoryInvariantViolationError extends DomainError {
  constructor(message: string) {
    super(`Story invariant violation: ${message}`);
  }
}

export interface StoryNarrative {
  readonly role: string;
  readonly feature: string;
  readonly benefit: string;
  readonly rawText?: string;
}

export const GHERKIN_STEP_KEYWORDS = ['Given', 'When', 'Then', 'And', 'But'] as const;
export type GherkinStepKeyword = (typeof GHERKIN_STEP_KEYWORDS)[number];

export interface GherkinStep {
  readonly keyword: GherkinStepKeyword;
  readonly text: string;
}

export interface GherkinScenario {
  readonly id?: string;
  readonly title: string;
  readonly requirementRevisionIds: readonly RequirementRevisionId[];
  readonly policyConstraintRevisionIds?: readonly PolicyConstraintRevisionId[];
  readonly steps: readonly GherkinStep[];
  readonly rawText?: string;
}

export const STORY_PREREQUISITE_KINDS = [
  'domain-foundation',
  'contract-producer',
  'data-model',
  'ui-shared-shell',
  'integration-prerequisite'
] as const;
export type StoryPrerequisiteKind = (typeof STORY_PREREQUISITE_KINDS)[number];

export interface NormativeStoryRule {
  readonly ruleId: string;
  readonly normativeText: string;
  readonly sourceRefIds: readonly string[];
  readonly authorityKind:
    'requirement-revision' | 'policy-constraint' | 'engineering-decision' | 'founder-decision';
}

export interface NormativeStoryNfr {
  readonly nfrId: string;
  readonly category: string;
  readonly normativeText: string;
  readonly measurableTarget: string;
  readonly sourceRefIds: readonly string[];
}

export interface StorySharedContractRef {
  readonly contractKey: string;
  readonly direction: 'produces' | 'consumes' | 'both';
  readonly normativeSummary: string;
  readonly sharedSolutionDesignRevisionId?: string;
  readonly sharedSolutionDesignDigest?: string;
}

export interface BehavioralAcceptanceCriterion {
  readonly acId: string;
  readonly statement: string;
  readonly verificationMethod: string;
  readonly requirementRevisionIds: readonly RequirementRevisionId[];
  readonly policyConstraintRevisionIds?: readonly PolicyConstraintRevisionId[];
  readonly scenarioId?: string;
}

export interface NegativeAcceptanceCase {
  readonly caseId: string;
  readonly category:
    | 'authorization'
    | 'validation'
    | 'error-handling'
    | 'concurrency'
    | 'boundary-failure'
    | 'not-applicable';
  readonly trigger: string;
  readonly expectedOutcome: string;
  readonly requirementRevisionIds: readonly RequirementRevisionId[];
  readonly policyConstraintRevisionIds?: readonly PolicyConstraintRevisionId[];
  readonly scenarioId?: string;
}

export interface StoryPrerequisiteLink {
  readonly storyId: StoryId;
  readonly dependencyKind: StoryPrerequisiteKind;
  readonly rationale: string;
  readonly producedArtifactOrContract?: string;
}

export interface StoryArchitectureNormativeRule {
  readonly ruleKey: string;
  readonly normativeText: string;
  readonly verificationMechanism: string;
}

export interface StoryArchitectureVerificationCommandOrTest {
  readonly kind: 'boundary-check' | 'invariant-test' | 'contract-test' | 'ci-gate' | 'command';
  readonly target: string;
  readonly description: string;
}

export interface StoryArchitectureAppliedExceptionRef {
  readonly exceptionId: string;
  readonly exceptionDigest: string;
}

export interface StoryArchitectureStackConstraint {
  readonly category: string;
  readonly selection: string;
  readonly constraintText: string;
  readonly applicableLayers: readonly FoundationLayerKind[];
}

export interface StoryArchitectureAcceptanceCriteria {
  readonly policyRevisionId: string;
  readonly policyDigest: string;
  readonly architectureFoundationRevisionId?: string;
  readonly architectureFoundationContentDigest?: string;
  readonly executableFoundationStoryKey?: string;
  readonly boundedContextKey?: string;
  readonly layerScope: readonly FoundationLayerKind[];
  readonly requiredInvariantIds: readonly string[];
  readonly allowedInteractionContractKeys: readonly string[];
  readonly adrKeys: readonly string[];
  readonly appliedExceptionRefs: readonly StoryArchitectureAppliedExceptionRef[];
  readonly normativeRules: readonly StoryArchitectureNormativeRule[];
  readonly verificationCommandsOrTests: readonly StoryArchitectureVerificationCommandOrTest[];
  readonly seededGateEvidenceNote?: string;
  readonly storyAdditionalWork: readonly string[];
  readonly stackConstraints?: readonly StoryArchitectureStackConstraint[];
}

export interface StoryVisualAssetRef {
  readonly locator: string;
  readonly assetRelativePath: string;
  readonly contentHash: string;
}

export interface StoryVisualScreenTarget {
  readonly screenId: string;
  readonly screenRevisionRef?: string;
  readonly route: string;
  readonly viewports: readonly string[];
  readonly states: readonly string[];
  readonly assetRefs: readonly StoryVisualAssetRef[];
}

export interface StoryVisualVerificationCheck {
  readonly checkId: string;
  readonly kind:
    | 'playwright-screenshot-inspection'
    | 'stable-visual-regression'
    | 'a11y-assertion'
    | 'responsive-layout-assertion'
    | 'state-transition-assertion';
  readonly target: string;
  readonly expectation: string;
  readonly meaningfulRationale: string;
}

export interface StoryVisualAcceptanceCriteria {
  readonly visualIntentContractRevisionId: string;
  readonly visualIntentContractDigest: string;
  readonly productDesignSystemRevisionId?: string;
  readonly productDesignSystemDigest?: string;
  readonly initiativeDesignPackageRevisionId?: string;
  readonly initiativeDesignPackageDigest?: string;
  readonly designAuthorityDisclaimer: 'visual-intent-only-not-business-authority';
  readonly screenTargets: readonly StoryVisualScreenTarget[];
  readonly componentAndTokenReuse: readonly string[];
  readonly responsiveExpectations: readonly string[];
  readonly interactionExpectations: readonly string[];
  readonly accessibilityExpectations: readonly string[];
  readonly visualVerificationChecks: readonly StoryVisualVerificationCheck[];
}

export interface StoryRichSpecification {
  readonly objective: string;
  readonly inScope: readonly string[];
  readonly outOfScope: readonly string[];
  readonly businessRules: readonly NormativeStoryRule[];
  readonly nfrs: readonly NormativeStoryNfr[];
  readonly sharedContractInputsOutputs: readonly StorySharedContractRef[];
  readonly behavioralAc: readonly BehavioralAcceptanceCriterion[];
  readonly negativeCases: readonly NegativeAcceptanceCase[];
  readonly prerequisiteLinks: readonly StoryPrerequisiteLink[];
  readonly architectureAc?: StoryArchitectureAcceptanceCriteria;
  readonly visualAc?: StoryVisualAcceptanceCriteria;
}

export interface Story {
  readonly id: StoryId;
  readonly baselineId: RequirementsBaselineId;
  readonly title: string;
  readonly narrative: StoryNarrative;
  readonly requirementRevisionIds: readonly RequirementRevisionId[];
  readonly policyConstraintRevisionIds?: readonly PolicyConstraintRevisionId[];
  readonly scenarios: readonly GherkinScenario[];
  readonly acceptanceCriteria: readonly string[];
  readonly gherkinText: string;
  readonly createdAt: Instant;
  readonly dependencies?: readonly StoryId[];
  readonly version?: number;
  readonly scope?: InitiativeScope;
  readonly richSpecification?: StoryRichSpecification;
  readonly normativeContentHash?: string;
}

export interface CreateStoryParams {
  readonly id: StoryId | string;
  readonly baselineId: RequirementsBaselineId | string;
  readonly title: string;
  readonly narrative: {
    readonly role: string;
    readonly feature: string;
    readonly benefit: string;
    readonly rawText?: string;
  };
  readonly requirementRevisionIds: readonly (RequirementRevisionId | string)[];
  readonly policyConstraintRevisionIds?: readonly (PolicyConstraintRevisionId | string)[];
  readonly scenarios: readonly {
    readonly id?: string;
    readonly title: string;
    readonly requirementRevisionIds: readonly (RequirementRevisionId | string)[];
    readonly policyConstraintRevisionIds?: readonly (PolicyConstraintRevisionId | string)[];
    readonly steps: readonly {
      readonly keyword: GherkinStepKeyword | string;
      readonly text: string;
    }[];
    readonly rawText?: string;
  }[];
  readonly acceptanceCriteria?: readonly string[];
  readonly gherkinText: string;
  readonly dependencies?: readonly (StoryId | string)[];
  readonly createdAt?: Instant;
  readonly version?: number;
  readonly scope?: InitiativeScope;
  readonly richSpecification?: StoryRichSpecification;
  readonly normativeContentHash?: string;
}

export function createStory(params: CreateStoryParams): Story {
  if (!params.id || typeof params.id !== 'string' || params.id.trim().length === 0) {
    throw new StoryInvariantViolationError('Story id must be a non-empty string');
  }
  const storyId = createStoryId(params.id);

  if (
    !params.baselineId ||
    typeof params.baselineId !== 'string' ||
    params.baselineId.trim().length === 0
  ) {
    throw new StoryInvariantViolationError('Story baselineId must be a non-empty string');
  }
  const baselineId = createRequirementsBaselineId(params.baselineId);

  if (!params.title || typeof params.title !== 'string' || params.title.trim().length === 0) {
    throw new StoryInvariantViolationError('Story title must be a non-empty string');
  }
  const title = params.title.trim();

  if (!params.narrative) {
    throw new StoryInvariantViolationError('Story narrative is required');
  }
  if (!params.narrative.role || params.narrative.role.trim().length === 0) {
    throw new StoryInvariantViolationError('Story narrative role must be a non-empty string');
  }
  if (!params.narrative.feature || params.narrative.feature.trim().length === 0) {
    throw new StoryInvariantViolationError('Story narrative feature must be a non-empty string');
  }
  if (!params.narrative.benefit || params.narrative.benefit.trim().length === 0) {
    throw new StoryInvariantViolationError('Story narrative benefit must be a non-empty string');
  }

  const narrative: StoryNarrative = Object.freeze({
    role: params.narrative.role.trim(),
    feature: params.narrative.feature.trim(),
    benefit: params.narrative.benefit.trim(),
    rawText: params.narrative.rawText
  });

  if (!params.requirementRevisionIds || params.requirementRevisionIds.length === 0) {
    throw new StoryInvariantViolationError(
      'Story requirementRevisionIds must contain at least one requirement revision'
    );
  }

  const storyReqIds: RequirementRevisionId[] = [];
  for (const rid of params.requirementRevisionIds) {
    if (typeof rid !== 'string' || rid.trim().length === 0) {
      throw new StoryInvariantViolationError(
        'Story requirementRevisionIds must not contain empty identifiers'
      );
    }
    storyReqIds.push(createRequirementRevisionId(rid));
  }
  const storyReqSet = new Set<string>(storyReqIds);

  let storyPolicyIds: PolicyConstraintRevisionId[] | undefined;
  const storyPolicySet = new Set<string>();
  if (params.policyConstraintRevisionIds) {
    storyPolicyIds = [];
    for (const pid of params.policyConstraintRevisionIds) {
      if (typeof pid !== 'string' || pid.trim().length === 0) {
        throw new StoryInvariantViolationError(
          'Story policyConstraintRevisionIds must not contain empty identifiers'
        );
      }
      storyPolicyIds.push(pid as PolicyConstraintRevisionId);
      storyPolicySet.add(pid);
    }
  }

  if (!params.scenarios || params.scenarios.length === 0) {
    throw new StoryInvariantViolationError(
      'Story scenarios must contain at least one Gherkin scenario'
    );
  }

  const scenarios: GherkinScenario[] = [];
  for (let i = 0; i < params.scenarios.length; i++) {
    const s = params.scenarios[i];
    if (!s.title || typeof s.title !== 'string' || s.title.trim().length === 0) {
      throw new StoryInvariantViolationError(`Scenario at index ${i} must have a non-empty title`);
    }

    if (!s.steps || s.steps.length === 0) {
      throw new StoryInvariantViolationError(`Scenario '${s.title}' must have at least one step`);
    }

    const steps: GherkinStep[] = [];
    for (let j = 0; j < s.steps.length; j++) {
      const step = s.steps[j];
      if (!GHERKIN_STEP_KEYWORDS.includes(step.keyword as GherkinStepKeyword)) {
        throw new StoryInvariantViolationError(
          `Scenario '${s.title}' step at index ${j} has invalid keyword '${step.keyword}'`
        );
      }
      if (!step.text || typeof step.text !== 'string' || step.text.trim().length === 0) {
        throw new StoryInvariantViolationError(
          `Scenario '${s.title}' step at index ${j} must have non-empty text`
        );
      }
      steps.push(
        Object.freeze({
          keyword: step.keyword as GherkinStepKeyword,
          text: step.text.trim()
        })
      );
    }

    if (!s.requirementRevisionIds || s.requirementRevisionIds.length === 0) {
      throw new StoryInvariantViolationError(
        `Scenario '${s.title}' must declare at least one requirement revision reference`
      );
    }

    const scReqIds: RequirementRevisionId[] = [];
    for (const rId of s.requirementRevisionIds) {
      if (typeof rId !== 'string' || rId.trim().length === 0) {
        throw new StoryInvariantViolationError(
          `Scenario '${s.title}' requirement revision reference must not be empty`
        );
      }
      if (!storyReqSet.has(rId)) {
        throw new StoryInvariantViolationError(
          `Scenario '${s.title}' references requirement revision '${rId}' which is not in story requirement revisions`
        );
      }
      scReqIds.push(createRequirementRevisionId(rId));
    }

    let scPolicyIds: PolicyConstraintRevisionId[] | undefined;
    if (s.policyConstraintRevisionIds && s.policyConstraintRevisionIds.length > 0) {
      scPolicyIds = [];
      for (const pId of s.policyConstraintRevisionIds) {
        if (typeof pId !== 'string' || pId.trim().length === 0) {
          throw new StoryInvariantViolationError(
            `Scenario '${s.title}' policy constraint revision reference must not be empty`
          );
        }
        if (!storyPolicySet.has(pId)) {
          throw new StoryInvariantViolationError(
            `Scenario '${s.title}' references policy constraint revision '${pId}' which is not in story policy constraints`
          );
        }
        scPolicyIds.push(pId as PolicyConstraintRevisionId);
      }
    }

    scenarios.push(
      Object.freeze({
        id: s.id,
        title: s.title.trim(),
        requirementRevisionIds: Object.freeze(scReqIds),
        policyConstraintRevisionIds: scPolicyIds ? Object.freeze(scPolicyIds) : undefined,
        steps: Object.freeze(steps),
        rawText: s.rawText
      })
    );
  }

  if (
    !params.gherkinText ||
    typeof params.gherkinText !== 'string' ||
    params.gherkinText.trim().length === 0
  ) {
    throw new StoryInvariantViolationError('Story gherkinText must be a non-empty string');
  }

  const acceptanceCriteria =
    params.acceptanceCriteria && params.acceptanceCriteria.length > 0
      ? Object.freeze([...params.acceptanceCriteria])
      : Object.freeze(scenarios.map((s) => s.title));

  const createdAt = params.createdAt ?? now();

  let dependencies: readonly StoryId[] | undefined;
  if (params.dependencies && params.dependencies.length > 0) {
    const depIds: StoryId[] = [];
    for (const dep of params.dependencies) {
      if (typeof dep !== 'string' || dep.trim().length === 0) {
        throw new StoryInvariantViolationError(
          'Story dependencies must not contain empty identifiers'
        );
      }
      depIds.push(createStoryId(dep));
    }
    dependencies = Object.freeze(depIds);
  }

  let version: number | undefined;
  if (params.version !== undefined) {
    if (
      typeof params.version !== 'number' ||
      !Number.isInteger(params.version) ||
      params.version < 1
    ) {
      throw new StoryInvariantViolationError('Story version must be an integer >= 1');
    }
    version = params.version;
  }

  const scope = params.scope !== undefined ? resolveInitiativeScope(params.scope) : undefined;

  let richSpecification: StoryRichSpecification | undefined;
  if (params.richSpecification !== undefined) {
    richSpecification = canonicalizeRichSpecification(params.richSpecification);
    const linkIds = new Set<string>();
    for (const link of richSpecification.prerequisiteLinks) {
      if (linkIds.has(link.storyId)) {
        throw new StoryInvariantViolationError(
          `Duplicate prerequisiteLink storyId '${link.storyId}'`
        );
      }
      if (!link.rationale || link.rationale.trim().length === 0) {
        throw new StoryInvariantViolationError(
          `prerequisiteLink for '${link.storyId}' must have a non-empty rationale`
        );
      }
      linkIds.add(link.storyId);
    }

    if (params.dependencies === undefined) {
      if (linkIds.size > 0) {
        dependencies = Object.freeze(
          Array.from(linkIds)
            .sort((a, b) => a.localeCompare(b))
            .map((id) => createStoryId(id))
        );
      }
    } else {
      const depSet = new Set<string>(dependencies ?? []);
      const mismatch =
        depSet.size !== linkIds.size ||
        Array.from(depSet).some((d) => !linkIds.has(d)) ||
        Array.from(linkIds).some((l) => !depSet.has(l));
      if (mismatch) {
        throw new StoryInvariantViolationError(
          'Story dependencies must match richSpecification.prerequisiteLinks storyIds when both are provided'
        );
      }
    }
  }

  const baseStory = {
    id: storyId,
    baselineId,
    title,
    narrative,
    requirementRevisionIds: Object.freeze(storyReqIds),
    policyConstraintRevisionIds: storyPolicyIds ? Object.freeze(storyPolicyIds) : undefined,
    scenarios: Object.freeze(scenarios),
    acceptanceCriteria,
    gherkinText: params.gherkinText.trim(),
    createdAt,
    dependencies,
    version,
    ...(scope !== undefined ? { scope } : {}),
    ...(richSpecification !== undefined ? { richSpecification } : {})
  };

  const normativeContentHash =
    richSpecification !== undefined || params.normativeContentHash !== undefined
      ? computeStoryNormativeHash(baseStory)
      : undefined;

  return Object.freeze({
    ...baseStory,
    ...(normativeContentHash !== undefined ? { normativeContentHash } : {})
  });
}

function freezeTrimmedStrings(values: readonly string[]): readonly string[] {
  return Object.freeze(values.map((v) => v.trim()));
}

export function canonicalizeRichSpecification(
  spec: StoryRichSpecification
): StoryRichSpecification {
  const prerequisiteLinks = Object.freeze(
    [...spec.prerequisiteLinks]
      .map((l) =>
        Object.freeze({
          storyId: createStoryId(l.storyId),
          dependencyKind: l.dependencyKind,
          rationale: l.rationale.trim(),
          ...(l.producedArtifactOrContract !== undefined
            ? { producedArtifactOrContract: l.producedArtifactOrContract.trim() }
            : {})
        })
      )
      .sort((a, b) => a.storyId.localeCompare(b.storyId))
  );

  const architectureAc = spec.architectureAc
    ? Object.freeze({
        policyRevisionId: spec.architectureAc.policyRevisionId.trim(),
        policyDigest: spec.architectureAc.policyDigest.trim(),
        ...(spec.architectureAc.architectureFoundationRevisionId !== undefined
          ? {
              architectureFoundationRevisionId:
                spec.architectureAc.architectureFoundationRevisionId.trim()
            }
          : {}),
        ...(spec.architectureAc.architectureFoundationContentDigest !== undefined
          ? {
              architectureFoundationContentDigest:
                spec.architectureAc.architectureFoundationContentDigest.trim()
            }
          : {}),
        ...(spec.architectureAc.executableFoundationStoryKey !== undefined
          ? {
              executableFoundationStoryKey: spec.architectureAc.executableFoundationStoryKey.trim()
            }
          : {}),
        ...(spec.architectureAc.boundedContextKey !== undefined
          ? { boundedContextKey: spec.architectureAc.boundedContextKey.trim() }
          : {}),
        layerScope: Object.freeze([...spec.architectureAc.layerScope].sort()),
        requiredInvariantIds: Object.freeze(
          [...spec.architectureAc.requiredInvariantIds].map((s) => s.trim()).sort()
        ),
        allowedInteractionContractKeys: Object.freeze(
          [...spec.architectureAc.allowedInteractionContractKeys].map((s) => s.trim()).sort()
        ),
        adrKeys: Object.freeze([...spec.architectureAc.adrKeys].map((s) => s.trim()).sort()),
        appliedExceptionRefs: Object.freeze(
          [...spec.architectureAc.appliedExceptionRefs]
            .map((e) =>
              Object.freeze({
                exceptionId: e.exceptionId.trim(),
                exceptionDigest: e.exceptionDigest.trim()
              })
            )
            .sort((a, b) => a.exceptionId.localeCompare(b.exceptionId))
        ),
        normativeRules: Object.freeze(
          spec.architectureAc.normativeRules.map((r) =>
            Object.freeze({
              ruleKey: r.ruleKey.trim(),
              normativeText: r.normativeText.trim(),
              verificationMechanism: r.verificationMechanism.trim()
            })
          )
        ),
        verificationCommandsOrTests: Object.freeze(
          spec.architectureAc.verificationCommandsOrTests.map((v) =>
            Object.freeze({
              kind: v.kind,
              target: v.target.trim(),
              description: v.description.trim()
            })
          )
        ),
        ...(spec.architectureAc.seededGateEvidenceNote !== undefined
          ? { seededGateEvidenceNote: spec.architectureAc.seededGateEvidenceNote.trim() }
          : {}),
        storyAdditionalWork: freezeTrimmedStrings(spec.architectureAc.storyAdditionalWork),
        ...(spec.architectureAc.stackConstraints !== undefined
          ? {
              stackConstraints: Object.freeze(
                spec.architectureAc.stackConstraints.map((c) =>
                  Object.freeze({
                    category: c.category.trim(),
                    selection: c.selection.trim(),
                    constraintText: c.constraintText.trim(),
                    applicableLayers: Object.freeze([...c.applicableLayers].sort())
                  })
                )
              )
            }
          : {})
      })
    : undefined;

  const visualAc = spec.visualAc
    ? Object.freeze({
        visualIntentContractRevisionId: spec.visualAc.visualIntentContractRevisionId.trim(),
        visualIntentContractDigest: spec.visualAc.visualIntentContractDigest.trim(),
        ...(spec.visualAc.productDesignSystemRevisionId !== undefined
          ? {
              productDesignSystemRevisionId: spec.visualAc.productDesignSystemRevisionId.trim()
            }
          : {}),
        ...(spec.visualAc.productDesignSystemDigest !== undefined
          ? { productDesignSystemDigest: spec.visualAc.productDesignSystemDigest.trim() }
          : {}),
        ...(spec.visualAc.initiativeDesignPackageRevisionId !== undefined
          ? {
              initiativeDesignPackageRevisionId:
                spec.visualAc.initiativeDesignPackageRevisionId.trim()
            }
          : {}),
        ...(spec.visualAc.initiativeDesignPackageDigest !== undefined
          ? { initiativeDesignPackageDigest: spec.visualAc.initiativeDesignPackageDigest.trim() }
          : {}),
        designAuthorityDisclaimer: spec.visualAc.designAuthorityDisclaimer,
        screenTargets: Object.freeze(
          spec.visualAc.screenTargets.map((t) =>
            Object.freeze({
              screenId: t.screenId.trim(),
              ...(t.screenRevisionRef !== undefined
                ? { screenRevisionRef: t.screenRevisionRef.trim() }
                : {}),
              route: t.route.trim(),
              viewports: freezeTrimmedStrings(t.viewports),
              states: freezeTrimmedStrings(t.states),
              assetRefs: Object.freeze(
                t.assetRefs.map((a) =>
                  Object.freeze({
                    locator: a.locator.trim(),
                    assetRelativePath: a.assetRelativePath.trim(),
                    contentHash: a.contentHash.trim()
                  })
                )
              )
            })
          )
        ),
        componentAndTokenReuse: freezeTrimmedStrings(spec.visualAc.componentAndTokenReuse),
        responsiveExpectations: freezeTrimmedStrings(spec.visualAc.responsiveExpectations),
        interactionExpectations: freezeTrimmedStrings(spec.visualAc.interactionExpectations),
        accessibilityExpectations: freezeTrimmedStrings(spec.visualAc.accessibilityExpectations),
        visualVerificationChecks: Object.freeze(
          spec.visualAc.visualVerificationChecks.map((c) =>
            Object.freeze({
              checkId: c.checkId.trim(),
              kind: c.kind,
              target: c.target.trim(),
              expectation: c.expectation.trim(),
              meaningfulRationale: c.meaningfulRationale.trim()
            })
          )
        )
      })
    : undefined;

  return Object.freeze({
    objective: spec.objective.trim(),
    inScope: freezeTrimmedStrings(spec.inScope),
    outOfScope: freezeTrimmedStrings(spec.outOfScope),
    businessRules: Object.freeze(
      spec.businessRules.map((r) =>
        Object.freeze({
          ruleId: r.ruleId.trim(),
          normativeText: r.normativeText.trim(),
          sourceRefIds: freezeTrimmedStrings(r.sourceRefIds),
          authorityKind: r.authorityKind
        })
      )
    ),
    nfrs: Object.freeze(
      spec.nfrs.map((n) =>
        Object.freeze({
          nfrId: n.nfrId.trim(),
          category: n.category.trim(),
          normativeText: n.normativeText.trim(),
          measurableTarget: n.measurableTarget.trim(),
          sourceRefIds: freezeTrimmedStrings(n.sourceRefIds)
        })
      )
    ),
    sharedContractInputsOutputs: Object.freeze(
      spec.sharedContractInputsOutputs.map((c) =>
        Object.freeze({
          contractKey: c.contractKey.trim(),
          direction: c.direction,
          normativeSummary: c.normativeSummary.trim(),
          ...(c.sharedSolutionDesignRevisionId !== undefined
            ? { sharedSolutionDesignRevisionId: c.sharedSolutionDesignRevisionId.trim() }
            : {}),
          ...(c.sharedSolutionDesignDigest !== undefined
            ? { sharedSolutionDesignDigest: c.sharedSolutionDesignDigest.trim() }
            : {})
        })
      )
    ),
    behavioralAc: Object.freeze(
      spec.behavioralAc.map((b) =>
        Object.freeze({
          acId: b.acId.trim(),
          statement: b.statement.trim(),
          verificationMethod: b.verificationMethod.trim(),
          requirementRevisionIds: Object.freeze(
            b.requirementRevisionIds.map((id) => createRequirementRevisionId(id))
          ),
          ...(b.policyConstraintRevisionIds !== undefined
            ? {
                policyConstraintRevisionIds: Object.freeze(
                  b.policyConstraintRevisionIds.map((id) => id as PolicyConstraintRevisionId)
                )
              }
            : {}),
          ...(b.scenarioId !== undefined ? { scenarioId: b.scenarioId.trim() } : {})
        })
      )
    ),
    negativeCases: Object.freeze(
      spec.negativeCases.map((n) =>
        Object.freeze({
          caseId: n.caseId.trim(),
          category: n.category,
          trigger: n.trigger.trim(),
          expectedOutcome: n.expectedOutcome.trim(),
          requirementRevisionIds: Object.freeze(
            n.requirementRevisionIds.map((id) => createRequirementRevisionId(id))
          ),
          ...(n.policyConstraintRevisionIds !== undefined
            ? {
                policyConstraintRevisionIds: Object.freeze(
                  n.policyConstraintRevisionIds.map((id) => id as PolicyConstraintRevisionId)
                )
              }
            : {}),
          ...(n.scenarioId !== undefined ? { scenarioId: n.scenarioId.trim() } : {})
        })
      )
    ),
    prerequisiteLinks,
    ...(architectureAc !== undefined ? { architectureAc } : {}),
    ...(visualAc !== undefined ? { visualAc } : {})
  });
}

export function computeStoryNormativeHash(
  story: Pick<
    Story,
    | 'id'
    | 'title'
    | 'narrative'
    | 'requirementRevisionIds'
    | 'policyConstraintRevisionIds'
    | 'scenarios'
    | 'acceptanceCriteria'
    | 'gherkinText'
    | 'dependencies'
    | 'richSpecification'
  >
): string {
  const canonicalPayload = {
    id: story.id,
    title: story.title.trim(),
    narrative: {
      role: story.narrative.role.trim(),
      feature: story.narrative.feature.trim(),
      benefit: story.narrative.benefit.trim(),
      ...(story.narrative.rawText !== undefined ? { rawText: story.narrative.rawText } : {})
    },
    requirementRevisionIds: [...story.requirementRevisionIds].sort((a, b) => a.localeCompare(b)),
    policyConstraintRevisionIds: [...(story.policyConstraintRevisionIds ?? [])].sort((a, b) =>
      a.localeCompare(b)
    ),
    scenarios: story.scenarios.map((sc) => ({
      ...(sc.id !== undefined ? { id: sc.id } : {}),
      title: sc.title.trim(),
      requirementRevisionIds: [...sc.requirementRevisionIds].sort((a, b) => a.localeCompare(b)),
      policyConstraintRevisionIds: [...(sc.policyConstraintRevisionIds ?? [])].sort((a, b) =>
        a.localeCompare(b)
      ),
      steps: sc.steps.map((st) => ({ keyword: st.keyword, text: st.text.trim() }))
    })),
    acceptanceCriteria: story.acceptanceCriteria.map((a) => a.trim()),
    gherkinText: story.gherkinText.trim(),
    dependencies: [...(story.dependencies ?? [])].sort((a, b) => a.localeCompare(b)),
    ...(story.richSpecification !== undefined
      ? { richSpecification: canonicalizeRichSpecification(story.richSpecification) }
      : {})
  };
  return sha256Hex(canonicalJsonStringify(canonicalPayload));
}
