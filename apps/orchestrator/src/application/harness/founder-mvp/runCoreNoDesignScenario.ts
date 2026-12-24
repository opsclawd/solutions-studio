import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  createActorId,
  createBackgroundJobId,
  createCandidateFinding,
  createFindingId,
  createInitiativeId,
  createJobAttemptId,
  createProductId,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  now as nowInstant
} from '@solutions-studio/domain';
import { BackupService } from '../../../infrastructure/persistence/backup/BackupService.js';
import { RestoreService } from '../../../infrastructure/persistence/backup/RestoreService.js';
import { PostgresBackgroundJobRepository } from '../../../infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
import {
  AGENT_TOKEN,
  ARCHITECT_TOKEN,
  bootScenarioServer,
  createAndApproveArchitecturePolicy,
  createProductAndInitiative,
  EXPORTER_TOKEN,
  injectJson,
  productHeaders,
  REVIEWER_TOKEN,
  runBackgroundJobsUntilIdle,
  VIEWER_TOKEN
} from './harnessHelpers.js';
import type { CoreNoDesignOutcome, FounderMvpExitGateAdapter } from './types.js';

const COMMIT_1 = '1'.repeat(40);
const COMMIT_2 = '2'.repeat(40);

export async function runCoreNoDesignScenario(
  adapter: FounderMvpExitGateAdapter,
  log?: (msg: string) => void
): Promise<CoreNoDesignOutcome> {
  log?.('[Scenario A] Booting empty PGlite storage & running all 37 migrations...');
  const tempBackupDir = await fs.mkdtemp(path.join(os.tmpdir(), 'founder-mvp-backup-'));
  const ctx = await bootScenarioServer(adapter, {
    initialRepos: [
      {
        repositorySlug: 'acme/core-platform',
        commitSha: COMMIT_1,
        files: {
          'package.json': JSON.stringify({ name: 'core-platform', version: '1.0.0' }),
          'README.md': '# Core Platform\nPinned repository for Founder MVP cumulative exit gate.',
          'src/index.ts': 'export const health = () => "ok";\n',
          'test/health.test.ts':
            'import { expect, it } from "vitest"; it("ok", () => expect(1).toBe(1));\n'
        }
      }
    ]
  });

  try {
    const { app, db, composed, repoReader, backlogGateway } = ctx;
    const migrationsApplied = ctx.migrationsApplied;
    const schemaVersion = ctx.schemaVersion;
    if (migrationsApplied < 37 || schemaVersion < 37) {
      throw new Error(
        `Expected >= 37 migrations applied (got ${migrationsApplied}, schemaVersion ${schemaVersion})`
      );
    }

    // 1. Create two isolated products & initiatives
    log?.('[Scenario A] Creating two isolated products and verifying strict scope isolation...');
    const prodA = await createProductAndInitiative(app, {
      productId: 'prod-mvp-a',
      productName: 'Founder MVP Product A',
      productSlug: 'founder-mvp-product-a',
      initiativeId: 'init-mvp-a',
      initiativeName: 'Core Platform MVP',
      initiativeSlug: 'core-platform-mvp'
    });
    const prodB = await createProductAndInitiative(app, {
      productId: 'prod-mvp-b',
      productName: 'Founder MVP Product B',
      productSlug: 'founder-mvp-product-b',
      initiativeId: 'init-mvp-b',
      initiativeName: 'Isolated Product B Initiative',
      initiativeSlug: 'isolated-product-b-initiative'
    });

    const crossScopeBlockedStatusCodes: number[] = [];
    const headerMismatch = await injectJson(app, {
      method: 'GET',
      url: `/api/products/${prodA.productId}/workflow-status`,
      headers: productHeaders(prodB.productId),
      expectedStatus: 400
    });
    crossScopeBlockedStatusCodes.push(headerMismatch.statusCode);

    const crossInit = await injectJson(app, {
      method: 'GET',
      url: `/api/products/${prodA.productId}/workflow-status?initiativeId=${prodB.initiativeId}`,
      headers: productHeaders(prodA.productId),
      expectedStatus: [403, 404]
    });
    crossScopeBlockedStatusCodes.push(crossInit.statusCode);

    const scopedStatus = await injectJson<{ productId: string; currentStage: string }>(app, {
      method: 'GET',
      url: `/api/products/${prodA.productId}/workflow-status`,
      headers: productHeaders(prodA.productId),
      expectedStatus: 200
    });
    if (scopedStatus.body.productId !== prodA.productId) {
      throw new Error('Workflow status returned wrong productId');
    }

    await createAndApproveArchitecturePolicy(app, prodA.productId, {
      slug: 'core-policy',
      name: 'Core Product Architecture Policy',
      profileKind: 'custom'
    });

    // 2. Ingest business plan & wish list as immutable source revisions
    log?.('[Scenario A] Ingesting business plan & wish list + pinning fake GitHub repo...');
    const bizPlanRes = await injectJson<{ source: { id: string }; revision: { id: string } }>(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/sources`,
      headers: productHeaders(prodA.productId),
      payload: {
        initiativeId: prodA.initiativeId,
        title: 'Founder Business Plan',
        category: 'business-strategy',
        content:
          '# Business Plan\nBuild a deterministic SaaS operations hub with audit-ready workflows, scoped workspaces, and role-gated approvals.'
      },
      expectedStatus: 201
    });

    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/sources`,
      headers: productHeaders(prodA.productId),
      payload: {
        initiativeId: prodA.initiativeId,
        title: 'Founder Wish List',
        category: 'feature-intent',
        content:
          '# Wish List\n1. Scoped product isolation.\n2. Human-in-the-loop approval gates.\n3. Idempotent GitHub backlog export.'
      },
      expectedStatus: 201
    });

    const repoRegRes = await injectJson<{ id: string }>(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/repositories`,
      headers: productHeaders(prodA.productId),
      payload: {
        provider: 'github',
        repositorySlug: 'acme/core-platform',
        defaultBranch: 'main'
      },
      expectedStatus: 201
    });
    const repositoryId = repoRegRes.body.id;

    await injectJson(app, {
      method: 'PUT',
      url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/repository`,
      headers: productHeaders(prodA.productId),
      payload: { repositoryId },
      expectedStatus: 200
    });

    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/repositories/${repositoryId}/snapshots`,
      headers: productHeaders(prodA.productId),
      payload: { branch: 'main', disableGeneration: true },
      expectedStatus: 201
    });

    // 3. Discovery session -> material decision -> authority enforcement
    log?.('[Scenario A] Running discovery session & testing founder decision authority...');
    const sessionRes = await injectJson<{ session: { id: string } }>(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/discovery-sessions`,
      headers: productHeaders(prodA.productId),
      payload: {
        initiativeId: prodA.initiativeId,
        title: 'Core MVP Discovery'
      },
      expectedStatus: 201
    });
    const sessionId = sessionRes.body.session.id;

    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/discovery-sessions/${sessionId}/compile`,
      headers: productHeaders(prodA.productId),
      payload: {
        sourceIds: [bizPlanRes.body.source.id]
      },
      expectedStatus: [200, 202]
    });
    await runBackgroundJobsUntilIdle(composed);

    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/discovery-sessions/${sessionId}/analyze`,
      headers: productHeaders(prodA.productId),
      payload: {},
      expectedStatus: 200
    });

    const proposalsRes = await injectJson<{ proposals: Array<{ id: string }> }>(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/discovery-sessions/${sessionId}/proposals/generate`,
      headers: productHeaders(prodA.productId),
      payload: {},
      expectedStatus: 200
    });

    // Verify agent and unauthenticated approval attempts are rejected fail-closed
    if (proposalsRes.body.proposals.length > 0) {
      const proposalId = proposalsRes.body.proposals[0]!.id;
      await injectJson(app, {
        method: 'POST',
        url: `/api/products/${prodA.productId}/discovery-sessions/${sessionId}/proposals/${proposalId}/decide`,
        headers: productHeaders(prodA.productId, AGENT_TOKEN),
        payload: { decision: 'ACCEPT', rationale: 'Agent cannot approve material decision' },
        expectedStatus: [401, 403]
      });
      await injectJson(app, {
        method: 'POST',
        url: `/api/products/${prodA.productId}/discovery-sessions/${sessionId}/proposals/${proposalId}/decide`,
        headers: { 'x-product-id': prodA.productId },
        payload: { decision: 'ACCEPT', rationale: 'Unauthenticated cannot approve' },
        expectedStatus: 401
      });
      await injectJson(app, {
        method: 'POST',
        url: `/api/products/${prodA.productId}/discovery-sessions/${sessionId}/proposals/${proposalId}/decide`,
        headers: productHeaders(prodA.productId, REVIEWER_TOKEN),
        payload: {
          decision: 'ACCEPT',
          rationale: '[SYNTHETIC FIXTURE] Human founder decision approval'
        },
        expectedStatus: 200
      });
    }

    // 4. Feature inventory -> alignment -> prioritization -> roadmap -> approval -> epic selection
    log?.('[Scenario A] Running feature inventory, alignment, prioritization, and roadmap...');
    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/feature-inventory/extract`,
      headers: productHeaders(prodA.productId),
      payload: { initiativeId: prodA.initiativeId },
      expectedStatus: [200, 201, 202]
    });
    await runBackgroundJobsUntilIdle(composed);

    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/feature-inventory/alignment/run`,
      headers: productHeaders(prodA.productId),
      payload: { initiativeId: prodA.initiativeId },
      expectedStatus: [200, 201, 202]
    });
    await runBackgroundJobsUntilIdle(composed);

    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/prioritization/run`,
      headers: productHeaders(prodA.productId),
      payload: { initiativeId: prodA.initiativeId },
      expectedStatus: [200, 201, 202]
    });
    await runBackgroundJobsUntilIdle(composed);

    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/roadmap/generate`,
      headers: productHeaders(prodA.productId),
      payload: { initiativeId: prodA.initiativeId },
      expectedStatus: [200, 201, 202]
    });
    await runBackgroundJobsUntilIdle(composed);

    const roadmapRes = await injectJson<{
      activeRevision?: { id: string; epics: Array<{ id: string }> };
    }>(app, {
      method: 'GET',
      url: `/api/products/${prodA.productId}/roadmap`,
      headers: productHeaders(prodA.productId),
      expectedStatus: 200
    });
    if (roadmapRes.body.activeRevision) {
      await injectJson(app, {
        method: 'POST',
        url: `/api/products/${prodA.productId}/roadmap/revisions/${roadmapRes.body.activeRevision.id}/approve`,
        headers: productHeaders(prodA.productId, REVIEWER_TOKEN),
        payload: { rationale: '[SYNTHETIC FIXTURE] Human founder roadmap approval' },
        expectedStatus: 200
      });
    }

    // 5. Compile no-design epic & test planted blocker + remediation
    log?.('[Scenario A] Compiling no-design epic & testing planted blocker rejection...');
    const startEpicRes = await injectJson<{
      candidate: { id: string; version: number };
      job: { id: string };
    }>(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/start`,
      headers: productHeaders(prodA.productId),
      payload: {
        designBranchMode: 'no-design'
      },
      expectedStatus: 201
    });
    const candidateId = startEpicRes.body.candidate.id;
    const jobId = startEpicRes.body.job.id;

    // Simulate interrupted background job before completing compilation
    const bgJobRepo = new PostgresBackgroundJobRepository(db);
    const prodAId = createProductId(prodA.productId);
    const initAId = createInitiativeId(prodA.initiativeId);
    const scopeA = { kind: 'initiative' as const, productId: prodAId, initiativeId: initAId };
    const interruptedJob = await bgJobRepo.getJob(createBackgroundJobId(jobId), prodAId);
    if (!interruptedJob) {
      throw new Error(`Expected background job '${jobId}' to exist`);
    }
    const attemptId = createJobAttemptId('attempt-interrupted-1');
    await bgJobRepo.failOrRetryJob({
      jobId: interruptedJob.id,
      productId: prodAId,
      workerId: 'simulated-worker-1',
      attemptId,
      failure: {
        code: 'SIMULATED_WORKER_INTERRUPTION',
        category: 'dependency-unavailable',
        retryable: false,
        message: 'Simulated worker interruption for recovery gate',
        occurredAt: nowInstant()
      },
      now: nowInstant()
    });
    const retryRes = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/retry`,
      headers: productHeaders(prodA.productId),
      payload: {},
      expectedStatus: 200
    });
    await runBackgroundJobsUntilIdle(composed);
    const recoveredJob = await bgJobRepo.getJob(createBackgroundJobId(jobId), prodAId);
    const interruptedJobRecovered =
      retryRes.statusCode === 200 && recoveredJob?.status === 'succeeded';

    // Plant a blocking finding on the baseline/candidate to prove fail-closed rejection
    const plantedReqRevId = createRequirementRevisionId('req-rev-planted-1');
    await composed.repository.saveRequirementRevision(
      createRequirementRevision({
        id: plantedReqRevId,
        requirementId: createRequirementId('req-planted-1'),
        revision: 1,
        statement: 'Must block approval until resolved.',
        category: 'business-rule',
        origin: 'EXPLICIT',
        rationale: 'Exit gate planted blocker test',
        scope: scopeA,
        actorId: createActorId('lead-reviewer')
      })
    );
    await composed.repository.saveCandidateFinding(
      createCandidateFinding({
        id: createFindingId('finding-planted-blocker'),
        type: 'contradiction',
        affectedRequirementRevisions: [plantedReqRevId],
        discoveredBy: 'heuristic',
        disposition: 'OPEN',
        severity: 'blocker',
        impact: 'Planted semantic blocker for cumulative exit gate',
        scope: scopeA
      })
    );

    // Approve required sub-artifacts if waiting
    const detailBeforeApproval = await injectJson<{
      candidate: {
        id: string;
        version: number;
        behavioralSpecRevisionId?: string;
        architectureFoundationRevisionId?: string;
        sharedSolutionDesignRevisionId?: string;
        conditionalArtifactPlanRevisionId?: string;
        storySetRevisionId?: string;
      };
    }>(app, {
      method: 'GET',
      url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}`,
      headers: productHeaders(prodA.productId),
      expectedStatus: 200
    });

    const c = detailBeforeApproval.body.candidate;
    if (c.behavioralSpecRevisionId) {
      await injectJson(app, {
        method: 'POST',
        url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/behavioral-spec/revisions/${c.behavioralSpecRevisionId}/approve`,
        headers: productHeaders(prodA.productId, REVIEWER_TOKEN),
        payload: { rationale: '[SYNTHETIC FIXTURE] Approve behavioral spec' },
        expectedStatus: 200
      });
    }
    if (c.architectureFoundationRevisionId) {
      await injectJson(app, {
        method: 'POST',
        url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/architecture-foundation/revisions/${c.architectureFoundationRevisionId}/approve`,
        headers: productHeaders(prodA.productId, ARCHITECT_TOKEN),
        payload: { rationale: '[SYNTHETIC FIXTURE] Approve architecture foundation' },
        expectedStatus: 200
      });
    }
    if (c.sharedSolutionDesignRevisionId) {
      await injectJson(app, {
        method: 'POST',
        url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/shared-solution-design/revisions/${c.sharedSolutionDesignRevisionId}/approve`,
        headers: productHeaders(prodA.productId, ARCHITECT_TOKEN),
        payload: { rationale: '[SYNTHETIC FIXTURE] Approve shared solution design' },
        expectedStatus: 200
      });
    }
    if (c.conditionalArtifactPlanRevisionId) {
      await injectJson(app, {
        method: 'POST',
        url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/conditional-artifacts/revisions/${c.conditionalArtifactPlanRevisionId}/approve`,
        headers: productHeaders(prodA.productId, ARCHITECT_TOKEN),
        payload: { rationale: '[SYNTHETIC FIXTURE] Approve conditional artifacts' },
        expectedStatus: 200
      });
    }
    if (c.storySetRevisionId) {
      await injectJson(app, {
        method: 'POST',
        url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/story-set/revisions/${c.storySetRevisionId}/approve`,
        headers: productHeaders(prodA.productId, REVIEWER_TOKEN),
        payload: { rationale: '[SYNTHETIC FIXTURE] Approve story set' },
        expectedStatus: 200
      });
    }

    // Run independent review with escalation / blocker check
    const reviewRun = await injectJson<{
      review: { id: string; status: string; escalations: Array<{ id: string; status: string }> };
    }>(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/independent-review/run`,
      headers: productHeaders(prodA.productId, REVIEWER_TOKEN),
      payload: { idempotencyKey: 'mvp-exit-gate-review-1' },
      expectedStatus: 200
    });

    for (const esc of reviewRun.body.review.escalations) {
      if (esc.status === 'OPEN') {
        await injectJson(app, {
          method: 'POST',
          url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/independent-review/${reviewRun.body.review.id}/escalations/${esc.id}/resolve`,
          headers: productHeaders(prodA.productId, REVIEWER_TOKEN),
          payload: {
            resolution: 'CONFIRMED_ACCEPT',
            rationale: '[SYNTHETIC FIXTURE] Remediated escalation for exit gate'
          },
          expectedStatus: 200
        });
      }
    }

    // Planted blocker: acceptance contract compiles, but candidate approval MUST fail closed while OPEN blocker exists
    const initialContractRes = await injectJson<{
      candidate: { version: number };
      candidateDigest: string;
      acceptanceContract: { id: string; acceptanceContractDigest: string };
    }>(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/acceptance-contract/compile`,
      headers: productHeaders(prodA.productId, REVIEWER_TOKEN),
      payload: {},
      expectedStatus: 200
    });

    const plantedBlockerAttempt = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/approve`,
      headers: productHeaders(prodA.productId, REVIEWER_TOKEN),
      payload: {
        expectedCandidateVersion: initialContractRes.body.candidate.version,
        expectedCandidateDigest: initialContractRes.body.candidateDigest,
        expectedAcceptanceContractRevisionId: initialContractRes.body.acceptanceContract.id,
        expectedAcceptanceContractDigest:
          initialContractRes.body.acceptanceContract.acceptanceContractDigest,
        rationale: 'Should be rejected while planted blocker finding is OPEN'
      },
      expectedStatus: [409, 422]
    });
    const plantedBlockerRejected =
      plantedBlockerAttempt.statusCode === 409 || plantedBlockerAttempt.statusCode === 422;

    // Resolve the planted finding so remediation completes
    await composed.repository.saveCandidateFinding(
      createCandidateFinding({
        id: createFindingId('finding-planted-blocker'),
        type: 'contradiction',
        affectedRequirementRevisions: [plantedReqRevId],
        discoveredBy: 'heuristic',
        disposition: 'RESOLVED',
        rationale: '[SYNTHETIC FIXTURE] Remediated planted blocker',
        actorId: createActorId('lead-reviewer'),
        severity: 'blocker',
        impact: 'Planted semantic blocker for cumulative exit gate',
        scope: scopeA
      })
    );

    // Re-run independent review & compile acceptance contract cleanly after remediation
    const remediatedReview = await injectJson<{
      review: { id: string; status: string; escalations: Array<{ id: string; status: string }> };
    }>(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/independent-review/run`,
      headers: productHeaders(prodA.productId, REVIEWER_TOKEN),
      payload: { idempotencyKey: 'mvp-exit-gate-review-2' },
      expectedStatus: 200
    });
    for (const esc of remediatedReview.body.review.escalations) {
      if (esc.status === 'OPEN') {
        await injectJson(app, {
          method: 'POST',
          url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/independent-review/${remediatedReview.body.review.id}/escalations/${esc.id}/resolve`,
          headers: productHeaders(prodA.productId, REVIEWER_TOKEN),
          payload: {
            resolution: 'CONFIRMED_ACCEPT',
            rationale: '[SYNTHETIC FIXTURE] Remediated escalation after blocker resolution'
          },
          expectedStatus: 200
        });
      }
    }

    const compiledContract = (
      await injectJson<{
        candidate: { version: number };
        candidateDigest: string;
        acceptanceContract: { id: string; acceptanceContractDigest: string };
      }>(app, {
        method: 'POST',
        url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/acceptance-contract/compile`,
        headers: productHeaders(prodA.productId, REVIEWER_TOKEN),
        payload: {},
        expectedStatus: 200
      })
    ).body;

    // 6. Reject agent & unauthenticated approval; record human fixture approval
    log?.('[Scenario A] Verifying human-only candidate approval & fake GitHub export...');
    const agentApproveRes = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/approve`,
      headers: productHeaders(prodA.productId, AGENT_TOKEN),
      payload: {
        expectedCandidateVersion: compiledContract.candidate.version,
        expectedCandidateDigest: compiledContract.candidateDigest,
        expectedAcceptanceContractRevisionId: compiledContract.acceptanceContract.id,
        expectedAcceptanceContractDigest:
          compiledContract.acceptanceContract.acceptanceContractDigest,
        rationale: 'Agent attempted approval'
      },
      expectedStatus: [401, 403]
    });
    const agentApprovalRejected =
      agentApproveRes.statusCode === 401 || agentApproveRes.statusCode === 403;

    const unauthApproveRes = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/approve`,
      headers: { 'x-product-id': prodA.productId },
      payload: {
        expectedCandidateVersion: compiledContract.candidate.version,
        expectedCandidateDigest: compiledContract.candidateDigest,
        expectedAcceptanceContractRevisionId: compiledContract.acceptanceContract.id,
        expectedAcceptanceContractDigest:
          compiledContract.acceptanceContract.acceptanceContractDigest,
        rationale: 'Unauthenticated attempted approval'
      },
      expectedStatus: 401
    });
    const unauthenticatedApprovalRejected = unauthApproveRes.statusCode === 401;

    const humanApproveRes = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/approve`,
      headers: productHeaders(prodA.productId, REVIEWER_TOKEN),
      payload: {
        expectedCandidateVersion: compiledContract.candidate.version,
        expectedCandidateDigest: compiledContract.candidateDigest,
        expectedAcceptanceContractRevisionId: compiledContract.acceptanceContract.id,
        expectedAcceptanceContractDigest:
          compiledContract.acceptanceContract.acceptanceContractDigest,
        rationale: '[SYNTHETIC FIXTURE] Human fixture approval for cumulative exit gate'
      },
      expectedStatus: 200
    });
    const humanFixtureApprovalRecorded = humanApproveRes.statusCode === 200;
    const blockerRemediated = humanApproveRes.statusCode === 200;

    // 7. Export preview & execute via FakeBacklogExportGateway + SDLC Batch Manifest
    const exportPreview = await injectJson<{
      candidateDigest: string;
      disclosurePreviewDigest: string;
      conflictPreviewDigest?: string;
    }>(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/export/preview`,
      headers: productHeaders(prodA.productId, EXPORTER_TOKEN),
      payload: {},
      expectedStatus: 200
    });

    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/export/execute`,
      headers: productHeaders(prodA.productId, EXPORTER_TOKEN),
      payload: {
        expectedCandidateDigest: exportPreview.body.candidateDigest,
        expectedDisclosurePreviewDigest: exportPreview.body.disclosurePreviewDigest,
        operationMode: 'create-only',
        expectedConflictPreviewDigest: exportPreview.body.conflictPreviewDigest,
        acknowledgeExternalConflicts: true
      },
      expectedStatus: 200
    });

    const callsAfterFirstExport =
      backlogGateway.createCalls.length + backlogGateway.updateCalls.length;

    // Generate ordered SDLC batch manifest
    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/batch-manifest/preview`,
      headers: productHeaders(prodA.productId, EXPORTER_TOKEN),
      payload: {},
      expectedStatus: 200
    });

    const manifestRes = await injectJson<{
      record: {
        id: string;
        manifest: {
          orderedIssueNumbers: number[];
          command: { command: string };
        };
      };
    }>(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/batch-manifest/generate`,
      headers: productHeaders(prodA.productId, EXPORTER_TOKEN),
      payload: {},
      expectedStatus: 200
    });

    // 8. Retry export without duplicates (idempotency)
    log?.('[Scenario A] Verifying idempotent export retry & staleness detection...');
    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/export/execute`,
      headers: productHeaders(prodA.productId, EXPORTER_TOKEN),
      payload: {
        expectedCandidateDigest: exportPreview.body.candidateDigest,
        expectedDisclosurePreviewDigest: exportPreview.body.disclosurePreviewDigest,
        operationMode: 'create-only',
        expectedConflictPreviewDigest: exportPreview.body.conflictPreviewDigest,
        acknowledgeExternalConflicts: true
      },
      expectedStatus: 200
    });
    const callsAfterRetry = backlogGateway.createCalls.length + backlogGateway.updateCalls.length;
    const idempotentRetryProviderCalls = callsAfterRetry - callsAfterFirstExport;

    // 9. Mutate pinned input -> verify staleness detection & unconfirmed re-export blocked
    repoReader.advanceCommit('acme/core-platform', COMMIT_2, {
      upsert: {
        'src/index.ts': 'export const health = () => "v2";\n'
      }
    });
    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/repositories/${repositoryId}/snapshots`,
      headers: productHeaders(prodA.productId),
      payload: { branch: 'main', disableGeneration: true },
      expectedStatus: 201
    });

    const stalenessRes = await injectJson<{ isStale?: boolean; status?: string }>(app, {
      method: 'GET',
      url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/export/staleness`,
      headers: productHeaders(prodA.productId, EXPORTER_TOKEN),
      expectedStatus: 200
    });
    const stalenessDetectedAfterInputMutation =
      Boolean(stalenessRes.body.isStale) ||
      stalenessRes.body.status === 'STALE' ||
      stalenessRes.body.status === 'IMPACTED';

    const unconfirmedStaleExportRes = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/export/execute`,
      headers: productHeaders(prodA.productId, EXPORTER_TOKEN),
      payload: {
        expectedCandidateDigest: exportPreview.body.candidateDigest,
        expectedDisclosurePreviewDigest: exportPreview.body.disclosurePreviewDigest,
        operationMode: 'create-only',
        expectedConflictPreviewDigest: exportPreview.body.conflictPreviewDigest,
        acknowledgeExternalConflicts: true
      },
      expectedStatus: [409, 422]
    });
    const unconfirmedStaleExportBlocked =
      unconfirmedStaleExportRes.statusCode === 409 || unconfirmedStaleExportRes.statusCode === 422;

    // 10. Backup & restore verification
    log?.('[Scenario A] Verifying BackupService / RestoreService durability...');
    const backupSvc = new BackupService({
      db,
      objectStore: ctx.objectStore,
      targetDir: tempBackupDir
    });
    const backupManifest = await backupSvc.createBackup();
    const restoreSvc = new RestoreService({
      db,
      objectStore: ctx.objectStore,
      backupDir: tempBackupDir,
      repo: composed.repository
    });
    const restoreResult = await restoreSvc.restore();
    const backupTableCount = Object.keys(backupManifest.tables).length;

    const viewerDenied = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${prodA.productId}/initiatives/${prodA.initiativeId}/epic-compilation/candidates/${candidateId}/export/execute`,
      headers: productHeaders(prodA.productId, VIEWER_TOKEN),
      payload: {
        expectedCandidateDigest: exportPreview.body.candidateDigest,
        expectedDisclosurePreviewDigest: exportPreview.body.disclosurePreviewDigest,
        operationMode: 'create-only'
      },
      expectedStatus: 403
    });

    return {
      passed:
        migrationsApplied >= 37 &&
        schemaVersion >= 37 &&
        crossScopeBlockedStatusCodes.length === 2 &&
        agentApprovalRejected &&
        unauthenticatedApprovalRejected &&
        humanFixtureApprovalRecorded &&
        plantedBlockerRejected &&
        blockerRemediated &&
        idempotentRetryProviderCalls === 0 &&
        stalenessDetectedAfterInputMutation &&
        unconfirmedStaleExportBlocked &&
        interruptedJobRecovered &&
        viewerDenied.statusCode === 403 &&
        backupTableCount > 0 &&
        restoreResult.verified,
      migrationsApplied,
      schemaVersion,
      isolatedProductAId: prodA.productId,
      isolatedProductBId: prodB.productId,
      crossScopeBlockedStatusCodes,
      agentApprovalRejected,
      unauthenticatedApprovalRejected,
      humanFixtureApprovalRecorded,
      plantedBlockerRejected,
      blockerRemediated,
      exportedIssueCount: backlogGateway.createCalls.length,
      realExternalMutationOccurred: false,
      manifestId: manifestRes.body.record.id,
      manifestIssueCount: manifestRes.body.record.manifest.orderedIssueNumbers.length,
      batchCommand: manifestRes.body.record.manifest.command.command,
      idempotentRetryProviderCalls,
      stalenessDetectedAfterInputMutation,
      unconfirmedStaleExportBlocked,
      interruptedJobRecovered,
      backupRestoreRestartVerified: backupTableCount > 0 && restoreResult.verified
    };
  } finally {
    await ctx.close();
    await fs.rm(tempBackupDir, { recursive: true, force: true });
  }
}
