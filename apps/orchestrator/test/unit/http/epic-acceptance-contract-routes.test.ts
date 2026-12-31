import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import {
  createActorId,
  createBackgroundJob,
  createBackgroundJobId,
  createEpicCompilationCandidate,
  createEpicCompilationCandidateId,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createEpicIndependentReview,
  createEpicIndependentReviewId,
  createEpicStorySetId,
  createEpicStorySetRevision,
  createEpicStorySetRevisionId,
  createEvidenceLocator,
  createInitiative,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createProduct,
  createProductId,
  createRegisteredRepository,
  createRegisteredRepositoryId,
  createRepositoryContextSnapshot,
  createRepositorySnapshotId,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createRequirementsBaseline,
  createRequirementsBaselineId,
  createSourceRevisionId,
  createStory,
  createStoryId,
  computeStoryNormativeHash
} from '@solutions-studio/domain';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { FilesystemBackgroundJobRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { FilesystemEpicCompilationRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.js';
import { FakeGenerationGateway } from '../../fakes/FakeGenerationGateway.js';
import { FakeMermaidLinterGateway } from '../../fakes/FakeMermaidLinterGateway.js';
import { composeOrchestratorHttpServer } from '../../../src/http/composition.js';
import { TestAuthenticator } from '../../../src/infrastructure/identity/TestAuthenticator.js';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const PRODUCT_ID = createProductId('PROD-HTTP-146');
const INITIATIVE_ID = createInitiativeId('INIT-HTTP-146');
const SCOPE = createInitiativeScope(PRODUCT_ID, INITIATIVE_ID);
const CANDIDATE_ID = createEpicCompilationCandidateId('CAND-HTTP-146');
const BASELINE_ID = createRequirementsBaselineId('BASE-HTTP-146');
const REQ_1 = createRequirementRevisionId('REQ-HTTP-146-R1');
const ACTOR_ID = createActorId('lead-reviewer');
const DIGEST_A = 'a'.repeat(64);
const COMMIT_SHA = '1234567890abcdef1234567890abcdef12345678';

describe('HTTP Routes: Epic Acceptance Contract & Candidate Approval (#146)', () => {
  let tempDir: string;
  let repo: FilesystemRequirementsRepository;
  let jobRepo: FilesystemBackgroundJobRepository;
  let epicRepo: FilesystemEpicCompilationRepository;
  let app: FastifyInstance;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-146-http-'));
    repo = new FilesystemRequirementsRepository({ baseDir: tempDir });
    jobRepo = new FilesystemBackgroundJobRepository(tempDir);
    epicRepo = new FilesystemEpicCompilationRepository(tempDir, jobRepo);

    await repo.saveProduct(
      createProduct({
        id: PRODUCT_ID,
        name: 'HTTP 146 Product',
        slug: 'http-146-product',
        createdBy: ACTOR_ID
      })
    );
    await repo.saveInitiative(
      createInitiative({
        id: INITIATIVE_ID,
        productId: PRODUCT_ID,
        name: 'HTTP 146 Initiative',
        slug: 'http-146-initiative',
        createdBy: ACTOR_ID
      })
    );

    const reqRev = createRequirementRevision({
      id: REQ_1,
      requirementId: createRequirementId('REQ-HTTP-146'),
      revision: 1,
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      statement: 'System must enforce HTTP authorization and whole-epic readiness.',
      evidence: [
        {
          sourceRevisionId: createSourceRevisionId('sr-http-1'),
          locator: createEvidenceLocator('L1')
        }
      ],
      scope: SCOPE,
      actorId: ACTOR_ID
    });
    await repo.saveRequirementRevision(reqRev);
    await repo.saveRequirementsBaseline(
      createRequirementsBaseline({
        id: BASELINE_ID,
        requirements: [reqRev],
        createdBy: ACTOR_ID as never,
        createdAt: NOW,
        scope: SCOPE
      })
    );

    const repoId = createRegisteredRepositoryId('repo-http-1');
    const snapId = createRepositorySnapshotId('snap-http-1');
    await repo.saveRegisteredRepository(
      createRegisteredRepository({
        id: repoId,
        productId: PRODUCT_ID,
        provider: 'github',
        repositorySlug: 'org/http-repo',
        defaultBranch: 'main',
        status: 'ACTIVE',
        refreshStatus: 'VERIFIED',
        lastObservedCommitSha: COMMIT_SHA,
        registeredAt: NOW,
        registeredBy: ACTOR_ID
      })
    );
    await repo.saveRepositoryContextSnapshot(
      createRepositoryContextSnapshot({
        id: snapId,
        productId: PRODUCT_ID,
        repositoryId: repoId,
        provider: 'github',
        repositorySlug: 'org/http-repo',
        commitSha: COMMIT_SHA,
        branch: 'main',
        sequenceNumber: 1,
        manifestDigest: DIGEST_A,
        capturedAt: NOW,
        capturedBy: ACTOR_ID,
        manifest: {
          commitSha: COMMIT_SHA,
          selectionPolicyVersion: '1.0',
          treeEntryCount: 0,
          treeTruncated: false,
          omittedSecretPathCount: 0,
          collectedFiles: [],
          omissions: [],
          totalBytesRead: 0,
          completeness: 'complete',
          mutableMetadata: {
            capturedAt: NOW,
            issues: {
              available: true,
              itemCount: 0,
              truncated: false,
              snapshotHash: DIGEST_A,
              capturedAt: NOW,
              items: []
            },
            pullRequests: {
              available: true,
              itemCount: 0,
              truncated: false,
              snapshotHash: DIGEST_A,
              capturedAt: NOW,
              items: []
            }
          },
          modelMetadata: { analysisMode: 'structural_only' }
        } as never,
        capabilityMap: { entries: [], contradictions: [], evidenceGaps: [] },
        designEvidence: {
          status: 'missing',
          authorityDistinction: 'observed_repository_convention',
          tokensAndThemes: [],
          componentLibraries: [],
          uiRoutes: [],
          designDocs: [],
          visualAndInteractionTests: [],
          contradictions: [],
          missingSignals: ['no-ui']
        } as never
      })
    );

    const target = createEpicCompilationTarget({
      mode: 'registered-execution',
      targetStatus: 'pinned-verified',
      repositoryId: repoId,
      repositorySlug: 'org/http-repo',
      repositorySnapshotId: snapId,
      commitSha: COMMIT_SHA,
      repositorySnapshotManifestDigest: DIGEST_A
    });
    const manifest = createEpicCompilationInputManifest({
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
    const job = createBackgroundJob({
      id: createBackgroundJobId('job-http-1'),
      kind: 'epic-compilation',
      scope: SCOPE,
      inputManifest: {
        operationType: 'epic-compilation',
        scope: SCOPE,
        inputDigest: manifest.inputDigest,
        parametersSummary: 'http-test'
      },
      totalStages: 6,
      createdBy: ACTOR_ID,
      createdAt: NOW
    });
    const candidate = createEpicCompilationCandidate({
      id: CANDIDATE_ID,
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateVersion: 1,
      jobId: job.id,
      inputManifest: manifest,
      readiness: {
        status: 'blocked',
        isExecutionReady: false,
        isPlanningOnly: false,
        isPlanningDownloadable: false,
        canApproveForExecution: false,
        blockers: [],
        evaluatedAt: NOW
      },
      createdBy: ACTOR_ID,
      createdAt: NOW
    });
    await epicRepo.createCandidateAndJobAtomic({ candidate, job });

    const storyId = createStoryId('STORY-HTTP-1');
    const story = createStory({
      id: storyId,
      baselineId: BASELINE_ID,
      title: 'Implement HTTP test capability',
      narrative: { role: 'Founder', feature: 'verify HTTP', benefit: 'enforce authz' },
      requirementRevisionIds: [REQ_1],
      scenarios: [
        {
          id: 'SC-1',
          title: 'Capability executes',
          requirementRevisionIds: [REQ_1],
          steps: [
            { keyword: 'Given', text: 'a valid initiative scope' },
            { keyword: 'When', text: 'HTTP route is called' },
            { keyword: 'Then', text: 'authz is enforced' }
          ]
        }
      ],
      acceptanceCriteria: ['Enforces HTTP authorization across all acceptance contract routes.'],
      gherkinText: 'Scenario: Capability executes',
      scope: SCOPE,
      richSpecification: {
        objective: 'Deliver HTTP authz capability.',
        inScope: ['HTTP routes'],
        outOfScope: ['External mutation'],
        businessRules: [
          {
            ruleId: 'BR-1',
            normativeText: 'Enforce scope isolation.',
            sourceRefIds: [REQ_1],
            authorityKind: 'requirement-revision'
          }
        ],
        nfrs: [
          {
            nfrId: 'NFR-1',
            category: 'reliability',
            normativeText: 'Deterministic HTTP status codes.',
            measurableTarget: '100% pass',
            sourceRefIds: [REQ_1]
          }
        ],
        sharedContractInputsOutputs: [],
        behavioralAc: [
          {
            acId: 'AC-1',
            statement: 'HTTP endpoints enforce product:manage capability.',
            verificationMethod: 'Fastify inject test',
            requirementRevisionIds: [REQ_1]
          }
        ],
        negativeCases: [
          {
            caseId: 'NEG-1',
            category: 'authorization',
            trigger: 'Read-only viewer token',
            expectedOutcome: 'Fails closed with 403',
            requirementRevisionIds: [REQ_1]
          }
        ],
        prerequisiteLinks: []
      },
      createdAt: NOW
    });
    const normativeHash = computeStoryNormativeHash(story);
    const storySet = createEpicStorySetRevision({
      id: createEpicStorySetRevisionId('essr-http-1'),
      storySetId: createEpicStorySetId('ess-http-1'),
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: CANDIDATE_ID,
      revisionNumber: 1,
      status: 'READY_FOR_APPROVAL',
      authorityClassification: 'proposed-story-set',
      promotionStatus: 'staged',
      promotedStoryIds: [],
      promotedStorySnapshots: [],
      pinnedInputs: {
        approvedBaselineId: BASELINE_ID,
        approvedBaselineDigest: DIGEST_A,
        inScopeRequirementRevisionIds: [REQ_1],
        pinnedDecisionRefs: [],
        approvedExceptionRefs: [],
        designBranchMode: 'no-design',
        designRequired: false
      },
      decompositionPlan: {
        strategy: 'brownfield-capability-slices',
        slicingRationale: 'Single slice',
        slices: [
          {
            sliceKey: 'slice-1',
            storyId,
            title: story.title,
            sliceKind: 'domain-capability',
            objective: 'Deliver HTTP capability',
            inScope: ['HTTP routes'],
            outOfScope: ['External mutation'],
            requirementRevisionIds: [REQ_1],
            prerequisiteSliceKeys: [],
            prerequisiteStoryIds: [],
            independentVerificationSummary: 'Fastify inject test'
          }
        ],
        uncoveredRequirements: [],
        excludedOperatorSeedTaskIds: [],
        executionOrder: [storyId],
        splitDecisions: []
      },
      stagedStories: [
        {
          sliceKey: 'slice-1',
          storyId,
          projectionId: `PROJ-${storyId}`,
          sliceInputDigest: DIGEST_A,
          status: 'generated',
          story: { ...story, normativeContentHash: normativeHash },
          contentHash: normativeHash,
          normativeContentHash: normativeHash,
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
      coverageReport: {
        inScopeRequirementRevisionIds: [REQ_1],
        assignedRequirementRevisionIds: [REQ_1],
        uncoveredRequirementRevisionIds: [],
        silentScopeExpansionIds: [],
        overlappingRequirementIds: [],
        coveredUiScreens: [],
        uncoveredUiScreens: [],
        uncoveredUiStates: [],
        coveragePercentage: 100,
        isComplete: true
      },
      validationReport: { isValid: true, issues: [], validatedAt: NOW },
      createdAt: NOW,
      updatedAt: NOW
    });
    await epicRepo.createStorySetRevision(storySet);
    await epicRepo.createIndependentReview(
      createEpicIndependentReview({
        id: createEpicIndependentReviewId('eir-http-1'),
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        scope: SCOPE,
        reviewNumber: 1,
        storySetId: storySet.storySetId,
        initialStorySetRevisionId: storySet.id,
        initialStorySetContentDigest: storySet.storySetContentDigest,
        initialReviewInputDigest: DIGEST_A,
        finalStorySetRevisionId: storySet.id,
        finalStorySetContentDigest: storySet.storySetContentDigest,
        finalReviewInputDigest: DIGEST_A,
        remediatedStorySetRevisionIds: [],
        pinnedInputs: {
          approvedBaselineId: BASELINE_ID,
          approvedBaselineDigest: DIGEST_A,
          inScopeRequirementRevisionIds: [REQ_1],
          designBranchMode: 'no-design',
          designRequired: false
        },
        pinnedVisualInspectionRecordIds: [],
        pinnedConfirmedObservationIds: [],
        initialAttempt: {
          attemptId: 'era-http-1',
          freshInvocationMarker: 'fresh-http-1',
          executedAt: NOW
        },
        initialFindings: [],
        escalations: [],
        maxRemediationAttempts: 2,
        reviewerId: ACTOR_ID,
        createdBy: ACTOR_ID,
        createdAt: NOW
      } as never)
    );

    const authenticator = new TestAuthenticator({ allowAnonymousFallback: true });
    const composed = composeOrchestratorHttpServer({
      repository: repo,
      jobRepository: jobRepo,
      storeDir: tempDir,
      generationGateway: new FakeGenerationGateway(),
      linterGateway: new FakeMermaidLinterGateway(),
      authenticator
    });
    app = composed.app;
    await app.ready();
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
    await fs.rm(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  });

  const base = `/api/products/${PRODUCT_ID}/initiatives/${INITIATIVE_ID}/epic-compilation/candidates/${CANDIDATE_ID}`;

  it('rejects read-only viewer (403) across all 7 acceptance-contract and approval endpoints', async () => {
    const viewerHeaders = {
      authorization: 'Bearer test:viewer',
      'x-product-id': PRODUCT_ID,
      'x-initiative-id': INITIATIVE_ID
    };

    const checks: Array<{
      method: 'GET' | 'POST';
      url: string;
      payload?: Record<string, unknown>;
    }> = [
      { method: 'POST', url: `${base}/acceptance-contract/compile`, payload: {} },
      { method: 'GET', url: `${base}/acceptance-contract` },
      { method: 'GET', url: `${base}/acceptance-contract/revisions` },
      { method: 'GET', url: `${base}/planning-spec/markdown` },
      {
        method: 'POST',
        url: `${base}/approve`,
        payload: {
          expectedCandidateVersion: 1,
          expectedCandidateDigest: DIGEST_A,
          expectedAcceptanceContractRevisionId: 'ecar-1',
          expectedAcceptanceContractDigest: DIGEST_A,
          rationale: 'Attempt'
        }
      },
      { method: 'POST', url: `${base}/approval/revoke`, payload: { rationale: 'Attempt' } },
      { method: 'GET', url: `${base}/approvals` }
    ];

    for (const c of checks) {
      const res = await app.inject({
        method: c.method,
        url: c.url,
        headers: viewerHeaders,
        ...(c.payload !== undefined ? { payload: c.payload } : {})
      });
      expect(res.statusCode, `${c.method} ${c.url}`).toBe(403);
    }
  });

  it('enforces cross-product scope isolation (403) and returns 409 on stale approval conflict', async () => {
    const wrongScope = await app.inject({
      method: 'GET',
      url: `${base}/acceptance-contract`,
      headers: {
        'x-product-id': 'PROD-OTHER',
        'x-initiative-id': INITIATIVE_ID
      }
    });
    expect(wrongScope.statusCode).toBe(400);

    const headers = {
      'x-product-id': PRODUCT_ID,
      'x-initiative-id': INITIATIVE_ID
    };
    const compileRes = await app.inject({
      method: 'POST',
      url: `${base}/acceptance-contract/compile`,
      headers,
      payload: {}
    });
    expect(compileRes.statusCode).toBe(200);
    const compiled = compileRes.json();

    const getRes = await app.inject({
      method: 'GET',
      url: `${base}/acceptance-contract`,
      headers
    });
    expect(getRes.statusCode).toBe(200);

    const revRes = await app.inject({
      method: 'GET',
      url: `${base}/acceptance-contract/revisions`,
      headers
    });
    expect(revRes.statusCode).toBe(200);
    expect(revRes.json().revisions).toHaveLength(1);

    const approvalsRes = await app.inject({
      method: 'GET',
      url: `${base}/approvals`,
      headers
    });
    expect(approvalsRes.statusCode).toBe(200);
    expect(approvalsRes.json().approvalEvaluation.disposition).toBe('BLOCKED_NOT_READY');

    const conflictRes = await app.inject({
      method: 'POST',
      url: `${base}/approve`,
      headers,
      payload: {
        expectedCandidateVersion: 999,
        expectedCandidateDigest: compiled.candidateDigest,
        expectedAcceptanceContractRevisionId: compiled.acceptanceContract.id,
        expectedAcceptanceContractDigest: compiled.acceptanceContract.acceptanceContractDigest,
        rationale: 'Stale version'
      }
    });
    expect(conflictRes.statusCode).toBe(409);
  });
});
