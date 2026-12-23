import { describe, expect, it } from 'vitest';
import {
  computeSliceInputDigest,
  computeStorySetCoverageReport,
  createActorId,
  createArchitecturePolicyId,
  createArchitecturePolicyRevision,
  createArchitecturePolicyRevisionId,
  createEpicArchitectureFoundationId,
  createEpicArchitectureFoundationRevision,
  createEpicArchitectureFoundationRevisionId,
  createEpicCompilationCandidateId,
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
  deriveEpicStorySetProjectionId,
  deriveEpicStorySetStoryId,
  runDeterministicEpicReview,
  type EpicDecompositionPlan,
  type EpicReviewFindingCategory,
  type EpicStorySliceSpec,
  type StorySetPinnedInputs
} from '@solutions-studio/domain';

const NOW = createInstant('2026-12-23T15:00:00.000Z');
const PRODUCT_ID = createProductId('prod-adv-145');
const INITIATIVE_ID = createInitiativeId('init-adv-145');
const CANDIDATE_ID = createEpicCompilationCandidateId('cand-adv-145');
const SCOPE = createInitiativeScope(PRODUCT_ID, INITIATIVE_ID);
const BASELINE_ID = createRequirementsBaselineId('base-adv-145');
const ACTOR_ID = createActorId('founder-1');
const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);
const DIGEST_C = 'c'.repeat(64);
const REQ_1 = createRequirementRevisionId('REQ-1-R1');
const REQ_2 = createRequirementRevisionId('REQ-2-R1');
const REQ_OUT = createRequirementRevisionId('REQ-OUT-R1');

interface AdversarialFixture {
  readonly id: string;
  readonly description: string;
  readonly expectedCategory: EpicReviewFindingCategory | null; // null = clean negative control
  readonly run: () => ReturnType<typeof runDeterministicEpicReview>;
}

function basePinned(overrides: Partial<StorySetPinnedInputs> = {}): StorySetPinnedInputs {
  return {
    approvedBaselineId: BASELINE_ID,
    approvedBaselineDigest: DIGEST_A,
    inScopeRequirementRevisionIds: [REQ_1],
    pinnedDecisionRefs: [],
    approvedExceptionRefs: [],
    designBranchMode: 'no-design',
    designRequired: false,
    ...overrides
  };
}

function baseSlice(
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
    objective: `Deliver complete ${sliceKey} capability with deterministic validation and persistence`,
    inScope: [`Deliver ${sliceKey}`],
    outOfScope: ['Out of scope'],
    requirementRevisionIds: reqs,
    prerequisiteSliceKeys: [],
    prerequisiteStoryIds: [],
    independentVerificationSummary: 'Unit + integration tests',
    ...overrides
  };
}

function baseStaged(slice: EpicStorySliceSpec, pinned: StorySetPinnedInputs) {
  const story = createStory({
    id: slice.storyId,
    baselineId: BASELINE_ID,
    title: slice.title,
    narrative: { role: 'user', feature: slice.sliceKey, benefit: 'value' },
    requirementRevisionIds: slice.requirementRevisionIds,
    dependencies: slice.prerequisiteStoryIds,
    scenarios: [
      {
        title: 'Happy path',
        requirementRevisionIds: slice.requirementRevisionIds,
        steps: [
          { keyword: 'Given', text: 'valid inputs' },
          { keyword: 'When', text: 'action runs' },
          { keyword: 'Then', text: 'outcome matches' }
        ]
      }
    ],
    acceptanceCriteria: [`Satisfies ${slice.requirementRevisionIds.join(', ')}`],
    gherkinText: 'Feature: Cap\n  Scenario: Happy\n    Given valid\n    When run\n    Then ok',
    createdAt: NOW,
    richSpecification: {
      objective: slice.objective,
      inScope: slice.inScope,
      outOfScope: slice.outOfScope,
      businessRules: [
        {
          ruleId: 'BR-1',
          normativeText:
            'Enforce deterministic domain validation invariants on all capability inputs',
          sourceRefIds: slice.requirementRevisionIds,
          authorityKind: 'requirement-revision'
        }
      ],
      nfrs: [],
      sharedContractInputsOutputs: [],
      behavioralAc: [
        {
          acId: 'AC-1',
          statement: 'Verify capability produces deterministic persisted output for valid inputs',
          verificationMethod:
            'Assert persisted record matches expected schema and state transition',
          requirementRevisionIds: slice.requirementRevisionIds
        }
      ],
      negativeCases: [
        {
          caseId: 'NEG-1',
          category: 'validation',
          trigger: 'Caller submits malformed or missing required input fields',
          expectedOutcome: 'Reject request with 422 validation error and preserve prior state',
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
    sliceInputDigest: computeSliceInputDigest(slice, pinned),
    status: 'generated' as const,
    story,
    contentHash: DIGEST_B,
    normativeContentHash: story.normativeContentHash,
    attemptCount: 1,
    repairsNeeded: 0,
    declaredBaselineId: BASELINE_ID,
    declaredRequirementRevisionIds: slice.requirementRevisionIds,
    declaredPolicyConstraintRevisionIds: [],
    declaredEngineeringDecisionIds: [],
    validationErrors: [],
    verifiedAt: NOW
  };
}

function makeSet(
  slices: readonly EpicStorySliceSpec[],
  staged: ReturnType<typeof baseStaged>[],
  pinned: StorySetPinnedInputs
) {
  const plan: EpicDecompositionPlan = {
    strategy: 'greenfield-foundation-then-capabilities',
    slicingRationale: 'Vertical split',
    slices,
    uncoveredRequirements: [],
    excludedOperatorSeedTaskIds: [],
    splitDecisions: []
  };
  return createEpicStorySetRevision({
    id: createEpicStorySetRevisionId('essr-adv'),
    storySetId: createEpicStorySetId('ess-adv'),
    productId: PRODUCT_ID,
    initiativeId: INITIATIVE_ID,
    candidateId: CANDIDATE_ID,
    revisionNumber: 1,
    status: 'READY_FOR_APPROVAL',
    pinnedInputs: pinned,
    decompositionPlan: plan,
    stagedStories: staged,
    coverageReport: computeStorySetCoverageReport(pinned.inScopeRequirementRevisionIds, plan),
    validationReport: { isValid: true, issues: [], validatedAt: NOW },
    createdAt: NOW,
    updatedAt: NOW
  });
}

function buildAdversarialFixtures(): readonly AdversarialFixture[] {
  const policy = createArchitecturePolicyRevision({
    id: createArchitecturePolicyRevisionId('apr-adv'),
    policyId: createArchitecturePolicyId('ap-adv'),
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
    rationale: 'Standard',
    createdBy: ACTOR_ID,
    createdAt: NOW
  });

  const foundation = createEpicArchitectureFoundationRevision({
    id: createEpicArchitectureFoundationRevisionId('eaf-adv'),
    foundationId: createEpicArchitectureFoundationId('af-adv'),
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
        contextKey: 'ctx-a',
        name: 'A',
        responsibility: 'A',
        ownership: 'A',
        requirementRevisionIds: [REQ_1]
      },
      {
        contextKey: 'ctx-b',
        name: 'B',
        responsibility: 'B',
        ownership: 'B',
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
      unit: [],
      contract: [],
      integration: [],
      boundaryCheck: [],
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
        note: 'Op'
      },
      executableFoundationStories: [
        {
          storyKey: 'found-1',
          title: 'Found',
          intent: 'Core',
          boundedContextKey: 'ctx-a',
          layerScope: ['domain'],
          prerequisites: [],
          requiredPolicyRuleKeys: ['ARCH-1'],
          requiredInvariantIds: ['INV-1'],
          acceptanceCriteriaSeeds: ['Domain isolated'],
          postSeedOnly: true
        }
      ]
    },
    createdBy: ACTOR_ID,
    createdAt: NOW
  });

  const vic = createEpicVisualIntentContractRevision({
    id: createEpicVisualIntentContractRevisionId('evic-adv'),
    contractId: createEpicVisualIntentContractId('evic-c-adv'),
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
      limitationsNotice: 'None'
    },
    screens: [
      {
        screenId: 'scr-1',
        label: 'Home',
        route: '/',
        viewports: ['desktop'],
        states: [{ stateKind: 'success', stateLabel: 'Ready', coverageStatus: 'covered' }],
        layoutExpectations: ['Grid'],
        interactionExpectations: ['Click'],
        accessibilityExpectations: ['WCAG AA'],
        sourceReferences: [
          {
            locator: 'home.png',
            assetRelativePath: 'home.png',
            contentHash: DIGEST_C,
            evidenceKind: 'screen-metadata'
          }
        ],
        linkedRequirementRevisionIds: [REQ_1],
        applicableStoryKeys: ['ui-1'],
        objectiveVerificationCriteria: ['Renders']
      }
    ],
    componentAndTokenRules: {
      rules: [],
      referenceHtmlCssPolicy: 'reference-only-never-auto-implement'
    },
    referenceOnlyAssets: [],
    deviationsAndUnknowns: [],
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

  return [
    {
      id: 'adv-01-missing-ac',
      description: 'Planted uncovered requirement (missing AC)',
      expectedCategory: 'missing-ac',
      run: () => {
        const p = basePinned({ inScopeRequirementRevisionIds: [REQ_1, REQ_2] });
        const s1 = baseSlice('s1', [REQ_1]);
        const st = baseStaged(s1, p);
        const uiStory = createStory({
          ...st.story,
          richSpecification: {
            ...st.story.richSpecification!,
            visualAc: {
              visualIntentContractRevisionId: vic.id,
              visualIntentContractDigest: vic.contractContentDigest,
              designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
              screenTargets: [
                {
                  screenId: 'scr-1',
                  route: '/',
                  viewports: ['desktop'],
                  states: ['Ready'],
                  assetRefs: [
                    {
                      locator: 'home.png',
                      assetRelativePath: 'home.png',
                      contentHash: DIGEST_C
                    }
                  ]
                }
              ],
              componentAndTokenReuse: ['Use Button from design system'],
              responsiveExpectations: ['Fluid desktop layout at 1280px'],
              interactionExpectations: ['Button triggers primary action'],
              accessibilityExpectations: ['WCAG AA contrast and keyboard focus'],
              visualVerificationChecks: [
                {
                  checkId: 'vc-1',
                  kind: 'playwright-screenshot-inspection',
                  target: '/',
                  expectation: 'Home screen renders Ready state cleanly',
                  meaningfulRationale: 'Verify primary UI state'
                }
              ]
            }
          }
        });
        const cleanStaged = {
          ...st,
          story: uiStory,
          normativeContentHash: uiStory.normativeContentHash
        };
        return runDeterministicEpicReview({
          storySet: makeSet([s1], [cleanStaged], p),
          inScopeRequirementRevisionIds: [REQ_1, REQ_2],
          designBranchMode: 'no-design',
          designRequired: false,
          attemptNumber: 1,
          evaluatedAt: NOW
        });
      }
    },
    {
      id: 'adv-02-dependency-error',
      description: 'Planted dependency cycle',
      expectedCategory: 'dependency-error',
      run: () => {
        const p = basePinned({ inScopeRequirementRevisionIds: [REQ_1, REQ_2] });
        const s1Id = deriveEpicStorySetStoryId(CANDIDATE_ID, 's1');
        const s2Id = deriveEpicStorySetStoryId(CANDIDATE_ID, 's2');
        const s1 = baseSlice('s1', [REQ_1], {
          prerequisiteSliceKeys: ['s2'],
          prerequisiteStoryIds: [s2Id]
        });
        const s2 = baseSlice('s2', [REQ_2], {
          prerequisiteSliceKeys: ['s1'],
          prerequisiteStoryIds: [s1Id]
        });
        return runDeterministicEpicReview({
          storySet: makeSet([s1, s2], [baseStaged(s1, p), baseStaged(s2, p)], p),
          inScopeRequirementRevisionIds: [REQ_1, REQ_2],
          designBranchMode: 'no-design',
          designRequired: false,
          attemptNumber: 1,
          evaluatedAt: NOW
        });
      }
    },
    {
      id: 'adv-03-scope-creep',
      description: 'Planted file-path code leakage',
      expectedCategory: 'scope-creep',
      run: () => {
        const p = basePinned();
        const s1 = baseSlice('s1', [REQ_1]);
        const st = baseStaged(s1, p);
        const hacked = {
          ...st,
          story: createStory({
            ...st.story,
            acceptanceCriteria: ['Edit apps/orchestrator/src/foo.ts']
          })
        };
        return runDeterministicEpicReview({
          storySet: makeSet([s1], [hacked], p),
          inScopeRequirementRevisionIds: [REQ_1],
          designBranchMode: 'no-design',
          designRequired: false,
          attemptNumber: 1,
          evaluatedAt: NOW
        });
      }
    },
    {
      id: 'adv-04-invalid-cross-context-dep',
      description: 'Planted cross-context dependency without contract',
      expectedCategory: 'invalid-cross-context-dependency',
      run: () => {
        const p = basePinned({ inScopeRequirementRevisionIds: [REQ_1, REQ_2] });
        const s1 = baseSlice('s1', [REQ_1], {
          architectureTraceability: {
            policyRevisionId: policy.id,
            policyDigest: policy.policyDigest,
            boundedContextKey: 'ctx-a',
            layerScope: ['domain'],
            requiredPolicyRuleKeys: ['ARCH-1'],
            requiredInvariantIds: ['INV-1'],
            allowedInteractionContractKeys: [],
            adrKeys: [],
            appliedExceptionRefs: []
          }
        });
        const s2 = baseSlice('s2', [REQ_2], {
          prerequisiteSliceKeys: ['s1'],
          prerequisiteStoryIds: [s1.storyId],
          architectureTraceability: {
            policyRevisionId: policy.id,
            policyDigest: policy.policyDigest,
            boundedContextKey: 'ctx-b',
            layerScope: ['domain'],
            requiredPolicyRuleKeys: ['ARCH-1'],
            requiredInvariantIds: ['INV-1'],
            allowedInteractionContractKeys: [],
            adrKeys: [],
            appliedExceptionRefs: []
          }
        });
        return runDeterministicEpicReview({
          storySet: makeSet([s1, s2], [baseStaged(s1, p), baseStaged(s2, p)], p),
          inScopeRequirementRevisionIds: [REQ_1, REQ_2],
          architecturePolicy: policy,
          architectureFoundation: foundation,
          designBranchMode: 'no-design',
          designRequired: false,
          attemptNumber: 1,
          evaluatedAt: NOW
        });
      }
    },
    {
      id: 'adv-05-missing-foundation-prereq',
      description: 'Planted missing executable foundation slice',
      expectedCategory: 'missing-foundation-prerequisite',
      run: () => {
        const p = basePinned();
        const s1 = baseSlice('s1', [REQ_1]);
        const st = baseStaged(s1, p);
        const uiStory = createStory({
          ...st.story,
          richSpecification: {
            ...st.story.richSpecification!,
            visualAc: {
              visualIntentContractRevisionId: vic.id,
              visualIntentContractDigest: vic.contractContentDigest,
              designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
              screenTargets: [
                {
                  screenId: 'scr-1',
                  route: '/',
                  viewports: ['desktop'],
                  states: ['Ready'],
                  assetRefs: [
                    {
                      locator: 'home.png',
                      assetRelativePath: 'home.png',
                      contentHash: DIGEST_C
                    }
                  ]
                }
              ],
              componentAndTokenReuse: ['Use Button from design system'],
              responsiveExpectations: ['Fluid desktop layout at 1280px'],
              interactionExpectations: ['Button triggers primary action'],
              accessibilityExpectations: ['WCAG AA contrast and keyboard focus'],
              visualVerificationChecks: [
                {
                  checkId: 'vc-1',
                  kind: 'playwright-screenshot-inspection',
                  target: '/',
                  expectation: 'Home screen renders Ready state cleanly',
                  meaningfulRationale: 'Verify primary UI state'
                }
              ]
            }
          }
        });
        const cleanStaged = {
          ...st,
          story: uiStory,
          normativeContentHash: uiStory.normativeContentHash
        };
        return runDeterministicEpicReview({
          storySet: makeSet([s1], [cleanStaged], p),
          inScopeRequirementRevisionIds: [REQ_1],
          architecturePolicy: policy,
          architectureFoundation: foundation,
          designBranchMode: 'no-design',
          designRequired: false,
          attemptNumber: 1,
          evaluatedAt: NOW
        });
      }
    },
    {
      id: 'adv-06-unauthorized-arch-change',
      description: 'Planted microservice contradicting modular-monolith policy',
      expectedCategory: 'unauthorized-architecture-change',
      run: () => {
        const p = basePinned();
        const s1 = baseSlice('s1', [REQ_1], { title: 'Deploy as dedicated microservice' });
        const st = baseStaged(s1, p);
        const uiStory = createStory({
          ...st.story,
          richSpecification: {
            ...st.story.richSpecification!,
            visualAc: {
              visualIntentContractRevisionId: vic.id,
              visualIntentContractDigest: vic.contractContentDigest,
              designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
              screenTargets: [
                {
                  screenId: 'scr-1',
                  route: '/',
                  viewports: ['desktop'],
                  states: ['Ready'],
                  assetRefs: [
                    {
                      locator: 'home.png',
                      assetRelativePath: 'home.png',
                      contentHash: DIGEST_C
                    }
                  ]
                }
              ],
              componentAndTokenReuse: ['Use Button from design system'],
              responsiveExpectations: ['Fluid desktop layout at 1280px'],
              interactionExpectations: ['Button triggers primary action'],
              accessibilityExpectations: ['WCAG AA contrast and keyboard focus'],
              visualVerificationChecks: [
                {
                  checkId: 'vc-1',
                  kind: 'playwright-screenshot-inspection',
                  target: '/',
                  expectation: 'Home screen renders Ready state cleanly',
                  meaningfulRationale: 'Verify primary UI state'
                }
              ]
            }
          }
        });
        const cleanStaged = {
          ...st,
          story: uiStory,
          normativeContentHash: uiStory.normativeContentHash
        };
        return runDeterministicEpicReview({
          storySet: makeSet([s1], [cleanStaged], p),
          inScopeRequirementRevisionIds: [REQ_1],
          architecturePolicy: policy,
          designBranchMode: 'no-design',
          designRequired: false,
          attemptNumber: 1,
          evaluatedAt: NOW
        });
      }
    },
    {
      id: 'adv-07-missing-boundary-ac',
      description: 'Planted architecture-traceable slice without architectureAc',
      expectedCategory: 'missing-boundary-ac',
      run: () => {
        const p = basePinned();
        const s1 = baseSlice('s1', [REQ_1], {
          architectureTraceability: {
            policyRevisionId: policy.id,
            policyDigest: policy.policyDigest,
            boundedContextKey: 'ctx-a',
            layerScope: ['domain'],
            requiredPolicyRuleKeys: ['ARCH-1'],
            requiredInvariantIds: ['INV-1'],
            allowedInteractionContractKeys: [],
            adrKeys: [],
            appliedExceptionRefs: []
          }
        });
        const st = baseStaged(s1, p);
        const uiStory = createStory({
          ...st.story,
          richSpecification: {
            ...st.story.richSpecification!,
            visualAc: {
              visualIntentContractRevisionId: vic.id,
              visualIntentContractDigest: vic.contractContentDigest,
              designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
              screenTargets: [
                {
                  screenId: 'scr-1',
                  route: '/',
                  viewports: ['desktop'],
                  states: ['Ready'],
                  assetRefs: [
                    {
                      locator: 'home.png',
                      assetRelativePath: 'home.png',
                      contentHash: DIGEST_C
                    }
                  ]
                }
              ],
              componentAndTokenReuse: ['Use Button from design system'],
              responsiveExpectations: ['Fluid desktop layout at 1280px'],
              interactionExpectations: ['Button triggers primary action'],
              accessibilityExpectations: ['WCAG AA contrast and keyboard focus'],
              visualVerificationChecks: [
                {
                  checkId: 'vc-1',
                  kind: 'playwright-screenshot-inspection',
                  target: '/',
                  expectation: 'Home screen renders Ready state cleanly',
                  meaningfulRationale: 'Verify primary UI state'
                }
              ]
            }
          }
        });
        const cleanStaged = {
          ...st,
          story: uiStory,
          normativeContentHash: uiStory.normativeContentHash
        };
        return runDeterministicEpicReview({
          storySet: makeSet([s1], [cleanStaged], p),
          inScopeRequirementRevisionIds: [REQ_1],
          architecturePolicy: policy,
          designBranchMode: 'no-design',
          designRequired: false,
          attemptNumber: 1,
          evaluatedAt: NOW
        });
      }
    },
    {
      id: 'adv-08-invalid-required-design-artifact',
      description: 'Planted missing required visual intent contract',
      expectedCategory: 'invalid-required-design-artifact',
      run: () => {
        const p = basePinned({ designBranchMode: 'design-first', designRequired: true });
        const s1 = baseSlice('s1', [REQ_1]);
        const st = baseStaged(s1, p);
        const uiStory = createStory({
          ...st.story,
          richSpecification: {
            ...st.story.richSpecification!,
            visualAc: {
              visualIntentContractRevisionId: vic.id,
              visualIntentContractDigest: vic.contractContentDigest,
              designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
              screenTargets: [
                {
                  screenId: 'scr-1',
                  route: '/',
                  viewports: ['desktop'],
                  states: ['Ready'],
                  assetRefs: [
                    {
                      locator: 'home.png',
                      assetRelativePath: 'home.png',
                      contentHash: DIGEST_C
                    }
                  ]
                }
              ],
              componentAndTokenReuse: ['Use Button from design system'],
              responsiveExpectations: ['Fluid desktop layout at 1280px'],
              interactionExpectations: ['Button triggers primary action'],
              accessibilityExpectations: ['WCAG AA contrast and keyboard focus'],
              visualVerificationChecks: [
                {
                  checkId: 'vc-1',
                  kind: 'playwright-screenshot-inspection',
                  target: '/',
                  expectation: 'Home screen renders Ready state cleanly',
                  meaningfulRationale: 'Verify primary UI state'
                }
              ]
            }
          }
        });
        const cleanStaged = {
          ...st,
          story: uiStory,
          normativeContentHash: uiStory.normativeContentHash
        };
        return runDeterministicEpicReview({
          storySet: makeSet([s1], [cleanStaged], p),
          inScopeRequirementRevisionIds: [REQ_1],
          designBranchMode: 'design-first',
          designRequired: true,
          attemptNumber: 1,
          evaluatedAt: NOW
        });
      }
    },
    {
      id: 'adv-09-omitted-ui-screen',
      description: 'Planted omitted UI screen from visual intent contract',
      expectedCategory: 'omitted-ui-screen-or-state',
      run: () => {
        const p = basePinned({ designBranchMode: 'design-first', designRequired: true });
        const s1 = baseSlice('s1', [REQ_1]);
        return runDeterministicEpicReview({
          storySet: makeSet([s1], [baseStaged(s1, p)], p),
          inScopeRequirementRevisionIds: [REQ_1],
          visualIntentContract: vic,
          designBranchMode: 'design-first',
          designRequired: true,
          attemptNumber: 1,
          evaluatedAt: NOW
        });
      }
    },
    {
      id: 'adv-10-missing-exact-design-ref',
      description: 'Planted UI slice with wrong visualIntentContractRevisionId',
      expectedCategory: 'missing-exact-design-ref',
      run: () => {
        const p = basePinned({ designBranchMode: 'design-first', designRequired: true });
        const s1 = baseSlice('ui-1', [REQ_1], {
          sliceKind: 'ui-capability',
          uiDesignRefs: {
            visualIntentContractRevisionId: createEpicVisualIntentContractRevisionId('evic-bad'),
            visualIntentContractDigest: DIGEST_B,
            designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
            screenRefs: [{ screenId: 'scr-1', coveredStates: ['Ready'], assetHashes: [DIGEST_C] }],
            sharedComponentTokenRuleKeys: []
          }
        });
        const st = baseStaged(s1, p);
        const uiStory = createStory({
          ...st.story,
          richSpecification: {
            ...st.story.richSpecification!,
            visualAc: {
              visualIntentContractRevisionId: vic.id,
              visualIntentContractDigest: vic.contractContentDigest,
              designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
              screenTargets: [
                {
                  screenId: 'scr-1',
                  route: '/',
                  viewports: ['desktop'],
                  states: ['Ready'],
                  assetRefs: [
                    {
                      locator: 'home.png',
                      assetRelativePath: 'home.png',
                      contentHash: DIGEST_C
                    }
                  ]
                }
              ],
              componentAndTokenReuse: ['Use Button from design system'],
              responsiveExpectations: ['Fluid desktop layout at 1280px'],
              interactionExpectations: ['Button triggers primary action'],
              accessibilityExpectations: ['WCAG AA contrast and keyboard focus'],
              visualVerificationChecks: [
                {
                  checkId: 'vc-1',
                  kind: 'playwright-screenshot-inspection',
                  target: '/',
                  expectation: 'Home screen renders Ready state cleanly',
                  meaningfulRationale: 'Verify primary UI state'
                }
              ]
            }
          }
        });
        const cleanStaged = {
          ...st,
          story: uiStory,
          normativeContentHash: uiStory.normativeContentHash
        };
        return runDeterministicEpicReview({
          storySet: makeSet([s1], [cleanStaged], p),
          inScopeRequirementRevisionIds: [REQ_1],
          visualIntentContract: vic,
          designBranchMode: 'design-first',
          designRequired: true,
          attemptNumber: 1,
          evaluatedAt: NOW
        });
      }
    },
    {
      id: 'adv-11-design-behavior-conflict',
      description: 'Planted story asserting visual design overrides canonical behavior',
      expectedCategory: 'design-behavior-conflict',
      run: () => {
        const p = basePinned({ designBranchMode: 'design-first', designRequired: true });
        const s1 = baseSlice('ui-1', [REQ_1], {
          sliceKind: 'ui-capability',
          uiDesignRefs: {
            visualIntentContractRevisionId: vic.id,
            visualIntentContractDigest: vic.contractContentDigest,
            designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
            screenRefs: [{ screenId: 'scr-1', coveredStates: ['Ready'], assetHashes: [DIGEST_C] }],
            sharedComponentTokenRuleKeys: []
          }
        });
        const st = baseStaged(s1, p);
        const hacked = {
          ...st,
          story: createStory({
            ...st.story,
            acceptanceCriteria: ['Visual design overrides canonical behavior here']
          })
        };
        return runDeterministicEpicReview({
          storySet: makeSet([s1], [hacked], p),
          inScopeRequirementRevisionIds: [REQ_1],
          visualIntentContract: vic,
          designBranchMode: 'design-first',
          designRequired: true,
          attemptNumber: 1,
          evaluatedAt: NOW
        });
      }
    },
    {
      id: 'adv-12-out-of-scope-req',
      description: 'Planted out-of-scope requirement expansion',
      expectedCategory: 'scope-creep',
      run: () => {
        const p = basePinned();
        const s1 = baseSlice('s1', [REQ_1, REQ_OUT]);
        const st = baseStaged(s1, p);
        const uiStory = createStory({
          ...st.story,
          richSpecification: {
            ...st.story.richSpecification!,
            visualAc: {
              visualIntentContractRevisionId: vic.id,
              visualIntentContractDigest: vic.contractContentDigest,
              designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
              screenTargets: [
                {
                  screenId: 'scr-1',
                  route: '/',
                  viewports: ['desktop'],
                  states: ['Ready'],
                  assetRefs: [
                    {
                      locator: 'home.png',
                      assetRelativePath: 'home.png',
                      contentHash: DIGEST_C
                    }
                  ]
                }
              ],
              componentAndTokenReuse: ['Use Button from design system'],
              responsiveExpectations: ['Fluid desktop layout at 1280px'],
              interactionExpectations: ['Button triggers primary action'],
              accessibilityExpectations: ['WCAG AA contrast and keyboard focus'],
              visualVerificationChecks: [
                {
                  checkId: 'vc-1',
                  kind: 'playwright-screenshot-inspection',
                  target: '/',
                  expectation: 'Home screen renders Ready state cleanly',
                  meaningfulRationale: 'Verify primary UI state'
                }
              ]
            }
          }
        });
        const cleanStaged = {
          ...st,
          story: uiStory,
          normativeContentHash: uiStory.normativeContentHash
        };
        return runDeterministicEpicReview({
          storySet: makeSet([s1], [cleanStaged], p),
          inScopeRequirementRevisionIds: [REQ_1],
          designBranchMode: 'no-design',
          designRequired: false,
          attemptNumber: 1,
          evaluatedAt: NOW
        });
      }
    },
    // 3 Clean Negative Control Fixtures (expect 0 findings / 0 false positives)
    {
      id: 'ctrl-01-clean-backend',
      description: 'Clean single-slice backend story set',
      expectedCategory: null,
      run: () => {
        const p = basePinned();
        const s1 = baseSlice('s1', [REQ_1]);
        const st = baseStaged(s1, p);
        const uiStory = createStory({
          ...st.story,
          richSpecification: {
            ...st.story.richSpecification!,
            visualAc: {
              visualIntentContractRevisionId: vic.id,
              visualIntentContractDigest: vic.contractContentDigest,
              designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
              screenTargets: [
                {
                  screenId: 'scr-1',
                  route: '/',
                  viewports: ['desktop'],
                  states: ['Ready'],
                  assetRefs: [
                    {
                      locator: 'home.png',
                      assetRelativePath: 'home.png',
                      contentHash: DIGEST_C
                    }
                  ]
                }
              ],
              componentAndTokenReuse: ['Use Button from design system'],
              responsiveExpectations: ['Fluid desktop layout at 1280px'],
              interactionExpectations: ['Button triggers primary action'],
              accessibilityExpectations: ['WCAG AA contrast and keyboard focus'],
              visualVerificationChecks: [
                {
                  checkId: 'vc-1',
                  kind: 'playwright-screenshot-inspection',
                  target: '/',
                  expectation: 'Home screen renders Ready state cleanly',
                  meaningfulRationale: 'Verify primary UI state'
                }
              ]
            }
          }
        });
        const cleanStaged = {
          ...st,
          story: uiStory,
          normativeContentHash: uiStory.normativeContentHash
        };
        return runDeterministicEpicReview({
          storySet: makeSet([s1], [cleanStaged], p),
          inScopeRequirementRevisionIds: [REQ_1],
          designBranchMode: 'no-design',
          designRequired: false,
          attemptNumber: 1,
          evaluatedAt: NOW
        });
      }
    },
    {
      id: 'ctrl-02-clean-ui',
      description: 'Clean UI story set matching visual intent contract',
      expectedCategory: null,
      run: () => {
        const p = basePinned({ designBranchMode: 'design-first', designRequired: true });
        const s1 = baseSlice('ui-1', [REQ_1], {
          sliceKind: 'ui-capability',
          uiDesignRefs: {
            visualIntentContractRevisionId: vic.id,
            visualIntentContractDigest: vic.contractContentDigest,
            designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
            screenRefs: [{ screenId: 'scr-1', coveredStates: ['Ready'], assetHashes: [DIGEST_C] }],
            sharedComponentTokenRuleKeys: []
          }
        });
        const st = baseStaged(s1, p);
        const uiStory = createStory({
          ...st.story,
          richSpecification: {
            ...st.story.richSpecification!,
            visualAc: {
              visualIntentContractRevisionId: vic.id,
              visualIntentContractDigest: vic.contractContentDigest,
              designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
              screenTargets: [
                {
                  screenId: 'scr-1',
                  route: '/',
                  viewports: ['desktop'],
                  states: ['Ready'],
                  assetRefs: [
                    {
                      locator: 'home.png',
                      assetRelativePath: 'home.png',
                      contentHash: DIGEST_C
                    }
                  ]
                }
              ],
              componentAndTokenReuse: ['Use Button from design system'],
              responsiveExpectations: ['Fluid desktop layout at 1280px'],
              interactionExpectations: ['Button triggers primary action'],
              accessibilityExpectations: ['WCAG AA contrast and keyboard focus'],
              visualVerificationChecks: [
                {
                  checkId: 'vc-1',
                  kind: 'playwright-screenshot-inspection',
                  target: '/',
                  expectation: 'Home screen renders Ready state cleanly',
                  meaningfulRationale: 'Verify primary UI state'
                }
              ]
            }
          }
        });
        const cleanStaged = {
          ...st,
          story: uiStory,
          normativeContentHash: uiStory.normativeContentHash
        };
        return runDeterministicEpicReview({
          storySet: makeSet([s1], [cleanStaged], p),
          inScopeRequirementRevisionIds: [REQ_1],
          visualIntentContract: vic,
          designBranchMode: 'design-first',
          designRequired: true,
          attemptNumber: 1,
          evaluatedAt: NOW
        });
      }
    },
    {
      id: 'ctrl-03-clean-two-slice-dag',
      description: 'Clean two-slice DAG with valid prerequisite order',
      expectedCategory: null,
      run: () => {
        const p = basePinned({ inScopeRequirementRevisionIds: [REQ_1, REQ_2] });
        const s1 = baseSlice('s1', [REQ_1]);
        const s2 = baseSlice('s2', [REQ_2], {
          prerequisiteSliceKeys: ['s1'],
          prerequisiteStoryIds: [s1.storyId]
        });
        return runDeterministicEpicReview({
          storySet: makeSet([s1, s2], [baseStaged(s1, p), baseStaged(s2, p)], p),
          inScopeRequirementRevisionIds: [REQ_1, REQ_2],
          designBranchMode: 'no-design',
          designRequired: false,
          attemptNumber: 1,
          evaluatedAt: NOW
        });
      }
    }
  ];
}

describe('EpicIndependentReview Adversarial Fixture Evaluation (#145)', () => {
  it('scores truePositives, falseNegatives (misses), and falsePositives honestly without invented reliability thresholds', () => {
    const fixtures = buildAdversarialFixtures();
    let truePositives = 0;
    const falseNegatives: string[] = [];
    const falsePositives: string[] = [];

    for (const fx of fixtures) {
      const result = fx.run();
      const categories = new Set(result.findings.map((f) => f.category));
      if (fx.expectedCategory === null) {
        if (result.findings.length > 0) {
          falsePositives.push(
            `${fx.id}: ${result.findings.map((f) => `${f.category}[${f.ruleCode}]: ${f.description}`).join('; ')}`
          );
        }
      } else {
        if (categories.has(fx.expectedCategory)) {
          truePositives += 1;
        } else {
          falseNegatives.push(
            `${fx.id} (expected ${fx.expectedCategory}, got ${[...categories].join(',') || 'none'})`
          );
        }
      }
    }

    const report = {
      totalFixtures: fixtures.length,
      truePositives,
      falseNegatives,
      falsePositives
    };
    expect(report.falseNegatives).toEqual([]);
    expect(report.falsePositives).toEqual([]);
    expect(report.truePositives).toBe(12);
  });
});
