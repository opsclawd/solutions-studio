import { describe, expect, it } from 'vitest';
import {
  assertRemediationAuthorityGuard,
  computeFindingFingerprint,
  computeSliceInputDigest,
  computeStorySetCoverageReport,
  createActorId,
  createArchitecturePolicyId,
  createArchitecturePolicyRevision,
  createArchitecturePolicyRevisionId,
  createAuthenticatedActor,
  createEpicArchitectureFoundationId,
  createEpicArchitectureFoundationRevision,
  createEpicArchitectureFoundationRevisionId,
  createEpicCompilationCandidateId,
  createEpicCompilationInputManifest,
  createEpicIndependentReview,
  createEpicIndependentReviewId,
  createEpicStorySetId,
  createEpicStorySetRevision,
  createEpicStorySetRevisionId,
  createEpicVisualIntentContractId,
  createEpicVisualIntentContractRevision,
  createEpicVisualIntentContractRevisionId,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createProductId,
  createRequirementRevisionId,
  createRequirementsBaselineId,
  createStory,
  createVisualInspectionRecordId,
  deriveEpicStorySetProjectionId,
  deriveEpicStorySetStoryId,
  EpicIndependentReviewValidationError,
  EpicRemediationAuthorityViolationError,
  evaluateConvergenceAndEscalation,
  evaluateEpicCompilationReadiness,
  evaluateIndependentReviewReadiness,
  evaluateIndependentReviewStaleness,
  recordRemediationAndReReview,
  resolveEpicReviewEscalation,
  runDeterministicEpicReview,
  type EpicDecompositionPlan,
  type EpicReviewPinnedInputs,
  type EpicStorySetRevision,
  type EpicStorySliceSpec,
  type StagedCompiledStory,
  type StorySetPinnedInputs
} from '../../../src/index.js';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const PRODUCT_ID = createProductId('prod-145');
const INITIATIVE_ID = createInitiativeId('init-145');
const CANDIDATE_ID = createEpicCompilationCandidateId('cand-145');
const BASELINE_ID = createRequirementsBaselineId('base-145');
const ACTOR_ID = createActorId('founder-1');
const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);
const DIGEST_C = 'c'.repeat(64);

const REQ_1 = createRequirementRevisionId('REQ-1-R1');
const REQ_2 = createRequirementRevisionId('REQ-2-R1');
const REQ_OUT = createRequirementRevisionId('REQ-OUT-R1');

const SCOPE = createInitiativeScope(PRODUCT_ID, INITIATIVE_ID);

const HUMAN_ACTOR = createAuthenticatedActor({
  id: 'founder-1',
  name: 'Founder',
  actorType: 'human',
  capabilities: ['product:manage']
});

const AGENT_ACTOR = createAuthenticatedActor({
  id: 'agent-1',
  name: 'Agent',
  actorType: 'agent',
  capabilities: ['product:manage']
});

function makeStorySetPinnedInputs(
  overrides: Partial<StorySetPinnedInputs> = {}
): StorySetPinnedInputs {
  return {
    approvedBaselineId: BASELINE_ID,
    approvedBaselineDigest: DIGEST_A,
    inScopeRequirementRevisionIds: [REQ_1, REQ_2],
    pinnedDecisionRefs: [],
    approvedExceptionRefs: [],
    designBranchMode: 'no-design',
    designRequired: false,
    ...overrides
  };
}

function makeReviewPinnedInputs(
  overrides: Partial<EpicReviewPinnedInputs> = {}
): EpicReviewPinnedInputs {
  return {
    approvedBaselineId: BASELINE_ID,
    approvedBaselineDigest: DIGEST_A,
    inScopeRequirementRevisionIds: [REQ_1, REQ_2],
    designBranchMode: 'no-design',
    designRequired: false,
    ...overrides
  };
}

function makeSlice(
  sliceKey: string,
  reqs: readonly ReturnType<typeof createRequirementRevisionId>[],
  overrides: Partial<EpicStorySliceSpec> = {}
): EpicStorySliceSpec {
  const storyId = deriveEpicStorySetStoryId(CANDIDATE_ID, sliceKey);
  return {
    sliceKey,
    storyId,
    title: `Slice ${sliceKey}`,
    sliceKind: 'domain-capability',
    objective: `Deliver ${sliceKey} cleanly`,
    inScope: [`Implement ${sliceKey}`],
    outOfScope: ['Unrelated work'],
    requirementRevisionIds: reqs,
    prerequisiteSliceKeys: [],
    prerequisiteStoryIds: [],
    independentVerificationSummary: `Verify ${sliceKey} via unit and integration tests`,
    ...overrides
  };
}

function makeStagedStory(
  slice: EpicStorySliceSpec,
  pinnedInputs: StorySetPinnedInputs,
  overrides: Partial<StagedCompiledStory> = {}
): StagedCompiledStory {
  const story = createStory({
    id: slice.storyId,
    baselineId: BASELINE_ID,
    title: slice.title,
    narrative: {
      role: 'founder',
      feature: `deliver ${slice.sliceKey}`,
      benefit: 'the epic progresses safely'
    },
    requirementRevisionIds: slice.requirementRevisionIds,
    dependencies: slice.prerequisiteStoryIds,
    scenarios: [
      {
        title: `Happy path for ${slice.sliceKey}`,
        requirementRevisionIds: slice.requirementRevisionIds,
        steps: [
          { keyword: 'Given', text: 'valid pinned inputs exist' },
          { keyword: 'When', text: `the ${slice.sliceKey} action runs` },
          { keyword: 'Then', text: 'the expected outcome is recorded' }
        ]
      }
    ],
    acceptanceCriteria: [`${slice.sliceKey} satisfies ${slice.requirementRevisionIds.join(', ')}`],
    gherkinText: `Feature: ${slice.title}\n  Scenario: Happy path\n    Given valid inputs\n    When action runs\n    Then outcome is recorded`,
    createdAt: NOW,
    richSpecification: {
      objective: slice.objective,
      inScope: slice.inScope,
      outOfScope: slice.outOfScope,
      businessRules: [
        {
          ruleId: 'BR-1',
          normativeText: `Enforce ${slice.sliceKey} invariants`,
          sourceRefIds: slice.requirementRevisionIds,
          authorityKind: 'requirement-revision'
        }
      ],
      nfrs: [],
      sharedContractInputsOutputs: [],
      behavioralAc: [
        {
          acId: 'AC-1',
          statement: `Verify ${slice.sliceKey} produces deterministic output`,
          verificationMethod: `Assert output matches ${slice.sliceKey} schema`,
          requirementRevisionIds: slice.requirementRevisionIds
        }
      ],
      negativeCases: [
        {
          caseId: 'NEG-1',
          category: 'validation',
          trigger: 'Invalid input payload',
          expectedOutcome: 'Reject with 422 validation error',
          requirementRevisionIds: slice.requirementRevisionIds
        }
      ],
      prerequisiteLinks: slice.prerequisiteStoryIds.map((id) => ({
        storyId: id,
        dependencyKind: 'domain-foundation' as const,
        rationale: 'Required prerequisite'
      }))
    }
  });

  return {
    sliceKey: slice.sliceKey,
    storyId: slice.storyId,
    projectionId: deriveEpicStorySetProjectionId(slice.storyId),
    sliceInputDigest: computeSliceInputDigest(slice, pinnedInputs),
    status: 'generated',
    story,
    contentHash: DIGEST_B,
    normativeContentHash: DIGEST_B,
    attemptCount: 1,
    repairsNeeded: 0,
    declaredBaselineId: BASELINE_ID,
    declaredRequirementRevisionIds: slice.requirementRevisionIds,
    declaredPolicyConstraintRevisionIds: [],
    declaredEngineeringDecisionIds: [],
    validationErrors: [],
    verifiedAt: NOW,
    ...overrides
  };
}

function makeStorySetRevision(
  slices: readonly EpicStorySliceSpec[],
  stagedStories: readonly StagedCompiledStory[],
  pinnedInputs: StorySetPinnedInputs = makeStorySetPinnedInputs(),
  overrides: Partial<Parameters<typeof createEpicStorySetRevision>[0]> = {}
): EpicStorySetRevision {
  const plan: EpicDecompositionPlan = {
    strategy: 'greenfield-foundation-then-capabilities',
    slicingRationale: 'Split by capability',
    slices,
    uncoveredRequirements: [],
    excludedOperatorSeedTaskIds: [],
    splitDecisions: []
  };
  return createEpicStorySetRevision({
    id: createEpicStorySetRevisionId('essr-1'),
    storySetId: createEpicStorySetId('ess-1'),
    productId: PRODUCT_ID,
    initiativeId: INITIATIVE_ID,
    candidateId: CANDIDATE_ID,
    revisionNumber: 1,
    status: 'READY_FOR_APPROVAL',
    pinnedInputs,
    decompositionPlan: plan,
    stagedStories,
    coverageReport: computeStorySetCoverageReport(pinnedInputs.inScopeRequirementRevisionIds, plan),
    validationReport: {
      isValid: true,
      issues: [],
      validatedAt: NOW
    },
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides
  });
}

describe('EpicIndependentReview domain model & validators (#145)', () => {
  it('computes deterministic fingerprints and enforces visual provenance invariants', () => {
    const fp1 = computeFindingFingerprint({
      category: 'missing-boundary-ac',
      origin: 'deterministic-structural',
      ruleCode: 'DET_MISSING_BOUNDARY_AC',
      targetSliceKeys: ['slice-b', 'slice-a']
    });
    const fp2 = computeFindingFingerprint({
      category: 'missing-boundary-ac',
      origin: 'deterministic-structural',
      ruleCode: 'DET_MISSING_BOUNDARY_AC',
      targetSliceKeys: ['slice-a', 'slice-b']
    });
    expect(fp1).toBe(fp2);

    const pinnedObs = 'obs-confirmed-1';
    const pinnedRec = createVisualInspectionRecordId('vir-1');

    // Reject deterministic-structural with visual-inference
    expect(() =>
      createEpicIndependentReview({
        id: createEpicIndependentReviewId('eir-1'),
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        scope: SCOPE,
        reviewNumber: 1,
        storySetId: createEpicStorySetId('ess-1'),
        storySetRevisionId: createEpicStorySetRevisionId('essr-1'),
        storySetContentDigest: DIGEST_A,
        pinnedInputs: makeReviewPinnedInputs(),
        initialAttempt: {
          attemptId: 'era-1',
          freshInvocationMarker: 'marker-1',
          executedAt: NOW
        },
        initialFindings: [
          {
            category: 'missing-ac',
            origin: 'deterministic-structural',
            visualEvidenceMode: 'visual-inference',
            ruleCode: 'DET_TEST',
            severity: 'blocking',
            materiality: 'minor',
            remediationEligibility: 'auto-remediable-in-scope',
            title: 'Invalid mode',
            description: 'Desc',
            evidence: [{ artifactKind: 'epic-story-set', artifactId: 'ess-1', excerpt: 'ex' }],
            recommendedAction: 'Fix',
            attemptNumber: 1
          }
        ],
        createdBy: ACTOR_ID,
        createdAt: NOW
      })
    ).toThrow(EpicIndependentReviewValidationError);

    // Reject visual-observation without pinned visualInspectionRecordId / confirmedObservationId
    expect(() =>
      createEpicIndependentReview({
        id: createEpicIndependentReviewId('eir-2'),
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        scope: SCOPE,
        reviewNumber: 1,
        storySetId: createEpicStorySetId('ess-1'),
        storySetRevisionId: createEpicStorySetRevisionId('essr-1'),
        storySetContentDigest: DIGEST_A,
        pinnedInputs: makeReviewPinnedInputs(),
        pinnedVisualInspectionRecordIds: [pinnedRec],
        pinnedConfirmedObservationIds: [pinnedObs],
        initialAttempt: {
          attemptId: 'era-1',
          freshInvocationMarker: 'marker-1',
          executedAt: NOW
        },
        initialFindings: [
          {
            category: 'omitted-ui-screen-or-state',
            origin: 'semantic-review',
            visualEvidenceMode: 'visual-observation',
            ruleCode: 'SEM_VIS',
            severity: 'blocking',
            materiality: 'material',
            remediationEligibility: 'founder-decision-required',
            title: 'Unverified observation',
            description: 'Desc',
            evidence: [{ artifactKind: 'epic-story-set', artifactId: 'ess-1', excerpt: 'ex' }],
            recommendedAction: 'Fix',
            attemptNumber: 1
          }
        ],
        createdBy: ACTOR_ID,
        createdAt: NOW
      })
    ).toThrow(EpicIndependentReviewValidationError);
  });

  it('detects planted architecture defects: cross-context dep, missing foundation prereq, unauthorized arch change, missing boundary AC', () => {
    const policy = createArchitecturePolicyRevision({
      id: createArchitecturePolicyRevisionId('apr-1'),
      policyId: createArchitecturePolicyId('ap-1'),
      productId: PRODUCT_ID,
      revisionNumber: 1,
      profileKind: 'clean-architecture-pragmatic-ddd-modular-monolith',
      specification: {
        applicability: {
          targetModes: ['greenfield', 'brownfield'],
          scopeSummary: 'All product initiatives'
        },
        decisions: {
          deploymentTopology: 'modular-monolith',
          architecturalLayering: 'clean-architecture',
          domainModelingIntensity: 'pragmatic-ddd'
        },
        normativeRules: [
          {
            key: 'rule-clean-arch',
            category: 'domain-purity',
            statement: 'Domain must remain pure',
            rationale: 'Prevent infrastructure coupling',
            materiality: 'material'
          }
        ],
        dependencyDirection: {
          summary: 'Inward',
          allowedDirections: ['application->domain'],
          forbiddenDirections: ['domain->infrastructure']
        },
        allowedCrossModuleInteractions: {
          summary: 'Explicit contracts',
          allowedPatterns: ['ports'],
          forbiddenPatterns: ['shared-db']
        },
        domainPurity: {
          summary: 'Pure domain',
          pureModules: ['packages/domain'],
          prohibitedDependenciesInDomain: ['contracts', 'infrastructure']
        },
        compositionRoot: {
          summary: 'Single composition root',
          assemblyRules: ['Wire adapters in apps/orchestrator/src/http/composition.ts']
        },
        testAndValidationObligations: {
          summary: 'Pure domain unit tests',
          requiredChecks: ['unit', 'boundaries'],
          boundaryVerificationRequired: true
        },
        explicitNonGoals: []
      },
      rationale: 'Standard modular monolith',
      createdBy: ACTOR_ID,
      createdAt: NOW
    });

    const foundation = createEpicArchitectureFoundationRevision({
      id: createEpicArchitectureFoundationRevisionId('eaf-1'),
      foundationId: createEpicArchitectureFoundationId('af-1'),
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: CANDIDATE_ID,
      revisionNumber: 1,
      status: 'READY_FOR_APPROVAL',
      authorityClassification: 'proposed-foundation',
      planningMode: 'greenfield-foundation',
      modelingProfile: 'pragmatic-ddd-clean-architecture',
      pinnedInputs: {
        approvedBaselineId: BASELINE_ID,
        approvedBaselineDigest: DIGEST_A,
        policyId: policy.policyId,
        policyRevisionId: policy.id,
        policyRevisionNumber: policy.revisionNumber,
        policyDigest: policy.policyDigest,
        effectivePolicyDigest: policy.policyDigest,
        policyProfileKind: policy.profileKind,
        appliedExceptionRefs: [],
        pinnedSourceRevisions: [],
        pinnedDecisionRevisions: [],
        targetContext: {
          targetMode: 'greenfield-planning-only',
          targetStatus: 'prospective-unseeded',
          architectureOrigin: 'greenfield',
          repoEvidenceState: 'declared-unseeded-empty',
          prospectiveRepositorySlug: 'org-repo'
        }
      },
      rationaleSummary: 'Foundation',
      modelingSizingRationale: 'Appropriate',
      technologyChoices: [],
      ubiquitousLanguage: [],
      boundedContexts: [
        {
          contextKey: 'orders',
          name: 'Orders',
          responsibility: 'Manage orders',
          ownership: 'Orders team',
          requirementRevisionIds: [REQ_1]
        },
        {
          contextKey: 'billing',
          name: 'Billing',
          responsibility: 'Manage billing',
          ownership: 'Billing team',
          requirementRevisionIds: [REQ_2]
        }
      ],
      interactionContracts: [],
      domainModel: {
        modelingStyle: 'pragmatic-ddd',
        entities: [],
        valueObjects: [],
        aggregates: [],
        invariants: [],
        ownershipAndTransactionBoundaries: []
      },
      layerArchitecture: {
        layers: [],
        applicationPorts: [],
        compositionRoots: [],
        packageModuleDirection: { allowedDirections: [], forbiddenDirections: [] },
        dependencyRestrictions: []
      },
      testStrategy: {
        unit: ['vitest'],
        contract: [],
        integration: [],
        boundaryCheck: ['pnpm boundaries'],
        adversarialAndRegression: []
      },
      adrDrafts: [],
      bootstrapSpecification: {
        applicable: true,
        onboardingGuideReference: 'docs/onboarding.md',
        planningOnlyDisclaimer: 'Planning only',
        checklistItems: [],
        evidenceLimitations: 'Unseeded'
      },
      foundationWorkPlan: {
        operatorPreAdmissionGate: {
          checklistStepIds: [],
          executableInSdlcGraph: false,
          note: 'Operator only'
        },
        executableFoundationStories: [
          {
            storyKey: 'found-core',
            title: 'Core Foundation',
            intent: 'Setup core',
            boundedContextKey: 'orders',
            layerScope: ['domain'],
            prerequisites: [],
            requiredPolicyRuleKeys: ['ARCH-1'],
            requiredInvariantIds: ['INV-1'],
            acceptanceCriteriaSeeds: ['Domain layer isolated'],
            postSeedOnly: true
          }
        ]
      },
      createdBy: ACTOR_ID,
      createdAt: NOW
    });

    const pinned = makeStorySetPinnedInputs({
      architecturePolicyRevisionId: policy.id,
      architecturePolicyDigest: policy.policyDigest,
      effectivePolicyDigest: policy.policyDigest,
      architectureFoundationRevisionId: foundation.id,
      architectureFoundationDigest: foundation.foundationContentDigest
    });

    const foundSlice = makeSlice('found-slice', [REQ_1], {
      sliceKind: 'foundation',
      postSeedOnly: true,
      architectureTraceability: {
        policyRevisionId: policy.id,
        policyDigest: policy.policyDigest,
        architectureFoundationRevisionId: foundation.id,
        architectureFoundationContentDigest: foundation.foundationContentDigest,
        executableFoundationStoryKey: 'found-core',
        boundedContextKey: 'orders',
        layerScope: ['domain'],
        requiredPolicyRuleKeys: ['ARCH-1'],
        requiredInvariantIds: ['INV-1'],
        allowedInteractionContractKeys: [],
        adrKeys: [],
        appliedExceptionRefs: []
      }
    });

    // Slice B in billing depends on Slice A in orders (non-foundation) WITHOUT interaction contract,
    // lacks foundation prerequisite, introduces microservice, and lacks architectureAc!
    const ordersSlice = makeSlice('orders-cap', [REQ_1], {
      prerequisiteSliceKeys: ['found-slice'],
      prerequisiteStoryIds: [foundSlice.storyId],
      architectureTraceability: {
        policyRevisionId: policy.id,
        policyDigest: policy.policyDigest,
        boundedContextKey: 'orders',
        layerScope: ['domain', 'application'],
        requiredPolicyRuleKeys: ['ARCH-1'],
        requiredInvariantIds: ['INV-1'],
        allowedInteractionContractKeys: [],
        adrKeys: [],
        appliedExceptionRefs: []
      }
    });
    const billingSlice = makeSlice('billing-cap', [REQ_2], {
      title: 'Deploy billing as a separate microservice',
      prerequisiteSliceKeys: ['orders-cap'],
      prerequisiteStoryIds: [ordersSlice.storyId],
      architectureTraceability: {
        policyRevisionId: policy.id,
        policyDigest: policy.policyDigest,
        boundedContextKey: 'billing',
        layerScope: ['domain'],
        requiredPolicyRuleKeys: ['ARCH-1'],
        requiredInvariantIds: ['INV-1'],
        allowedInteractionContractKeys: [],
        adrKeys: [],
        appliedExceptionRefs: []
      }
    });

    const storySet = makeStorySetRevision(
      [foundSlice, ordersSlice, billingSlice],
      [
        makeStagedStory(foundSlice, pinned),
        makeStagedStory(ordersSlice, pinned),
        makeStagedStory(billingSlice, pinned)
      ],
      pinned
    );

    const result = runDeterministicEpicReview({
      storySet,
      inScopeRequirementRevisionIds: [REQ_1, REQ_2],
      architecturePolicy: policy,
      architectureFoundation: foundation,
      designBranchMode: 'no-design',
      designRequired: false,
      attemptNumber: 1,
      evaluatedAt: NOW
    });

    const categories = new Set(result.findings.map((f) => f.category));
    expect(categories.has('invalid-cross-context-dependency')).toBe(true);
    expect(categories.has('unauthorized-architecture-change')).toBe(true);
    expect(categories.has('missing-boundary-ac')).toBe(true);
  });

  it('detects planted UI design defects: omitted UI state, missing exact design ref, design-behavior conflict', () => {
    const vic = createEpicVisualIntentContractRevision({
      id: createEpicVisualIntentContractRevisionId('evic-1'),
      contractId: createEpicVisualIntentContractId('evic-c-1'),
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: CANDIDATE_ID,
      scope: SCOPE,
      revisionNumber: 1,
      status: 'APPROVED',
      authorityClassification: 'founder-approved-visual-intent-contract',
      applicability: 'applicable',
      pinnedInputs: {
        approvedBaselineId: BASELINE_ID,
        approvedBaselineDigest: DIGEST_A,
        confirmedDesignObservationsDigest: DIGEST_B,
        visualInspectionRecordIds: []
      },
      visualAnalysisDisclosure: {
        visualEvidenceMode: 'founder-confirmed-observations',
        providerName: 'fixture',
        providerSupportsImageInput: false,
        providerMode: 'fixture',
        inspectedAssets: [],
        omittedAssets: [],
        confirmedObservationIds: [],
        limitationsNotice: 'No images transmitted'
      },
      screens: [
        {
          screenId: 'scr-dashboard',
          label: 'Dashboard',
          route: '/dashboard',
          viewports: ['desktop'],
          states: [
            { stateKind: 'success', stateLabel: 'Loaded', coverageStatus: 'covered' },
            { stateKind: 'empty', stateLabel: 'Empty State', coverageStatus: 'covered' }
          ],
          layoutExpectations: ['Grid'],
          interactionExpectations: ['Filter'],
          accessibilityExpectations: ['WCAG AA'],
          sourceReferences: [
            {
              locator: 'screens/dashboard.png',
              assetRelativePath: 'screens/dashboard.png',
              contentHash: DIGEST_C,
              evidenceKind: 'screen-metadata'
            }
          ],
          linkedRequirementRevisionIds: [REQ_1],
          applicableStoryKeys: ['ui-dash'],
          objectiveVerificationCriteria: ['Renders loaded and empty states']
        }
      ],
      componentAndTokenRules: {
        rules: [],
        referenceHtmlCssPolicy: 'reference-only-never-auto-implement'
      },
      referenceOnlyAssets: [],
      deviationsAndUnknowns: [
        {
          deviationKey: 'dev-1',
          category: 'deviation',
          description: 'Mockup shows delete button banned by canonical spec',
          resolutionStatus: 'unresolved'
        }
      ],
      reconciliationSummary: {
        linkedFindingIds: [],
        linkedProposalIds: [],
        derivedCandidates: [],
        resolvedSharedDesignDivergenceKeys: [],
        unverifiedVisualClaims: []
      },
      createdBy: ACTOR_ID,
      createdAt: NOW
    });

    const pinned = makeStorySetPinnedInputs({
      designBranchMode: 'design-first',
      designRequired: true,
      visualIntentContractRevisionId: vic.id,
      visualIntentContractDigest: vic.contractContentDigest
    });

    const uiSlice = makeSlice('ui-dash', [REQ_1, REQ_2], {
      sliceKind: 'ui-capability',
      uiDesignRefs: {
        visualIntentContractRevisionId: createEpicVisualIntentContractRevisionId('evic-wrong'),
        visualIntentContractDigest: DIGEST_B,
        designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
        screenRefs: [
          {
            screenId: 'scr-dashboard',
            coveredStates: ['Loaded'], // omits Empty State!
            assetHashes: []
          }
        ],
        sharedComponentTokenRuleKeys: []
      }
    });

    const storySet = makeStorySetRevision([uiSlice], [makeStagedStory(uiSlice, pinned)], pinned);

    const result = runDeterministicEpicReview({
      storySet,
      inScopeRequirementRevisionIds: [REQ_1, REQ_2],
      visualIntentContract: vic,
      designBranchMode: 'design-first',
      designRequired: true,
      attemptNumber: 1,
      evaluatedAt: NOW
    });

    const categories = new Set(result.findings.map((f) => f.category));
    expect(categories.has('design-behavior-conflict')).toBe(true);
    expect(categories.has('omitted-ui-screen-or-state')).toBe(true);
    expect(categories.has('missing-exact-design-ref')).toBe(true);
  });

  it('enforces assertRemediationAuthorityGuard and escalation waiver invariants', () => {
    const pinned = makeStorySetPinnedInputs();
    const slice = makeSlice('core', [REQ_1, REQ_2]);
    const rev1 = makeStorySetRevision([slice], [makeStagedStory(slice, pinned)], pinned);

    // Mutated requirement IDs must throw EpicRemediationAuthorityViolationError
    const badPinned = makeStorySetPinnedInputs({
      inScopeRequirementRevisionIds: [REQ_1, REQ_OUT]
    });
    const rev2BadReqs = makeStorySetRevision(
      [slice],
      [makeStagedStory(slice, badPinned)],
      badPinned,
      {
        id: createEpicStorySetRevisionId('essr-2'),
        revisionNumber: 2,
        supersedesRevisionId: rev1.id
      }
    );

    expect(() =>
      assertRemediationAuthorityGuard({
        sourceStorySet: rev1,
        remediatedStorySet: rev2BadReqs,
        pinnedInputs: makeReviewPinnedInputs()
      })
    ).toThrow(EpicRemediationAuthorityViolationError);

    // Escalation with deterministic finding cannot be waived via accepted-by-founder
    const reviewWithDetEscalation = createEpicIndependentReview({
      id: createEpicIndependentReviewId('eir-det'),
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: CANDIDATE_ID,
      scope: SCOPE,
      reviewNumber: 1,
      storySetId: rev1.storySetId,
      storySetRevisionId: rev1.id,
      storySetContentDigest: rev1.storySetContentDigest,
      pinnedInputs: makeReviewPinnedInputs(),
      initialAttempt: {
        attemptId: 'era-1',
        freshInvocationMarker: 'marker-1',
        executedAt: NOW
      },
      initialFindings: [
        {
          category: 'unauthorized-architecture-change',
          origin: 'deterministic-structural',
          visualEvidenceMode: 'deterministic-check',
          ruleCode: 'DET_UNAUTHORIZED_ARCH_CHANGE',
          severity: 'blocking',
          materiality: 'material',
          remediationEligibility: 'founder-decision-required',
          title: 'Unauthorized microservice',
          description: 'Contradicts policy',
          evidence: [{ artifactKind: 'epic-story-set', artifactId: rev1.id, excerpt: 'ms' }],
          recommendedAction: 'Fix upstream',
          attemptNumber: 1
        }
      ],
      createdBy: ACTOR_ID,
      createdAt: NOW
    });

    expect(reviewWithDetEscalation.status).toBe('ESCALATED_TO_FOUNDER');
    const esc = reviewWithDetEscalation.escalations[0]!;
    expect(esc.waivableByFounderDecision).toBe(false);

    // Agent actor rejected
    expect(() =>
      resolveEpicReviewEscalation({
        review: reviewWithDetEscalation,
        escalationId: esc.id,
        actor: AGENT_ACTOR,
        disposition: 'requires-upstream-change-and-rerun',
        rationale: 'Agent attempt',
        resolvedAt: NOW
      })
    ).toThrow();

    // Accepted-by-founder rejected on non-waivable deterministic escalation
    expect(() =>
      resolveEpicReviewEscalation({
        review: reviewWithDetEscalation,
        escalationId: esc.id,
        actor: HUMAN_ACTOR,
        disposition: 'accepted-by-founder',
        rationale: 'Try to waive',
        resolvedAt: NOW
      })
    ).toThrow(EpicIndependentReviewValidationError);

    // requires-upstream-change-and-rerun keeps status non-PASSED
    const acknowledged = resolveEpicReviewEscalation({
      review: reviewWithDetEscalation,
      escalationId: esc.id,
      actor: HUMAN_ACTOR,
      disposition: 'requires-upstream-change-and-rerun',
      rationale: 'Will fix policy exception upstream',
      resolvedAt: NOW
    });
    expect(acknowledged.status).toBe('ESCALATED_TO_FOUNDER');
    expect(acknowledged.escalations[0]!.status).toBe('acknowledged-awaiting-rerun');
  });

  it('tracks finalStorySetRevisionId across bounded remediation and fails closed in readiness', () => {
    const pinned = makeStorySetPinnedInputs();
    const slice = makeSlice('core', [REQ_1, REQ_2]);
    const rev1 = makeStorySetRevision([slice], [makeStagedStory(slice, pinned)], pinned);
    const rev2 = makeStorySetRevision([slice], [makeStagedStory(slice, pinned)], pinned, {
      id: createEpicStorySetRevisionId('essr-2'),
      revisionNumber: 2,
      supersedesRevisionId: rev1.id
    });

    const review1 = createEpicIndependentReview({
      id: createEpicIndependentReviewId('eir-rem'),
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: CANDIDATE_ID,
      scope: SCOPE,
      reviewNumber: 1,
      storySetId: rev1.storySetId,
      storySetRevisionId: rev1.id,
      storySetContentDigest: rev1.storySetContentDigest,
      pinnedInputs: makeReviewPinnedInputs(),
      initialAttempt: {
        attemptId: 'era-1',
        freshInvocationMarker: 'marker-1',
        executedAt: NOW
      },
      initialFindings: [
        {
          category: 'scope-creep',
          origin: 'deterministic-structural',
          visualEvidenceMode: 'deterministic-check',
          ruleCode: 'DET_SCOPE_CREEP_CODE_LEAKAGE',
          severity: 'blocking',
          materiality: 'minor',
          remediationEligibility: 'auto-remediable-in-scope',
          title: 'Code leakage',
          description: 'Contains file path',
          evidence: [{ artifactKind: 'epic-story-set', artifactId: rev1.id, excerpt: 'src/a.ts' }],
          targetSliceKeys: ['core'],
          recommendedAction: 'Strip',
          attemptNumber: 1
        }
      ],
      createdBy: ACTOR_ID,
      createdAt: NOW
    });

    const updated = recordRemediationAndReReview({
      review: review1,
      remediation: {
        remediationAttemptId: 'erem-1',
        sourceStorySetRevisionId: rev1.id,
        targetStorySetRevisionId: rev2.id,
        targetStorySetContentDigest: rev2.storySetContentDigest,
        targetedFindingFingerprints: [review1.findings[0]!.fingerprint],
        operations: [
          {
            operationKind: 'strip-scope-creep',
            targetSliceKey: 'core',
            targetStoryId: slice.storyId,
            description: 'Stripped path',
            findingFingerprints: [review1.findings[0]!.fingerprint]
          }
        ],
        executedAt: NOW
      },
      reReview: {
        attemptId: 'era-2',
        freshInvocationMarker: 'marker-2',
        executedAt: NOW,
        findings: []
      },
      convergenceDecision: {
        status: 'PASSED',
        convergenceStatus: 'converged'
      }
    });

    expect(updated.initialStorySetRevisionId).toBe(rev1.id);
    expect(updated.finalStorySetRevisionId).toBe(rev2.id);
    expect(updated.status).toBe('PASSED');

    const staleness = evaluateIndependentReviewStaleness(updated, {
      latestStorySetRevisionId: rev2.id,
      latestStorySetContentDigest: rev2.storySetContentDigest,
      approvedBaselineId: BASELINE_ID,
      approvedBaselineDigest: DIGEST_A,
      inScopeRequirementRevisionIds: [REQ_1, REQ_2]
    });
    expect(staleness.isStale).toBe(false);

    const readiness = evaluateIndependentReviewReadiness(updated, {
      latestStorySetRevisionId: rev2.id,
      latestStorySetContentDigest: rev2.storySetContentDigest,
      approvedBaselineId: BASELINE_ID,
      approvedBaselineDigest: DIGEST_A,
      inScopeRequirementRevisionIds: [REQ_1, REQ_2]
    });
    expect(readiness.isPassed).toBe(true);

    // Candidate readiness fails closed when independent review is missing or blocked
    const manifest = createEpicCompilationInputManifest({
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      originKind: 'direct-epic',
      approvedBaselineId: BASELINE_ID,
      approvedBaselineDigest: DIGEST_A,
      target: {
        mode: 'greenfield-planning-only',
        prospectiveRepositorySlug: 'org-repo',
        targetStatus: 'prospective-unseeded'
      },
      designBranch: {
        mode: 'no-design',
        required: false
      }
    });

    const missingReport = evaluateEpicCompilationReadiness({
      inputManifest: manifest,
      independentReviewState: {
        exists: false,
        isPassed: false,
        isStale: false
      },
      evaluatedAt: NOW
    });
    expect(missingReport.blockers.map((b) => b.code)).toContain('INDEPENDENT_REVIEW_MISSING');

    // Nonconvergence detection
    const conv = evaluateConvergenceAndEscalation({
      previousBlockingFingerprints: [review1.findings[0]!.fingerprint],
      targetedFingerprints: [review1.findings[0]!.fingerprint],
      currentFindings: review1.findings,
      remediationAttemptsUsed: 1,
      maxRemediationAttempts: 2
    });
    expect(conv.status).toBe('ESCALATED_TO_FOUNDER');
    expect(conv.convergenceStatus).toBe('nonconvergent-repeated-findings');
  });

  it('accepts any matching interaction contract when multiple contracts exist between the same bounded contexts', () => {
    const policy = createArchitecturePolicyRevision({
      id: createArchitecturePolicyRevisionId('pol-multi-1'),
      policyId: createArchitecturePolicyId('apol-multi-1'),
      productId: PRODUCT_ID,
      revisionNumber: 1,
      profileKind: 'clean-architecture-pragmatic-ddd-modular-monolith',
      specification: {
        applicability: {
          targetModes: ['greenfield', 'brownfield'],
          scopeSummary: 'All product initiatives'
        },
        decisions: {
          deploymentTopology: 'modular-monolith',
          architecturalLayering: 'clean-architecture',
          domainModelingIntensity: 'pragmatic-ddd'
        },
        normativeRules: [
          {
            key: 'ARCH-1',
            category: 'domain-purity',
            statement: 'Domain must remain pure',
            rationale: 'Prevent infrastructure coupling',
            materiality: 'material'
          }
        ],
        dependencyDirection: {
          summary: 'Inward',
          allowedDirections: ['application->domain'],
          forbiddenDirections: ['domain->infrastructure']
        },
        allowedCrossModuleInteractions: {
          summary: 'Explicit contracts',
          allowedPatterns: ['ports'],
          forbiddenPatterns: ['shared-db']
        },
        domainPurity: {
          summary: 'Pure domain',
          pureModules: ['packages/domain'],
          prohibitedDependenciesInDomain: ['contracts', 'infrastructure']
        },
        compositionRoot: {
          summary: 'Single composition root',
          assemblyRules: ['Wire adapters in apps/orchestrator/src/http/composition.ts']
        },
        testAndValidationObligations: {
          summary: 'Pure domain unit tests',
          requiredChecks: ['unit', 'boundaries'],
          boundaryVerificationRequired: true
        },
        explicitNonGoals: []
      },
      rationale: 'Standard modular monolith',
      createdBy: ACTOR_ID,
      createdAt: NOW
    });

    const foundation = createEpicArchitectureFoundationRevision({
      id: createEpicArchitectureFoundationRevisionId('eaf-multi-1'),
      foundationId: createEpicArchitectureFoundationId('eafid-multi-1'),
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: CANDIDATE_ID,
      revisionNumber: 1,
      status: 'READY_FOR_APPROVAL',
      authorityClassification: 'proposed-foundation',
      planningMode: 'greenfield-foundation',
      modelingProfile: 'pragmatic-ddd-clean-architecture',
      pinnedInputs: {
        approvedBaselineId: BASELINE_ID,
        approvedBaselineDigest: DIGEST_A,
        policyId: policy.policyId,
        policyRevisionId: policy.id,
        policyRevisionNumber: policy.revisionNumber,
        policyDigest: policy.policyDigest,
        effectivePolicyDigest: policy.policyDigest,
        policyProfileKind: policy.profileKind,
        appliedExceptionRefs: [],
        pinnedSourceRevisions: [],
        pinnedDecisionRevisions: [],
        targetContext: {
          targetMode: 'greenfield-planning-only',
          targetStatus: 'prospective-unseeded',
          architectureOrigin: 'greenfield',
          repoEvidenceState: 'declared-unseeded-empty',
          prospectiveRepositorySlug: 'org-repo'
        }
      },
      rationaleSummary: 'Foundation',
      modelingSizingRationale: 'Appropriate',
      technologyChoices: [],
      ubiquitousLanguage: [],
      boundedContexts: [
        {
          contextKey: 'orders',
          name: 'Orders',
          responsibility: 'Manage orders',
          ownership: 'Orders team',
          requirementRevisionIds: [REQ_1]
        },
        {
          contextKey: 'billing',
          name: 'Billing',
          responsibility: 'Manage billing',
          ownership: 'Billing team',
          requirementRevisionIds: [REQ_2]
        }
      ],
      interactionContracts: [
        {
          contractKey: 'orders-to-billing-v1',
          fromContextKey: 'orders',
          toContextKey: 'billing',
          mechanism: 'domain-event',
          contractSummary: 'First contract',
          allowedByPolicyRuleKeys: ['ARCH-1'],
          forbiddenCouplings: []
        },
        {
          contractKey: 'orders-to-billing-v2',
          fromContextKey: 'orders',
          toContextKey: 'billing',
          mechanism: 'sync-query',
          contractSummary: 'Second contract',
          allowedByPolicyRuleKeys: ['ARCH-1'],
          forbiddenCouplings: []
        }
      ],
      domainModel: {
        modelingStyle: 'pragmatic-ddd',
        entities: [],
        valueObjects: [],
        aggregates: [],
        invariants: [],
        ownershipAndTransactionBoundaries: []
      },
      layerArchitecture: {
        layers: [],
        applicationPorts: [],
        compositionRoots: [],
        packageModuleDirection: { allowedDirections: [], forbiddenDirections: [] },
        dependencyRestrictions: []
      },
      testStrategy: {
        unit: [],
        contract: [],
        integration: [],
        boundaryCheck: ['pnpm boundaries'],
        adversarialAndRegression: []
      },
      adrDrafts: [],
      bootstrapSpecification: {
        applicable: true,
        onboardingGuideReference: 'docs/onboarding.md',
        planningOnlyDisclaimer: 'Planning only',
        checklistItems: [],
        evidenceLimitations: 'Unseeded'
      },
      foundationWorkPlan: {
        operatorPreAdmissionGate: {
          checklistStepIds: [],
          executableInSdlcGraph: false,
          note: 'Operator only'
        },
        executableFoundationStories: []
      },
      createdBy: ACTOR_ID,
      createdAt: NOW
    });

    const pinned = makeStorySetPinnedInputs({
      architecturePolicyRevisionId: policy.id,
      architecturePolicyDigest: policy.policyDigest,
      effectivePolicyDigest: policy.policyDigest,
      architectureFoundationRevisionId: foundation.id,
      architectureFoundationDigest: foundation.foundationContentDigest
    });

    const ordersSlice = makeSlice('orders-cap', [REQ_1], {
      architectureTraceability: {
        policyRevisionId: policy.id,
        policyDigest: policy.policyDigest,
        boundedContextKey: 'orders',
        layerScope: ['domain'],
        requiredPolicyRuleKeys: ['ARCH-1'],
        requiredInvariantIds: ['INV-1'],
        allowedInteractionContractKeys: [],
        adrKeys: [],
        appliedExceptionRefs: []
      }
    });
    const billingSlice = makeSlice('billing-cap', [REQ_2], {
      prerequisiteSliceKeys: ['orders-cap'],
      prerequisiteStoryIds: [ordersSlice.storyId],
      architectureTraceability: {
        policyRevisionId: policy.id,
        policyDigest: policy.policyDigest,
        boundedContextKey: 'billing',
        layerScope: ['domain'],
        requiredPolicyRuleKeys: ['ARCH-1'],
        requiredInvariantIds: ['INV-1'],
        allowedInteractionContractKeys: ['orders-to-billing-v2'],
        adrKeys: [],
        appliedExceptionRefs: []
      }
    });

    const storySet = makeStorySetRevision(
      [ordersSlice, billingSlice],
      [makeStagedStory(ordersSlice, pinned), makeStagedStory(billingSlice, pinned)],
      pinned
    );

    const result = runDeterministicEpicReview({
      storySet,
      inScopeRequirementRevisionIds: [REQ_1, REQ_2],
      architecturePolicy: policy,
      architectureFoundation: foundation,
      designBranchMode: 'no-design',
      designRequired: false,
      attemptNumber: 1,
      evaluatedAt: NOW
    });

    expect(result.findings.some((f) => f.ruleCode === 'DET_INVALID_CROSS_CONTEXT_DEP')).toBe(false);
  });
});
