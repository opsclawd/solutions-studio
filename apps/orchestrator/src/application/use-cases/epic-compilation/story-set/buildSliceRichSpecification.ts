import {
  filterStackConstraintsByLayerScope,
  reconcileSliceWithLayoutGaps,
  type EpicArchitectureFoundationRevision,
  type EpicBehavioralSpecRevision,
  type EpicSharedSolutionDesignRevision,
  type EpicStorySliceSpec,
  type EpicVisualIntentContractRevision,
  type RequirementRevision,
  type Story,
  type StoryArchitectureAcceptanceCriteria,
  type StoryArchitectureStackConstraint,
  type StoryPrerequisiteLink,
  type StoryRichSpecification,
  type StoryVisualAcceptanceCriteria,
  type TargetRepoLayoutGap
} from '@solutions-studio/domain';
import type { resolveStorySetLiveState } from '../resolveStorySetLiveState.js';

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

export function deriveStoryNegativeCases(params: {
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

export function buildSliceRichSpecification(params: {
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
    const policyDigest = trace?.policyDigest ?? architecturePolicy?.policyDigest ?? '0'.repeat(64);
    const foundationRevId = trace?.architectureFoundationRevisionId ?? architectureFoundation?.id;
    const foundationDigest =
      trace?.architectureFoundationContentDigest ?? architectureFoundation?.foundationContentDigest;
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
