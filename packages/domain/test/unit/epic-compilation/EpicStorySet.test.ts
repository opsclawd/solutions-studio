import { describe, expect, it } from 'vitest';
import {
  approveEpicStorySetRevision,
  computeSliceInputDigest,
  computeStorySetCoverageReport,
  createArchitecturePolicyId,
  createArchitecturePolicyRevision,
  createArchitecturePolicyRevisionId,
  createAuthenticatedActor,
  createEpicArchitectureFoundationId,
  createEpicArchitectureFoundationRevisionId,
  createEpicCompilationCandidateId,
  createEpicStorySetId,
  createEpicStorySetRevision,
  createEpicStorySetRevisionId,
  createEpicVisualIntentContractId,
  createEpicVisualIntentContractRevisionId,
  createInitiativeId,
  createInstant,
  createProductId,
  createRequirementRevisionId,
  createRequirementsBaselineId,
  createStory,
  deriveEpicStorySetProjectionId,
  deriveEpicStorySetStoryId,
  EpicStorySetApprovalBlockedError,
  EpicStorySetValidationError,
  evaluateEpicStorySetReadiness,
  evaluateEpicStorySetStaleness,
  HumanActorRequiredForApprovalError,
  markEpicStorySetStale,
  supersedeEpicStorySetRevision,
  validateEpicDecompositionPlan,
  validateEpicStorySet,
  type EpicArchitectureFoundationRevision,
  type EpicDecompositionPlan,
  type EpicStorySliceSpec,
  type EpicVisualIntentContractRevision,
  type StagedCompiledStory,
  type StorySetPinnedInputs
} from '../../../src/index.js';

const NOW = createInstant('2026-12-23T05:00:00.000Z');
const PRODUCT_ID = createProductId('prod-143');
const INITIATIVE_ID = createInitiativeId('init-143');
const CANDIDATE_ID = createEpicCompilationCandidateId('cand-143');
const BASELINE_ID = createRequirementsBaselineId('base-143');
const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);
const DIGEST_C = 'c'.repeat(64);
const DIGEST_D = 'd'.repeat(64);

const REQ_1 = createRequirementRevisionId('REQ-1-R1');
const REQ_2 = createRequirementRevisionId('REQ-2-R1');
const REQ_3 = createRequirementRevisionId('REQ-3-R1');

const HUMAN_ACTOR = createAuthenticatedActor({
  id: 'founder-1',
  name: 'Founder',
  actorType: 'human',
  capabilities: ['product:manage']
});

const SYSTEM_ACTOR = createAuthenticatedActor({
  id: 'agent-1',
  name: 'Agent',
  actorType: 'agent',
  capabilities: ['product:manage']
});

function makePinnedInputs(overrides: Partial<StorySetPinnedInputs> = {}): StorySetPinnedInputs {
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

function makeSlice(
  sliceKey: string,
  reqs: readonly ReturnType<typeof createRequirementRevisionId>[],
  overrides: Partial<EpicStorySliceSpec> = {}
): EpicStorySliceSpec {
  const storyId = deriveEpicStorySetStoryId(CANDIDATE_ID, sliceKey);
  return {
    sliceKey,
    storyId,
    title: `Title for ${sliceKey}`,
    sliceKind: 'domain-capability',
    objective: `Deliver coherent capability ${sliceKey}`,
    inScope: [`Capability ${sliceKey}`],
    outOfScope: ['Other capabilities'],
    requirementRevisionIds: reqs,
    prerequisiteSliceKeys: [],
    prerequisiteStoryIds: [],
    independentVerificationSummary: `Verify ${sliceKey} independently`,
    ...overrides
  };
}

function makeStaged(
  slice: EpicStorySliceSpec,
  pinnedInputs: StorySetPinnedInputs
): StagedCompiledStory {
  const story = createStory({
    id: slice.storyId,
    baselineId: BASELINE_ID,
    title: slice.title,
    narrative: {
      role: 'User',
      feature: slice.objective,
      benefit: 'Business value'
    },
    requirementRevisionIds: slice.requirementRevisionIds,
    scenarios: [
      {
        id: 'SC-1',
        title: `Verify ${slice.sliceKey}`,
        requirementRevisionIds: slice.requirementRevisionIds,
        steps: [
          { keyword: 'Given', text: 'a valid state' },
          { keyword: 'When', text: 'the capability runs' },
          { keyword: 'Then', text: 'it succeeds' }
        ]
      }
    ],
    gherkinText: `# @baseline ${BASELINE_ID}\n# @requirements ${slice.requirementRevisionIds.join(', ')}\nFeature: ${slice.title}\n`,
    createdAt: NOW
  });

  return {
    sliceKey: slice.sliceKey,
    storyId: slice.storyId,
    projectionId: deriveEpicStorySetProjectionId(slice.storyId),
    sliceInputDigest: computeSliceInputDigest(slice, pinnedInputs),
    status: 'generated',
    story,
    contentHash: DIGEST_C,
    provider: 'fake',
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

describe('EpicStorySet domain model & validators (#143)', () => {
  it('validates coherent multi-story slicing, coverage, and human-only atomic approval invariants', () => {
    const pinned = makePinnedInputs();
    const s1 = makeSlice('slice-auth', [REQ_1]);
    const s2 = makeSlice('slice-billing', [REQ_2], {
      prerequisiteSliceKeys: ['slice-auth'],
      prerequisiteStoryIds: [s1.storyId]
    });
    const plan: EpicDecompositionPlan = {
      strategy: 'brownfield-capability-slices',
      slicingRationale: 'Two independent capability slices',
      slices: [s1, s2],
      uncoveredRequirements: [],
      excludedOperatorSeedTaskIds: [],
      splitDecisions: []
    };

    const coverage = computeStorySetCoverageReport([REQ_1, REQ_2], plan);
    expect(coverage.isComplete).toBe(true);
    expect(coverage.coveragePercentage).toBe(100);

    const staged = [makeStaged(s1, pinned), makeStaged(s2, pinned)];
    const validation = validateEpicStorySet(
      { pinnedInputs: pinned, decompositionPlan: plan, stagedStories: staged },
      {
        inScopeRequirementRevisionIds: [REQ_1, REQ_2],
        designBranchMode: 'no-design',
        validatedAt: NOW
      }
    );
    expect(validation.isValid).toBe(true);

    const rev = createEpicStorySetRevision({
      id: createEpicStorySetRevisionId('ess-rev-1'),
      storySetId: createEpicStorySetId('ess-1'),
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: CANDIDATE_ID,
      revisionNumber: 1,
      status: 'READY_FOR_APPROVAL',
      pinnedInputs: pinned,
      decompositionPlan: plan,
      stagedStories: staged,
      coverageReport: coverage,
      validationReport: validation,
      createdAt: NOW,
      updatedAt: NOW
    });
    expect(rev.promotionStatus).toBe('staged');
    expect(rev.promotedStoryIds).toEqual([]);

    // Non-human approval fails closed
    expect(() =>
      approveEpicStorySetRevision({
        revision: rev,
        actor: SYSTEM_ACTOR,
        expectedStorySetContentDigest: rev.storySetContentDigest,
        approvedAt: NOW
      })
    ).toThrow(HumanActorRequiredForApprovalError);

    // Digest mismatch fails closed
    expect(() =>
      approveEpicStorySetRevision({
        revision: rev,
        actor: HUMAN_ACTOR,
        expectedStorySetContentDigest: DIGEST_D,
        approvedAt: NOW
      })
    ).toThrow(EpicStorySetApprovalBlockedError);

    // Human approval promotes all storyIds
    const approved = approveEpicStorySetRevision({
      revision: rev,
      actor: HUMAN_ACTOR,
      expectedStorySetContentDigest: rev.storySetContentDigest,
      approvedAt: NOW
    });
    expect(approved.status).toBe('APPROVED');
    expect(approved.promotionStatus).toBe('promoted');
    expect(approved.promotedStoryIds).toEqual([s1.storyId, s2.storyId]);

    // Marking previously promoted revision STALE or SUPERSEDED preserves promotion provenance
    const stale = markEpicStorySetStale({
      revision: approved,
      staleReasons: ['Baseline updated'],
      updatedAt: NOW
    });
    expect(stale.promotionStatus).toBe('promoted');
    expect(stale.promotedStoryIds).toEqual([s1.storyId, s2.storyId]);

    const superseded = supersedeEpicStorySetRevision({
      revision: approved,
      supersededByRevisionId: 'ess-rev-2',
      updatedAt: NOW
    });
    expect(superseded.promotionStatus).toBe('promoted');
    expect(superseded.authorityClassification).toBe('superseded-story-set');
  });

  it('rejects uncovered requirements, silent scope expansion, overlap, oversized slices, and code in plan', () => {
    const s1 = makeSlice('s1', [REQ_1, REQ_3]); // REQ_3 is out of scope; REQ_2 is uncovered
    const s2 = makeSlice('s2', [REQ_1], {
      objective: s1.objective, // duplicate objective
      inScope: ['Edit apps/orchestrator/src/foo.ts'] // file-level task leak
    });
    const plan: EpicDecompositionPlan = {
      strategy: 'lightweight-crud-slices',
      slicingRationale: 'Bad plan',
      slices: [s1, s2],
      uncoveredRequirements: [],
      excludedOperatorSeedTaskIds: [],
      splitDecisions: []
    };

    const report = validateEpicDecompositionPlan(plan, {
      inScopeRequirementRevisionIds: [REQ_1, REQ_2],
      designBranchMode: 'no-design',
      sizingThresholds: { maxRequirementsPerSlice: 1 },
      validatedAt: NOW
    });
    expect(report.isValid).toBe(false);
    const codes = new Set(report.issues.map((i) => i.code));
    expect(codes.has('UNCOVERED_IN_SCOPE_REQUIREMENT')).toBe(true);
    expect(codes.has('SILENT_SCOPE_EXPANSION')).toBe(true);
    expect(codes.has('REQUIREMENT_OVERLAP')).toBe(true);
    expect(codes.has('DUPLICATE_SLICE_OBJECTIVE')).toBe(true);
    expect(codes.has('OVERSIZED_SLICE')).toBe(true);
    expect(codes.has('IMPLEMENTATION_CODE_IN_PLAN')).toBe(true);
  });

  it('enforces greenfield foundation ordering, operator seed exclusion, and modular-monolith topology', () => {
    const policy = createArchitecturePolicyRevision({
      id: createArchitecturePolicyRevisionId('pol-rev-1'),
      policyId: createArchitecturePolicyId('pol-1'),
      productId: PRODUCT_ID,
      revisionNumber: 1,
      profileKind: 'clean-architecture-pragmatic-ddd-modular-monolith',
      rationale: 'Standard policy',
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
          summary: 'Pure domain unit tests and dual persistence',
          requiredChecks: ['unit', 'boundaries'],
          boundaryVerificationRequired: true
        },
        explicitNonGoals: []
      },
      createdBy: 'founder-1' as any,
      createdAt: NOW
    });

    const foundation = {
      id: createEpicArchitectureFoundationRevisionId('eaf-rev-1'),
      foundationId: createEpicArchitectureFoundationId('eaf-1'),
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: CANDIDATE_ID,
      revisionNumber: 1,
      status: 'APPROVED',
      authorityClassification: 'founder-approved-architecture-foundation',
      planningMode: 'greenfield-foundation',
      modelingProfile: 'pragmatic-ddd-clean-architecture',
      foundationContentDigest: DIGEST_B,
      bootstrapSpecification: {
        applicable: true,
        onboardingGuideReference: 'docs/onboarding.md',
        planningOnlyDisclaimer: 'Manual only',
        checklistItems: [
          {
            stepId: 'seed-repo-1',
            title: 'Create GitHub repository',
            purpose: 'Manual repo setup',
            onboardingGuideSection: '1.1',
            verificationExpectation: 'Repo exists',
            executionOwner: 'operator-manual-outside-studio',
            executableInSdlcGraph: false
          }
        ],
        evidenceLimitations: 'Manual'
      },
      foundationWorkPlan: {
        operatorPreAdmissionGate: {
          checklistStepIds: ['seed-repo-1'],
          executableInSdlcGraph: false,
          note: 'Operator only'
        },
        executableFoundationStories: [
          {
            storyKey: 'found-orders-kernel',
            title: 'Establish orders domain kernel',
            intent: 'Create orders module skeleton',
            boundedContextKey: 'orders',
            layerScope: ['domain', 'application'],
            prerequisites: [],
            requiredPolicyRuleKeys: ['rule-1'],
            requiredInvariantIds: ['inv-1'],
            acceptanceCriteriaSeeds: ['Orders domain compiles'],
            postSeedOnly: true
          }
        ]
      }
    } as unknown as EpicArchitectureFoundationRevision;

    // Consumer placed BEFORE foundation + missing excludedOperatorSeedTaskIds + microservice slice
    const consumerFirst = makeSlice('consumer-orders', [REQ_1], {
      title: 'Deploy orders as a standalone microservice',
      architectureTraceability: {
        policyRevisionId: policy.id,
        policyDigest: policy.policyDigest,
        architectureFoundationRevisionId: foundation.id,
        architectureFoundationContentDigest: foundation.foundationContentDigest,
        boundedContextKey: 'orders',
        layerScope: ['application'],
        requiredPolicyRuleKeys: ['rule-1'],
        requiredInvariantIds: ['inv-1'],
        allowedInteractionContractKeys: [],
        adrKeys: [],
        appliedExceptionRefs: []
      }
    });
    const foundationSecond = makeSlice('found-orders', [REQ_2], {
      sliceKind: 'foundation',
      postSeedOnly: true,
      architectureTraceability: {
        policyRevisionId: policy.id,
        policyDigest: policy.policyDigest,
        architectureFoundationRevisionId: foundation.id,
        architectureFoundationContentDigest: foundation.foundationContentDigest,
        executableFoundationStoryKey: 'found-orders-kernel',
        boundedContextKey: 'orders',
        layerScope: ['domain', 'application'],
        requiredPolicyRuleKeys: ['rule-1'],
        requiredInvariantIds: ['inv-1'],
        allowedInteractionContractKeys: [],
        adrKeys: [],
        appliedExceptionRefs: []
      }
    });

    const badPlan: EpicDecompositionPlan = {
      strategy: 'greenfield-foundation-then-capabilities',
      slicingRationale: 'Inverted order',
      slices: [consumerFirst, foundationSecond],
      uncoveredRequirements: [],
      excludedOperatorSeedTaskIds: [], // missing seed-repo-1
      splitDecisions: []
    };

    const badReport = validateEpicDecompositionPlan(badPlan, {
      inScopeRequirementRevisionIds: [REQ_1, REQ_2],
      architecturePolicy: policy,
      architectureFoundation: foundation,
      designBranchMode: 'no-design',
      validatedAt: NOW
    });
    expect(badReport.isValid).toBe(false);
    const codes = new Set(badReport.issues.map((i) => i.code));
    expect(codes.has('FOUNDATION_ORDERING_VIOLATION')).toBe(true);
    expect(codes.has('OPERATOR_SEED_TASK_IN_STORY_SET')).toBe(true);
    expect(codes.has('PREMATURE_MICROSERVICES_SLICE')).toBe(true);
  });

  it('detects UI screen/state overlap and unmapped states while allowing capability-based grouping', () => {
    const visual = {
      id: createEpicVisualIntentContractRevisionId('vic-rev-1'),
      contractId: createEpicVisualIntentContractId('vic-1'),
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: CANDIDATE_ID,
      revisionNumber: 1,
      status: 'APPROVED',
      applicability: 'applicable',
      evidenceMode: 'confirmed-design-observations',
      contractContentDigest: DIGEST_B,
      screens: [
        {
          screenId: 'scr-list',
          label: 'List',
          route: '/items',
          viewports: ['desktop'],
          states: [
            { stateKind: 'loading', stateLabel: 'loading', coverageStatus: 'covered' },
            { stateKind: 'success', stateLabel: 'ready', coverageStatus: 'covered' }
          ],
          layoutExpectations: ['Table'],
          interactionExpectations: ['Filter'],
          accessibilityExpectations: ['Keyboard'],
          sourceReferences: [
            {
              locator: 'scr-list.png',
              assetRelativePath: 'scr-list.png',
              contentHash: DIGEST_C,
              evidenceKind: 'screen-metadata'
            }
          ],
          linkedRequirementRevisionIds: [REQ_1],
          applicableStoryKeys: [],
          objectiveVerificationCriteria: ['Renders']
        },
        {
          screenId: 'scr-detail',
          label: 'Detail',
          route: '/items/:id',
          viewports: ['desktop'],
          states: [{ stateKind: 'success', stateLabel: 'ready', coverageStatus: 'covered' }],
          layoutExpectations: ['Card'],
          interactionExpectations: ['Edit'],
          accessibilityExpectations: ['Heading'],
          sourceReferences: [
            {
              locator: 'scr-detail.png',
              assetRelativePath: 'scr-detail.png',
              contentHash: DIGEST_D,
              evidenceKind: 'screen-metadata'
            }
          ],
          linkedRequirementRevisionIds: [REQ_2],
          applicableStoryKeys: [],
          objectiveVerificationCriteria: ['Renders']
        }
      ],
      componentAndTokenRules: {
        rules: [],
        referenceHtmlCssPolicy: 'reference-only-never-auto-implement'
      },
      referenceOnlyAssets: [],
      deviations: []
    } as unknown as EpicVisualIntentContractRevision;

    // Capability-grouped single UI slice covering both screens & all states passes
    const uiSlice = makeSlice('ui-items-capability', [REQ_1, REQ_2], {
      sliceKind: 'ui-capability',
      uiDesignRefs: {
        visualIntentContractRevisionId: visual.id,
        visualIntentContractDigest: visual.contractContentDigest,
        designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
        screenRefs: [
          {
            screenId: 'scr-list',
            coveredStates: ['loading', 'ready'],
            assetHashes: [DIGEST_C],
            slicingNote: 'Grouped with detail view as one coherent CRUD capability'
          },
          {
            screenId: 'scr-detail',
            coveredStates: ['ready'],
            assetHashes: [DIGEST_D]
          }
        ],
        sharedComponentTokenRuleKeys: []
      }
    });

    const validUiReport = validateEpicDecompositionPlan(
      {
        strategy: 'ui-capability-with-shared-contracts',
        slicingRationale: 'Coherent capability grouping',
        slices: [uiSlice],
        uncoveredRequirements: [],
        excludedOperatorSeedTaskIds: [],
        splitDecisions: []
      },
      {
        inScopeRequirementRevisionIds: [REQ_1, REQ_2],
        visualIntentContract: visual,
        designBranchMode: 'design-first',
        validatedAt: NOW
      }
    );
    expect(validUiReport.isValid).toBe(true);
  });

  it('detects staleness when upstream digests change and rejects invalid staged sets', () => {
    const pinned = makePinnedInputs();
    const s1 = makeSlice('s1', [REQ_1]);
    const plan: EpicDecompositionPlan = {
      strategy: 'lightweight-crud-slices',
      slicingRationale: 'Single slice',
      slices: [s1],
      uncoveredRequirements: [],
      excludedOperatorSeedTaskIds: [],
      splitDecisions: []
    };
    const staged = [makeStaged(s1, pinned)];
    const coverage = computeStorySetCoverageReport([REQ_1, REQ_2], plan);
    const validation = validateEpicStorySet(
      { pinnedInputs: pinned, decompositionPlan: plan, stagedStories: staged },
      {
        inScopeRequirementRevisionIds: [REQ_1, REQ_2],
        designBranchMode: 'no-design',
        validatedAt: NOW
      }
    );
    expect(validation.isValid).toBe(false);

    const rev = createEpicStorySetRevision({
      id: createEpicStorySetRevisionId('ess-rev-stale'),
      storySetId: createEpicStorySetId('ess-stale'),
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: CANDIDATE_ID,
      revisionNumber: 1,
      status: 'PENDING_DECISIONS',
      pinnedInputs: pinned,
      decompositionPlan: plan,
      stagedStories: staged,
      coverageReport: coverage,
      validationReport: validation,
      createdAt: NOW,
      updatedAt: NOW
    });

    const staleness = evaluateEpicStorySetStaleness(rev, {
      approvedBaselineDigest: DIGEST_B
    });
    expect(staleness.isStale).toBe(true);
    const readiness = evaluateEpicStorySetReadiness(rev, staleness);
    expect(readiness.isStale).toBe(true);
    expect(readiness.isPartialOrInvalid).toBe(true);
    expect(readiness.uncoveredCount).toBe(1);

    expect(() =>
      createEpicStorySetRevision({
        ...rev,
        status: 'DRAFT',
        promotionStatus: 'promoted'
      })
    ).toThrow(EpicStorySetValidationError);

    // Digest-only changes and newly added upstream revisions also trigger staleness
    const digestStaleness = evaluateEpicStorySetStaleness(rev, {
      architecturePolicyDigest: DIGEST_B,
      approvedExceptionDigests: [DIGEST_C],
      architectureFoundationDigest: DIGEST_B,
      sharedSolutionDesignDigest: DIGEST_B,
      visualIntentContractDigest: DIGEST_B,
      conditionalArtifactPlanDigest: DIGEST_B
    });
    expect(digestStaleness.isStale).toBe(true);
    expect(digestStaleness.staleReasons.length).toBeGreaterThanOrEqual(6);

    // Invalid enum values in decomposition plan / traceability are rejected at domain boundary
    expect(() =>
      createEpicStorySetRevision({
        ...rev,
        decompositionPlan: {
          ...plan,
          strategy: 'invalid-strategy' as never
        }
      })
    ).toThrow(EpicStorySetValidationError);

    expect(() =>
      createEpicStorySetRevision({
        ...rev,
        decompositionPlan: {
          ...plan,
          slices: [{ ...s1, sliceKind: 'invalid-slice-kind' as never }]
        }
      })
    ).toThrow(EpicStorySetValidationError);
  });
});
