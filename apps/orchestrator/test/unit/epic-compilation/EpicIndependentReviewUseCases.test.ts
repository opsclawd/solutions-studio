import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createActorId,
  createAuthenticatedActor,
  createBackgroundJobId,
  createEpicCompilationCandidate,
  createEpicCompilationCandidateId,
  createEpicCompilationInputManifest,
  createEpicStorySetId,
  createEpicStorySetRevision,
  createEpicStorySetRevisionId,
  createIdempotencyKey,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createProductId,
  createRequirementRevisionId,
  createRequirementsBaselineId,
  createStory,
  computeSliceInputDigest,
  computeStorySetCoverageReport,
  deriveEpicStorySetProjectionId,
  deriveEpicStorySetStoryId,
  EpicIndependentReviewValidationError,
  EpicStorySetApprovalBlockedError,
  evaluateEpicCompilationReadiness,
  type EpicDecompositionPlan,
  type EpicStorySliceSpec,
  type StorySetPinnedInputs
} from '@solutions-studio/domain';
import { ApproveEpicStorySetUseCase } from '../../../src/application/use-cases/epic-compilation/ApproveEpicStorySetUseCase.js';
import { GetIndependentEpicReviewUseCase } from '../../../src/application/use-cases/epic-compilation/GetIndependentEpicReviewUseCase.js';
import { ResolveIndependentReviewEscalationUseCase } from '../../../src/application/use-cases/epic-compilation/ResolveIndependentReviewEscalationUseCase.js';
import { RunIndependentEpicReviewUseCase } from '../../../src/application/use-cases/epic-compilation/RunIndependentEpicReviewUseCase.js';
import type { IAuthorizationPolicy } from '../../../src/application/ports/identity/IAuthorizationPolicy.js';
import type { IGenerationGateway } from '../../../src/application/ports/generation/IGenerationGateway.js';
import { FilesystemBackgroundJobRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { FilesystemEpicCompilationRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';

const NOW = createInstant('2026-12-23T14:00:00.000Z');
const PRODUCT_ID = createProductId('prod-145-uc');
const INITIATIVE_ID = createInitiativeId('init-145-uc');
const CANDIDATE_ID = createEpicCompilationCandidateId('cand-145-uc');
const BASELINE_ID = createRequirementsBaselineId('base-145-uc');
const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);
const REQ_1 = createRequirementRevisionId('REQ-1-R1');

const HUMAN_ACTOR = createAuthenticatedActor({
  id: 'founder-1',
  name: 'Founder',
  actorType: 'human',
  capabilities: ['product:manage']
});

function makeFixtureStorySet(opts: { readonly codeLeakage?: boolean }) {
  const pinnedInputs: StorySetPinnedInputs = {
    approvedBaselineId: BASELINE_ID,
    approvedBaselineDigest: DIGEST_A,
    inScopeRequirementRevisionIds: [REQ_1],
    pinnedDecisionRefs: [],
    approvedExceptionRefs: [],
    designBranchMode: 'no-design',
    designRequired: false
  };
  const sliceKey = 'core-cap';
  const storyId = deriveEpicStorySetStoryId(CANDIDATE_ID, sliceKey);
  const slice: EpicStorySliceSpec = {
    sliceKey,
    storyId,
    title: 'Core Capability',
    sliceKind: 'domain-capability',
    objective: 'Deliver complete core capability with deterministic validation and persistence',
    inScope: ['Core capability'],
    outOfScope: ['Extra'],
    requirementRevisionIds: [REQ_1],
    prerequisiteSliceKeys: [],
    prerequisiteStoryIds: [],
    independentVerificationSummary: 'Verify via unit tests'
  };
  const story = createStory({
    id: storyId,
    baselineId: BASELINE_ID,
    title: slice.title,
    narrative: { role: 'user', feature: 'core', benefit: 'value' },
    requirementRevisionIds: [REQ_1],
    scenarios: [
      {
        title: 'Happy path',
        requirementRevisionIds: [REQ_1],
        steps: [
          { keyword: 'Given', text: 'valid input' },
          { keyword: 'When', text: 'action executes' },
          { keyword: 'Then', text: 'result is persisted' }
        ]
      }
    ],
    acceptanceCriteria: [
      opts.codeLeakage
        ? 'Implement in apps/orchestrator/src/core.ts'
        : 'Core capability satisfies REQ-1-R1'
    ],
    gherkinText:
      'Feature: Core\n  Scenario: Happy\n    Given valid input\n    When action executes\n    Then result is persisted',
    createdAt: NOW,
    richSpecification: {
      objective: slice.objective,
      inScope: slice.inScope,
      outOfScope: slice.outOfScope,
      businessRules: [
        {
          ruleId: 'BR-1',
          normativeText:
            'Enforce deterministic domain validation invariants on all core capability inputs',
          sourceRefIds: [REQ_1],
          authorityKind: 'requirement-revision'
        }
      ],
      nfrs: [],
      sharedContractInputsOutputs: [],
      behavioralAc: [
        {
          acId: 'AC-1',
          statement:
            'Verify core capability produces deterministic persisted output for valid inputs',
          verificationMethod:
            'Assert persisted record matches expected schema and state transition',
          requirementRevisionIds: [REQ_1]
        }
      ],
      negativeCases: [
        {
          caseId: 'NEG-1',
          category: 'validation',
          trigger: 'Caller submits malformed or missing required input fields',
          expectedOutcome: 'Reject request with 422 validation error and preserve prior state',
          requirementRevisionIds: [REQ_1]
        }
      ],
      prerequisiteLinks: []
    }
  });
  const plan: EpicDecompositionPlan = {
    strategy: 'greenfield-foundation-then-capabilities',
    slicingRationale: 'Single vertical slice',
    slices: [slice],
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
    stagedStories: [
      {
        sliceKey,
        storyId,
        projectionId: deriveEpicStorySetProjectionId(storyId),
        sliceInputDigest: computeSliceInputDigest(slice, pinnedInputs),
        status: 'generated',
        story,
        contentHash: DIGEST_B,
        normativeContentHash: story.normativeContentHash,
        attemptCount: 1,
        repairsNeeded: 0,
        declaredBaselineId: BASELINE_ID,
        declaredRequirementRevisionIds: [REQ_1],
        declaredPolicyConstraintRevisionIds: [],
        declaredEngineeringDecisionIds: [],
        validationErrors: [],
        verifiedAt: NOW
      }
    ],
    coverageReport: computeStorySetCoverageReport([REQ_1], plan),
    validationReport: { isValid: true, issues: [], validatedAt: NOW },
    createdAt: NOW,
    updatedAt: NOW
  });
}

async function setupHarness(gateway: IGenerationGateway, codeLeakage = false) {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'eir-uc-'));
  const jobRepo = new FilesystemBackgroundJobRepository(tmpDir);
  const epicRepo = new FilesystemEpicCompilationRepository(tmpDir, jobRepo);
  const reqRepo = new FilesystemRequirementsRepository({ baseDir: tmpDir });
  const authz: IAuthorizationPolicy = { authorize: () => {}, isAuthorized: () => true };
  const scope = createInitiativeScope(PRODUCT_ID, INITIATIVE_ID);
  const inputManifest = createEpicCompilationInputManifest({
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
    designBranch: { mode: 'no-design', required: false }
  });

  const candidate = createEpicCompilationCandidate({
    id: CANDIDATE_ID,
    productId: PRODUCT_ID,
    initiativeId: INITIATIVE_ID,
    candidateVersion: 1,
    jobId: createBackgroundJobId('job-1'),
    inputManifest,
    readiness: evaluateEpicCompilationReadiness({ inputManifest, evaluatedAt: NOW }),
    createdBy: createActorId('founder-1'),
    createdAt: NOW
  });
  await epicRepo.createCandidateAndJobAtomic({
    candidate,
    job: {
      id: createBackgroundJobId('job-1'),
      kind: 'epic-compilation',
      status: 'running',
      scope,
      idempotencyKey: createIdempotencyKey('idem-1'),
      inputManifest: {
        operationType: 'epic-compilation',
        scope,
        parametersSummary: 'test',
        inputDigest: DIGEST_A
      },
      attemptCount: 1,
      maxAttempts: 3,
      checkpoints: [],
      progress: {
        currentStageKey: 'decompose-and-verify-story-set',
        currentStageLabel: 'Decompose and verify story set',
        completedStages: 4,
        totalStages: 7,
        percent: 57,
        message: 'Running',
        updatedAt: NOW
      },
      resultRefs: [],
      createdBy: createActorId('founder-1'),
      createdAt: NOW,
      updatedAt: NOW,
      version: 1
    }
  });

  const storySet = makeFixtureStorySet({ codeLeakage });
  await epicRepo.createStorySetRevision(storySet);

  const runUseCase = new RunIndependentEpicReviewUseCase(epicRepo, reqRepo, gateway, authz);
  const getUseCase = new GetIndependentEpicReviewUseCase(epicRepo, reqRepo, authz);
  const resolveUseCase = new ResolveIndependentReviewEscalationUseCase(epicRepo, reqRepo, authz);
  const approveStorySetUseCase = new ApproveEpicStorySetUseCase(epicRepo, reqRepo, authz);

  return {
    tmpDir,
    epicRepo,
    runUseCase,
    getUseCase,
    resolveUseCase,
    approveStorySetUseCase,
    storySet
  };
}

describe('Independent Epic Review Use Cases (#145)', () => {
  it('invokes fresh review without generator verdict, remediates rev 1 -> rev 2, and deduplicates retries', async () => {
    const prompts: string[] = [];
    const gateway: IGenerationGateway = {
      async generate(req) {
        prompts.push(req.prompt);
        return {
          text: JSON.stringify({ findings: [] }),
          metadata: { provider: 'fake', model: 'fake-1' }
        };
      }
    };

    const h = await setupHarness(gateway, true);
    try {
      const res1 = await h.runUseCase.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        idempotencyKey: 'rev-run-1',
        actor: HUMAN_ACTOR
      });

      expect(res1.reusedExisting).toBe(false);
      expect(res1.review.status).toBe('PASSED');
      expect(res1.review.initialStorySetRevisionId).toBe(h.storySet.id);
      expect(res1.review.finalStorySetRevisionId).not.toBe(h.storySet.id);
      expect(res1.review.remediationAttempts).toHaveLength(1);
      expect(res1.review.reviewAttempts).toHaveLength(2);
      expect(res1.liveReport.isPassed).toBe(true);
      expect(prompts[0]).toContain('EPIC_INDEPENDENT_REVIEW_V1');
      expect(prompts[0]).toContain('generatorVerdictExcluded: true');

      // Retry with same idempotencyKey returns existing without duplicating findings or creating rev 3
      const resRetry = await h.runUseCase.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        idempotencyKey: 'rev-run-1',
        actor: HUMAN_ACTOR
      });
      expect(resRetry.reusedExisting).toBe(true);
      expect(resRetry.review.id).toBe(res1.review.id);
      expect(prompts).toHaveLength(2);

      // Retry without idempotencyKey on finalStorySetRevisionId also reuses existing by input digest
      const resDigestRetry = await h.runUseCase.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        actor: HUMAN_ACTOR
      });
      expect(resDigestRetry.reusedExisting).toBe(true);
      expect(resDigestRetry.review.id).toBe(res1.review.id);

      const fetched = await h.getUseCase.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        actor: HUMAN_ACTOR
      });
      expect(fetched.reviews).toHaveLength(1);
      expect(fetched.liveReport?.isPassed).toBe(true);
    } finally {
      await fs.rm(h.tmpDir, { recursive: true, force: true });
    }
  });

  it('blocks story-set approval when independent review has unresolved semantic escalation and allows waivable semantic acceptance', async () => {
    const gateway: IGenerationGateway = {
      async generate() {
        return {
          text: JSON.stringify({
            findings: [
              {
                category: 'material-assumption',
                ruleCode: 'SEM_MATERIAL_ASSUMPTION',
                severity: 'blocking',
                materiality: 'material',
                remediationEligibility: 'founder-decision-required',
                visualEvidenceMode: 'visual-inference',
                title: 'Material assumption on pagination limit',
                description: 'Story assumes 50-item page size without explicit requirement',
                recommendedAction: 'Confirm with founder'
              }
            ]
          }),
          metadata: { provider: 'fake', model: 'fake-1' }
        };
      }
    };

    const h = await setupHarness(gateway, false);
    try {
      const res = await h.runUseCase.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        actor: HUMAN_ACTOR
      });

      expect(res.review.status).toBe('ESCALATED_TO_FOUNDER');
      expect(res.review.findings[0]!.visualEvidenceMode).toBe('visual-inference');
      expect(res.review.escalations[0]!.waivableByFounderDecision).toBe(true);

      // Approving story set must be blocked while review is escalated
      await expect(
        h.approveStorySetUseCase.execute({
          productId: PRODUCT_ID,
          initiativeId: INITIATIVE_ID,
          candidateId: CANDIDATE_ID,
          revisionId: h.storySet.id,
          expectedStorySetContentDigest: h.storySet.storySetContentDigest,
          actor: HUMAN_ACTOR
        })
      ).rejects.toThrow(EpicStorySetApprovalBlockedError);

      // Founder accepts waivable semantic judgment escalation
      const resolved = await h.resolveUseCase.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        reviewId: res.review.id,
        escalationId: res.review.escalations[0]!.id,
        disposition: 'accepted-by-founder',
        rationale: '50-item page size is acceptable',
        actor: HUMAN_ACTOR
      });
      expect(resolved.review.status).toBe('PASSED');
      expect(resolved.liveReport.isPassed).toBe(true);
    } finally {
      await fs.rm(h.tmpDir, { recursive: true, force: true });
    }
  });

  it('rejects waiver of deterministic/structural blockers and halts on exhausted attempts', async () => {
    const gateway: IGenerationGateway = {
      async generate() {
        return { text: JSON.stringify({ findings: [] }) };
      }
    };

    const h = await setupHarness(gateway, true);
    try {
      // Review-only mode (maxRemediationAttempts = 0) with deterministic code-leakage finding
      const res = await h.runUseCase.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        maxRemediationAttempts: 0,
        actor: HUMAN_ACTOR
      });

      expect(res.review.status).toBe('BLOCKED_EXHAUSTED');
      const esc = res.review.escalations[0]!;
      expect(esc.waivableByFounderDecision).toBe(false);

      await expect(
        h.resolveUseCase.execute({
          productId: PRODUCT_ID,
          initiativeId: INITIATIVE_ID,
          candidateId: CANDIDATE_ID,
          reviewId: res.review.id,
          escalationId: esc.id,
          disposition: 'accepted-by-founder',
          rationale: 'Try to waive deterministic blocker',
          actor: HUMAN_ACTOR
        })
      ).rejects.toThrow(EpicIndependentReviewValidationError);
    } finally {
      await fs.rm(h.tmpDir, { recursive: true, force: true });
    }
  });

  it('escalates immediately without persisting a no-op successor revision when no automated repair operations apply', async () => {
    let generateCalls = 0;
    const gateway: IGenerationGateway = {
      async generate() {
        generateCalls += 1;
        return {
          text: JSON.stringify({
            findings: [
              {
                category: 'missing-ac',
                ruleCode: 'SEM_MISSING_AC',
                severity: 'blocking',
                materiality: 'minor',
                remediationEligibility: 'auto-remediable-in-scope',
                visualEvidenceMode: 'not-applicable',
                title: 'Missing edge-case AC',
                description:
                  'Semantic reviewer flagged an edge-case AC without a deterministic repair handler',
                recommendedAction: 'Add edge-case acceptance criterion'
              }
            ]
          }),
          metadata: { provider: 'fake', model: 'fake-1' }
        };
      }
    };

    const h = await setupHarness(gateway, false);
    try {
      const res = await h.runUseCase.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        actor: HUMAN_ACTOR
      });

      expect(res.review.status).toBe('ESCALATED_TO_FOUNDER');
      expect(res.review.initialStorySetRevisionId).toBe(h.storySet.id);
      expect(res.review.finalStorySetRevisionId).toBe(h.storySet.id);
      expect(res.review.remediatedStorySetRevisionIds).toHaveLength(0);
      expect(res.review.remediationAttempts).toHaveLength(0);
      expect(res.review.escalations).toHaveLength(1);
      expect(generateCalls).toBe(1);

      const revisions = await h.epicRepo.listStorySetRevisions(CANDIDATE_ID, PRODUCT_ID);
      expect(revisions).toHaveLength(1);
    } finally {
      await fs.rm(h.tmpDir, { recursive: true, force: true });
    }
  });

  it('retries malformed semantic review output and degrades without fabricating blocking findings when retries are exhausted (#237)', async () => {
    let generateCalls = 0;
    const gateway: IGenerationGateway = {
      async generate() {
        generateCalls += 1;
        return {
          text: JSON.stringify({
            findings: [
              {
                title: 'Missing severity and materiality'
              }
            ]
          }),
          metadata: { provider: 'fake', model: 'fake-1' }
        };
      }
    };

    const h = await setupHarness(gateway, false);
    try {
      const res = await h.runUseCase.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        actor: HUMAN_ACTOR
      });

      expect(generateCalls).toBe(2);
      expect(res.review.findings.filter((f) => f.origin === 'semantic-review')).toHaveLength(0);
    } finally {
      await fs.rm(h.tmpDir, { recursive: true, force: true });
    }
  });
});
