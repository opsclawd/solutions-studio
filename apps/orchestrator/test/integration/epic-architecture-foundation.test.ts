import { afterEach, describe, expect, it } from 'vitest';
import type {
  ApproveEpicArchitectureFoundationResponseDto,
  ArchitectureFoundationExportBundleDto,
  CompileEpicArchitectureFoundationResponseDto,
  EpicCompilationCandidateDetailResponseDto,
  GetEpicArchitectureFoundationResponseDto,
  RecordGreenfieldSeedEvidenceResponseDto,
  StartEpicCompilationResponseDto
} from '@solutions-studio/contracts';
import {
  createActorId,
  getArchitecturePolicyProfileTemplate,
  createAuthenticatedActor,
  createInitiative,
  createInitiativeId,
  createInstant,
  createProduct,
  createProductId,
  createRegisteredRepository,
  createRepositoryContextSnapshot,
  createRequirementRevision,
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
const SHA1_B = 'b'.repeat(40);
const SHA256_A = '1'.repeat(64);
const SHA256_B = '2'.repeat(64);
const FOUNDER_HEADERS = { authorization: 'Bearer founder-token', 'x-product-id': 'prod-1' };
const AGENT_HEADERS = { authorization: 'Bearer agent-token', 'x-product-id': 'prod-1' };

function validGateRunEvidence() {
  return {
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
  };
}

describe('Epic architecture foundation & bootstrap integration (#182)', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  async function setupServer(
    profileKind:
      | 'clean-architecture-pragmatic-ddd-modular-monolith'
      | 'lightweight-layered'
      | 'custom' = 'clean-architecture-pragmatic-ddd-modular-monolith'
  ) {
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
        if (token === 'Bearer agent-token' || token === 'agent-token') {
          return createAuthenticatedActor({
            id: createActorId('agent-1'),
            name: 'Automation Agent',
            actorType: 'agent',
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
    cleanups.push(async () => {
      await composed.app.close();
      await db.close();
    });

    const productId = createProductId('prod-1');
    const initiativeId = createInitiativeId('init-1');
    await composed.repository.saveProduct(
      createProduct({
        id: productId,
        slug: 'prod-1',
        name: 'Product 1',
        createdBy: 'founder-1',
        createdAt: NOW
      })
    );
    await composed.repository.saveInitiative(
      createInitiative({
        id: initiativeId,
        productId,
        slug: 'init-1',
        name: 'Initiative 1',
        createdBy: 'founder-1',
        createdAt: NOW
      })
    );

    const scope = { kind: 'initiative' as const, productId, initiativeId };
    const captured = await composed.repository.captureSourceRevision({
      sourceId: createSourceId('src-1'),
      sourceType: 'knowledge-document',
      markdownText: '# PRD\nFounder manages invoices and payments with rollback recovery.',
      capturedAt: NOW,
      actorId: createActorId('founder-1'),
      scope,
      title: 'PRD.md'
    });

    const reqRev = createRequirementRevision({
      id: 'reqrev-1' as never,
      requirementId: 'REQ-1' as never,
      revision: 1,
      statement: 'Authorized founder creates invoice with atomic state transitions.',
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      evidence: [{ sourceRevisionId: captured.revision.id, locator: 'line:1' as never }],
      actorId: createActorId('founder-1'),
      scope
    });
    await composed.repository.saveRequirementRevision(reqRev);
    await composed.repository.appendReconciliationRecord({
      id: 'rec-req-1',
      entityType: 'requirement',
      entityId: reqRev.requirementId,
      requirementRevisionId: reqRev.id,
      action: 'ACCEPT',
      previousReviewState: undefined,
      newReviewState: 'ACCEPTED',
      rationale: 'Founder accepted initial requirement',
      recordedAt: NOW,
      actorId: createActorId('founder-1'),
      scope
    });

    const baseline = createRequirementsBaseline({
      id: createRequirementsBaselineId('base-1'),
      requirements: [reqRev],
      policyConstraints: [],
      createdBy: createReviewerId('founder-1'),
      createdAt: NOW,
      scope
    });
    await composed.repository.saveRequirementsBaseline(baseline, [reqRev.id]);

    const policyCreateRes = await composed.app.inject({
      method: 'POST',
      url: `/api/products/${productId}/architecture-policies`,
      headers: FOUNDER_HEADERS,
      payload: {
        slug: 'default-arch-policy',
        name: 'Default Architecture Policy',
        profileKind
      }
    });
    expect(policyCreateRes.statusCode).toBe(201);
    const createdPolicy = policyCreateRes.json();
    const policyApproveRes = await composed.app.inject({
      method: 'POST',
      url: `/api/products/${productId}/architecture-policies/${createdPolicy.policy.id}/revisions/${createdPolicy.revision.id}/approve`,
      headers: FOUNDER_HEADERS,
      payload: {
        rationale: 'Approved baseline product architecture policy'
      }
    });
    expect(policyApproveRes.statusCode).toBe(200);

    return {
      ...composed,
      jobRepository: new PostgresBackgroundJobRepository(db),
      productId,
      initiativeId,
      scope,
      policyId: createdPolicy.policy.id as string,
      policyRevisionId: createdPolicy.revision.id as string
    };
  }

  async function seedVerifiedRepo(
    ctx: Awaited<ReturnType<typeof setupServer>>,
    opts: {
      repoId: string;
      slug: string;
      snapshotId: string;
      commitSha: string;
      manifestDigest: string;
      sequenceNumber?: number;
      refreshStatus?: 'VERIFIED' | 'PENDING' | 'FAILED';
      files?: readonly string[];
    }
  ) {
    const repo = createRegisteredRepository({
      id: opts.repoId,
      productId: ctx.productId,
      repositorySlug: `org/${opts.slug}`,
      provider: 'github',
      defaultBranch: 'main',
      status: 'ACTIVE',
      refreshStatus: opts.refreshStatus ?? 'VERIFIED',
      ...(opts.refreshStatus === undefined || opts.refreshStatus === 'VERIFIED'
        ? { lastObservedCommitSha: opts.commitSha }
        : {}),
      registeredBy: 'founder-1',
      registeredAt: NOW
    });
    const existingRepo = await ctx.repository.getRegisteredRepository(repo.id, ctx.productId);
    if (existingRepo) {
      await ctx.repository.updateRegisteredRepository(repo);
    } else {
      await ctx.repository.saveRegisteredRepository(repo);
    }

    if ((opts.refreshStatus ?? 'VERIFIED') === 'VERIFIED') {
      const files = (
        opts.files ?? [
          'package.json',
          'pnpm-lock.yaml',
          '.dependency-cruiser.cjs',
          '.ai-orchestrator.json',
          'src/index.ts',
          'test/domain.test.ts'
        ]
      ).map((filePath) => ({
        path: filePath,
        blobSha: SHA1_A,
        contentHash: SHA256_A,
        byteCount: 120,
        lineCount: 10,
        category: (filePath.includes('test') ? 'test' : 'other') as 'test' | 'other',
        untrusted: true as const
      }));
      const snapshot = createRepositoryContextSnapshot({
        id: opts.snapshotId,
        productId: ctx.productId,
        repositoryId: repo.id,
        provider: 'github',
        repositorySlug: `org/${opts.slug}`,
        branch: 'main',
        commitSha: opts.commitSha,
        sequenceNumber: opts.sequenceNumber ?? 1,
        manifest: {
          commitSha: opts.commitSha,
          selectionPolicyVersion: '1.0',
          treeEntryCount: files.length,
          treeTruncated: false,
          omittedSecretPathCount: 0,
          collectedFiles: files,
          omissions: [],
          totalBytesRead: files.length * 120,
          bounds: {
            maxTreeEntries: 100,
            maxFiles: 40,
            maxFileBytes: 10000,
            maxTotalBytes: 100000,
            maxTrackerItems: 100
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
        manifestDigest: opts.manifestDigest,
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
        },
        capturedAt: NOW,
        capturedBy: 'founder-1'
      });
      await ctx.repository.saveRepositoryContextSnapshot(snapshot);
    }
    return repo;
  }

  it('compiles and approves unseeded greenfield foundation as planning-only with portable Markdown export and separated work plan', async () => {
    const ctx = await setupServer();

    const startRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/start`,
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'greenfield-planning-only',
        prospectiveRepositorySlug: 'billing-greenfield',
        designBranchMode: 'no-design'
      }
    });
    expect(startRes.statusCode).toBe(201);
    const { candidate } = startRes.json() as StartEpicCompilationResponseDto;

    const compileRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${candidate.id}/architecture-foundation/compile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(compileRes.statusCode).toBe(201);
    const compiled = compileRes.json() as CompileEpicArchitectureFoundationResponseDto;
    expect(compiled.foundationRevision.planningMode).toBe('greenfield-foundation');
    expect(compiled.foundationRevision.pinnedInputs.targetContext.repoEvidenceState).toBe(
      'declared-unseeded-empty'
    );
    expect(compiled.foundationRevision.pinnedInputs.targetContext.commitSha).toBeUndefined();
    expect(compiled.foundationRevision.bootstrapSpecification.applicable).toBe(true);
    expect(
      compiled.foundationRevision.bootstrapSpecification.checklistItems.every(
        (item) =>
          item.executionOwner === 'operator-manual-outside-studio' &&
          item.executableInSdlcGraph === false
      )
    ).toBe(true);
    expect(
      compiled.foundationRevision.foundationWorkPlan.executableFoundationStories.every(
        (s) => s.postSeedOnly === true
      )
    ).toBe(true);

    // Non-human actor cannot approve foundation
    const agentApproveRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${candidate.id}/architecture-foundation/revisions/${compiled.foundationRevision.id}/approve`,
      headers: AGENT_HEADERS,
      payload: { rationale: 'Agent attempt' }
    });
    expect(agentApproveRes.statusCode).toBe(403);

    // Human founder approves foundation -> candidate readiness is planning-only, never execution-ready
    const approveRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${candidate.id}/architecture-foundation/revisions/${compiled.foundationRevision.id}/approve`,
      headers: FOUNDER_HEADERS,
      payload: { rationale: 'Approved unseeded greenfield foundation' }
    });
    expect(approveRes.statusCode).toBe(200);
    const approved = approveRes.json() as ApproveEpicArchitectureFoundationResponseDto;
    expect(approved.foundationRevision.status).toBe('APPROVED');
    expect(approved.foundationRevision.authorityClassification).toBe('founder-approved-foundation');
    expect(approved.candidate?.readiness.isExecutionReady).toBe(false);
    expect(approved.candidate?.readiness.blockers.map((b) => b.code)).toContain(
      'UNSEEDED_GREENFIELD_TARGET'
    );

    // Portable Markdown export succeeds with PLANNING-ONLY watermark
    const exportRes = await ctx.app.inject({
      method: 'GET',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${candidate.id}/architecture-foundation/revisions/${compiled.foundationRevision.id}/export`,
      headers: FOUNDER_HEADERS
    });
    expect(exportRes.statusCode).toBe(200);
    const bundle = exportRes.json() as ArchitectureFoundationExportBundleDto;
    expect(bundle.isPlanningOnly).toBe(true);
    expect(bundle.watermark).toContain('PLANNING-ONLY');
    expect(bundle.files.some((f) => f.path === 'architecture/bootstrap-checklist.md')).toBe(true);

    // Idempotent recompile reuses existing revision when inputs are unchanged
    const recompileRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${candidate.id}/architecture-foundation/compile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(recompileRes.statusCode).toBe(200);
    const recompiled = recompileRes.json() as CompileEpicArchitectureFoundationResponseDto;
    expect(recompiled.reusedExisting).toBe(true);
    expect(recompiled.foundationRevision.id).toBe(compiled.foundationRevision.id);
  });

  it('enforces no-bypass seed reconciliation, greenfield-seeded policy continuity, and AC-83 commit drift detection', async () => {
    const ctx = await setupServer('clean-architecture-pragmatic-ddd-modular-monolith');

    const startRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/start`,
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'greenfield-planning-only',
        prospectiveRepositorySlug: 'billing-greenfield',
        designBranchMode: 'no-design'
      }
    });
    const { candidate } = startRes.json() as StartEpicCompilationResponseDto;

    await seedVerifiedRepo(ctx, {
      repoId: 'repo-green-1',
      slug: 'billing-greenfield',
      snapshotId: 'rsnap-1',
      commitSha: SHA1_A,
      manifestDigest: SHA256_A
    });

    // Run worker once so job advances out of initial 'queued' state before refresh-resume
    await ctx.backgroundJobWorker.runOnce();

    // No-bypass: attaching repo via refresh-resume without persisted GreenfieldSeedEvidence stays registered-unseeded
    const unseededRefreshRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${candidate.id}/refresh-resume`,
      headers: FOUNDER_HEADERS,
      payload: {
        rationale: 'Attach registered repo without seed evidence',
        repositoryId: 'repo-green-1'
      }
    });
    expect(unseededRefreshRes.statusCode).toBe(200);
    expect(unseededRefreshRes.json().candidate.inputManifest.target.targetStatus).toBe(
      'registered-unseeded'
    );

    // No-bypass: transitionGreenfieldToRegistered without persisted GreenfieldSeedEvidence is rejected
    const bypassRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${candidate.id}/refresh-resume`,
      headers: FOUNDER_HEADERS,
      payload: {
        rationale: 'Attempt bypass transition',
        repositoryId: 'repo-green-1',
        transitionGreenfieldToRegistered: true
      }
    });
    expect(bypassRes.statusCode).toBeGreaterThanOrEqual(400);

    // Adversarial: vacuous seed evidence (0 tests) is rejected
    const vacuousSeedRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${candidate.id}/seed-evidence`,
      headers: FOUNDER_HEADERS,
      payload: {
        repositoryId: 'repo-green-1',
        gateRunEvidence: {
          ...validGateRunEvidence(),
          test: { configured: true, passed: true, executedTestCount: 0 }
        },
        ciWorkflowConfigured: true,
        ciRequiredCheckName: 'ci / verify',
        branchProtectionConfigured: true,
        requiredSdlcLabelsPresent: true,
        cleanWorkingTreeVerified: true,
        repositoryRegisteredInSdlc: true
      }
    });
    expect(vacuousSeedRes.statusCode).toBeGreaterThanOrEqual(400);

    // Record valid non-vacuous seed evidence for SHA1_A
    const seedRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${candidate.id}/seed-evidence`,
      headers: FOUNDER_HEADERS,
      payload: {
        repositoryId: 'repo-green-1',
        gateRunEvidence: validGateRunEvidence(),
        ciWorkflowConfigured: true,
        ciRequiredCheckName: 'ci / verify',
        branchProtectionConfigured: true,
        requiredSdlcLabelsPresent: true,
        cleanWorkingTreeVerified: true,
        repositoryRegisteredInSdlc: true,
        evidenceLimitations: 'CI/branch protection attested by operator.'
      }
    });
    expect(seedRes.statusCode).toBe(201);
    const seedBody = seedRes.json() as RecordGreenfieldSeedEvidenceResponseDto;
    expect(seedBody.seedEvidence.observedFacts.commitSha).toBe(SHA1_A);

    // Advance re-queued job before transitioning to registered-execution
    await ctx.backgroundJobWorker.runOnce();

    // Transition to registered-execution with architectureOrigin: 'greenfield-seeded'
    const transitionRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${candidate.id}/refresh-resume`,
      headers: FOUNDER_HEADERS,
      payload: {
        rationale: 'Reconcile verified greenfield seed',
        repositoryId: 'repo-green-1',
        transitionGreenfieldToRegistered: true
      }
    });
    expect(transitionRes.statusCode).toBe(200);
    const transitionedCandidate = transitionRes.json().candidate;
    expect(transitionedCandidate.inputManifest.target.mode).toBe('registered-execution');
    expect(transitionedCandidate.inputManifest.target.architectureOrigin).toBe('greenfield-seeded');
    expect(transitionedCandidate.inputManifest.target.verifiedSeedEvidenceRef?.seedEvidenceId).toBe(
      seedBody.seedEvidence.id
    );
    // Greenfield-only policy remains applicable (no INAPPLICABLE_ARCHITECTURE_POLICY)
    expect(
      transitionedCandidate.readiness.blockers.map((b: { code: string }) => b.code)
    ).not.toContain('INAPPLICABLE_ARCHITECTURE_POLICY');

    // AC-83: Commit/snapshot drift emits BOTH STALE_REPOSITORY_SNAPSHOT and GREENFIELD_SEED_EVIDENCE_UNVERIFIED
    await seedVerifiedRepo(ctx, {
      repoId: 'repo-green-1',
      slug: 'billing-greenfield',
      snapshotId: 'rsnap-2',
      commitSha: SHA1_B,
      manifestDigest: SHA256_B,
      sequenceNumber: 2
    });

    const driftedDetailRes = await ctx.app.inject({
      method: 'GET',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${candidate.id}`,
      headers: FOUNDER_HEADERS
    });
    expect(driftedDetailRes.statusCode).toBe(200);
    const driftedDetail = driftedDetailRes.json() as EpicCompilationCandidateDetailResponseDto;
    const driftedCodes = driftedDetail.candidate.readiness.blockers.map((b) => b.code);
    expect(driftedCodes).toContain('STALE_REPOSITORY_SNAPSHOT');
    expect(driftedCodes).toContain('GREENFIELD_SEED_EVIDENCE_UNVERIFIED');

    // F-1859793f: Refreshing seeded greenfield candidate BEFORE recording new seed evidence fails closed
    const driftRefreshFailRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${candidate.id}/refresh-resume`,
      headers: FOUNDER_HEADERS,
      payload: { rationale: 'Refresh without new commit seed evidence' }
    });
    expect(driftRefreshFailRes.statusCode).toBeGreaterThanOrEqual(400);

    // Record new seed evidence for SHA1_B and refresh -> preserves greenfield-seeded origin & updates ref
    const seed2Res = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${candidate.id}/seed-evidence`,
      headers: FOUNDER_HEADERS,
      payload: {
        repositoryId: 'repo-green-1',
        gateRunEvidence: validGateRunEvidence(),
        ciWorkflowConfigured: true,
        ciRequiredCheckName: 'ci / verify',
        branchProtectionConfigured: true,
        requiredSdlcLabelsPresent: true,
        cleanWorkingTreeVerified: true,
        repositoryRegisteredInSdlc: true
      }
    });
    expect(seed2Res.statusCode).toBe(201);

    // Advance re-queued job before reconciling new commit seed evidence
    await ctx.backgroundJobWorker.runOnce();

    const driftRefreshOkRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${candidate.id}/refresh-resume`,
      headers: FOUNDER_HEADERS,
      payload: { rationale: 'Reconcile new commit seed evidence' }
    });
    expect(driftRefreshOkRes.statusCode).toBe(200);
    const reconciled = driftRefreshOkRes.json().candidate;
    expect(reconciled.inputManifest.target.architectureOrigin).toBe('greenfield-seeded');
    expect(reconciled.inputManifest.target.commitSha).toBe(SHA1_B);
    expect(reconciled.inputManifest.target.verifiedSeedEvidenceRef?.seedEvidenceId).toBe(
      seed2Res.json().seedEvidence.id
    );
    const reconciledCodes = reconciled.readiness.blockers.map((b: { code: string }) => b.code);
    expect(reconciledCodes).not.toContain('STALE_REPOSITORY_SNAPSHOT');
    expect(reconciledCodes).not.toContain('GREENFIELD_SEED_EVIDENCE_UNVERIFIED');
  });

  it('never coerces missing/inaccessible brownfield repo to greenfield and supports brownfield delta', async () => {
    const ctx = await setupServer('custom');

    await seedVerifiedRepo(ctx, {
      repoId: 'repo-pending',
      slug: 'pending-repo',
      snapshotId: 'rsnap-p',
      commitSha: SHA1_A,
      manifestDigest: SHA256_A,
      refreshStatus: 'PENDING'
    });

    const pendingStartRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/start`,
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'registered-execution',
        repositoryId: 'repo-pending',
        designBranchMode: 'no-design'
      }
    });
    expect(pendingStartRes.statusCode).toBe(201);
    const pendingStarted = pendingStartRes.json() as StartEpicCompilationResponseDto;
    expect(pendingStarted.candidate.inputManifest.target.mode).toBe('registered-execution');
    expect(pendingStarted.candidate.inputManifest.target.targetStatus).toBe('blocked-unknown');
    expect(pendingStarted.candidate.readiness.status).toBe('blocked');

    const pendingCompileRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${pendingStarted.candidate.id}/architecture-foundation/compile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(pendingCompileRes.statusCode).toBeGreaterThanOrEqual(400);

    // Cancel blocked candidate before starting verified brownfield candidate on the same initiative
    const cancelPendingRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${pendingStarted.candidate.id}/cancel`,
      headers: FOUNDER_HEADERS,
      payload: { rationale: 'Cancel blocked pending-repo candidate' }
    });
    expect(cancelPendingRes.statusCode).toBe(200);

    await seedVerifiedRepo(ctx, {
      repoId: 'repo-brown',
      slug: 'brown-repo',
      snapshotId: 'rsnap-brown',
      commitSha: SHA1_A,
      manifestDigest: SHA256_A
    });

    const brownStartRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/start`,
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'registered-execution',
        repositoryId: 'repo-brown',
        designBranchMode: 'no-design'
      }
    });
    expect(brownStartRes.statusCode).toBe(201);
    const { candidate } = brownStartRes.json() as StartEpicCompilationResponseDto;

    const compileRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${candidate.id}/architecture-foundation/compile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(compileRes.statusCode).toBe(201);
    const compiled = compileRes.json() as CompileEpicArchitectureFoundationResponseDto;
    expect(compiled.foundationRevision.planningMode).toBe('brownfield-delta');
    expect(compiled.foundationRevision.bootstrapSpecification.applicable).toBe(false);
    expect(compiled.foundationRevision.brownfieldDelta?.observedSnapshotRef.commitSha).toBe(SHA1_A);
  });

  it('uses lightweight CRUD model without tactical DDD aggregates for lightweight-layered policy and detects policy staleness', async () => {
    const ctx = await setupServer('lightweight-layered');

    const startRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/start`,
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'greenfield-planning-only',
        prospectiveRepositorySlug: 'crud-app',
        designBranchMode: 'no-design'
      }
    });
    const { candidate } = startRes.json() as StartEpicCompilationResponseDto;

    const compileRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${candidate.id}/architecture-foundation/compile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(compileRes.statusCode).toBe(201);
    const compiled = compileRes.json() as CompileEpicArchitectureFoundationResponseDto;
    expect(compiled.foundationRevision.modelingProfile).toBe('lightweight-crud-layered');
    expect(compiled.foundationRevision.domainModel.aggregates).toHaveLength(0);
    expect(compiled.foundationRevision.modelingSizingRationale.length).toBeGreaterThan(10);

    // Policy revision update marks foundation stale without overwriting history
    const rev2Res = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/architecture-policies/${ctx.policyId}/revisions`,
      headers: FOUNDER_HEADERS,
      payload: {
        profileKind: 'clean-architecture-pragmatic-ddd-modular-monolith',
        specification: getArchitecturePolicyProfileTemplate(
          'clean-architecture-pragmatic-ddd-modular-monolith'
        ).defaultSpecification,
        rationale: 'Upgrade policy'
      }
    });
    expect(rev2Res.statusCode).toBe(201);
    const rev2 = rev2Res.json().revision;
    const approveRev2 = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/architecture-policies/${ctx.policyId}/revisions/${rev2.id}/approve`,
      headers: FOUNDER_HEADERS,
      payload: { rationale: 'Upgrade to pragmatic DDD' }
    });
    expect(approveRev2.statusCode).toBe(200);

    const getRes = await ctx.app.inject({
      method: 'GET',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${candidate.id}/architecture-foundation`,
      headers: FOUNDER_HEADERS
    });
    expect(getRes.statusCode).toBe(200);
    const fetched = getRes.json() as GetEpicArchitectureFoundationResponseDto;
    expect(fetched.staleness?.isStale).toBe(true);
    expect(fetched.readiness?.isReadyForApproval).toBe(false);
    expect(fetched.revisions).toHaveLength(1);
  });

  it('enforces product isolation and executes stage 2 in BackgroundJobWorker', async () => {
    const ctx = await setupServer();

    const startRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/start`,
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'greenfield-planning-only',
        prospectiveRepositorySlug: 'isolated-green',
        designBranchMode: 'no-design'
      }
    });
    const { candidate } = startRes.json() as StartEpicCompilationResponseDto;

    // Cross-product isolation
    const crossProductRes = await ctx.app.inject({
      method: 'GET',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${candidate.id}/architecture-foundation`,
      headers: { authorization: 'Bearer founder-token', 'x-product-id': 'prod-other' }
    });
    expect(crossProductRes.statusCode).toBe(400);

    // Run background job worker through stages
    await ctx.backgroundJobWorker.runOnce();

    const detailRes = await ctx.app.inject({
      method: 'GET',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${candidate.id}`,
      headers: FOUNDER_HEADERS
    });
    expect(detailRes.statusCode).toBe(200);
    const detail = detailRes.json() as EpicCompilationCandidateDetailResponseDto;
    expect(detail.latestArchitectureFoundation).toBeDefined();
    const stage2 = detail.candidate.stages.find(
      (s) => s.stageKey === 'resolve-architecture-and-foundation'
    );
    expect(stage2?.status).toBe('completed');
    expect(stage2?.resultRefs.some((r) => r.kind === 'epic-architecture-foundation')).toBe(true);
  });
});
