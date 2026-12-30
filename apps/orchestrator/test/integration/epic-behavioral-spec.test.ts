import { afterEach, describe, expect, it } from 'vitest';
import type {
  ApproveEpicBehavioralSpecResponseDto,
  CompileEpicBehavioralSpecResponseDto,
  EpicCompilationCandidateDetailResponseDto,
  GetEpicBehavioralSpecResponseDto,
  StartEpicCompilationResponseDto
} from '@solutions-studio/contracts';
import {
  createActorId,
  createAuthenticatedActor,
  createBackgroundJob,
  createConfirmedDesignObservation,
  createDesignArtifact,
  createDesignArtifactRevision,
  createDesignArtifactRevisionId,
  createDiscoverySession,
  createDiscoverySessionId,
  createInitiative,
  createInitiativeId,
  createInstant,
  createJobInputManifest,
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
const FOUNDER_HEADERS = { authorization: 'Bearer founder-token', 'x-product-id': 'prod-1' };
const VIEWER_HEADERS = { authorization: 'Bearer viewer-token', 'x-product-id': 'prod-1' };

describe('Epic behavioral specification integration (#140)', () => {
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
        if (token === 'Bearer viewer-token' || token === 'viewer-token') {
          return createAuthenticatedActor({
            id: createActorId('viewer-1'),
            name: 'Viewer',
            actorType: 'human',
            capabilities: ['product:manage']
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
      markdownText: '# PRD\nFounder creates orders with error recovery.',
      capturedAt: NOW,
      actorId: createActorId('founder-1'),
      scope,
      title: 'PRD.md'
    });

    const reqRev = createRequirementRevision({
      id: 'reqrev-1' as never,
      requirementId: 'REQ-1' as never,
      revision: 1,
      statement: 'Authorized founder creates order with rollback recovery on failure.',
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
        profileKind: 'clean-architecture-pragmatic-ddd-modular-monolith'
      }
    });
    expect(policyCreateRes.statusCode).toBe(201);
    const createdPolicy = policyCreateRes.json();
    const policyApproveRes = await composed.app.inject({
      method: 'POST',
      url: `/api/products/${productId}/architecture-policies/${createdPolicy.policy.id}/revisions/${createdPolicy.revision.id}/approve`,
      headers: FOUNDER_HEADERS,
      payload: {
        rationale: 'Approved baseline product architecture policy for behavioral spec tests'
      }
    });
    expect(policyApproveRes.statusCode).toBe(200);

    return {
      ...composed,
      jobRepository: new PostgresBackgroundJobRepository(db),
      productId,
      initiativeId,
      scope,
      reqRev,
      baseline,
      srcRev: captured.revision
    };
  }

  it('compiles and approves greenfield planning-only behavioral spec while keeping execution gated', async () => {
    const { app, backgroundJobWorker, productId, initiativeId } = await setupServer();

    const startRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/start`,
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'greenfield-planning-only',
        prospectiveRepositorySlug: 'greenfield-orders',
        approvedBaselineId: 'base-1',
        designBranchMode: 'no-design'
      }
    });
    expect(startRes.statusCode).toBe(201);
    const started = startRes.json<StartEpicCompilationResponseDto>();

    const compileRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}/behavioral-spec/compile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(compileRes.statusCode).toBe(201);
    const compiled = compileRes.json<CompileEpicBehavioralSpecResponseDto>();
    expect(compiled.specRevision.planningMode).toBe('greenfield-planning-only');
    expect(compiled.specRevision.targetContext.hasObservedImplementation).toBe(false);
    expect(compiled.specRevision.uiContext.uiApplicability).toBe('not-applicable');
    expect(compiled.specRevision.sections).toHaveLength(10);
    expect(compiled.specRevision.authorityClassification).toBe('proposed-specification');
    expect(compiled.readiness.isReadyForApproval).toBe(true);

    // Non-reconcile viewer cannot approve
    const forbiddenRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}/behavioral-spec/revisions/${compiled.specRevision.id}/approve`,
      headers: VIEWER_HEADERS,
      payload: { rationale: 'Try approve' }
    });
    expect(forbiddenRes.statusCode).toBe(403);

    // Founder approves
    const approveRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}/behavioral-spec/revisions/${compiled.specRevision.id}/approve`,
      headers: FOUNDER_HEADERS,
      payload: { rationale: 'Approved for greenfield planning' }
    });
    expect(approveRes.statusCode).toBe(200);
    const approved = approveRes.json<ApproveEpicBehavioralSpecResponseDto>();
    expect(approved.specRevision.status).toBe('APPROVED');
    expect(approved.specRevision.authorityClassification).toBe('founder-approved-specification');
    expect(approved.frozenBaselineId).toBe('base-1');

    // Compile and approve architecture foundation so greenfield candidate reaches planning-only
    const foundationCompileRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}/architecture-foundation/compile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(foundationCompileRes.statusCode).toBe(201);
    const compiledFoundation = foundationCompileRes.json();
    const foundationApproveRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}/architecture-foundation/revisions/${compiledFoundation.foundationRevision.id}/approve`,
      headers: FOUNDER_HEADERS,
      payload: { rationale: 'Approved greenfield architecture foundation' }
    });
    expect(foundationApproveRes.statusCode).toBe(200);

    // Compile and approve shared solution design so greenfield candidate reaches planning-only
    const designCompileRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}/shared-solution-design/compile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(designCompileRes.statusCode).toBe(200);
    const compiledDesign = designCompileRes.json();
    const designApproveRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}/shared-solution-design/revisions/${compiledDesign.designRevision.id}/approve`,
      headers: FOUNDER_HEADERS,
      payload: { rationale: 'Approved greenfield shared solution design' }
    });
    expect(designApproveRes.statusCode).toBe(200);

    // Compile and approve conditional artifact plan so greenfield candidate reaches planning-only
    const capCompileRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}/conditional-artifacts/compile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(capCompileRes.statusCode).toBe(200);
    const compiledCap = capCompileRes.json();
    const capApproveRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}/conditional-artifacts/revisions/${compiledCap.planRevision.id}/approve`,
      headers: FOUNDER_HEADERS,
      payload: { rationale: 'Approved greenfield conditional artifact plan' }
    });
    expect(capApproveRes.statusCode).toBe(200);

    // Compile and approve story set so greenfield candidate reaches planning-only
    const storySetCompileRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}/story-set/compile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(storySetCompileRes.statusCode).toBe(200);
    const compiledStorySet = storySetCompileRes.json();
    const storySetApproveRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}/story-set/revisions/${compiledStorySet.storySetRevision.id}/approve`,
      headers: FOUNDER_HEADERS,
      payload: {
        expectedStorySetContentDigest: compiledStorySet.storySetRevision.storySetContentDigest,
        rationale: 'Approved greenfield story set'
      }
    });
    expect(storySetApproveRes.statusCode).toBe(200);

    // Run compilation worker to complete all stages for the greenfield candidate
    await backgroundJobWorker.runOnce();

    // Candidate remains planning-only (execution gated)
    const detailRes = await app.inject({
      method: 'GET',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}`,
      headers: FOUNDER_HEADERS
    });
    const detail = detailRes.json<EpicCompilationCandidateDetailResponseDto>();
    expect(detail.candidate.readiness.status).toBe('planning-only');
    expect(detail.latestBehavioralSpec?.status).toBe('APPROVED');
  });

  it('compiles brownfield delta spec, marks stale on snapshot change, and freezes successor baseline B2 without post-approval staleness', async () => {
    const { app, repository, productId, initiativeId, scope, reqRev, srcRev } = await setupServer();

    const repo = createRegisteredRepository({
      id: 'repo-1',
      productId,
      repositorySlug: 'acme/orders',
      provider: 'github',
      defaultBranch: 'main',
      status: 'ACTIVE',
      refreshStatus: 'VERIFIED',
      lastObservedCommitSha: SHA1_A,
      registeredBy: 'founder-1',
      registeredAt: NOW
    });
    await repository.saveRegisteredRepository(repo);
    const snap1 = createRepositoryContextSnapshot({
      id: 'snap-1',
      productId,
      repositoryId: repo.id,
      provider: 'github',
      repositorySlug: 'acme/orders',
      commitSha: SHA1_A,
      branch: 'main',
      sequenceNumber: 1,
      manifest: {
        commitSha: SHA1_A,
        selectionPolicyVersion: '1.0',
        treeEntryCount: 1,
        treeTruncated: false,
        omittedSecretPathCount: 0,
        collectedFiles: [],
        omissions: [],
        totalBytesRead: 0,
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
      },
      capturedBy: 'founder-1',
      capturedAt: NOW
    });
    await repository.saveRepositoryContextSnapshot(snap1);

    const startRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/start`,
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'registered-execution',
        repositoryId: repo.id,
        approvedBaselineId: 'base-1',
        designBranchMode: 'no-design'
      }
    });
    const started = startRes.json<StartEpicCompilationResponseDto>();

    const compile1 = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}/behavioral-spec/compile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    const spec1 = compile1.json<CompileEpicBehavioralSpecResponseDto>();
    expect(spec1.specRevision.planningMode).toBe('brownfield-delta');
    expect(spec1.specRevision.baselineResolution.mode).toBe('reused-existing');

    // Update REQ-1 to rev 2 -> pending-successor
    const reqRev2 = createRequirementRevision({
      id: 'reqrev-2' as never,
      requirementId: 'REQ-1' as never,
      revision: 2,
      supersedes: reqRev.id,
      statement: 'Authorized founder creates order with MFA verification and rollback recovery.',
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      evidence: [{ sourceRevisionId: srcRev.id, locator: 'line:1' as never }],
      actorId: createActorId('founder-1'),
      scope
    });
    await repository.saveRequirementRevision(reqRev2);
    await repository.appendReconciliationRecord({
      id: 'rec-req-2',
      entityType: 'requirement',
      entityId: reqRev2.requirementId,
      requirementRevisionId: reqRev2.id,
      action: 'REVISE',
      previousReviewState: 'ACCEPTED',
      newReviewState: 'ACCEPTED',
      rationale: 'Founder accepted updated requirement rev 2',
      recordedAt: NOW,
      actorId: createActorId('founder-1'),
      scope
    });

    // Spec 1 is now stale
    const getStale = await app.inject({
      method: 'GET',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}/behavioral-spec`,
      headers: FOUNDER_HEADERS
    });
    expect(getStale.json<GetEpicBehavioralSpecResponseDto>().staleness?.isStale).toBe(true);

    // Recompile -> pending-successor, then approve -> freezes B2
    const compile2 = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}/behavioral-spec/compile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    const spec2 = compile2.json<CompileEpicBehavioralSpecResponseDto>();
    expect(spec2.specRevision.baselineResolution.mode).toBe('pending-successor');

    const approve2 = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}/behavioral-spec/revisions/${spec2.specRevision.id}/approve`,
      headers: FOUNDER_HEADERS,
      payload: { rationale: 'Freeze successor baseline B2' }
    });
    expect(approve2.statusCode).toBe(200);
    const approved2 = approve2.json<ApproveEpicBehavioralSpecResponseDto>();
    expect(approved2.specRevision.baselineResolution.mode).toBe('successor-frozen');
    expect(approved2.frozenBaselineId).not.toBe('base-1');
    expect(approved2.staleness.isStale).toBe(false);

    // Immediate GET .../behavioral-spec and GET .../candidates/:id must NOT be stale
    const getAfter = await app.inject({
      method: 'GET',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}/behavioral-spec`,
      headers: FOUNDER_HEADERS
    });
    expect(getAfter.json<GetEpicBehavioralSpecResponseDto>().staleness?.isStale).toBe(false);

    // New repository snapshot marks spec stale
    const snap2 = createRepositoryContextSnapshot({
      id: 'snap-2',
      productId,
      repositoryId: repo.id,
      provider: 'github',
      repositorySlug: 'acme/orders',
      commitSha: SHA1_B,
      branch: 'main',
      sequenceNumber: 2,
      manifest: {
        commitSha: SHA1_B,
        selectionPolicyVersion: '1.0',
        treeEntryCount: 1,
        treeTruncated: false,
        omittedSecretPathCount: 0,
        collectedFiles: [],
        omissions: [],
        totalBytesRead: 0,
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
      },
      capturedBy: 'founder-1',
      capturedAt: NOW
    });
    await repository.saveRepositoryContextSnapshot(snap2);

    const getRepoStale = await app.inject({
      method: 'GET',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}/behavioral-spec`,
      headers: FOUNDER_HEADERS
    });
    expect(getRepoStale.json<GetEpicBehavioralSpecResponseDto>().staleness?.isStale).toBe(true);
    expect(
      getRepoStale.json<GetEpicBehavioralSpecResponseDto>().staleness?.reasons.map((r) => r.code)
    ).toContain('REPOSITORY_SNAPSHOT_CHANGED');
  });

  it('loads ConfirmedDesignObservations via IBackgroundJobRepository and enforces scope isolation', async () => {
    const { app, repository, jobRepository, productId, initiativeId, scope, srcRev } =
      await setupServer();

    const designArtifact = createDesignArtifact({
      id: 'da-1',
      scope,
      artifactKind: 'initiative-design-package',
      title: 'Checkout UI',
      companionSourceId: createSourceId('src-1'),
      activeRevisionId: 'drev-1',
      latestRevisionNumber: 1,
      createdBy: 'founder-1',
      createdAt: NOW
    });
    await repository.saveDesignArtifact(designArtifact);
    const designRev = createDesignArtifactRevision({
      id: 'drev-1',
      designArtifactId: designArtifact.id,
      scope,
      artifactKind: 'initiative-design-package',
      revision: 1,
      companionSourceRevisionId: srcRev.id,
      manifestDigest: SHA256_A,
      sourceAttribution: { sourceTool: 'figma-export', externalRef: 'figma://file/1' },
      assets: [
        {
          assetId: 'asset-checkout-1',
          relativePath: 'screens/checkout.png',
          mimeType: 'image/png',
          assetRole: 'screenshot',
          byteCount: 1024,
          contentHash: SHA256_A,
          objectKey: 'design/drev-1/screens/checkout.png'
        }
      ],
      screens: [
        {
          screenId: 'checkout-screen',
          label: 'Checkout',
          assetPaths: ['screens/checkout.png'],
          regions: [{ regionRef: 'submit-cta', label: 'Submit CTA' }]
        }
      ],
      visualIntentStatus: 'APPROVED_VISUAL_INTENT',
      approvalRecord: {
        approvedBy: createActorId('founder-1'),
        approvedByName: 'Founder One',
        approvedAt: NOW,
        rationale: 'Approved checkout visual intent',
        exactRevisionId: createDesignArtifactRevisionId('drev-1'),
        exactManifestDigest: SHA256_A,
        scopeBoundaryAck: 'visual-intent-only'
      },
      createdBy: 'founder-1',
      createdAt: NOW
    });
    await repository.saveDesignArtifactRevision(designRev);

    const obs = createConfirmedDesignObservation({
      observationId: 'obs-1',
      designArtifactId: designArtifact.id,
      designRevisionId: designRev.id,
      screenId: 'checkout-screen',
      regionRef: 'submit-cta',
      observedElement: 'Submit Order Button',
      behavioralNote: 'Triggers order submission',
      confirmedBy: createActorId('founder-1'),
      confirmedAt: NOW
    });

    const discSession = createDiscoverySession({
      id: createDiscoverySessionId('sess-1'),
      scope,
      title: 'Checkout Discovery',
      featureIntentSummary: 'Checkout UI flow',
      featureIntentDigest: SHA256_A,
      createdBy: createActorId('founder-1'),
      createdAt: NOW
    });

    const discJob = createBackgroundJob({
      id: 'job-disc-1' as never,
      kind: 'discovery',
      scope,
      sessionId: discSession.id,
      inputManifest: createJobInputManifest({
        operationType: 'discovery',
        scope,
        sessionId: discSession.id,
        inputDigest: SHA256_A,
        parametersSummary: 'Discovery with design observations',
        compilationConfig: {
          confirmedDesignObservations: [obs]
        }
      }),
      totalStages: 1,
      createdBy: createActorId('founder-1'),
      createdAt: NOW
    });
    await jobRepository.createSessionAndJobAtomic({
      session: discSession,
      job: {
        ...discJob,
        resultRefs: [{ kind: 'discovery-session', id: 'sess-1' }]
      }
    });

    const startRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/start`,
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'greenfield-planning-only',
        prospectiveRepositorySlug: 'ui-checkout',
        approvedBaselineId: 'base-1',
        sessionId: 'sess-1',
        designBranchMode: 'design-first',
        initiativeDesignPackageRevisionId: designRev.id
      }
    });
    const started = startRes.json<StartEpicCompilationResponseDto>();

    const compileRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}/behavioral-spec/compile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(compileRes.statusCode).toBe(201);
    const compiled = compileRes.json<CompileEpicBehavioralSpecResponseDto>();
    expect(compiled.specRevision.uiContext.uiApplicability).toBe('applicable');
    expect(compiled.specRevision.uiContext.knownInteractions).toHaveLength(1);
    expect(compiled.specRevision.uiContext.knownInteractions[0]?.confirmedObservationId).toBe(
      'obs-1'
    );
    expect(compiled.specRevision.uiContext.visualInspectionDisclosure?.imageAnalysisSupported).toBe(
      false
    );

    // Cross-product scope isolation
    const crossRes = await app.inject({
      method: 'GET',
      url: `/api/products/other-prod/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}/behavioral-spec`,
      headers: { authorization: 'Bearer founder-token', 'x-product-id': 'other-prod' }
    });
    expect(crossRes.statusCode).toBe(404);
  });

  it('preserves exact specContentDigest upon approval in Postgres jsonb so downstream architecture foundation does not become stale', async () => {
    const { app, productId, initiativeId } = await setupServer();

    const startRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/start`,
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'greenfield-planning-only',
        prospectiveRepositorySlug: 'cockpit-v1',
        approvedBaselineId: 'base-1',
        designBranchMode: 'no-design'
      }
    });
    expect(startRes.statusCode).toBe(201);
    const started = startRes.json<StartEpicCompilationResponseDto>();

    const compileRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}/behavioral-spec/compile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(compileRes.statusCode).toBe(201);
    const compiled = compileRes.json<CompileEpicBehavioralSpecResponseDto>();
    const originalDigest = compiled.specRevision.specContentDigest;

    // Compile architecture foundation BEFORE approving behavioral spec (pinning originalDigest)
    const foundationCompileRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}/architecture-foundation/compile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(foundationCompileRes.statusCode).toBe(201);

    // Approve behavioral spec after Postgres jsonb round-trip
    const approveRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}/behavioral-spec/revisions/${compiled.specRevision.id}/approve`,
      headers: FOUNDER_HEADERS,
      payload: { rationale: 'Verified spec alignment' }
    });
    expect(approveRes.statusCode).toBe(200);
    const approved = approveRes.json<ApproveEpicBehavioralSpecResponseDto>();
    expect(approved.specRevision.status).toBe('APPROVED');
    expect(approved.specRevision.specContentDigest).toBe(originalDigest);
    expect(approved.specRevision.approvalRecord?.exactSpecContentDigest).toBe(originalDigest);

    // Architecture foundation must remain fresh (not stale from jsonb key-reordered digest drift)
    const foundationGetRes = await app.inject({
      method: 'GET',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${started.candidate.id}/architecture-foundation`,
      headers: FOUNDER_HEADERS
    });
    expect(foundationGetRes.statusCode).toBe(200);
    const foundationGet = foundationGetRes.json<{
      staleness: { isStale: boolean; reasons: Array<{ code: string; message: string }> };
    }>();
    expect(foundationGet.staleness.isStale).toBe(false);
    expect(foundationGet.staleness.reasons).toEqual([]);
  });
});
