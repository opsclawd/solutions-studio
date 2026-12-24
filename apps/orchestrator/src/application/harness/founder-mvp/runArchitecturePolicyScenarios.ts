import type { FastifyInstance } from 'fastify';
import { now as nowInstant } from '@solutions-studio/domain';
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
  runBackgroundJobsUntilIdle
} from './harnessHelpers.js';
import type { ArchitecturePolicyOutcome, FounderMvpExitGateAdapter } from './types.js';

async function approveAndVerifyCandidateReadiness(
  app: FastifyInstance,
  productId: string,
  initiativeId: string,
  candidateId: string
): Promise<boolean> {
  const detail = await injectJson<{
    candidate: {
      id: string;
      behavioralSpecRevisionId?: string;
      architectureFoundationRevisionId?: string;
      sharedSolutionDesignRevisionId?: string;
      conditionalArtifactPlanRevisionId?: string;
      storySetRevisionId?: string;
    };
  }>(app, {
    method: 'GET',
    url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}`,
    headers: productHeaders(productId),
    expectedStatus: 200
  });

  const c = detail.body.candidate;
  if (!c.storySetRevisionId) {
    return false;
  }

  if (c.behavioralSpecRevisionId) {
    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/behavioral-spec/revisions/${c.behavioralSpecRevisionId}/approve`,
      headers: productHeaders(productId, REVIEWER_TOKEN),
      payload: { rationale: '[SYNTHETIC FIXTURE] Approve behavioral spec' },
      expectedStatus: 200
    });
  }
  if (c.architectureFoundationRevisionId) {
    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/architecture-foundation/revisions/${c.architectureFoundationRevisionId}/approve`,
      headers: productHeaders(productId, ARCHITECT_TOKEN),
      payload: { rationale: '[SYNTHETIC FIXTURE] Approve architecture foundation' },
      expectedStatus: 200
    });
  }
  if (c.sharedSolutionDesignRevisionId) {
    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/shared-solution-design/revisions/${c.sharedSolutionDesignRevisionId}/approve`,
      headers: productHeaders(productId, ARCHITECT_TOKEN),
      payload: { rationale: '[SYNTHETIC FIXTURE] Approve shared solution design' },
      expectedStatus: 200
    });
  }
  if (c.conditionalArtifactPlanRevisionId) {
    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/conditional-artifacts/revisions/${c.conditionalArtifactPlanRevisionId}/approve`,
      headers: productHeaders(productId, ARCHITECT_TOKEN),
      payload: { rationale: '[SYNTHETIC FIXTURE] Approve conditional artifacts' },
      expectedStatus: 200
    });
  }
  await injectJson(app, {
    method: 'POST',
    url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/story-set/revisions/${c.storySetRevisionId}/approve`,
    headers: productHeaders(productId, REVIEWER_TOKEN),
    payload: { rationale: '[SYNTHETIC FIXTURE] Approve story set' },
    expectedStatus: 200
  });

  const contractRes = await injectJson<{
    candidate: { version: number };
    candidateDigest: string;
    acceptanceContract: { id: string; acceptanceContractDigest: string };
  }>(app, {
    method: 'POST',
    url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/acceptance-contract/compile`,
    headers: productHeaders(productId, REVIEWER_TOKEN),
    payload: {},
    expectedStatus: 200
  });

  const approveRes = await injectJson(app, {
    method: 'POST',
    url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/approve`,
    headers: productHeaders(productId, REVIEWER_TOKEN),
    payload: {
      expectedCandidateVersion: contractRes.body.candidate.version,
      expectedCandidateDigest: contractRes.body.candidateDigest,
      expectedAcceptanceContractRevisionId: contractRes.body.acceptanceContract.id,
      expectedAcceptanceContractDigest:
        contractRes.body.acceptanceContract.acceptanceContractDigest,
      rationale: '[SYNTHETIC FIXTURE] Approve regression candidate'
    },
    expectedStatus: 200
  });

  const previewRes = await injectJson(app, {
    method: 'POST',
    url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/export/preview`,
    headers: productHeaders(productId, EXPORTER_TOKEN),
    payload: {},
    expectedStatus: 200
  });

  return approveRes.statusCode === 200 && previewRes.statusCode === 200;
}

const COMMIT_1 = 'c'.repeat(40);
const COMMIT_2 = 'd'.repeat(40);
const BROWNFIELD_COMMIT = 'b'.repeat(40);

function buildSeedPayload(
  repositoryId: string,
  executedAt: string,
  overrides?: {
    readonly executedTestCount?: number;
    readonly deliberateViolationFailedAsExpected?: boolean;
  }
) {
  return {
    repositoryId,
    gateRunEvidence: {
      build: {
        command: 'pnpm build',
        passed: true,
        executedAt,
        summary: '[SYNTHETIC FIXTURE] Build passed'
      },
      lint: {
        command: 'pnpm lint',
        passed: true,
        executedAt,
        summary: '[SYNTHETIC FIXTURE] Lint passed'
      },
      typecheck: {
        command: 'pnpm typecheck',
        passed: true,
        executedAt,
        summary: '[SYNTHETIC FIXTURE] Typecheck passed'
      },
      test: {
        command: 'pnpm test',
        passed: true,
        executedAt,
        summary: '[SYNTHETIC FIXTURE] Tests passed',
        executedTestCount: overrides?.executedTestCount ?? 4
      },
      boundaryCheck: {
        command: 'pnpm boundaries',
        passed: true,
        executedAt,
        summary: '[SYNTHETIC FIXTURE] Boundaries passed'
      },
      boundaryViolationSmokeTest: {
        deliberateViolationCommand: 'pnpm boundaries',
        deliberateViolationFailedAsExpected: overrides?.deliberateViolationFailedAsExpected ?? true,
        restoredSeedPassed: true,
        summary: '[SYNTHETIC FIXTURE] Deliberate boundary violation failed and restored seed passed'
      }
    },
    ciWorkflowConfigured: true,
    ciRequiredCheckName: 'ci / verify',
    branchProtectionConfigured: true,
    requiredSdlcLabelsPresent: true,
    cleanWorkingTreeVerified: true,
    repositoryRegisteredInSdlc: true,
    evidenceLimitations:
      '[SYNTHETIC FIXTURE] Simulated greenfield seed evidence for cumulative technical exit gate; not a real operator onboarding.'
  };
}

export async function runArchitecturePolicyScenarios(
  adapter: FounderMvpExitGateAdapter,
  log?: (msg: string) => void
): Promise<ArchitecturePolicyOutcome> {
  // Scenario C: Greenfield Architecture Policy + Planning-Only + Seed Lifecycle
  log?.('[Scenario C] Running Greenfield Architecture Policy & Seed Lifecycle scenario...');
  const gfCtx = await bootScenarioServer(adapter, {
    initialRepos: [
      {
        repositorySlug: 'acme/greenfield-svc',
        commitSha: COMMIT_1,
        files: {
          'package.json': JSON.stringify({ name: 'greenfield-svc', version: '0.1.0' }),
          '.dependency-cruiser.cjs': 'module.exports = { forbidden: [] };\n',
          '.ai-orchestrator.json': JSON.stringify({
            commands: { build: 'pnpm build', test: 'pnpm test' }
          }),
          'src/index.ts': 'export const boot = () => true;\n',
          'test/domain.test.ts':
            'import { expect, it } from "vitest"; it("domain", () => expect(1).toBe(1));\n'
        }
      }
    ]
  });

  let greenfieldPolicyId = '';
  let greenfieldPlanningOnlyBootstrapDownloaded = false;
  let unseededExportBlocked = false;
  let vacuousTestSeedRejected = false;
  let failedBoundaryViolationSeedRejected = false;
  let agentSeedSubmissionRejected = false;
  let fixtureSeedAcceptedAndResumed = false;
  let foundationToFeatureOrderVerified = false;
  let policyConstraintsPresentInIssuesAndManifest = false;
  let unapprovedExceptionBlocked = false;
  let staleSeedRejectedOnCommitDrift = false;

  try {
    const { app, composed, repoReader } = gfCtx;
    const { productId, initiativeId } = await createProductAndInitiative(app, {
      productId: 'prod-gf-c',
      productName: 'Greenfield Policy Product',
      productSlug: 'greenfield-policy-product',
      initiativeId: 'init-gf-c',
      initiativeName: 'Greenfield Modular Monolith Epic',
      initiativeSlug: 'greenfield-modular-monolith-epic'
    });

    const gfPolicy = await createAndApproveArchitecturePolicy(app, productId, {
      slug: 'gf-clean-ddd-mm',
      name: 'Clean Architecture + Pragmatic DDD + Modular Monolith',
      profileKind: 'clean-architecture-pragmatic-ddd-modular-monolith'
    });
    greenfieldPolicyId = gfPolicy.policyId;

    const startGf = await injectJson<{ candidate: { id: string } }>(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/start`,
      headers: productHeaders(productId),
      payload: {
        targetMode: 'greenfield-planning-only',
        prospectiveRepositorySlug: 'acme/greenfield-svc',
        pauseForBootstrapEvidence: true,
        designBranchMode: 'no-design'
      },
      expectedStatus: 201
    });
    const candidateId = startGf.body.candidate.id;
    await runBackgroundJobsUntilIdle(composed);

    // Download planning-only bootstrap bundle
    const bootstrapDownload = await app.inject({
      method: 'GET',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/handoff-package/planning-only/download`,
      headers: productHeaders(productId, EXPORTER_TOKEN)
    });
    greenfieldPlanningOnlyBootstrapDownloaded =
      bootstrapDownload.statusCode === 200 && bootstrapDownload.body.includes('PLANNING-ONLY');

    // Verify unseeded export is rejected fail-closed
    const unseededExportRes = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/export/preview`,
      headers: productHeaders(productId, EXPORTER_TOKEN),
      payload: {},
      expectedStatus: [400, 409, 422]
    });
    unseededExportBlocked = unseededExportRes.statusCode >= 400;

    // Register & snapshot simulated seeded repo
    const repoReg = await injectJson<{ id: string }>(app, {
      method: 'POST',
      url: `/api/products/${productId}/repositories`,
      headers: productHeaders(productId),
      payload: {
        provider: 'github',
        repositorySlug: 'acme/greenfield-svc',
        defaultBranch: 'main'
      },
      expectedStatus: 201
    });
    const repositoryId = repoReg.body.id;

    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/repositories/${repositoryId}/snapshots`,
      headers: productHeaders(productId),
      payload: { branch: 'main', disableGeneration: true },
      expectedStatus: 201
    });

    const executedAt = nowInstant();

    // Negative seed checks: vacuous test, failed boundary smoke test, agent submission
    const vacuousRes = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/seed-evidence`,
      headers: productHeaders(productId, REVIEWER_TOKEN),
      payload: buildSeedPayload(repositoryId, executedAt, { executedTestCount: 0 }),
      expectedStatus: [400, 422]
    });
    vacuousTestSeedRejected = vacuousRes.statusCode >= 400;

    const failedBoundaryRes = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/seed-evidence`,
      headers: productHeaders(productId, REVIEWER_TOKEN),
      payload: buildSeedPayload(repositoryId, executedAt, {
        deliberateViolationFailedAsExpected: false
      }),
      expectedStatus: [400, 422]
    });
    failedBoundaryViolationSeedRejected = failedBoundaryRes.statusCode >= 400;

    const agentSeedRes = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/seed-evidence`,
      headers: productHeaders(productId, AGENT_TOKEN),
      payload: buildSeedPayload(repositoryId, executedAt),
      expectedStatus: [401, 403]
    });
    agentSeedSubmissionRejected =
      agentSeedRes.statusCode === 401 || agentSeedRes.statusCode === 403;

    // Submit valid human fixture seed evidence & refresh-resume
    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/seed-evidence`,
      headers: productHeaders(productId, REVIEWER_TOKEN),
      payload: buildSeedPayload(repositoryId, executedAt),
      expectedStatus: 201
    });

    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/refresh-resume`,
      headers: productHeaders(productId, REVIEWER_TOKEN),
      payload: {},
      expectedStatus: 200
    });
    await runBackgroundJobsUntilIdle(composed);
    fixtureSeedAcceptedAndResumed = true;

    // Approve sub-artifacts, compile acceptance contract, approve candidate
    const detail = await injectJson<{
      candidate: {
        behavioralSpecRevisionId?: string;
        architectureFoundationRevisionId?: string;
        sharedSolutionDesignRevisionId?: string;
        conditionalArtifactPlanRevisionId?: string;
        storySetRevisionId?: string;
      };
    }>(app, {
      method: 'GET',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}`,
      headers: productHeaders(productId),
      expectedStatus: 200
    });
    const c = detail.body.candidate;
    if (c.behavioralSpecRevisionId) {
      await injectJson(app, {
        method: 'POST',
        url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/behavioral-spec/revisions/${c.behavioralSpecRevisionId}/approve`,
        headers: productHeaders(productId, REVIEWER_TOKEN),
        payload: { rationale: '[SYNTHETIC FIXTURE] Approve behavioral spec' },
        expectedStatus: 200
      });
    }
    if (c.architectureFoundationRevisionId) {
      await injectJson(app, {
        method: 'POST',
        url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/architecture-foundation/revisions/${c.architectureFoundationRevisionId}/approve`,
        headers: productHeaders(productId, ARCHITECT_TOKEN),
        payload: { rationale: '[SYNTHETIC FIXTURE] Approve architecture foundation' },
        expectedStatus: 200
      });
    }
    if (c.sharedSolutionDesignRevisionId) {
      await injectJson(app, {
        method: 'POST',
        url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/shared-solution-design/revisions/${c.sharedSolutionDesignRevisionId}/approve`,
        headers: productHeaders(productId, ARCHITECT_TOKEN),
        payload: { rationale: '[SYNTHETIC FIXTURE] Approve shared solution design' },
        expectedStatus: 200
      });
    }
    if (c.conditionalArtifactPlanRevisionId) {
      await injectJson(app, {
        method: 'POST',
        url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/conditional-artifacts/revisions/${c.conditionalArtifactPlanRevisionId}/approve`,
        headers: productHeaders(productId, ARCHITECT_TOKEN),
        payload: { rationale: '[SYNTHETIC FIXTURE] Approve conditional artifacts' },
        expectedStatus: 200
      });
    }
    if (c.storySetRevisionId) {
      await injectJson(app, {
        method: 'POST',
        url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/story-set/revisions/${c.storySetRevisionId}/approve`,
        headers: productHeaders(productId, REVIEWER_TOKEN),
        payload: { rationale: '[SYNTHETIC FIXTURE] Approve story set' },
        expectedStatus: 200
      });
    }

    const contractRes = await injectJson<{
      candidate: { version: number };
      candidateDigest: string;
      acceptanceContract: { id: string; acceptanceContractDigest: string };
    }>(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/acceptance-contract/compile`,
      headers: productHeaders(productId, REVIEWER_TOKEN),
      payload: {},
      expectedStatus: 200
    });

    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/approve`,
      headers: productHeaders(productId, REVIEWER_TOKEN),
      payload: {
        expectedCandidateVersion: contractRes.body.candidate.version,
        expectedCandidateDigest: contractRes.body.candidateDigest,
        expectedAcceptanceContractRevisionId: contractRes.body.acceptanceContract.id,
        expectedAcceptanceContractDigest:
          contractRes.body.acceptanceContract.acceptanceContractDigest,
        confirmSeedEvidenceAttestation: true,
        seedAttestationNote: '[SYNTHETIC FIXTURE] Confirmed fixture seed evidence',
        rationale: '[SYNTHETIC FIXTURE] Approve greenfield executable candidate'
      },
      expectedStatus: 200
    });

    // Preview SDLC issues, export, and generate ordered SDLC batch manifest
    const issuesPreview = await injectJson<{ issues: Array<{ title: string; body: string }> }>(
      app,
      {
        method: 'POST',
        url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/sdlc-issues/preview`,
        headers: productHeaders(productId, EXPORTER_TOKEN),
        payload: {},
        expectedStatus: 200
      }
    );

    const exportPreview = await injectJson<{
      candidateDigest: string;
      disclosurePreviewDigest: string;
      conflictPreviewDigest?: string;
    }>(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/export/preview`,
      headers: productHeaders(productId, EXPORTER_TOKEN),
      payload: {},
      expectedStatus: 200
    });
    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/export/execute`,
      headers: productHeaders(productId, EXPORTER_TOKEN),
      payload: {
        expectedCandidateDigest: exportPreview.body.candidateDigest,
        expectedDisclosurePreviewDigest: exportPreview.body.disclosurePreviewDigest,
        operationMode: 'create-only',
        expectedConflictPreviewDigest: exportPreview.body.conflictPreviewDigest,
        acknowledgeExternalConflicts: true
      },
      expectedStatus: 200
    });

    const manifestRes = await injectJson<{
      record: {
        manifest: {
          architectureLineage: {
            policyRevisionId: string;
            effectivePolicyDigest: string;
          };
          orderedIssueNumbers: number[];
          issues: Array<{
            issueNumber: number;
            directPrerequisiteIssueNumbers: number[];
            isFinalIntegrationStory: boolean;
          }>;
          finalIntegrationIssue?: { issueNumber: number };
        };
      };
    }>(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/batch-manifest/generate`,
      headers: productHeaders(productId, EXPORTER_TOKEN),
      payload: {},
      expectedStatus: 200
    });

    const manifest = manifestRes.body.record.manifest;
    const issuesText = JSON.stringify(issuesPreview.body);
    policyConstraintsPresentInIssuesAndManifest =
      (issuesText.includes('clean-architecture-pragmatic-ddd-modular-monolith') ||
        issuesText.includes('Clean Architecture')) &&
      manifest.architectureLineage.policyRevisionId === gfPolicy.revisionId &&
      Boolean(manifest.architectureLineage.effectivePolicyDigest);

    const indexByIssueNumber = new Map<number, number>();
    manifest.orderedIssueNumbers.forEach((num, idx) => indexByIssueNumber.set(num, idx));
    const topologicalOrderValid =
      manifest.orderedIssueNumbers.length >= 1 &&
      manifest.issues.length === manifest.orderedIssueNumbers.length &&
      manifest.issues.every((entry) => {
        const entryIdx = indexByIssueNumber.get(entry.issueNumber);
        if (entryIdx === undefined) return false;
        return entry.directPrerequisiteIssueNumbers.every((prereqNum) => {
          const prereqIdx = indexByIssueNumber.get(prereqNum);
          return prereqIdx !== undefined && prereqIdx < entryIdx;
        });
      });
    const finalLastValid =
      !manifest.finalIntegrationIssue ||
      manifest.orderedIssueNumbers[manifest.orderedIssueNumbers.length - 1] ===
        manifest.finalIntegrationIssue.issueNumber;
    foundationToFeatureOrderVerified =
      (issuesPreview.body.issues?.length ?? 0) >= 1 && topologicalOrderValid && finalLastValid;

    // Advance fake repo commit SHA past seeded commit -> stale seed / snapshot check
    repoReader.advanceCommit('acme/greenfield-svc', COMMIT_2, {
      upsert: { 'src/index.ts': 'export const boot = () => false;\n' }
    });
    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/repositories/${repositoryId}/snapshots`,
      headers: productHeaders(productId),
      payload: { branch: 'main', disableGeneration: true },
      expectedStatus: 201
    });

    const stalePreview = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/export/preview`,
      headers: productHeaders(productId, EXPORTER_TOKEN),
      payload: {},
      expectedStatus: [200, 409, 422]
    });
    staleSeedRejectedOnCommitDrift =
      stalePreview.statusCode !== 200 ||
      JSON.stringify(stalePreview.body).includes('STALE') ||
      JSON.stringify(stalePreview.body).includes('SEED');

    // Verify unapproved policy exception is rejected when attempting agent/unauthorized override
    const unapprovedExRes = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/architecture-policies/${gfPolicy.policyId}/exceptions`,
      headers: productHeaders(productId, AGENT_TOKEN),
      payload: {
        basePolicyRevisionId: gfPolicy.revisionId,
        scopeKind: 'initiative',
        initiativeId,
        overrides: [
          {
            ruleKey: 'domain-purity',
            overrideKind: 'relax',
            summary: 'Agent attempted exception override'
          }
        ],
        applicabilityNotes: 'Exit gate negative test',
        rationale: 'Agent cannot approve exception'
      },
      expectedStatus: [401, 403]
    });
    unapprovedExceptionBlocked =
      unapprovedExRes.statusCode === 401 || unapprovedExRes.statusCode === 403;
  } finally {
    await gfCtx.close();
  }

  // Scenario D: Lightweight-layered simple project regression
  log?.('[Scenario D] Running lightweight-layered simple project regression...');
  const lwCtx = await bootScenarioServer(adapter);
  let lightweightRegressionPassed = false;
  try {
    const { app, composed } = lwCtx;
    const { productId, initiativeId } = await createProductAndInitiative(app, {
      productId: 'prod-lw-d',
      productName: 'Lightweight Project',
      productSlug: 'lightweight-project',
      initiativeId: 'init-lw-d',
      initiativeName: 'Lightweight Utility Epic',
      initiativeSlug: 'lightweight-utility-epic'
    });
    await createAndApproveArchitecturePolicy(app, productId, {
      slug: 'lw-policy',
      name: 'Lightweight Layered Policy',
      profileKind: 'lightweight-layered'
    });
    const startLw = await injectJson<{ candidate: { id: string } }>(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/start`,
      headers: productHeaders(productId),
      payload: { designBranchMode: 'no-design' },
      expectedStatus: 201
    });
    await runBackgroundJobsUntilIdle(composed);
    lightweightRegressionPassed = await approveAndVerifyCandidateReadiness(
      app,
      productId,
      initiativeId,
      startLw.body.candidate.id
    );
  } finally {
    await lwCtx.close();
  }

  // Scenario E: Brownfield preserve-existing policy regression
  log?.('[Scenario E] Running brownfield preserve-existing policy regression...');
  const bfCtx = await bootScenarioServer(adapter, {
    initialRepos: [
      {
        repositorySlug: 'acme/legacy-monolith',
        commitSha: BROWNFIELD_COMMIT,
        files: {
          'package.json': JSON.stringify({ name: 'legacy-monolith', version: '2.4.0' }),
          'src/legacyService.ts': 'export function processOrder(id: string) { return { id }; }\n'
        }
      }
    ]
  });
  let brownfieldPreserveExistingPassed = false;
  try {
    const { app, composed } = bfCtx;
    const { productId, initiativeId } = await createProductAndInitiative(app, {
      productId: 'prod-bf-e',
      productName: 'Brownfield Product',
      productSlug: 'brownfield-product',
      initiativeId: 'init-bf-e',
      initiativeName: 'Brownfield Delta Epic',
      initiativeSlug: 'brownfield-delta-epic'
    });
    const repoReg = await injectJson<{ id: string }>(app, {
      method: 'POST',
      url: `/api/products/${productId}/repositories`,
      headers: productHeaders(productId),
      payload: {
        provider: 'github',
        repositorySlug: 'acme/legacy-monolith',
        defaultBranch: 'main'
      },
      expectedStatus: 201
    });
    await injectJson(app, {
      method: 'PUT',
      url: `/api/products/${productId}/initiatives/${initiativeId}/repository`,
      headers: productHeaders(productId),
      payload: { repositoryId: repoReg.body.id },
      expectedStatus: 200
    });
    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/repositories/${repoReg.body.id}/snapshots`,
      headers: productHeaders(productId),
      payload: { branch: 'main', disableGeneration: true },
      expectedStatus: 201
    });
    await createAndApproveArchitecturePolicy(app, productId, {
      slug: 'bf-preserve',
      name: 'Preserve Existing Policy',
      profileKind: 'preserve-existing'
    });
    const startBf = await injectJson<{ candidate: { id: string } }>(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/start`,
      headers: productHeaders(productId),
      payload: { designBranchMode: 'no-design' },
      expectedStatus: 201
    });
    await runBackgroundJobsUntilIdle(composed);
    brownfieldPreserveExistingPassed = await approveAndVerifyCandidateReadiness(
      app,
      productId,
      initiativeId,
      startBf.body.candidate.id
    );
  } finally {
    await bfCtx.close();
  }

  return {
    passed:
      greenfieldPlanningOnlyBootstrapDownloaded &&
      unseededExportBlocked &&
      vacuousTestSeedRejected &&
      failedBoundaryViolationSeedRejected &&
      agentSeedSubmissionRejected &&
      fixtureSeedAcceptedAndResumed &&
      foundationToFeatureOrderVerified &&
      policyConstraintsPresentInIssuesAndManifest &&
      unapprovedExceptionBlocked &&
      staleSeedRejectedOnCommitDrift &&
      lightweightRegressionPassed &&
      brownfieldPreserveExistingPassed,
    greenfieldPolicyId,
    greenfieldPlanningOnlyBootstrapDownloaded,
    unseededExportBlocked,
    vacuousTestSeedRejected,
    failedBoundaryViolationSeedRejected,
    agentSeedSubmissionRejected,
    fixtureSeedAcceptedAndResumed,
    foundationToFeatureOrderVerified,
    policyConstraintsPresentInIssuesAndManifest,
    unapprovedExceptionBlocked,
    staleSeedRejectedOnCommitDrift,
    lightweightRegressionPassed,
    brownfieldPreserveExistingPassed
  };
}
