import { describe, expect, it } from 'vitest';
import {
  buildStoryDependencyGraph,
  computeExactCandidateDigest,
  computeStoryNormativeHash,
  createActorId,
  createEpicAcceptanceContractId,
  createEpicAcceptanceContractRevision,
  createEpicAcceptanceContractRevisionId,
  createEpicAcceptanceOutcomeId,
  createEpicCandidateApprovalId,
  createEpicCandidateApprovalRecord,
  createEpicCompilationCandidate,
  createEpicCompilationCandidateId,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createEpicIndependentReviewId,
  createEpicStorySetId,
  createEpicStorySetRevisionId,
  createEvidenceLocator,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createProductId,
  createRequirementRevision,
  createRequirementRevisionId,
  createRequirementsBaseline,
  createRequirementsBaselineId,
  createSourceRevisionId,
  createStory,
  createStoryId,
  deriveFinalIntegrationStoryId,
  evaluateEpicCandidateApprovalStatus,
  evaluateEpicCompilationReadiness,
  HumanActorRequiredForApprovalError,
  identifyTerminalStoryIds,
  revokeEpicCandidateApprovalRecord,
  supersedeEpicCandidateApprovalRecord,
  validateEpicAcceptanceContract,
  type CandidateDigestManifest,
  type EpicAcceptanceContractRevision,
  type RequirementRevisionId,
  type Story
} from '../../../src/index.js';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const PRODUCT_ID = createProductId('prod-146');
const INITIATIVE_ID = createInitiativeId('init-146');
const SCOPE = createInitiativeScope(PRODUCT_ID, INITIATIVE_ID);
const CANDIDATE_ID = createEpicCompilationCandidateId('cand-146');
const BASELINE_ID = createRequirementsBaselineId('base-146');
const REQ_1 = createRequirementRevisionId('req-rev-1');
const REQ_2 = createRequirementRevisionId('req-rev-2');
const ACTOR_ID = createActorId('founder-1');
const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);
const DIGEST_C = 'c'.repeat(64);

function makeRichStory(
  id: string,
  reqIds: readonly RequirementRevisionId[],
  deps: readonly string[] = []
): Story {
  const story = createStory({
    id,
    baselineId: BASELINE_ID,
    title: `Story ${id}`,
    narrative: {
      role: 'Founder',
      feature: `execute capability ${id}`,
      benefit: 'deliver validated epic functionality'
    },
    requirementRevisionIds: reqIds,
    scenarios: [
      {
        id: `SC-${id}`,
        title: `Scenario for ${id}`,
        requirementRevisionIds: reqIds,
        steps: [
          { keyword: 'Given', text: 'an authenticated founder in valid initiative scope' },
          { keyword: 'When', text: `capability ${id} is invoked` },
          { keyword: 'Then', text: 'deterministic state is persisted' }
        ]
      }
    ],
    acceptanceCriteria: [`Capability ${id} executes deterministically and persists state.`],
    gherkinText: `Scenario: Scenario for ${id}\n  Given an authenticated founder in valid initiative scope\n  When capability ${id} is invoked\n  Then deterministic state is persisted`,
    dependencies: deps,
    scope: SCOPE,
    richSpecification: {
      objective: `Deliver and verify capability ${id} within initiative ${INITIATIVE_ID}.`,
      inScope: [`Automated verification of capability ${id}`],
      outOfScope: ['External production mutation'],
      businessRules: [
        {
          ruleId: `BR-${id}`,
          normativeText: `Capability ${id} must enforce initiative scope isolation.`,
          sourceRefIds: reqIds,
          authorityKind: 'requirement-revision'
        }
      ],
      nfrs: [
        {
          nfrId: `NFR-${id}`,
          category: 'reliability',
          normativeText: 'Execution must be deterministic and idempotent.',
          measurableTarget: '100% deterministic pass rate',
          sourceRefIds: reqIds
        }
      ],
      sharedContractInputsOutputs: [],
      behavioralAc: [
        {
          acId: `AC-${id}`,
          statement: `Capability ${id} completes and updates state for ${reqIds.join(', ')}.`,
          verificationMethod: 'Automated integration test',
          requirementRevisionIds: reqIds
        }
      ],
      negativeCases: [
        {
          caseId: `NEG-${id}`,
          category: 'authorization',
          trigger: 'Cross-product actor invokes endpoint',
          expectedOutcome: 'Request fails closed with 403',
          requirementRevisionIds: reqIds
        }
      ],
      prerequisiteLinks: deps.map((d) => ({
        storyId: createStoryId(d),
        dependencyKind: 'integration-prerequisite' as const,
        rationale: `Depends on upstream story '${d}' completing its domain contract.`
      }))
    },
    createdAt: NOW
  });
  return { ...story, normativeContentHash: computeStoryNormativeHash(story) };
}

function makeManifest(
  mode: 'registered-execution' | 'greenfield-planning-only' = 'registered-execution'
) {
  const target =
    mode === 'registered-execution'
      ? createEpicCompilationTarget({
          mode: 'registered-execution',
          targetStatus: 'pinned-verified',
          repositoryId: 'repo-1' as never,
          repositorySlug: 'org/repo',
          repositorySnapshotId: 'snap-1' as never,
          commitSha: '1234567890abcdef1234567890abcdef12345678',
          repositorySnapshotManifestDigest: DIGEST_A
        })
      : createEpicCompilationTarget({
          mode: 'greenfield-planning-only',
          targetStatus: 'prospective-unseeded',
          prospectiveRepositorySlug: 'greenfield-app'
        });

  return createEpicCompilationInputManifest({
    productId: PRODUCT_ID,
    initiativeId: INITIATIVE_ID,
    originKind: 'roadmap-epic',
    approvedBaselineId: BASELINE_ID,
    approvedBaselineDigest: DIGEST_A,
    pinnedSourceRevisions: [],
    pinnedDecisionRevisions: [],
    target,
    designBranch: { mode: 'no-design', required: false }
  });
}

function makeBaseline() {
  return createRequirementsBaseline({
    id: BASELINE_ID,
    requirements: makeRequirementRevisions(),
    createdBy: ACTOR_ID as never,
    createdAt: NOW,
    scope: SCOPE
  });
}

function makeRequirementRevisions() {
  return [
    createRequirementRevision({
      id: REQ_1,
      requirementId: 'req-1' as never,
      revision: 1,
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      statement: 'System must support capability 1.',
      evidence: [
        { sourceRevisionId: createSourceRevisionId('sr-1'), locator: createEvidenceLocator('L1') }
      ],
      scope: SCOPE,
      actorId: ACTOR_ID
    }),
    createRequirementRevision({
      id: REQ_2,
      requirementId: 'req-2' as never,
      revision: 1,
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      statement: 'System must support capability 2.',
      evidence: [
        { sourceRevisionId: createSourceRevisionId('sr-1'), locator: createEvidenceLocator('L2') }
      ],
      scope: SCOPE,
      actorId: ACTOR_ID
    })
  ];
}

function makeValidContract(
  implStories: readonly Story[],
  override?: Partial<Parameters<typeof createEpicAcceptanceContractRevision>[0]>
): EpicAcceptanceContractRevision {
  const finalId = deriveFinalIntegrationStoryId(CANDIDATE_ID);
  const terminalIds = implStories.map((s) => s.id);
  const finalStory = makeRichStory(finalId, [REQ_1, REQ_2], terminalIds);
  const target = makeManifest().target;

  return createEpicAcceptanceContractRevision({
    id: createEpicAcceptanceContractRevisionId('eacr-1'),
    contractId: createEpicAcceptanceContractId('eac-1'),
    productId: PRODUCT_ID,
    initiativeId: INITIATIVE_ID,
    candidateId: CANDIDATE_ID,
    scope: SCOPE,
    revisionNumber: 1,
    status: 'READY',
    pinnedInputs: {
      approvedBaselineId: BASELINE_ID,
      approvedBaselineDigest: DIGEST_A,
      inScopeRequirementRevisionIds: [REQ_1, REQ_2],
      pinnedSourceRevisionIds: [],
      pinnedDecisionRefs: [],
      compilationTarget: target,
      approvedExceptionRefs: [],
      designBranchMode: 'no-design',
      designRequired: false,
      approvedVisualAssetHashes: [],
      validatedArtifactHashes: [],
      storySetId: createEpicStorySetId('ess-1'),
      storySetRevisionId: createEpicStorySetRevisionId('essr-1'),
      storySetContentDigest: DIGEST_B,
      orderedImplementationStoryIds: implStories.map((s) => s.id),
      orderedImplementationStoryHashes: implStories.map((s) => ({
        storyId: s.id,
        normativeContentHash: s.normativeContentHash!
      })),
      independentReviewId: createEpicIndependentReviewId('eir-1'),
      independentReviewDigest: DIGEST_C
    },
    measurableOutcomes: [
      {
        outcomeId: createEpicAcceptanceOutcomeId('OUT-1'),
        category: 'business-journey',
        title: 'End-to-end journey',
        statement: 'All in-scope capabilities execute end-to-end without regression.',
        measurableTarget: '100% integration tests pass',
        verificationMethod: 'Automated integration test suite',
        requirementRevisionIds: [REQ_1, REQ_2],
        coveringStoryIds: implStories.map((s) => s.id)
      }
    ],
    endToEndJourneys: [
      {
        journeyId: 'J1',
        title: 'Primary Journey',
        description: 'End-to-end flow across terminal stories.',
        participatingStoryIds: implStories.map((s) => s.id),
        terminalStoryIds: terminalIds,
        requirementRevisionIds: [REQ_1, REQ_2],
        expectedEndToEndOutcome: 'Workflow completes deterministically.',
        verificationMethod: 'Automated E2E test'
      }
    ],
    sharedContractVerifications: [],
    failureAndRegressionChecks: [
      {
        checkId: 'FAIL-1',
        category: 'authorization',
        trigger: 'Unauthorized actor',
        expectedBehavior: 'Fails closed with 403',
        requirementRevisionIds: [REQ_1],
        verificationMethod: 'Automated negative test'
      }
    ],
    architectureVerification: {
      applicable: false,
      adrKeys: [],
      approvedExceptionRefs: [],
      domainInvariants: ['Scope isolation'],
      boundaryChecks: ['Clean Architecture boundaries'],
      verificationProtocol: 'Automated boundary tests'
    },
    visualVerification: {
      applicable: false,
      rationale: 'Non-UI epic (no-design)'
    },
    finalIntegrationStory: {
      story: finalStory,
      terminalPrerequisiteStoryIds: terminalIds,
      prerequisiteLinks: finalStory.richSpecification!.prerequisiteLinks,
      combinedExecutionOrder: [...implStories.map((s) => s.id), finalStory.id],
      normativeContentHash: finalStory.normativeContentHash!,
      generationMode: 'deterministic-compiled'
    },
    createdAt: NOW,
    createdBy: ACTOR_ID,
    ...override
  });
}

describe('EpicAcceptanceContract & Readiness (#146)', () => {
  it('identifies terminal stories and validates complete combined DAG', () => {
    const s1 = makeRichStory('STORY-1', [REQ_1]);
    const s2 = makeRichStory('STORY-2', [REQ_2], ['STORY-1']);
    const implGraph = buildStoryDependencyGraph({
      baselineId: BASELINE_ID,
      stories: [s1, s2],
      strict: false,
      requireRationale: true,
      createdAt: NOW
    });
    const terminals = identifyTerminalStoryIds(implGraph);
    expect(terminals).toEqual(['STORY-2']);

    const contract = makeValidContract([s1, s2]);
    // Adjust final story to depend on STORY-2 (the single terminal story)
    const result = validateEpicAcceptanceContract(contract, {
      baseline: makeBaseline(),
      requirementRevisions: makeRequirementRevisions(),
      inScopeRequirementRevisionIds: [REQ_1, REQ_2],
      implementationStories: [s1, s2],
      compilationTarget: makeManifest().target
    });
    expect(result.isValid).toBe(true);
    expect(result.terminalStoryIds).toEqual(['STORY-2']);
  });

  it('rejects missing terminal dependency, completion-only AC, human signoff, and code blocks', () => {
    const s1 = makeRichStory('STORY-1', [REQ_1]);
    const s2 = makeRichStory('STORY-2', [REQ_2]);
    const finalId = deriveFinalIntegrationStoryId(CANDIDATE_ID);
    const badFinal = makeRichStory(finalId, [REQ_1, REQ_2], [s1.id]); // Missing s2!
    const badContract = makeValidContract([s1, s2], {
      measurableOutcomes: [
        {
          outcomeId: createEpicAcceptanceOutcomeId('OUT-BAD'),
          category: 'business-journey',
          title: 'Bad',
          statement: 'All stories are done',
          measurableTarget: 'Founder approves ```ts\nconst x = 1;\n```',
          verificationMethod: 'Manual sign-off',
          requirementRevisionIds: [REQ_1],
          coveringStoryIds: [s1.id]
        }
      ],
      finalIntegrationStory: {
        story: badFinal,
        terminalPrerequisiteStoryIds: [s1.id],
        prerequisiteLinks: badFinal.richSpecification!.prerequisiteLinks,
        combinedExecutionOrder: [s1.id, s2.id, badFinal.id],
        normativeContentHash: badFinal.normativeContentHash!,
        generationMode: 'deterministic-compiled'
      }
    });

    const result = validateEpicAcceptanceContract(badContract, {
      baseline: makeBaseline(),
      requirementRevisions: makeRequirementRevisions(),
      inScopeRequirementRevisionIds: [REQ_1, REQ_2],
      implementationStories: [s1, s2],
      compilationTarget: makeManifest().target
    });
    expect(result.isValid).toBe(false);
    const codes = result.issues.map((i) => i.code);
    expect(codes).toContain('FINAL_INTEGRATION_MISSING_TERMINAL_DEPENDENCY');
    expect(codes).toContain('COMPLETION_ONLY_ACCEPTANCE_CRITERION');
    expect(codes).toContain('FORBIDDEN_IMPLEMENTATION_CODE_IN_PLANNING');
    expect(codes).toContain('HUMAN_SIGNOFF_AS_VERIFICATION');
  });

  it('computes deterministic CandidateDigestManifest sensitive to any mutation', () => {
    const baseManifest: CandidateDigestManifest = {
      schemaVersion: 1,
      scope: {
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        candidateVersion: 1
      },
      baseline: {
        approvedBaselineId: BASELINE_ID,
        approvedBaselineDigest: DIGEST_A,
        inScopeRequirementRevisionIds: [REQ_1]
      },
      inputSnapshots: {
        inputDigest: DIGEST_A,
        pinnedSourceRevisions: [],
        pinnedDecisionRevisions: [],
        target: makeManifest().target
      },
      architecture: {
        approvedExceptionRefs: [],
        adrKeys: []
      },
      design: {
        designBranchMode: 'no-design',
        designRequired: false,
        approvedAssetHashes: [],
        storyDesignMappings: []
      },
      artifacts: {
        validatedArtifactHashes: []
      },
      storySet: {
        storySetId: createEpicStorySetId('ess-1'),
        storySetRevisionId: createEpicStorySetRevisionId('essr-1'),
        storySetContentDigest: DIGEST_B,
        orderedImplementationStories: [
          { storyId: createStoryId('STORY-1'), normativeContentHash: DIGEST_A }
        ]
      },
      independentReview: {
        reviewId: createEpicIndependentReviewId('eir-1'),
        reviewContentDigest: DIGEST_C,
        finalStorySetRevisionId: createEpicStorySetRevisionId('essr-1'),
        status: 'PASSED'
      },
      acceptanceContract: {
        contractRevisionId: createEpicAcceptanceContractRevisionId('eacr-1'),
        acceptanceContractDigest: DIGEST_A,
        finalIntegrationStoryId: createStoryId('STORY-INT-1'),
        finalIntegrationStoryNormativeHash: DIGEST_B,
        combinedExecutionOrder: [createStoryId('STORY-1'), createStoryId('STORY-INT-1')]
      }
    };

    const d1 = computeExactCandidateDigest(baseManifest);
    const d2 = computeExactCandidateDigest(baseManifest);
    expect(d1).toBe(d2);

    const mutated = {
      ...baseManifest,
      acceptanceContract: {
        ...baseManifest.acceptanceContract,
        acceptanceContractDigest: DIGEST_B
      }
    };
    expect(computeExactCandidateDigest(mutated)).not.toBe(d1);
  });

  it('distinguishes execution-ready, planning-only, and blocked readiness including requireWholeEpicArtifacts', () => {
    const gfManifest = makeManifest('greenfield-planning-only');
    const planningOnly = evaluateEpicCompilationReadiness({
      inputManifest: gfManifest,
      evaluatedAt: NOW
    });
    expect(planningOnly.status).toBe('planning-only');
    expect(planningOnly.isPlanningOnly).toBe(true);
    expect(planningOnly.isPlanningDownloadable).toBe(true);
    expect(planningOnly.canApproveForExecution).toBe(false);

    const blockedStrict = evaluateEpicCompilationReadiness({
      inputManifest: makeManifest('registered-execution'),
      requireWholeEpicArtifacts: true,
      evaluatedAt: NOW
    });
    expect(blockedStrict.status).toBe('blocked');
    expect(blockedStrict.isPlanningDownloadable).toBe(false);
    expect(blockedStrict.canApproveForExecution).toBe(false);
    expect(blockedStrict.blockers.map((b) => b.code)).toContain('ACCEPTANCE_CONTRACT_MISSING');
  });

  it('enforces human-only approval, staleness evaluation, supersession, and revocation', () => {
    const manifest = makeManifest('registered-execution');
    const readyReport = evaluateEpicCompilationReadiness({
      inputManifest: manifest,
      evaluatedAt: NOW
    });
    const candidate = createEpicCompilationCandidate({
      id: CANDIDATE_ID,
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateVersion: 1,
      jobId: 'job-1',
      inputManifest: manifest,
      readiness: readyReport,
      createdBy: ACTOR_ID,
      createdAt: NOW
    });

    expect(() =>
      createEpicCandidateApprovalRecord({
        id: createEpicCandidateApprovalId('eca-bad'),
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        candidateVersion: 1,
        candidateDigest: DIGEST_A,
        digestManifest: {} as CandidateDigestManifest,
        acceptanceContractRevisionId: 'eacr-1',
        acceptanceContractDigest: DIGEST_B,
        actor: { id: ACTOR_ID, name: 'Bot', actorType: 'agent' as never },
        decidedAt: NOW,
        rationale: 'Auto approve'
      })
    ).toThrow(HumanActorRequiredForApprovalError);

    const approval = createEpicCandidateApprovalRecord({
      id: createEpicCandidateApprovalId('eca-1'),
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: CANDIDATE_ID,
      candidateVersion: 1,
      candidateDigest: DIGEST_A,
      digestManifest: {} as CandidateDigestManifest,
      acceptanceContractRevisionId: 'eacr-1',
      acceptanceContractDigest: DIGEST_B,
      actor: { id: ACTOR_ID, name: 'Founder', actorType: 'human' },
      decidedAt: NOW,
      rationale: 'Verified ready'
    });

    const activeEval = evaluateEpicCandidateApprovalStatus({
      candidate,
      liveReadiness: readyReport,
      liveCandidateDigest: DIGEST_A,
      latestApproval: approval,
      evaluatedAt: NOW
    });
    expect(activeEval.disposition).toBe('APPROVED');
    expect(activeEval.isApprovedForExecution).toBe(true);

    const staleEval = evaluateEpicCandidateApprovalStatus({
      candidate,
      liveReadiness: readyReport,
      liveCandidateDigest: DIGEST_B,
      latestApproval: approval,
      evaluatedAt: NOW
    });
    expect(staleEval.disposition).toBe('STALE_APPROVAL');
    expect(staleEval.isApprovedForExecution).toBe(false);

    const superseded = supersedeEpicCandidateApprovalRecord(approval);
    expect(superseded.status).toBe('SUPERSEDED');

    const revoked = revokeEpicCandidateApprovalRecord(
      approval,
      { id: ACTOR_ID, name: 'Founder', actorType: 'human' },
      'Found late issue',
      NOW
    );
    expect(revoked.status).toBe('REVOKED');
    const revokedEval = evaluateEpicCandidateApprovalStatus({
      candidate,
      liveReadiness: readyReport,
      liveCandidateDigest: DIGEST_A,
      latestApproval: revoked,
      evaluatedAt: NOW
    });
    expect(revokedEval.disposition).toBe('REVOKED');
    expect(revokedEval.isApprovedForExecution).toBe(false);
  });
});
