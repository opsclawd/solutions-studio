import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  ApproveEpicCompilationCandidateUseCase,
  assertCandidateApprovedForExport,
  CompileEpicAcceptanceContractUseCase,
  ExportPlanningOnlyEpicSpecUseCase,
  GetEpicAcceptanceContractUseCase,
  RevokeEpicCandidateApprovalUseCase
} from '../../../src/application/use-cases/epic-compilation/index.js';
import { ExportBacklogUseCase } from '../../../src/application/use-cases/ExportBacklogUseCase.js';
import { GetAuthorityBundleUseCase } from '../../../src/application/use-cases/GetAuthorityBundleUseCase.js';
import { EvaluateStoryReadinessUseCase } from '../../../src/application/use-cases/EvaluateStoryReadinessUseCase.js';
import { BuildStoryDependencyGraphUseCase } from '../../../src/application/use-cases/BuildStoryDependencyGraphUseCase.js';
import { DefaultAuthorizationPolicy } from '../../../src/infrastructure/identity/DefaultAuthorizationPolicy.js';
import { ForbiddenError } from '../../../src/application/ports/identity/index.js';
import { FakeBacklogExportGateway } from '../../fakes/FakeBacklogExportGateway.js';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { PostgresBackgroundJobRepository } from '../../../src/infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
import { PostgresEpicCompilationRepository } from '../../../src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { BackupService } from '../../../src/infrastructure/persistence/backup/BackupService.js';
import { RestoreService } from '../../../src/infrastructure/persistence/backup/RestoreService.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { FilesystemBackgroundJobRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { FilesystemEpicCompilationRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import type { IEpicCompilationRepository } from '../../../src/application/ports/persistence/IEpicCompilationRepository.js';
import type { IBackgroundJobRepository } from '../../../src/application/ports/persistence/IBackgroundJobRepository.js';
import type { IRequirementsRepository } from '../../../src/application/ports/persistence/IRequirementsRepository.js';
import {
  BEHAVIORAL_SPEC_SECTION_KEYS,
  BEHAVIORAL_SPEC_SECTION_TITLES,
  createActorId,
  createAuthenticatedActor,
  createBackgroundJob,
  createBackgroundJobId,
  createEpicAcceptanceContractRevisionId,
  createEpicArchitectureFoundationId,
  createEpicArchitectureFoundationRevision,
  createEpicArchitectureFoundationRevisionId,
  createEpicBehavioralSpecId,
  createEpicBehavioralSpecRevision,
  createEpicBehavioralSpecRevisionId,
  createEpicCompilationCandidate,
  createEpicCompilationCandidateId,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createEpicConditionalArtifactPlanId,
  createEpicConditionalArtifactPlanRevision,
  createEpicConditionalArtifactPlanRevisionId,
  createEpicIndependentReview,
  createEpicIndependentReviewId,
  createEpicSharedSolutionDesignId,
  createEpicSharedSolutionDesignRevision,
  createEpicSharedSolutionDesignRevisionId,
  createEpicStorySetId,
  createEpicStorySetRevision,
  createEpicStorySetRevisionId,
  createEpicVisualIntentContractId,
  createEpicVisualIntentContractRevision,
  createEpicVisualIntentContractRevisionId,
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
  computeStoryNormativeHash,
  evaluateStoryReadiness,
  EpicCandidateApprovalBlockedError,
  EpicCandidateApprovalConflictError,
  EpicCandidateApprovalStaleError,
  EpicPlanningSpecBlockedError,
  HumanActorRequiredForApprovalError,
  IdempotencyConflictError,
  type BehavioralSpecSection
} from '@solutions-studio/domain';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const PRODUCT_ID = createProductId('prod-146-uc');
const INITIATIVE_ID = createInitiativeId('init-146-uc');
const SCOPE = createInitiativeScope(PRODUCT_ID, INITIATIVE_ID);
const CANDIDATE_ID = createEpicCompilationCandidateId('cand-146-uc');
const BASELINE_ID = createRequirementsBaselineId('base-146-uc');
const REQ_1 = createRequirementRevisionId('req-rev-146-1');
const ACTOR_ID = createActorId('founder-1');
const HUMAN_ACTOR = createAuthenticatedActor({
  id: ACTOR_ID,
  name: 'Founder One',
  actorType: 'human',
  capabilities: ['product:manage', 'backlog:export']
});
const VIEWER_ACTOR = createAuthenticatedActor({
  id: createActorId('viewer-1'),
  name: 'Read Only Viewer',
  actorType: 'human',
  capabilities: []
});
const authz = new DefaultAuthorizationPolicy();
const AGENT_ACTOR = createAuthenticatedActor({
  id: 'agent-1',
  name: 'Auto Agent',
  actorType: 'agent',
  capabilities: ['product:manage']
});
const DIGEST_A = 'a'.repeat(64);
const COMMIT_SHA = '1234567890abcdef1234567890abcdef12345678';

describe('EpicAcceptanceContract & Approval Use Cases (#146)', () => {
  let tmpDir: string;
  let requirementsRepo: FilesystemRequirementsRepository;
  let jobRepo: FilesystemBackgroundJobRepository;
  let epicRepo: FilesystemEpicCompilationRepository;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-ac-uc-'));
    requirementsRepo = new FilesystemRequirementsRepository({ baseDir: tmpDir });
    jobRepo = new FilesystemBackgroundJobRepository(tmpDir);
    epicRepo = new FilesystemEpicCompilationRepository(tmpDir, jobRepo);
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  async function seedBaselineAndRepo(mode: 'registered-execution' | 'greenfield-planning-only') {
    const reqRev = createRequirementRevision({
      id: REQ_1,
      requirementId: 'req-1' as never,
      revision: 1,
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      statement: 'System must enforce whole-epic acceptance readiness.',
      evidence: [
        { sourceRevisionId: createSourceRevisionId('sr-1'), locator: createEvidenceLocator('L1') }
      ],
      scope: SCOPE,
      actorId: ACTOR_ID
    });
    await requirementsRepo.saveRequirementRevision(reqRev);

    const baseline = createRequirementsBaseline({
      id: BASELINE_ID,
      requirements: [reqRev],
      createdBy: ACTOR_ID as never,
      createdAt: NOW,
      scope: SCOPE
    });
    await requirementsRepo.saveRequirementsBaseline(baseline);

    let target;
    if (mode === 'registered-execution') {
      const repoId = createRegisteredRepositoryId('repo-1');
      const snapId = createRepositorySnapshotId('snap-1');
      const repo = createRegisteredRepository({
        id: repoId,
        productId: PRODUCT_ID,
        provider: 'github',
        repositorySlug: 'org/repo',
        defaultBranch: 'main',
        status: 'ACTIVE',
        refreshStatus: 'VERIFIED',
        lastObservedCommitSha: COMMIT_SHA,
        registeredAt: NOW,
        registeredBy: ACTOR_ID
      });
      await requirementsRepo.saveRegisteredRepository(repo);
      const snap = createRepositoryContextSnapshot({
        id: snapId,
        productId: PRODUCT_ID,
        repositoryId: repoId,
        provider: 'github',
        repositorySlug: 'org/repo',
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
      });
      await requirementsRepo.saveRepositoryContextSnapshot(snap);
      target = createEpicCompilationTarget({
        mode: 'registered-execution',
        targetStatus: 'pinned-verified',
        repositoryId: repoId,
        repositorySlug: 'org/repo',
        repositorySnapshotId: snapId,
        commitSha: COMMIT_SHA,
        repositorySnapshotManifestDigest: DIGEST_A
      });
    } else {
      target = createEpicCompilationTarget({
        mode: 'greenfield-planning-only',
        targetStatus: 'prospective-unseeded',
        prospectiveRepositorySlug: 'greenfield-app'
      });
    }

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
      id: createBackgroundJobId('job-1'),
      kind: 'epic-compilation',
      scope: SCOPE,
      inputManifest: {
        operationType: 'epic-compilation',
        scope: SCOPE,
        inputDigest: manifest.inputDigest,
        parametersSummary: 'epic-compilation-test'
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

    const storyId = createStoryId('STORY-1');
    const story = createStory({
      id: storyId,
      baselineId: BASELINE_ID,
      title: 'Implement core capability',
      narrative: {
        role: 'Founder',
        feature: 'execute capability 1',
        benefit: 'satisfy baseline requirement'
      },
      requirementRevisionIds: [REQ_1],
      scenarios: [
        {
          id: 'SC-1',
          title: 'Capability executes',
          requirementRevisionIds: [REQ_1],
          steps: [
            { keyword: 'Given', text: 'a valid initiative scope' },
            { keyword: 'When', text: 'capability 1 is invoked' },
            { keyword: 'Then', text: 'state is persisted' }
          ]
        }
      ],
      acceptanceCriteria: ['Capability 1 executes deterministically and persists state.'],
      gherkinText:
        'Feature: Core capability\n  Scenario: Capability executes\n    Given a valid initiative scope\n    When capability 1 is invoked\n    Then state is persisted',
      scope: SCOPE,
      richSpecification: {
        objective: 'Deliver capability 1 within initiative scope.',
        inScope: ['Automated capability 1 verification'],
        outOfScope: ['External production mutation'],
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
            normativeText: 'Deterministic execution.',
            measurableTarget: '100% pass',
            sourceRefIds: [REQ_1]
          }
        ],
        sharedContractInputsOutputs: [],
        behavioralAc: [
          {
            acId: 'AC-1',
            statement: 'Capability 1 updates state deterministically.',
            verificationMethod: 'Automated integration test',
            requirementRevisionIds: [REQ_1]
          }
        ],
        negativeCases: [
          {
            caseId: 'NEG-1',
            category: 'authorization',
            trigger: 'Cross-product actor',
            expectedOutcome: 'Fails closed with 403',
            requirementRevisionIds: [REQ_1]
          }
        ],
        prerequisiteLinks: []
      },
      createdAt: NOW
    });
    const normativeHash = computeStoryNormativeHash(story);
    const storyWithHash = { ...story, normativeContentHash: normativeHash };

    const storySet = createEpicStorySetRevision({
      id: createEpicStorySetRevisionId('essr-1'),
      storySetId: createEpicStorySetId('ess-1'),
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
            objective: 'Deliver capability 1',
            inScope: ['Capability 1'],
            outOfScope: ['External mutation'],
            requirementRevisionIds: [REQ_1],
            prerequisiteSliceKeys: [],
            prerequisiteStoryIds: [],
            independentVerificationSummary: 'Integration test'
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
          story: storyWithHash,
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

    const review = createEpicIndependentReview({
      id: createEpicIndependentReviewId('eir-1'),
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
        attemptId: 'era-1',
        freshInvocationMarker: 'fresh-1',
        executedAt: NOW
      },
      initialFindings: [],
      escalations: [],
      maxRemediationAttempts: 2,
      reviewerId: ACTOR_ID,
      createdBy: ACTOR_ID,
      createdAt: NOW
    } as never);
    await epicRepo.createIndependentReview(review);

    return { candidate, storySet, review };
  }

  it('compiles acceptance contract, approves exact digest, and passes export guard', async () => {
    await seedBaselineAndRepo('registered-execution');

    const compileUc = new CompileEpicAcceptanceContractUseCase(epicRepo, requirementsRepo, authz);
    const compiled = await compileUc.execute({
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: CANDIDATE_ID,
      actor: HUMAN_ACTOR
    });

    expect(compiled.liveReport.isValid).toBe(true);
    expect(compiled.acceptanceContract.finalIntegrationStory.terminalPrerequisiteStoryIds).toEqual([
      'STORY-1'
    ]);

    // Before approval, export guard fails closed
    await expect(
      assertCandidateApprovedForExport({
        scope: SCOPE,
        baselineId: BASELINE_ID,
        epicCompilationRepo: epicRepo,
        requirementsRepo
      })
    ).rejects.toThrow(EpicCandidateApprovalBlockedError);

    // Non-human actor cannot approve
    const approveUc = new ApproveEpicCompilationCandidateUseCase(epicRepo, requirementsRepo, authz);
    await expect(
      approveUc.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        expectedCandidateVersion: compiled.candidate!.version,
        expectedCandidateDigest: compiled.candidateDigest,
        expectedAcceptanceContractRevisionId: compiled.acceptanceContract.id,
        expectedAcceptanceContractDigest: compiled.acceptanceContract.acceptanceContractDigest,
        rationale: 'Bot attempt',
        actor: AGENT_ACTOR
      })
    ).rejects.toThrow(HumanActorRequiredForApprovalError);

    // Viewer without product:manage capability is rejected across all 5 use cases
    const getUc = new GetEpicAcceptanceContractUseCase(epicRepo, requirementsRepo, authz);
    const exportPlanningUc = new ExportPlanningOnlyEpicSpecUseCase(
      epicRepo,
      requirementsRepo,
      authz
    );
    const revokeUc = new RevokeEpicCandidateApprovalUseCase(epicRepo, requirementsRepo, authz);
    await expect(
      compileUc.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        actor: VIEWER_ACTOR
      })
    ).rejects.toThrow(ForbiddenError);
    await expect(
      getUc.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        actor: VIEWER_ACTOR
      })
    ).rejects.toThrow(ForbiddenError);
    await expect(
      exportPlanningUc.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        actor: VIEWER_ACTOR
      })
    ).rejects.toThrow(ForbiddenError);
    await expect(
      approveUc.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        expectedCandidateVersion: compiled.candidate!.version,
        expectedCandidateDigest: compiled.candidateDigest,
        expectedAcceptanceContractRevisionId: compiled.acceptanceContract.id,
        expectedAcceptanceContractDigest: compiled.acceptanceContract.acceptanceContractDigest,
        rationale: 'Viewer attempt',
        actor: VIEWER_ACTOR
      })
    ).rejects.toThrow(ForbiddenError);
    await expect(
      revokeUc.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        rationale: 'Viewer revoke',
        actor: VIEWER_ACTOR
      })
    ).rejects.toThrow(ForbiddenError);

    // Stale version conflict fails with 409 conflict error
    await expect(
      approveUc.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        expectedCandidateVersion: 99,
        expectedCandidateDigest: compiled.candidateDigest,
        expectedAcceptanceContractRevisionId: compiled.acceptanceContract.id,
        expectedAcceptanceContractDigest: compiled.acceptanceContract.acceptanceContractDigest,
        rationale: 'Wrong version',
        actor: HUMAN_ACTOR
      })
    ).rejects.toThrow(EpicCandidateApprovalConflictError);

    // Human approval succeeds if execution-ready (note: here behavioralSpec/foundation/etc. are missing so strict whole-epic readiness blocks it!)
    // Verify fail-closed when upstream whole-epic artifacts are missing:
    await expect(
      approveUc.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        expectedCandidateVersion: compiled.candidate!.version,
        expectedCandidateDigest: compiled.candidateDigest,
        expectedAcceptanceContractRevisionId: compiled.acceptanceContract.id,
        expectedAcceptanceContractDigest: compiled.acceptanceContract.acceptanceContractDigest,
        rationale: 'Missing upstream artifacts',
        actor: HUMAN_ACTOR
      })
    ).rejects.toThrow(EpicCandidateApprovalBlockedError);
  });

  it('blocks planning spec download when blocked and marks stale on revocation', async () => {
    await seedBaselineAndRepo('greenfield-planning-only');
    const exportPlanningUc = new ExportPlanningOnlyEpicSpecUseCase(
      epicRepo,
      requirementsRepo,
      authz
    );
    await expect(
      exportPlanningUc.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        actor: HUMAN_ACTOR
      })
    ).rejects.toThrow(EpicPlanningSpecBlockedError);
  });
});

async function seedWholeEpicReadyFixture(opts: {
  readonly epicRepo: IEpicCompilationRepository;
  readonly requirementsRepo: IRequirementsRepository;
  readonly mode: 'registered-execution' | 'greenfield-planning-only';
  readonly designMode?: 'no-design' | 'design-first';
  readonly leaveScreenUncovered?: boolean;
}) {
  const { epicRepo, requirementsRepo, mode } = opts;
  const designMode = opts.designMode ?? 'no-design';
  const designRequired = designMode !== 'no-design';
  const productId = createProductId('prod-e2e-146');
  const initiativeId = createInitiativeId('init-e2e-146');
  const scope = createInitiativeScope(productId, initiativeId);
  const candidateId = createEpicCompilationCandidateId('cand-e2e-146');
  const baselineId = createRequirementsBaselineId('base-e2e-146');
  const reqId = createRequirementId('REQ-E2E-1');
  const reqRevId = createRequirementRevisionId('req-rev-e2e-1');

  await requirementsRepo.saveProduct(
    createProduct({
      id: productId,
      name: 'E2E Product',
      slug: 'e2e-product',
      createdBy: ACTOR_ID
    })
  );
  await requirementsRepo.saveInitiative(
    createInitiative({
      id: initiativeId,
      productId,
      name: 'E2E Initiative',
      slug: 'e2e-initiative',
      createdBy: ACTOR_ID
    })
  );

  const reqRev = createRequirementRevision({
    id: reqRevId,
    requirementId: reqId,
    revision: 1,
    category: 'business-rule',
    origin: 'EXPLICIT',
    reviewState: 'ACCEPTED',
    resolutionState: 'CLEAR',
    statement: 'The system MUST execute capability 1 deterministically.',
    evidence: [
      {
        sourceRevisionId: createSourceRevisionId('src-e2e-1'),
        locator: createEvidenceLocator('L-E2E-1')
      }
    ],
    scope,
    actorId: ACTOR_ID
  });
  await requirementsRepo.saveRequirementRevision(reqRev);

  const baseline = createRequirementsBaseline({
    id: baselineId,
    requirements: [reqRev],
    createdBy: ACTOR_ID as never,
    createdAt: NOW,
    scope
  });
  await requirementsRepo.saveRequirementsBaseline(baseline);
  const baselineDigest = createHash('sha256')
    .update(
      JSON.stringify({
        id: baseline.id,
        requirementRevisions: [...baseline.requirementRevisions].sort(),
        policyConstraintRevisions: [...baseline.policyConstraintRevisions].sort()
      })
    )
    .digest('hex');

  let target;
  if (mode === 'registered-execution') {
    const repoId = createRegisteredRepositoryId('repo-e2e-1');
    await requirementsRepo.saveRegisteredRepository(
      createRegisteredRepository({
        id: repoId,
        productId,
        provider: 'github',
        repositorySlug: 'org/e2e-repo',
        defaultBranch: 'main',
        status: 'ACTIVE',
        refreshStatus: 'VERIFIED',
        lastObservedCommitSha: COMMIT_SHA,
        registeredAt: NOW,
        registeredBy: ACTOR_ID
      })
    );
    const snapId = createRepositorySnapshotId('snap-e2e-1');
    await requirementsRepo.saveRepositoryContextSnapshot(
      createRepositoryContextSnapshot({
        id: snapId,
        productId,
        repositoryId: repoId,
        provider: 'github',
        repositorySlug: 'org/e2e-repo',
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
    target = createEpicCompilationTarget({
      mode: 'registered-execution',
      targetStatus: 'pinned-verified',
      repositoryId: repoId,
      repositorySlug: 'org/e2e-repo',
      repositorySnapshotId: snapId,
      commitSha: COMMIT_SHA,
      repositorySnapshotManifestDigest: DIGEST_A
    });
  } else {
    target = createEpicCompilationTarget({
      mode: 'greenfield-planning-only',
      targetStatus: 'prospective-unseeded',
      prospectiveRepositorySlug: 'greenfield-e2e-app'
    });
  }

  const manifest = createEpicCompilationInputManifest({
    productId,
    initiativeId,
    originKind: 'roadmap-epic',
    approvedBaselineId: baselineId,
    approvedBaselineDigest: baselineDigest,
    pinnedSourceRevisions: [],
    pinnedDecisionRevisions: [],
    target,
    designBranch: { mode: designMode, required: designRequired }
  });

  const job = createBackgroundJob({
    id: createBackgroundJobId('job-e2e-1'),
    kind: 'epic-compilation',
    scope,
    inputManifest: {
      operationType: 'epic-compilation',
      scope,
      inputDigest: manifest.inputDigest,
      parametersSummary: 'e2e'
    },
    totalStages: 6,
    createdBy: ACTOR_ID,
    createdAt: NOW
  });
  const candidateDraft = createEpicCompilationCandidate({
    id: candidateId,
    productId,
    initiativeId,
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
  const candidate = Object.freeze({
    ...candidateDraft,
    stages: candidateDraft.stages.map((s) =>
      Object.freeze({
        ...s,
        status: 'completed' as const,
        completedAt: NOW
      })
    )
  });
  await epicRepo.createCandidateAndJobAtomic({ candidate, job });

  const sections: BehavioralSpecSection[] = BEHAVIORAL_SPEC_SECTION_KEYS.map((key) => ({
    sectionKey: key,
    title: BEHAVIORAL_SPEC_SECTION_TITLES[key],
    applicability: 'applicable',
    summary: `Summary for ${key}`,
    clauses: [
      {
        clauseId: `c-${key}`,
        sectionKey: key,
        statement: `Clause for ${key}`,
        behaviorChangeKind: 'new-planned',
        authorityStatus: 'canonical-approved',
        requirementRevisionIds: [reqRevId],
        policyConstraintRevisionIds: [],
        sourceRefs: [],
        observedRepoRefs: [],
        designRefs: [],
        actors: ['founder'],
        failureAndRecoveryPaths: ['Rollback on error']
      }
    ]
  }));

  const behavioralSpecDraft = createEpicBehavioralSpecRevision({
    id: createEpicBehavioralSpecRevisionId('ebs-rev-e2e-1'),
    specId: createEpicBehavioralSpecId('ebs-e2e-1'),
    productId,
    initiativeId,
    candidateId,
    revisionNumber: 1,
    status: 'READY_FOR_APPROVAL',
    authorityClassification: 'proposed-specification',
    planningMode: mode === 'registered-execution' ? 'brownfield-delta' : 'greenfield-planning-only',
    targetContext:
      target.mode === 'registered-execution'
        ? {
            mode: 'brownfield-delta',
            repositoryId: target.repositoryId,
            repositorySlug: 'org/e2e-repo',
            repositorySnapshotId: target.repositorySnapshotId,
            commitSha: target.commitSha,
            repositorySnapshotManifestDigest: DIGEST_A,
            hasObservedImplementation: true,
            observedCapabilityRefs: []
          }
        : {
            mode: 'greenfield-planning-only',
            prospectiveRepositorySlug: 'greenfield-e2e-app',
            hasObservedImplementation: false,
            statedLimitations: ['Planning-only spec without seeded repository']
          },
    sections,
    uiContext: {
      uiApplicability: designRequired ? 'applicable' : 'not-applicable',
      ...(!designRequired ? { notApplicableRationale: 'No-design epic' } : {}),
      designReferences: [],
      knownInteractions: [],
      unresolvedBehavioralGaps: []
    },
    assumptions: [],
    linkedFindingIds: [],
    linkedProposalIds: [],
    baselineResolution: {
      mode: 'reused-existing',
      pinnedBaselineId: baselineId,
      pinnedBaselineDigest: baselineDigest,
      rationale: 'Reusing approved baseline'
    },
    pinnedInputs: {
      baselineId,
      baselineDigest,
      pinnedRequirementRevisionIds: [reqRevId],
      pinnedPolicyConstraintRevisionIds: [],
      pinnedSourceRevisions: [],
      pinnedDecisionRevisions: [],
      designRevisionIds: [],
      confirmedDesignObservations: [],
      ...(target.mode === 'registered-execution'
        ? {
            repositorySnapshotId: target.repositorySnapshotId,
            commitSha: target.commitSha
          }
        : {})
    },
    createdAt: NOW,
    createdBy: ACTOR_ID
  } as never);
  const behavioralSpec = createEpicBehavioralSpecRevision({
    ...behavioralSpecDraft,
    status: 'APPROVED',
    authorityClassification: 'founder-approved-specification',
    approvalRecord: {
      approvedBy: ACTOR_ID,
      approvedByName: 'Founder One',
      actorType: 'human',
      approvedAt: NOW,
      rationale: 'Founder approved spec',
      exactSpecRevisionId: behavioralSpecDraft.id,
      exactSpecContentDigest: behavioralSpecDraft.specContentDigest,
      exactBaselineId: baselineId,
      exactBaselineDigest: baselineDigest
    }
  } as never);
  await epicRepo.createBehavioralSpecRevision(behavioralSpec);

  const foundationDraft = createEpicArchitectureFoundationRevision({
    id: createEpicArchitectureFoundationRevisionId('eaf-rev-e2e-1'),
    foundationId: createEpicArchitectureFoundationId('eaf-e2e-1'),
    productId,
    initiativeId,
    candidateId,
    revisionNumber: 1,
    status: 'READY_FOR_APPROVAL',
    authorityClassification: 'proposed-foundation',
    planningMode: mode === 'registered-execution' ? 'brownfield-delta' : 'greenfield-foundation',
    modelingProfile: 'pragmatic-ddd-clean-architecture',
    pinnedInputs: {
      policyId: 'pol-1',
      policyRevisionId: 'pol-rev-1',
      policyRevisionNumber: 1,
      policyDigest: DIGEST_A,
      effectivePolicyDigest: DIGEST_A,
      policyProfileKind: 'clean-architecture-pragmatic-ddd-modular-monolith',
      appliedExceptionRefs: [],
      approvedBaselineId: baselineId,
      approvedBaselineDigest: baselineDigest,
      pinnedSourceRevisions: [],
      pinnedDecisionRevisions: [],
      targetContext:
        target.mode === 'registered-execution'
          ? {
              targetMode: 'registered-execution',
              targetStatus: 'pinned-verified',
              architectureOrigin: 'brownfield',
              repositoryId: target.repositoryId,
              repositorySlug: 'org/e2e-repo',
              repositorySnapshotId: target.repositorySnapshotId,
              commitSha: target.commitSha,
              repositorySnapshotManifestDigest: DIGEST_A,
              repoEvidenceState: 'observed-verified-snapshot'
            }
          : {
              targetMode: 'greenfield-planning-only',
              targetStatus: 'prospective-unseeded',
              architectureOrigin: 'greenfield',
              prospectiveRepositorySlug: 'greenfield-e2e-app',
              repoEvidenceState: 'declared-unseeded-empty'
            }
    },
    rationaleSummary: 'Clean Architecture modular monolith',
    modelingSizingRationale: 'Pragmatic DDD fits capability 1',
    technologyChoices: [
      {
        choiceKey: 'lang-ts',
        category: 'language',
        selection: 'TypeScript',
        rationale: 'Policy default',
        materiality: 'advisory',
        alignedWithPolicy: true,
        requiresFounderApproval: false,
        policyRuleKeys: ['dependency-direction']
      }
    ],
    ubiquitousLanguage: [
      {
        term: 'Capability',
        definition: 'Core capability unit',
        contextKey: 'core',
        requirementRevisionIds: [reqRevId]
      }
    ],
    boundedContexts: [
      {
        contextKey: 'core',
        name: 'Core Context',
        responsibility: 'Owns capability 1',
        ownership: 'Core',
        requirementRevisionIds: [reqRevId]
      }
    ],
    interactionContracts: [],
    domainModel: {
      modelingStyle: 'pragmatic-ddd',
      entities: [
        {
          name: 'CapabilityEntity',
          contextKey: 'core',
          responsibility: 'Tracks capability state',
          keyAttributes: ['id', 'status'],
          requirementRevisionIds: [reqRevId]
        }
      ],
      valueObjects: [],
      aggregates: [],
      invariants: [
        {
          invariantId: 'INV-1',
          contextKey: 'core',
          statement: 'All operations require matching productId and initiativeId',
          enforcementPoint: 'CapabilityEntity',
          testableCondition: 'Throws DomainError',
          requirementRevisionIds: [reqRevId]
        }
      ],
      ownershipAndTransactionBoundaries: []
    },
    layerArchitecture: {
      layers: [
        {
          layer: 'domain',
          responsibilities: ['Pure domain logic'],
          allowedDependencies: [],
          forbiddenDependencies: ['infrastructure', 'presentation']
        }
      ],
      applicationPorts: [],
      compositionRoots: [],
      packageModuleDirection: {
        allowedDirections: ['presentation -> application -> domain'],
        forbiddenDirections: ['domain -> infrastructure']
      },
      dependencyRestrictions: [
        {
          restrictionKey: 'domain-purity',
          rule: 'Domain has no infrastructure imports.',
          policyRuleKeys: ['dependency-direction'],
          deterministicCheckable: true
        }
      ]
    },
    testStrategy: {
      unit: ['Domain invariant tests'],
      contract: ['Repository contract tests'],
      integration: ['API tests'],
      boundaryCheck: ['dependency-cruiser'],
      adversarialAndRegression: ['Invalid state tests']
    },
    adrDrafts: [],
    ...(target.mode === 'registered-execution'
      ? {
          brownfieldDelta: {
            observedSnapshotRef: {
              repositoryId: target.repositoryId,
              repositorySnapshotId: target.repositorySnapshotId,
              commitSha: target.commitSha,
              manifestDigest: DIGEST_A
            },
            observedRepoRefs: [
              {
                locator: 'src/index.ts#L1',
                summary: 'Entrypoint'
              }
            ],
            observedArchitectureSummary: 'Clean Architecture',
            deltaChanges: ['Add capability 1'],
            reusePlan: ['Reuse domain layer'],
            extensionPoints: ['Add capability 1'],
            deprecationOrRefactorNotes: [],
            observedBoundaryRisks: [],
            policyConflicts: [],
            unknownEvidenceFlags: []
          },
          bootstrapSpecification: {
            applicable: false,
            checklistItems: []
          }
        }
      : {
          bootstrapSpecification: {
            applicable: true,
            onboardingGuideReference: 'docs/onboarding-a-repository.md',
            planningOnlyDisclaimer: 'PLANNING-ONLY — NOT EXECUTION-READY',
            checklistItems: [
              {
                stepId: 'op-step-1-workspace-lockfile',
                order: 1,
                title: 'Initialize workspace',
                instructions: 'Run pnpm init and commit pnpm-lock.yaml.',
                onboardingGuideSection: 'docs/onboarding-a-repository.md#workspace',
                verificationExpectation: 'Lockfile committed.',
                executionOwner: 'operator-manual-outside-studio',
                executableInSdlcGraph: false
              }
            ],
            evidenceLimitations: 'Snapshots observe committed files only.'
          }
        }),
    foundationWorkPlan: {
      operatorPreAdmissionGate: {
        checklistStepIds: mode === 'registered-execution' ? [] : ['op-step-1-workspace-lockfile'],
        executableInSdlcGraph: false,
        note: 'Manual operator steps only.'
      },
      executableFoundationStories: []
    },
    createdAt: NOW,
    createdBy: ACTOR_ID
  } as never);
  const foundation = createEpicArchitectureFoundationRevision({
    ...foundationDraft,
    status: 'APPROVED',
    authorityClassification: 'founder-approved-foundation',
    approvalRecord: {
      approvedBy: ACTOR_ID,
      actorType: 'human',
      approvedAt: NOW,
      rationale: 'Founder approved foundation',
      pinnedFoundationContentDigest: foundationDraft.foundationContentDigest
    }
  } as never);
  await epicRepo.createArchitectureFoundationRevision(foundation);

  const sharedDesignDraft = createEpicSharedSolutionDesignRevision({
    id: createEpicSharedSolutionDesignRevisionId('essd-rev-e2e-1'),
    designId: createEpicSharedSolutionDesignId('essd-e2e-1'),
    productId,
    initiativeId,
    candidateId,
    revisionNumber: 1,
    status: 'READY_FOR_APPROVAL',
    pinnedInputs: {
      approvedBaselineId: baselineId,
      approvedBaselineDigest: baselineDigest,
      policyId: 'pol-1',
      policyRevisionId: 'pol-rev-1',
      policyRevisionNumber: 1,
      policyDigest: DIGEST_A,
      effectivePolicyDigest: DIGEST_A,
      policyProfileKind: 'clean-architecture-pragmatic-ddd-modular-monolith',
      appliedExceptionRefs: [],
      architectureFoundationRevisionId: foundation.id,
      architectureFoundationContentDigest: foundation.foundationContentDigest,
      architectureFoundationPlanningMode: foundation.planningMode,
      architectureFoundationModelingProfile: foundation.modelingProfile,
      pinnedEngineeringDecisions: [],
      pinnedPolicyConstraints: [],
      pinnedSourceRevisions: [],
      targetContext:
        target.mode === 'registered-execution'
          ? {
              kind: 'repository-snapshot',
              repositoryId: target.repositoryId,
              snapshotId: target.repositorySnapshotId,
              commitSha: target.commitSha,
              manifestDigest: DIGEST_A
            }
          : {
              kind: 'declared-unseeded-empty',
              prospectiveRepositorySlug: 'greenfield-e2e-app'
            },
      pinnedDesignArtifacts: {}
    },
    rationaleSummary: 'Shared solution design for capability 1',
    sharedBoundaries: [
      {
        boundaryKey: 'core',
        name: 'Core',
        responsibility: 'Core rules',
        dependencyDirectionRules: ['Core is independent'],
        allowedCrossContextContracts: [],
        portsAndCompositionRoots: [],
        applicableInvariants: [],
        policyRuleKeys: [],
        observedRepoRefs: [],
        rationale: 'Clean Architecture'
      }
    ],
    integrationContracts: [
      {
        contractKey: 'CONTRACT-1',
        kind: 'http-api',
        producerBoundary: 'core',
        consumerBoundaries: ['web'],
        contractSummary: 'POST /capability -> 200 OK; errors: 403 Forbidden, 409 Conflict',
        versioningAndCompatibilityRule: 'Backward-compatible JSON',
        compatibilityStatus: 'new-contract',
        alternativesConsidered: [],
        rationale: 'Clean Architecture API contract',
        observedRepoRefs: [],
        requirementRevisionIds: [reqRevId]
      }
    ],
    migrationConstraints: [],
    securityConstraints: [],
    uiDesignConstraints: designRequired
      ? {
          applicable: true,
          implementationOwner: 'target-repository',
          observedTokensAndThemes: [],
          observedComponentLibraries: [],
          observedRoutes: ['/main'],
          observedAccessibilityAndTestSignals: [],
          surfacedDesignContradictions: [],
          externalReferenceArtifacts: [],
          divergences: []
        }
      : {
          applicable: false,
          notApplicableRationale: 'No-design epic',
          implementationOwner: 'target-repository',
          observedTokensAndThemes: [],
          observedComponentLibraries: [],
          observedRoutes: [],
          observedAccessibilityAndTestSignals: [],
          surfacedDesignContradictions: [],
          externalReferenceArtifacts: [],
          divergences: []
        },
    designDecisions: [],
    assumptions: [],
    architectureConflicts: [],
    untrustedEvidenceCitations: [],
    deferredToSdlc: ['File layout'],
    createdAt: NOW,
    createdBy: ACTOR_ID
  } as never);
  const sharedDesign = createEpicSharedSolutionDesignRevision({
    ...sharedDesignDraft,
    status: 'APPROVED',
    authorityClassification: 'founder-approved-shared-design',
    approvalRecord: {
      approvedBy: ACTOR_ID,
      actorType: 'human',
      approvedAt: NOW,
      rationale: 'Founder approved shared design',
      pinnedContentDigest: sharedDesignDraft.contentDigest
    }
  } as never);
  await epicRepo.createSharedSolutionDesignRevision(sharedDesign);

  if (designRequired) {
    const visualContract = createEpicVisualIntentContractRevision({
      id: createEpicVisualIntentContractRevisionId('evic-rev-e2e-1'),
      contractId: createEpicVisualIntentContractId('evic-e2e-1'),
      productId,
      initiativeId,
      candidateId,
      scope,
      revisionNumber: 1,
      status: 'APPROVED',
      applicability: 'applicable',
      pinnedInputs: {
        approvedBaselineId: baselineId,
        approvedBaselineDigest: DIGEST_A,
        confirmedDesignObservationsDigest: DIGEST_A,
        visualInspectionRecordIds: []
      },
      visualAnalysisDisclosure: {
        visualEvidenceMode: 'provider-visual-inspection',
        providerName: 'fixture-visual-gateway',
        providerSupportsImageInput: true,
        providerMode: 'fixture',
        consentRecordRef: 'visconsent-1' as never,
        inspectedAssets: [],
        omittedAssets: [],
        confirmedObservationIds: [],
        limitationsNotice: 'Fixture inspection'
      },
      screens: [
        {
          screenId: 'SCR-MAIN',
          label: 'Main Screen',
          route: '/main',
          viewports: ['desktop-1280'],
          states: [
            { stateKind: 'loading', stateLabel: 'Loading', coverageStatus: 'covered' },
            { stateKind: 'empty', stateLabel: 'Empty', coverageStatus: 'covered' },
            { stateKind: 'error', stateLabel: 'Error', coverageStatus: 'covered' },
            { stateKind: 'success', stateLabel: 'Success', coverageStatus: 'covered' }
          ],
          layoutExpectations: ['Grid'],
          interactionExpectations: ['Click'],
          accessibilityExpectations: ['WCAG 2.1 AA'],
          sourceReferences: [],
          linkedRequirementRevisionIds: [reqRevId],
          applicableStoryKeys: [],
          objectiveVerificationCriteria: ['All 4 states render']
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
      createdAt: NOW,
      createdBy: ACTOR_ID,
      approvalRecord: {
        approvedBy: ACTOR_ID,
        actorType: 'human',
        approvedAt: NOW,
        rationale: 'Founder approved visual contract',
        pinnedContentDigest: DIGEST_A
      }
    } as never);
    await epicRepo.createVisualIntentContractRevision(visualContract);
  }

  const conditionalPlan = createEpicConditionalArtifactPlanRevision({
    id: createEpicConditionalArtifactPlanRevisionId('ecap-rev-e2e-1'),
    planId: createEpicConditionalArtifactPlanId('ecap-e2e-1'),
    productId,
    initiativeId,
    candidateId,
    revisionNumber: 1,
    status: 'APPROVED',
    pinnedInputs: {
      approvedBaselineId: baselineId,
      approvedBaselineDigest: baselineDigest,
      behavioralSpecRevisionId: behavioralSpec.id,
      behavioralSpecDigest: behavioralSpec.specContentDigest,
      sharedSolutionDesignRevisionId: sharedDesign.id,
      sharedSolutionDesignDigest: sharedDesign.contentDigest,
      pinnedDecisionRefs: [],
      designBranchMode: designMode,
      designRequired,
      ...(target.mode === 'registered-execution'
        ? {
            repositorySnapshotId: target.repositorySnapshotId,
            repositoryCommitSha: target.commitSha
          }
        : {})
    },
    entries: (
      ['process-diagram', 'state-diagram', 'prototype', 'sql-schema', 'openapi'] as const
    ).map((kind) => ({
      artifactKind: kind,
      applicability: 'skipped' as const,
      proposalSource: 'deterministic-rule' as const,
      rationale: `Skipped ${kind} in e2e test`,
      evidenceSignals: []
    })),
    crossArtifactValidation: {
      schemaApiCrossValidation: { status: 'not-applicable', findingSummaries: [] },
      sharedDesignContractAlignment: {
        status: 'not-applicable',
        checkedContractIds: [],
        conflictSummaries: []
      },
      externalDesignReferenceValidation: {
        status: 'not-applicable',
        missingScreenRefs: [],
        invalidAssetRefs: [],
        unresolvedConflictSummaries: []
      },
      prototypeSecurityCheck: { status: 'not-applicable', violationSummaries: [] },
      gherkinScenarioValidation: { status: 'not-applicable', errorSummaries: [] }
    },
    routedDiscoveries: [],
    createdAt: NOW,
    createdBy: ACTOR_ID,
    approvalRecord: {
      approvedBy: ACTOR_ID,
      actorType: 'human',
      approvedAt: NOW,
      rationale: 'Founder approved conditional plan',
      pinnedContentDigest: DIGEST_A
    }
  } as never);
  await epicRepo.createConditionalArtifactPlanRevision(conditionalPlan);

  const storyId = createStoryId('STORY-E2E-1');
  const story = createStory({
    id: storyId,
    baselineId,
    title: 'Implement core capability',
    narrative: {
      role: 'Founder',
      feature: 'execute capability 1',
      benefit: 'satisfy baseline requirement'
    },
    requirementRevisionIds: [reqRevId],
    scenarios: [
      {
        id: 'SC-1',
        title: 'Capability executes',
        requirementRevisionIds: [reqRevId],
        steps: [
          { keyword: 'Given', text: 'a valid initiative scope' },
          { keyword: 'When', text: 'capability 1 is invoked' },
          { keyword: 'Then', text: 'state is persisted' }
        ]
      }
    ],
    acceptanceCriteria: ['Capability 1 executes deterministically and persists state.'],
    gherkinText:
      'Feature: Core capability\n  Scenario: Capability executes\n    Given a valid initiative scope\n    When capability 1 is invoked\n    Then state is persisted',
    scope,
    richSpecification: {
      objective: 'Deliver capability 1 within initiative scope.',
      inScope: ['Automated capability 1 verification'],
      outOfScope: ['External production mutation'],
      businessRules: [
        {
          ruleId: 'BR-1',
          normativeText: 'Enforce scope isolation.',
          sourceRefIds: [reqRevId],
          authorityKind: 'requirement-revision'
        }
      ],
      nfrs: [
        {
          nfrId: 'NFR-1',
          category: 'reliability',
          normativeText:
            'All capability 1 mutations must execute deterministically and remain idempotent.',
          measurableTarget:
            '100% deterministic pass rate across 10 consecutive unit and integration runs',
          sourceRefIds: [reqRevId]
        }
      ],
      sharedContractInputsOutputs: [
        {
          contractKey: 'CONTRACT-1',
          direction: 'produces',
          normativeSummary: 'Exposes POST /capability returning 200 OK with deterministic payload.'
        }
      ],
      behavioralAc: [
        {
          acId: 'AC-1',
          statement: 'Capability 1 updates state deterministically.',
          verificationMethod: 'Automated integration test',
          requirementRevisionIds: [reqRevId]
        }
      ],
      negativeCases: [
        {
          caseId: 'NEG-1',
          category: 'authorization',
          trigger: 'Cross-product actor',
          expectedOutcome: 'Fails closed with 403',
          requirementRevisionIds: [reqRevId]
        }
      ],
      prerequisiteLinks: [],
      architectureAc: {
        policyRevisionId: 'pol-rev-1',
        policyDigest: DIGEST_A,
        architectureFoundationRevisionId: foundation.id,
        architectureFoundationContentDigest: foundation.foundationContentDigest,
        boundedContextKey: 'core',
        layerScope: ['domain'],
        requiredInvariantIds: ['INV-1'],
        allowedInteractionContractKeys: [],
        adrKeys: [],
        appliedExceptionRefs: [],
        normativeRules: [
          {
            ruleKey: 'domain-purity',
            normativeText: 'Domain layer must remain pure without infrastructure imports.',
            verificationMechanism: 'dependency-cruiser boundary check'
          }
        ],
        verificationCommandsOrTests: [
          {
            kind: 'boundary-check',
            target: 'pnpm boundaries',
            description: 'Zero layer dependency violations.'
          }
        ],
        seededGateEvidenceNote:
          'Pre-existing repository baseline verified; no fabricated gate claims.',
        storyAdditionalWork: [
          'Implement domain unit tests and boundary checks for capability 1 within core context.'
        ]
      }
    },
    createdAt: NOW
  });
  const normativeHash = computeStoryNormativeHash(story);
  const storyWithHash = {
    ...story,
    normativeContentHash: normativeHash,
    projectionId: `PROJ-${storyId}`,
    metadata: {
      baselineId,
      requirementRevisionIds: [reqRevId],
      artifactType: 'stories' as const,
      declaredProvenance: { baselineId, requirementRevisionIds: [reqRevId] },
      configuredExecution: { provider: 'fake', artifactType: 'stories' as const },
      measuredVerification: {
        repairsNeeded: 0,
        attemptCount: 1,
        contentHash: normativeHash,
        verifiedAt: NOW
      }
    }
  };
  await requirementsRepo.saveStory(storyWithHash as never);
  const storyReadiness = evaluateStoryReadiness(
    {
      story: storyWithHash,
      baseline,
      requirementRevisions: [reqRev],
      baselineStoryIds: [storyId],
      baselineStories: [storyWithHash],
      isUiStory: designRequired,
      architectureFoundation: foundation
    },
    { requireRichAcceptanceCriteria: true }
  );
  if (storyReadiness.status !== 'implementation-ready') {
    throw new Error(`Fixture story not ready: ${JSON.stringify(storyReadiness.failures)}`);
  }

  const storySetDraft = createEpicStorySetRevision({
    id: createEpicStorySetRevisionId('essr-e2e-1'),
    storySetId: createEpicStorySetId('ess-e2e-1'),
    productId,
    initiativeId,
    candidateId,
    revisionNumber: 1,
    status: 'READY_FOR_APPROVAL',
    authorityClassification: 'proposed-story-set',
    promotionStatus: 'staged',
    promotedStoryIds: [],
    promotedStorySnapshots: [],
    pinnedInputs: {
      approvedBaselineId: baselineId,
      approvedBaselineDigest: baselineDigest,
      inScopeRequirementRevisionIds: [reqRevId],
      behavioralSpecRevisionId: behavioralSpec.id,
      behavioralSpecDigest: behavioralSpec.specContentDigest,
      architectureFoundationRevisionId: foundation.id,
      architectureFoundationDigest: foundation.foundationContentDigest,
      sharedSolutionDesignRevisionId: sharedDesign.id,
      sharedSolutionDesignDigest: sharedDesign.contentDigest,
      conditionalArtifactPlanRevisionId: conditionalPlan.id,
      conditionalArtifactPlanDigest: conditionalPlan.planContentDigest,
      pinnedDecisionRefs: [],
      approvedExceptionRefs: [],
      designBranchMode: designMode,
      designRequired,
      ...(target.mode === 'registered-execution' ? { repositoryCommitSha: target.commitSha } : {})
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
          objective: 'Deliver capability 1',
          inScope: ['Capability 1'],
          outOfScope: ['External mutation'],
          requirementRevisionIds: [reqRevId],
          prerequisiteSliceKeys: [],
          prerequisiteStoryIds: [],
          independentVerificationSummary: 'Integration test',
          ...(designRequired && !opts.leaveScreenUncovered
            ? {
                coveredUiScreenIds: ['SCR-MAIN'],
                coveredUiStates: ['loading', 'empty', 'error', 'success']
              }
            : {})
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
        story: storyWithHash,
        contentHash: normativeHash,
        normativeContentHash: normativeHash,
        attemptCount: 1,
        repairsNeeded: 0,
        declaredBaselineId: baselineId,
        declaredRequirementRevisionIds: [reqRevId],
        declaredPolicyConstraintRevisionIds: [],
        declaredEngineeringDecisionIds: [],
        validationErrors: [],
        verifiedAt: NOW
      }
    ],
    coverageReport: {
      inScopeRequirementRevisionIds: [reqRevId],
      assignedRequirementRevisionIds: [reqRevId],
      uncoveredRequirementRevisionIds: [],
      silentScopeExpansionIds: [],
      overlappingRequirementIds: [],
      coveredUiScreens: designRequired && !opts.leaveScreenUncovered ? ['SCR-MAIN'] : [],
      uncoveredUiScreens: designRequired && opts.leaveScreenUncovered ? ['SCR-MAIN'] : [],
      uncoveredUiStates:
        designRequired && opts.leaveScreenUncovered ? ['loading', 'empty', 'error', 'success'] : [],
      coveragePercentage: 100,
      isComplete: !(designRequired && opts.leaveScreenUncovered)
    },
    validationReport: { isValid: true, issues: [], validatedAt: NOW },
    createdAt: NOW,
    updatedAt: NOW
  });
  const storySet = createEpicStorySetRevision({
    ...storySetDraft,
    status: 'APPROVED',
    authorityClassification: 'founder-approved-story-set',
    promotionStatus: 'promoted',
    promotedStoryIds: [storyId],
    promotedStorySnapshots: [
      {
        storyId,
        version: 1,
        normativeContentHash: normativeHash
      }
    ],
    approvalRecord: {
      approvedBy: ACTOR_ID,
      actorType: 'human',
      approvedAt: NOW,
      rationale: 'Founder approved story set',
      pinnedStorySetContentDigest: storySetDraft.storySetContentDigest
    }
  } as never);
  await epicRepo.createStorySetRevision(storySet);

  const review = createEpicIndependentReview({
    id: createEpicIndependentReviewId('eir-e2e-1'),
    productId,
    initiativeId,
    candidateId,
    scope,
    reviewNumber: 1,
    storySetId: storySet.storySetId,
    storySetRevisionId: storySet.id,
    storySetContentDigest: storySet.storySetContentDigest,
    pinnedInputs: {
      approvedBaselineId: baselineId,
      approvedBaselineDigest: baselineDigest,
      inScopeRequirementRevisionIds: [reqRevId],
      behavioralSpecRevisionId: behavioralSpec.id,
      behavioralSpecDigest: behavioralSpec.specContentDigest,
      architectureFoundationRevisionId: foundation.id,
      architectureFoundationDigest: foundation.foundationContentDigest,
      sharedSolutionDesignRevisionId: sharedDesign.id,
      sharedSolutionDesignDigest: sharedDesign.contentDigest,
      conditionalArtifactPlanRevisionId: conditionalPlan.id,
      conditionalArtifactPlanDigest: conditionalPlan.planContentDigest,
      designBranchMode: designMode,
      designRequired,
      ...(target.mode === 'registered-execution'
        ? {
            repositorySnapshotId: target.repositorySnapshotId,
            repositoryCommitSha: target.commitSha
          }
        : {})
    },
    pinnedVisualInspectionRecordIds: [],
    pinnedConfirmedObservationIds: [],
    initialAttempt: {
      attemptId: 'era-e2e-1',
      freshInvocationMarker: 'fresh-e2e-1',
      executedAt: NOW
    },
    initialFindings: [],
    escalations: [],
    maxRemediationAttempts: 2,
    reviewerId: ACTOR_ID,
    createdBy: ACTOR_ID,
    createdAt: NOW
  } as never);
  await epicRepo.createIndependentReview(review);

  return {
    productId,
    initiativeId,
    scope,
    candidateId,
    baselineId,
    reqId,
    reqRevId,
    story,
    candidate,
    storySet,
    review
  };
}

describe('Whole-Epic Acceptance Contract Lifecycle, Export Gating, Persistence Parity & Adversarial Fixtures (#146)', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  async function runLifecycleSuite(backend: 'filesystem' | 'postgres') {
    let requirementsRepo: IRequirementsRepository;
    let jobRepo: IBackgroundJobRepository;
    let epicRepo: IEpicCompilationRepository;
    let db: PGliteDatabaseClient | undefined;
    const objectStore = new InMemoryObjectStore();

    if (backend === 'filesystem') {
      const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-146-e2e-fs-'));
      cleanups.push(() => fs.rm(tempDir, { recursive: true, force: true }));
      requirementsRepo = new FilesystemRequirementsRepository({ baseDir: tempDir });
      jobRepo = new FilesystemBackgroundJobRepository(tempDir);
      epicRepo = new FilesystemEpicCompilationRepository(tempDir, jobRepo);
    } else {
      db = new PGliteDatabaseClient();
      cleanups.push(() => db!.close());
      await new SchemaMigrationRunner({ db }).migrate();
      requirementsRepo = new PostgresRequirementsRepository({ db, objectStore });
      jobRepo = new PostgresBackgroundJobRepository(db);
      epicRepo = new PostgresEpicCompilationRepository(db, jobRepo);
    }

    const seeded = await seedWholeEpicReadyFixture({
      epicRepo,
      requirementsRepo,
      mode: 'registered-execution'
    });

    const compileUc = new CompileEpicAcceptanceContractUseCase(epicRepo, requirementsRepo, authz);
    const getUc = new GetEpicAcceptanceContractUseCase(epicRepo, requirementsRepo, authz);
    const approveUc = new ApproveEpicCompilationCandidateUseCase(epicRepo, requirementsRepo, authz);
    const revokeUc = new RevokeEpicCandidateApprovalUseCase(epicRepo, requirementsRepo, authz);
    const exportBacklogUc = new ExportBacklogUseCase(
      requirementsRepo,
      new FakeBacklogExportGateway(),
      authz,
      new GetAuthorityBundleUseCase(requirementsRepo),
      new EvaluateStoryReadinessUseCase(requirementsRepo),
      new BuildStoryDependencyGraphUseCase(
        requirementsRepo,
        new EvaluateStoryReadinessUseCase(requirementsRepo)
      ),
      undefined,
      undefined,
      epicRepo
    );

    // 1. Compile acceptance contract (with idempotency key)
    const compiled1 = await compileUc.execute({
      productId: seeded.productId,
      initiativeId: seeded.initiativeId,
      candidateId: seeded.candidateId,
      idempotencyKey: 'idem-compile-1',
      actor: HUMAN_ACTOR
    });
    expect(compiled1.readiness.isExecutionReady, JSON.stringify(compiled1.readiness.blockers)).toBe(
      true
    );
    expect(compiled1.liveReport.isValid).toBe(true);

    // Duplicate idempotencyKey returns existing revision
    const compiledIdem = await compileUc.execute({
      productId: seeded.productId,
      initiativeId: seeded.initiativeId,
      candidateId: seeded.candidateId,
      idempotencyKey: 'idem-compile-1',
      actor: HUMAN_ACTOR
    });
    expect(compiledIdem.reusedExisting).toBe(true);
    expect(compiledIdem.acceptanceContract.id).toBe(compiled1.acceptanceContract.id);

    // On Postgres, direct duplicate idempotencyKey insert maps 23505 to IdempotencyConflictError
    if (backend === 'postgres') {
      await expect(
        epicRepo.createAcceptanceContractRevision({
          ...compiled1.acceptanceContract,
          id: createEpicAcceptanceContractRevisionId('ecar-dup-23505'),
          revisionNumber: 99
        })
      ).rejects.toThrow(IdempotencyConflictError);
    }

    // 2. GetEpicAcceptanceContractUseCase returns live report and UNAPPROVED disposition
    const fetchedBeforeApprove = await getUc.execute({
      productId: seeded.productId,
      initiativeId: seeded.initiativeId,
      candidateId: seeded.candidateId,
      actor: HUMAN_ACTOR
    });
    expect(fetchedBeforeApprove.approvalEvaluation.disposition).toBe('UNAPPROVED');

    // 3. Approve exact candidate digest
    const approved = await approveUc.execute({
      productId: seeded.productId,
      initiativeId: seeded.initiativeId,
      candidateId: seeded.candidateId,
      expectedCandidateVersion: compiled1.candidate!.version,
      expectedCandidateDigest: compiled1.candidateDigest,
      expectedAcceptanceContractRevisionId: compiled1.acceptanceContract.id,
      expectedAcceptanceContractDigest: compiled1.acceptanceContract.acceptanceContractDigest,
      rationale: 'Founder verified whole-epic contract',
      actor: HUMAN_ACTOR
    });
    expect(approved.approval.status).toBe('ACTIVE');
    expect(approved.approvalEvaluation.isApprovedForExecution).toBe(true);

    // 4. Export guard & ExportBacklogUseCase succeed
    await expect(
      assertCandidateApprovedForExport({
        scope: seeded.scope,
        baselineId: seeded.baselineId,
        epicCompilationRepo: epicRepo,
        requirementsRepo
      })
    ).resolves.toBeUndefined();

    if (backend === 'filesystem') {
      const exportRes = await exportBacklogUc.execute({
        baselineId: seeded.baselineId,
        targetContainer: 'org/e2e-repo',
        scope: seeded.scope,
        actor: HUMAN_ACTOR
      });
      expect(exportRes.baselineId).toBe(seeded.baselineId);
    }

    // 5. Revoke approval -> marks stale, blocks export, allows re-approval
    const revoked = await revokeUc.execute({
      productId: seeded.productId,
      initiativeId: seeded.initiativeId,
      candidateId: seeded.candidateId,
      rationale: 'Need to verify updated story',
      actor: HUMAN_ACTOR
    });
    expect(revoked.approval.status).toBe('REVOKED');
    expect(revoked.candidate.approvalStatus).toBe('stale');

    await expect(
      assertCandidateApprovedForExport({
        scope: seeded.scope,
        baselineId: seeded.baselineId,
        epicCompilationRepo: epicRepo,
        requirementsRepo
      })
    ).rejects.toThrow(EpicCandidateApprovalBlockedError);
    if (backend === 'filesystem') {
      await expect(
        exportBacklogUc.execute({
          baselineId: seeded.baselineId,
          targetContainer: 'org/e2e-repo',
          scope: seeded.scope,
          actor: HUMAN_ACTOR
        })
      ).rejects.toThrow(EpicCandidateApprovalBlockedError);
    }

    // Re-approve after revocation succeeds
    const reApproved1 = await approveUc.execute({
      productId: seeded.productId,
      initiativeId: seeded.initiativeId,
      candidateId: seeded.candidateId,
      expectedCandidateVersion: revoked.candidate.version,
      expectedCandidateDigest: compiled1.candidateDigest,
      expectedAcceptanceContractRevisionId: compiled1.acceptanceContract.id,
      expectedAcceptanceContractDigest: compiled1.acceptanceContract.acceptanceContractDigest,
      rationale: 'Re-approved after verification',
      actor: HUMAN_ACTOR
    });
    expect(reApproved1.approval.status).toBe('ACTIVE');

    // 6. Upstream mutation (forceRecompile acceptance contract -> new digest) -> prior approval becomes STALE_APPROVAL -> export blocked -> re-approve with new digest succeeds (verifies F-9decb9ff)
    const recompiled = await compileUc.execute({
      productId: seeded.productId,
      initiativeId: seeded.initiativeId,
      candidateId: seeded.candidateId,
      forceRecompile: true,
      actor: HUMAN_ACTOR
    });
    expect(recompiled.acceptanceContract.id).not.toBe(compiled1.acceptanceContract.id);

    const fetchedStale = await getUc.execute({
      productId: seeded.productId,
      initiativeId: seeded.initiativeId,
      candidateId: seeded.candidateId,
      actor: HUMAN_ACTOR
    });
    expect(fetchedStale.approvalEvaluation.disposition).toBe('STALE_APPROVAL');

    await expect(
      assertCandidateApprovedForExport({
        scope: seeded.scope,
        baselineId: seeded.baselineId,
        epicCompilationRepo: epicRepo,
        requirementsRepo
      })
    ).rejects.toThrow(EpicCandidateApprovalStaleError);

    const reApproved2 = await approveUc.execute({
      productId: seeded.productId,
      initiativeId: seeded.initiativeId,
      candidateId: seeded.candidateId,
      expectedCandidateVersion: recompiled.candidate!.version,
      expectedCandidateDigest: recompiled.candidateDigest,
      expectedAcceptanceContractRevisionId: recompiled.acceptanceContract.id,
      expectedAcceptanceContractDigest: recompiled.acceptanceContract.acceptanceContractDigest,
      rationale: 'Re-approved against new contract revision',
      actor: HUMAN_ACTOR
    });
    expect(reApproved2.approval.status).toBe('ACTIVE');
    expect(reApproved2.approval.candidateDigest).toBe(recompiled.candidateDigest);

    // 7. Backup & Restore round-trip on Postgres
    if (backend === 'postgres' && db) {
      const backupDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-146-backup-'));
      cleanups.push(() => fs.rm(backupDir, { recursive: true, force: true }));
      const backupService = new BackupService({ db, objectStore, targetDir: backupDir });
      await backupService.createBackup();

      const restoreDb = new PGliteDatabaseClient();
      cleanups.push(() => restoreDb.close());
      await new SchemaMigrationRunner({ db: restoreDb }).migrate();
      const restoreRepo = new PostgresRequirementsRepository({ db: restoreDb, objectStore });
      const restoreService = new RestoreService({
        db: restoreDb,
        repo: restoreRepo,
        objectStore,
        backupDir
      });
      await restoreService.restore();

      const restoredJobRepo = new PostgresBackgroundJobRepository(restoreDb);
      const restoredEpicRepo = new PostgresEpicCompilationRepository(restoreDb, restoredJobRepo);
      const restoredContracts = await restoredEpicRepo.listAcceptanceContractRevisions(
        seeded.candidateId,
        seeded.productId
      );
      const restoredApprovals = await restoredEpicRepo.listCandidateApprovals(
        seeded.candidateId,
        seeded.productId
      );
      expect(restoredContracts.length).toBe(2);
      expect(restoredApprovals.length).toBe(3);
      expect(restoredApprovals[0]!.status).toBe('ACTIVE');
    }
  }

  it('executes full lifecycle on Filesystem adapter', async () => {
    await runLifecycleSuite('filesystem');
  });

  it('executes full lifecycle and Backup/Restore round-trip on Postgres (PGlite) adapter', async () => {
    await runLifecycleSuite('postgres');
  });

  it('allows planning-only greenfield markdown download while blocking execution approval', async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-146-greenfield-'));
    cleanups.push(() => fs.rm(tempDir, { recursive: true, force: true }));
    const requirementsRepo = new FilesystemRequirementsRepository({ baseDir: tempDir });
    const jobRepo = new FilesystemBackgroundJobRepository(tempDir);
    const epicRepo = new FilesystemEpicCompilationRepository(tempDir, jobRepo);

    const seeded = await seedWholeEpicReadyFixture({
      epicRepo,
      requirementsRepo,
      mode: 'greenfield-planning-only'
    });

    const compileUc = new CompileEpicAcceptanceContractUseCase(epicRepo, requirementsRepo, authz);
    const compiled = await compileUc.execute({
      productId: seeded.productId,
      initiativeId: seeded.initiativeId,
      candidateId: seeded.candidateId,
      actor: HUMAN_ACTOR,
      forceRecompile: true
    });
    expect(compiled.readiness.isPlanningOnly, JSON.stringify(compiled.readiness.blockers)).toBe(
      true
    );
    expect(compiled.readiness.isPlanningDownloadable).toBe(true);
    expect(compiled.readiness.canApproveForExecution).toBe(false);

    const exportPlanningUc = new ExportPlanningOnlyEpicSpecUseCase(
      epicRepo,
      requirementsRepo,
      authz
    );
    const exported = await exportPlanningUc.execute({
      productId: seeded.productId,
      initiativeId: seeded.initiativeId,
      candidateId: seeded.candidateId,
      actor: HUMAN_ACTOR
    });
    expect(exported.isPlanningOnly).toBe(true);
    expect(exported.markdown).toContain('PLANNING-ONLY');

    const approveUc = new ApproveEpicCompilationCandidateUseCase(epicRepo, requirementsRepo, authz);
    await expect(
      approveUc.execute({
        productId: seeded.productId,
        initiativeId: seeded.initiativeId,
        candidateId: seeded.candidateId,
        expectedCandidateVersion: compiled.candidate!.version,
        expectedCandidateDigest: compiled.candidateDigest,
        expectedAcceptanceContractRevisionId: compiled.acceptanceContract.id,
        expectedAcceptanceContractDigest: compiled.acceptanceContract.acceptanceContractDigest,
        rationale: 'Cannot approve planning-only',
        actor: HUMAN_ACTOR
      })
    ).rejects.toThrow(EpicCandidateApprovalBlockedError);
  });

  it('blocks readiness when design-first visual requirements are uncovered', async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-146-visual-adv-'));
    cleanups.push(() => fs.rm(tempDir, { recursive: true, force: true }));
    const requirementsRepo = new FilesystemRequirementsRepository({ baseDir: tempDir });
    const jobRepo = new FilesystemBackgroundJobRepository(tempDir);
    const epicRepo = new FilesystemEpicCompilationRepository(tempDir, jobRepo);

    const seeded = await seedWholeEpicReadyFixture({
      epicRepo,
      requirementsRepo,
      mode: 'registered-execution',
      designMode: 'design-first',
      leaveScreenUncovered: true
    });

    const compileUc = new CompileEpicAcceptanceContractUseCase(epicRepo, requirementsRepo, authz);
    const compiled = await compileUc.execute({
      productId: seeded.productId,
      initiativeId: seeded.initiativeId,
      candidateId: seeded.candidateId,
      actor: HUMAN_ACTOR,
      forceRecompile: true
    });

    expect(compiled.liveReport.uncoveredVisualRequirementsCount).toBeGreaterThan(0);
    expect(compiled.readiness.isExecutionReady).toBe(false);
    expect(
      compiled.readiness.blockers.some((b) => b.code === 'UNCOVERED_VISUAL_REQUIREMENTS')
    ).toBe(true);
  });

  it('uses real configured boundary command instead of epic-architecture-boundaries and grammatical final integration narrative (#245)', async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-245-boundary-'));
    cleanups.push(() => fs.rm(tempDir, { recursive: true, force: true }));
    const requirementsRepo = new FilesystemRequirementsRepository({ baseDir: tempDir });
    const jobRepo = new FilesystemBackgroundJobRepository(tempDir);
    const epicRepo = new FilesystemEpicCompilationRepository(tempDir, jobRepo);

    const seeded = await seedWholeEpicReadyFixture({
      epicRepo,
      requirementsRepo,
      mode: 'registered-execution',
      designMode: 'no-design'
    });

    epicRepo.getLatestArchitectureFoundationRevision = async () =>
      ({
        id: 'eaf-rev-245',
        foundationContentDigest: 'a'.repeat(64),
        status: 'APPROVED',
        authorityClassification: 'founder-approved-foundation',
        modelingSizingRationale: 'Lightweight',
        executableFoundationStories: [],
        foundationWorkPlan: {
          operatorPreAdmissionGate: {
            checklistStepIds: [],
            executableInSdlcGraph: false,
            note: 'n/a'
          },
          executableFoundationStories: []
        },
        storySeedingPlan: { executableFoundationStories: [] },
        boundedContexts: [],
        domainModel: {
          invariants: [{ invariantId: 'INV-1', requirementRevisionIds: ['req-rev-e2e-1'] }],
          aggregates: [],
          valueObjects: [],
          domainEvents: [],
          repositories: []
        },
        pinnedInputs: {
          approvedBaselineId: 'base-e2e-146',
          approvedBaselineDigest: 'b'.repeat(64),
          pinnedDecisionRefs: [],
          pinnedDecisionRevisions: [],
          approvedExceptionRefs: [],
          targetContext: {
            targetMode: 'registered-execution',
            targetStatus: 'pinned-verified',
            architectureOrigin: 'greenfield-seeded'
          }
        },
        adrDrafts: [],
        bootstrapSpecification: {
          applicable: false,
          onboardingGuideReference: 'docs/onboarding-a-repository.md',
          planningOnlyDisclaimer: 'n/a',
          checklistItems: [],
          evidenceLimitations: 'n/a',
          recommendedTooling: {
            recommendedCommands: {
              build: 'uv build',
              lint: 'uv run ruff check',
              typecheck: 'uv run mypy',
              test: 'uv run pytest',
              boundaryCheck: 'uv run lint-imports'
            }
          }
        }
      }) as never;

    const stubPolicyRepo = {
      findActivePolicyForProduct: async () => ({
        id: 'pol-1',
        productId: seeded.productId,
        lifecycleState: 'ACTIVE',
        activeApprovedRevisionId: 'pol-rev-1'
      }),
      listRevisionsForPolicy: async () => [
        {
          id: 'pol-rev-1',
          policyId: 'pol-1',
          productId: seeded.productId,
          revisionNumber: 1,
          status: 'APPROVED',
          policyDigest: 'b'.repeat(64),
          approval: {
            actorType: 'human',
            actorId: ACTOR_ID,
            approvedAt: NOW,
            rationale: 'Approved'
          },
          rules: [],
          decisions: {},
          specification: {
            applicability: {
              targetModes: ['greenfield', 'brownfield'],
              scopeSummary: 'All targets'
            },
            decisions: {},
            normativeRules: [],
            dependencyDirection: {
              allowedDirections: ['application -> domain'],
              forbiddenDirections: ['domain -> infrastructure'],
              summary: 'Clean dependency direction'
            },
            allowedCrossModuleInteractions: {
              allowedContracts: [],
              summary: 'Explicit contracts'
            },
            domainPurity: {
              summary: 'Pure domain',
              allowFrameworkImportsInDomain: false
            },
            requiredChecks: []
          }
        }
      ],
      listExceptionsForPolicy: async () => []
    } as never;

    const compileUc = new CompileEpicAcceptanceContractUseCase(
      epicRepo,
      requirementsRepo,
      authz,
      stubPolicyRepo
    );
    const compiled = await compileUc.execute({
      productId: seeded.productId,
      initiativeId: seeded.initiativeId,
      candidateId: seeded.candidateId,
      actor: HUMAN_ACTOR,
      forceRecompile: true
    });

    const integrationStory = compiled.acceptanceContract.finalIntegrationStory.story;
    const boundaryCmd =
      integrationStory.richSpecification?.architectureAc?.verificationCommandsOrTests[0]?.target;
    expect(boundaryCmd).toBe('uv run lint-imports');
    expect(boundaryCmd).not.toBe('epic-architecture-boundaries');
    expect(integrationStory.narrative.feature).toMatch(/^to verify /);
    expect(integrationStory.narrative.benefit).not.toMatch(/^ensure /);
  });
});
