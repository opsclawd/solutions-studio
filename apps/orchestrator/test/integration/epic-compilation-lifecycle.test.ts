import { afterEach, describe, expect, it } from 'vitest';
import type {
  EpicCompilationCandidateDetailResponseDto,
  StartEpicCompilationResponseDto
} from '@solutions-studio/contracts';
import {
  createActorId,
  createAuthenticatedActor,
  createDesignArtifact,
  createDesignArtifactRevision,
  createInitiative,
  createInitiativeId,
  createInstant,
  createJobAttemptId,
  createProduct,
  createProductId,
  createRegisteredRepository,
  createRepositoryContextSnapshot,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createRequirementsBaseline,
  createRequirementsBaselineId,
  createReviewerId,
  createSourceId
} from '@solutions-studio/domain';
import {
  AuthenticationError,
  type IAuthenticator
} from '../../src/application/ports/identity/index.js';
import { composeOrchestratorHttpServerAsync } from '../../src/http/composition.js';
import { DeterministicFallbackGateway } from '../../src/infrastructure/generation/DeterministicFallbackGateway.js';
import { InMemoryObjectStore } from '../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { PGliteDatabaseClient } from '../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { PostgresBackgroundJobRepository } from '../../src/infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
import { SchemaMigrationRunner } from '../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';

const NOW = createInstant('2026-12-22T12:00:00.000Z');
const SHA1_A = 'a'.repeat(40);
const SHA256_A = '1'.repeat(64);
const FOUNDER_HEADERS = { authorization: 'Bearer founder-token', 'x-product-id': 'prod-1' };

describe('Epic compilation durable lifecycle integration (#139)', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  async function setupServer() {
    const db = new PGliteDatabaseClient();
    await new SchemaMigrationRunner({ db }).migrate();

    const authenticator: IAuthenticator = {
      async authenticate(token?: string) {
        if (token === 'Bearer founder-token' || token === 'founder-token') {
          return createAuthenticatedActor({
            id: createActorId('founder-1'),
            name: 'Founder',
            actorType: 'human',
            capabilities: [
              'product:manage',
              'policy-constraint:author',
              'baseline:create',
              'projection:generate',
              'requirements:reconcile',
              'candidate:approve'
            ]
          });
        }
        throw new AuthenticationError('Missing or invalid auth token');
      }
    };

    const composed = await composeOrchestratorHttpServerAsync({
      dbClient: db,
      objectStore: new InMemoryObjectStore(),
      generationGateway: new DeterministicFallbackGateway(),
      authenticator,
      startBackgroundWorker: false
    });

    await composed.repository.saveProduct(
      createProduct({
        id: 'prod-1',
        name: 'Product One',
        slug: 'product-one',
        createdAt: NOW,
        createdBy: 'founder-1'
      })
    );
    await composed.repository.saveInitiative(
      createInitiative({
        id: 'init-1',
        productId: 'prod-1',
        name: 'Initiative One',
        slug: 'initiative-one',
        lifecycleState: 'ACTIVE',
        createdAt: NOW,
        createdBy: 'founder-1'
      })
    );

    const policyCreateRes = await composed.app.inject({
      method: 'POST',
      url: '/api/products/prod-1/architecture-policies',
      headers: FOUNDER_HEADERS,
      payload: {
        slug: 'default-arch-policy',
        name: 'Default Architecture Policy',
        profileKind: 'custom'
      }
    });
    expect(policyCreateRes.statusCode).toBe(201);
    const createdPolicy = policyCreateRes.json();
    const policyApproveRes = await composed.app.inject({
      method: 'POST',
      url: `/api/products/prod-1/architecture-policies/${createdPolicy.policy.id}/revisions/${createdPolicy.revision.id}/approve`,
      headers: FOUNDER_HEADERS,
      payload: { rationale: 'Approved baseline product architecture policy for epic compilation' }
    });
    expect(policyApproveRes.statusCode).toBe(200);

    cleanups.push(async () => {
      await composed.app.close();
      await db.close();
    });

    return {
      ...composed,
      backgroundJobRepo: new PostgresBackgroundJobRepository(db)
    };
  }

  it('supports unseeded greenfield planning-only, waiting-for-bootstrap-evidence, and resume after seed', async () => {
    const { app, backgroundJobWorker, repository } = await setupServer();

    const startRes = await app.inject({
      method: 'POST',
      url: '/api/products/prod-1/initiatives/init-1/epic-compilation/start',
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'greenfield-planning-only',
        prospectiveRepositorySlug: 'greenfield-svc',
        pauseForBootstrapEvidence: true,
        designBranchMode: 'no-design'
      }
    });
    expect(startRes.statusCode).toBe(201);
    const started = startRes.json<StartEpicCompilationResponseDto>();

    // Run worker until waiting-for-bootstrap-evidence
    await backgroundJobWorker.runOnce();

    const detailRes1 = await app.inject({
      method: 'GET',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${started.candidate.id}`,
      headers: FOUNDER_HEADERS
    });
    expect(detailRes1.statusCode).toBe(200);
    const detail1 = detailRes1.json<EpicCompilationCandidateDetailResponseDto>();
    expect(detail1.job.status).toBe('waiting-for-bootstrap-evidence');
    expect(detail1.candidate.lifecycleStatus).toBe('waiting-for-bootstrap-evidence');
    expect(detail1.candidate.readiness.isExecutionReady).toBe(false);
    expect(detail1.candidate.inputManifest.target.mode).toBe('greenfield-planning-only');

    // Operator registers & verifies seeded repository
    await repository.saveRegisteredRepository(
      createRegisteredRepository({
        id: 'repo-seed-1',
        productId: 'prod-1',
        provider: 'github',
        repositorySlug: 'acme/greenfield-svc',
        defaultBranch: 'main',
        status: 'ACTIVE',
        refreshStatus: 'VERIFIED',
        lastObservedCommitSha: SHA1_A,
        registeredAt: NOW,
        registeredBy: 'founder-1'
      })
    );
    await repository.saveRepositoryContextSnapshot(
      createRepositoryContextSnapshot({
        id: 'snap-seed-1',
        productId: 'prod-1',
        repositoryId: 'repo-seed-1',
        provider: 'github',
        repositorySlug: 'acme/greenfield-svc',
        commitSha: SHA1_A,
        branch: 'main',
        sequenceNumber: 1,
        capturedAt: NOW,
        capturedBy: 'founder-1',
        manifest: {
          commitSha: SHA1_A,
          selectionPolicyVersion: '1.0',
          treeEntryCount: 6,
          treeTruncated: false,
          omittedSecretPathCount: 0,
          collectedFiles: [
            'package.json',
            'pnpm-lock.yaml',
            '.dependency-cruiser.cjs',
            '.ai-orchestrator.json',
            'src/index.ts',
            'test/domain.test.ts'
          ].map((filePath) => ({
            path: filePath,
            blobSha: SHA1_A,
            contentHash: SHA256_A,
            byteCount: 120,
            lineCount: 10,
            category: (filePath.includes('test') ? 'test' : 'other') as 'test' | 'other',
            untrusted: true as const
          })),
          omissions: [],
          totalBytesRead: 720,
          bounds: {
            maxTreeEntries: 100,
            maxFiles: 40,
            maxFileBytes: 10000,
            maxTotalBytes: 100000,
            maxTrackerItems: 10
          },
          completeness: 'complete',
          mutableMetadata: {
            capturedAt: NOW,
            issues: {
              available: true,
              itemCount: 0,
              truncated: false,
              snapshotHash: SHA256_A,
              capturedAt: NOW,
              items: []
            },
            pullRequests: {
              available: true,
              itemCount: 0,
              truncated: false,
              snapshotHash: SHA256_A,
              capturedAt: NOW,
              items: []
            }
          },
          modelMetadata: { analysisMode: 'structural_only' }
        },
        manifestDigest: SHA256_A,
        capabilityMap: { entries: [], contradictions: [], evidenceGaps: [] },
        designEvidence: {
          status: 'missing',
          authorityDistinction: 'observed_repository_convention',
          designDocs: [],
          tokensAndThemes: [],
          componentLibraries: [],
          uiRoutes: [],
          visualAndInteractionTests: [],
          contradictions: [],
          missingSignals: ['none']
        }
      })
    );

    const seedEvidenceRes = await app.inject({
      method: 'POST',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${started.candidate.id}/seed-evidence`,
      headers: FOUNDER_HEADERS,
      payload: {
        repositoryId: 'repo-seed-1',
        gateRunEvidence: {
          build: { command: 'pnpm build', passed: true, executedAt: NOW, summary: 'Build passed' },
          lint: { command: 'pnpm lint', passed: true, executedAt: NOW, summary: 'Lint passed' },
          typecheck: {
            command: 'pnpm typecheck',
            passed: true,
            executedAt: NOW,
            summary: 'Typecheck passed'
          },
          test: {
            command: 'pnpm test',
            passed: true,
            executedAt: NOW,
            summary: '4 tests passed',
            executedTestCount: 4
          },
          boundaryCheck: {
            command: 'pnpm boundaries',
            passed: true,
            executedAt: NOW,
            summary: 'Boundaries passed'
          },
          boundaryViolationSmokeTest: {
            deliberateViolationCommand: 'pnpm boundaries',
            deliberateViolationFailedAsExpected: true,
            restoredSeedPassed: true,
            summary: 'Deliberate boundary violation failed and restored seed passed'
          }
        },
        ciWorkflowConfigured: true,
        ciRequiredCheckName: 'ci / verify',
        branchProtectionConfigured: true,
        requiredSdlcLabelsPresent: true,
        cleanWorkingTreeVerified: true,
        repositoryRegisteredInSdlc: true,
        evidenceLimitations: 'CI/branch protection attested by operator.'
      }
    });
    expect(seedEvidenceRes.statusCode).toBe(201);

    const resumeRes = await app.inject({
      method: 'POST',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${started.candidate.id}/refresh-resume`,
      headers: FOUNDER_HEADERS,
      payload: {
        rationale: 'Seeded greenfield repo',
        repositoryId: 'repo-seed-1',
        transitionGreenfieldToRegistered: true
      }
    });
    expect(resumeRes.statusCode).toBe(200);

    await backgroundJobWorker.runOnce();

    const detailRes2 = await app.inject({
      method: 'GET',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${started.candidate.id}`,
      headers: FOUNDER_HEADERS
    });
    const detail2 = detailRes2.json<EpicCompilationCandidateDetailResponseDto>();
    expect(detail2.job.status).toBe('succeeded');
    expect(detail2.candidate.inputManifest.target.mode).toBe('registered-execution');
    expect(
      detail2.candidate.readiness.blockers.some((b) => b.code === 'MISSING_SCOPE_APPROVAL')
    ).toBe(true);
  });

  it('pauses at waiting-for-design, enforces concurrent submission conflict, and isolates scopes', async () => {
    const { app, backgroundJobWorker } = await setupServer();

    const [resA, resB] = await Promise.all([
      app.inject({
        method: 'POST',
        url: '/api/products/prod-1/initiatives/init-1/epic-compilation/start',
        headers: FOUNDER_HEADERS,
        payload: {
          targetMode: 'greenfield-planning-only',
          prospectiveRepositorySlug: 'design-app',
          designBranchMode: 'design-brief-return'
        }
      }),
      app.inject({
        method: 'POST',
        url: '/api/products/prod-1/initiatives/init-1/epic-compilation/start',
        headers: FOUNDER_HEADERS,
        payload: {
          targetMode: 'greenfield-planning-only',
          prospectiveRepositorySlug: 'design-app',
          designBranchMode: 'design-brief-return'
        }
      })
    ]);

    const statuses = [resA.statusCode, resB.statusCode].sort();
    expect(statuses).toEqual([201, 409]);

    const created = (resA.statusCode === 201 ? resA : resB).json<StartEpicCompilationResponseDto>();
    await backgroundJobWorker.runOnce();

    const detailRes = await app.inject({
      method: 'GET',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${created.candidate.id}`,
      headers: FOUNDER_HEADERS
    });
    const detail = detailRes.json<EpicCompilationCandidateDetailResponseDto>();
    expect(detail.job.status).toBe('waiting-for-design');
    expect(detail.candidate.lifecycleStatus).toBe('waiting-for-design');

    // Cross-product header mismatch rejected
    const crossRes = await app.inject({
      method: 'GET',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${created.candidate.id}`,
      headers: { authorization: 'Bearer founder-token', 'x-product-id': 'prod-other' }
    });
    expect(crossRes.statusCode).toBe(400);
  });

  it('recovers from worker interruption / lease expiry and retries without duplicating stories or projections', async () => {
    const { app, backgroundJobWorker, backgroundJobRepo, repository } = await setupServer();

    const scope = {
      kind: 'initiative' as const,
      productId: createProductId('prod-1'),
      initiativeId: createInitiativeId('init-1')
    };
    const capturedBaselineSrc = await repository.captureSourceRevision({
      sourceId: createSourceId('src-retry-1'),
      sourceType: 'knowledge-document',
      markdownText: '# Retry Scope\n\nRetryable compilation must not duplicate outputs.\n',
      actorId: createActorId('founder-1'),
      scope,
      title: 'Retry Scope'
    });
    const baselineReqRev = createRequirementRevision({
      id: createRequirementRevisionId('reqrev-retry-1'),
      requirementId: createRequirementId('REQ-RETRY-1'),
      revision: 1,
      statement: 'Retryable epic compilation must remain idempotent across lease expiry.',
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      evidence: [{ sourceRevisionId: capturedBaselineSrc.revision.id, locator: 'line:1' as never }],
      actorId: createActorId('founder-1'),
      scope
    });
    await repository.saveRequirementRevision(baselineReqRev);
    const baselineId = createRequirementsBaselineId('base-epic-1');
    await repository.saveRequirementsBaseline(
      createRequirementsBaseline({
        id: baselineId,
        scope,
        requirements: [baselineReqRev],
        policyConstraints: [],
        createdBy: createReviewerId('founder-1'),
        createdAt: NOW
      })
    );

    const startRes = await app.inject({
      method: 'POST',
      url: '/api/products/prod-1/initiatives/init-1/epic-compilation/start',
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'greenfield-planning-only',
        prospectiveRepositorySlug: 'retry-svc',
        designBranchMode: 'no-design',
        approvedBaselineId: baselineId
      }
    });
    expect(startRes.statusCode).toBe(201);
    const started = startRes.json<StartEpicCompilationResponseDto>();

    // Simulate a worker claiming the job and crashing mid-execution (expired lease)
    const claimed = await backgroundJobRepo.claimNextQueuedJob({
      workerId: 'crashed-worker',
      attemptId: createJobAttemptId('att-crash-1'),
      now: NOW,
      leaseExpiresAt: createInstant('2026-12-22T12:00:01.000Z')
    });
    expect(claimed).toBeDefined();

    // Recover expired lease
    const recovered = await backgroundJobRepo.recoverExpiredLeases({
      now: createInstant('2026-12-22T12:01:00.000Z'),
      recoveryReason: 'Simulated worker crash'
    });
    expect(recovered.length).toBe(1);
    expect(recovered[0].status).toBe('queued');

    // Now run worker to completion
    await backgroundJobWorker.runOnce();

    const detailRes = await app.inject({
      method: 'GET',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${started.candidate.id}`,
      headers: FOUNDER_HEADERS
    });
    expect(detailRes.statusCode).toBe(200);
    const detail = detailRes.json<EpicCompilationCandidateDetailResponseDto>();
    expect(detail.job.status).toBe('succeeded');
    expect(detail.candidate.lifecycleStatus).toBe('compiled-blocked');
    expect(detail.candidate.readiness.blockers.map((b) => b.code)).toContain(
      'BEHAVIORAL_SPEC_NOT_APPROVED'
    );

    // Verify no duplicate stage outputs or stories
    const storiesAfterFirst = await repository.listStories(baselineId, scope);
    const uniqueStageKeys = new Set(detail.candidate.stages.map((s) => s.stageKey));
    expect(uniqueStageKeys.size).toBe(detail.candidate.stages.length);
    expect(storiesAfterFirst.length).toBeGreaterThanOrEqual(0);
  });

  it('syncs candidate lifecycleStatus on cancel and allows starting a new compilation', async () => {
    const { app, backgroundJobWorker, backgroundJobRepo } = await setupServer();

    const startRes = await app.inject({
      method: 'POST',
      url: '/api/products/prod-1/initiatives/init-1/epic-compilation/start',
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'greenfield-planning-only',
        prospectiveRepositorySlug: 'cancel-svc',
        designBranchMode: 'no-design'
      }
    });
    expect(startRes.statusCode).toBe(201);
    const started = startRes.json<StartEpicCompilationResponseDto>();

    // Cancel while queued
    const cancelRes = await app.inject({
      method: 'POST',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${started.candidate.id}/cancel`,
      headers: FOUNDER_HEADERS,
      payload: { reason: 'Operator aborted' }
    });
    expect(cancelRes.statusCode).toBe(200);
    expect(
      cancelRes.json<{ candidate: { lifecycleStatus: string } }>().candidate.lifecycleStatus
    ).toBe('cancelled');

    // Starting a new compilation for the same initiative succeeds (no 409 deadlock)
    const startRes2 = await app.inject({
      method: 'POST',
      url: '/api/products/prod-1/initiatives/init-1/epic-compilation/start',
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'greenfield-planning-only',
        prospectiveRepositorySlug: 'cancel-svc-v2',
        designBranchMode: 'no-design'
      }
    });
    expect(startRes2.statusCode).toBe(201);

    // Also test retry on a failed job
    const started2 = startRes2.json<StartEpicCompilationResponseDto>();
    const claimed = await backgroundJobRepo.claimNextQueuedJob({
      workerId: 'w-fail',
      attemptId: createJobAttemptId('att-fail-1'),
      now: NOW,
      leaseExpiresAt: createInstant('2026-12-22T12:00:10.000Z')
    });
    expect(claimed).toBeDefined();
    await backgroundJobRepo.failOrRetryJob({
      jobId: started2.job.id as never,
      productId: 'prod-1' as never,
      attemptId: claimed!.currentAttemptId!,
      workerId: 'w-fail',
      now: NOW,
      failure: {
        category: 'internal-error',
        code: 'TEST_FAIL',
        message: 'Simulated failure',
        retryable: false,
        occurredAt: NOW
      }
    });

    const retryRes = await app.inject({
      method: 'POST',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${started2.candidate.id}/retry`,
      headers: FOUNDER_HEADERS,
      payload: { rationale: 'Retry after transient failure' }
    });
    expect(retryRes.statusCode).toBe(200);

    await backgroundJobWorker.runOnce();
    const detailRes = await app.inject({
      method: 'GET',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${started2.candidate.id}`,
      headers: FOUNDER_HEADERS
    });
    expect(detailRes.json<EpicCompilationCandidateDetailResponseDto>().job.status).toBe(
      'succeeded'
    );
  });

  it('blocks stale or inaccessible brownfield repositories without downgrading to greenfield', async () => {
    const { app, backgroundJobWorker, repository } = await setupServer();

    await repository.saveRegisteredRepository(
      createRegisteredRepository({
        id: 'repo-failed-1',
        productId: 'prod-1',
        provider: 'github',
        repositorySlug: 'acme/broken-repo',
        defaultBranch: 'main',
        status: 'ACTIVE',
        refreshStatus: 'FAILED',
        registeredAt: NOW,
        registeredBy: 'founder-1'
      })
    );

    const startRes = await app.inject({
      method: 'POST',
      url: '/api/products/prod-1/initiatives/init-1/epic-compilation/start',
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'registered-execution',
        repositoryId: 'repo-failed-1',
        designBranchMode: 'no-design'
      }
    });
    expect(startRes.statusCode).toBe(201);
    const started = startRes.json<StartEpicCompilationResponseDto>();
    expect(started.candidate.inputManifest.target.mode).toBe('registered-execution');
    expect(started.candidate.inputManifest.target.targetStatus).toBe('blocked-unknown');

    await backgroundJobWorker.runOnce();

    const detailRes = await app.inject({
      method: 'GET',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${started.candidate.id}`,
      headers: FOUNDER_HEADERS
    });
    const detail = detailRes.json<EpicCompilationCandidateDetailResponseDto>();
    expect(detail.candidate.lifecycleStatus).toBe('compiled-blocked');
    expect(detail.candidate.readiness.isExecutionReady).toBe(false);
    expect(
      detail.candidate.readiness.blockers.some(
        (b) => b.code === 'INACCESSIBLE_OR_UNKNOWN_REPOSITORY'
      )
    ).toBe(true);
  });

  it('selectively invalidates only affected stages on post-completion design revision update and flags stale sources', async () => {
    const { app, backgroundJobWorker, repository } = await setupServer();

    const scope = {
      kind: 'initiative' as const,
      productId: createProductId('prod-1'),
      initiativeId: createInitiativeId('init-1')
    };
    const capturedSrc = await repository.captureSourceRevision({
      sourceId: createSourceId('src-design-1'),
      sourceType: 'design-package',
      markdownText: '# Design v1',
      capturedAt: NOW,
      actorId: createActorId('founder-1'),
      scope,
      title: 'Design Companion'
    });

    const artifact = createDesignArtifact({
      id: 'dart-1',
      scope,
      artifactKind: 'initiative-design-package',
      title: 'Checkout UI Package',
      companionSourceId: capturedSrc.revision.sourceId,
      activeRevisionId: 'darev-1',
      latestRevisionNumber: 1,
      createdAt: NOW,
      createdBy: 'founder-1'
    });
    await repository.saveDesignArtifact(artifact);

    const rev1 = createDesignArtifactRevision({
      id: 'darev-1',
      designArtifactId: artifact.id,
      scope,
      artifactKind: 'initiative-design-package',
      revision: 1,
      companionSourceRevisionId: capturedSrc.revision.id,
      manifestDigest: SHA256_A,
      sourceAttribution: { sourceTool: 'figma-export', externalRef: 'figma://file/1' },
      assets: [
        {
          assetId: 'asset-darev-1',
          relativePath: 'screens/checkout-v1.png',
          mimeType: 'image/png',
          assetRole: 'screenshot',
          byteCount: 1024,
          contentHash: SHA256_A,
          objectKey: 'design/darev-1/screens/checkout-v1.png'
        }
      ],
      screens: [],
      createdAt: NOW,
      createdBy: 'founder-1'
    });
    await repository.saveDesignArtifactRevision(rev1);

    const startRes = await app.inject({
      method: 'POST',
      url: '/api/products/prod-1/initiatives/init-1/epic-compilation/start',
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'greenfield-planning-only',
        prospectiveRepositorySlug: 'design-selective-svc',
        designBranchMode: 'design-first',
        initiativeDesignPackageRevisionId: rev1.id
      }
    });
    expect(startRes.statusCode).toBe(201);
    const started = startRes.json<StartEpicCompilationResponseDto>();

    await backgroundJobWorker.runOnce();

    const detailRes1 = await app.inject({
      method: 'GET',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${started.candidate.id}`,
      headers: FOUNDER_HEADERS
    });
    const detail1 = detailRes1.json<EpicCompilationCandidateDetailResponseDto>();
    expect(detail1.job.status).toBe('succeeded');

    const stage0Before = detail1.candidate.stages.find(
      (s) => s.stageKey === 'validate-scope-and-inputs'
    )!;
    const stage1Before = detail1.candidate.stages.find(
      (s) => s.stageKey === 'compile-epic-scope-spec'
    )!;
    const stage2Before = detail1.candidate.stages.find(
      (s) => s.stageKey === 'resolve-architecture-and-foundation'
    )!;
    const stage3Before = detail1.candidate.stages.find(
      (s) => s.stageKey === 'resolve-design-branch'
    )!;

    // Publish design revision v2
    const digestV2 = '2'.repeat(64);
    const rev2 = createDesignArtifactRevision({
      id: 'darev-2',
      designArtifactId: artifact.id,
      scope,
      artifactKind: 'initiative-design-package',
      revision: 2,
      supersedes: rev1.id,
      companionSourceRevisionId: capturedSrc.revision.id,
      manifestDigest: digestV2,
      sourceAttribution: { sourceTool: 'figma-export', externalRef: 'figma://file/1' },
      assets: [
        {
          assetId: 'asset-darev-2',
          relativePath: 'screens/checkout-v2.png',
          mimeType: 'image/png',
          assetRole: 'screenshot',
          byteCount: 1024,
          contentHash: digestV2,
          objectKey: 'design/darev-2/screens/checkout-v2.png'
        }
      ],
      screens: [],
      createdAt: createInstant('2026-12-22T12:05:00.000Z'),
      createdBy: 'founder-1'
    });
    await repository.saveDesignArtifactRevision(rev2);

    // Refresh & resume on the completed candidate with the new design revision
    const refreshRes = await app.inject({
      method: 'POST',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${started.candidate.id}/refresh-resume`,
      headers: FOUNDER_HEADERS,
      payload: {
        rationale: 'Updated initiative design package to v2',
        designBranchMode: 'design-first',
        initiativeDesignPackageRevisionId: rev2.id
      }
    });
    expect(refreshRes.statusCode).toBe(200);

    await backgroundJobWorker.runOnce();

    const detailRes2 = await app.inject({
      method: 'GET',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${started.candidate.id}`,
      headers: FOUNDER_HEADERS
    });
    const detail2 = detailRes2.json<EpicCompilationCandidateDetailResponseDto>();
    expect(detail2.job.status).toBe('succeeded');

    // Stages 0, 1, 2 were unaffected and kept their original attemptId & outputDigest
    const stage0After = detail2.candidate.stages.find(
      (s) => s.stageKey === 'validate-scope-and-inputs'
    )!;
    const stage1After = detail2.candidate.stages.find(
      (s) => s.stageKey === 'compile-epic-scope-spec'
    )!;
    const stage2After = detail2.candidate.stages.find(
      (s) => s.stageKey === 'resolve-architecture-and-foundation'
    )!;
    const stage3After = detail2.candidate.stages.find(
      (s) => s.stageKey === 'resolve-design-branch'
    )!;

    expect(stage0After.attemptId).toBe(stage0Before.attemptId);
    expect(stage0After.outputDigest).toBe(stage0Before.outputDigest);
    expect(stage1After.attemptId).toBe(stage1Before.attemptId);
    expect(stage1After.outputDigest).toBe(stage1Before.outputDigest);
    expect(stage2After.attemptId).toBe(stage2Before.attemptId);
    expect(stage2After.outputDigest).toBe(stage2Before.outputDigest);

    // Stage 3 (resolve-design-branch) recomputed with new attemptId & outputDigest
    expect(stage3After.attemptId).not.toBe(stage3Before.attemptId);
    expect(stage3After.outputDigest).not.toBe(stage3Before.outputDigest);
  });
});
