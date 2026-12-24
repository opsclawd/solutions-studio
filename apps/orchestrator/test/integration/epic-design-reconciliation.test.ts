import { createHash } from 'node:crypto';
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
  createEvidenceLocator,
  createInitiative,
  createInitiativeScope,
  createInstant,
  createProduct,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createRequirementsBaseline,
  createRequirementsBaselineId,
  createReviewerId,
  createSourceId,
  createSourceRevisionId
} from '@solutions-studio/domain';
import {
  AuthenticationError,
  type IAuthenticator
} from '../../src/application/ports/identity/index.js';
import { composeOrchestratorHttpServerAsync } from '../../src/http/composition.js';
import { AntigravityCliAdapter } from '../../src/infrastructure/generation/AntigravityCliAdapter.js';
import { DeterministicFallbackGateway } from '../../src/infrastructure/generation/DeterministicFallbackGateway.js';
import { FixtureVisualInspectionGateway } from '../../src/infrastructure/generation/FixtureVisualInspectionGateway.js';
import { InMemoryObjectStore } from '../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { PGliteDatabaseClient } from '../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { SchemaMigrationRunner } from '../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import type { IGenerationGateway } from '../../src/application/ports/generation/IGenerationGateway.js';

const NOW = createInstant('2026-12-22T12:00:00.000Z');
const FOUNDER_HEADERS = { authorization: 'Bearer founder-token', 'x-product-id': 'prod-1' };

describe('Epic design brief, reconciliation, and visual intent contract integration (#161)', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  async function setupServer(gateway?: IGenerationGateway) {
    const db = new PGliteDatabaseClient();
    await new SchemaMigrationRunner({ db }).migrate();
    const objectStore = new InMemoryObjectStore();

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

    const defaultGateway: IGenerationGateway = (() => {
      const fallback = new DeterministicFallbackGateway();
      const visual = new FixtureVisualInspectionGateway();
      return {
        capabilities: visual.capabilities,
        generate: (req) => fallback.generate(req),
        inspectVisuals: (req) => visual.inspectVisuals(req)
      };
    })();

    const composed = await composeOrchestratorHttpServerAsync({
      dbClient: db,
      objectStore,
      generationGateway: gateway ?? defaultGateway,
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
        name: 'Checkout Initiative',
        slug: 'checkout-initiative',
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
      payload: { rationale: 'Approved baseline product architecture policy' }
    });
    expect(policyApproveRes.statusCode).toBe(200);

    // Seed baseline with source + requirement
    const scope = createInitiativeScope('prod-1', 'init-1');
    const sourceId = createSourceId('src-1');
    const capturedSource = await composed.repository.captureSourceRevision({
      sourceId,
      sourceType: 'sop',
      markdownText: '# Checkout Requirements\nUsers can view checkout summary and pay.',
      scope
    });
    const sourceRevId = capturedSource.revision.id;
    const reqRevId = createRequirementRevisionId('reqrev-1');
    const reqRev = createRequirementRevision({
      id: reqRevId,
      requirementId: createRequirementId('req-1'),
      revision: 1,
      statement: 'Users can view checkout summary with loading, empty, error, and success states.',
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      evidence: [{ sourceRevisionId: sourceRevId, locator: createEvidenceLocator('sec#1') }],
      rationale: 'Core checkout flow',
      scope
    });
    await composed.repository.saveRequirementRevision(reqRev);
    await composed.repository.saveRequirementsBaseline(
      createRequirementsBaseline({
        id: createRequirementsBaselineId('base-1'),
        scope,
        requirements: [reqRev],
        policyConstraints: [],
        createdAt: NOW,
        createdBy: createReviewerId('founder-1')
      })
    );

    cleanups.push(async () => {
      await composed.app.close();
      await db.close();
    });

    return { ...composed, scope, sourceRevId };
  }

  async function seedDesignPackage(params: {
    repository: Awaited<ReturnType<typeof setupServer>>['repository'];
    scope: ReturnType<typeof createInitiativeScope>;
    companionSourceRevisionId: string;
    artifactId: string;
    revisionId: string;
    revisionNumber: number;
    screenId?: string;
    state?: string;
    interactionNotes?: string;
    unsafeHtml?: boolean;
    missingAssetPath?: boolean;
  }) {
    const pngBytes = Buffer.from('fake-png-content');
    const pngHash = createHash('sha256').update(pngBytes).digest('hex');
    const pngKey = `products/${params.scope.productId}/initiatives/${params.scope.initiativeId}/design/${params.revisionId}/screen.png`;
    await params.repository.saveScopedBinaryObject({
      record: {
        id: `bin-${params.revisionId}-png`,
        productId: params.scope.productId,
        initiativeId: params.scope.initiativeId,
        scopeKind: 'initiative',
        objectKey: pngKey,
        originalPath: 'screens/checkout.png',
        mimeType: 'image/png',
        byteCount: pngBytes.byteLength,
        contentHash: pngHash,
        createdAt: NOW,
        createdBy: createActorId('founder-1')
      },
      content: pngBytes
    });

    const htmlBytes = Buffer.from(
      params.unsafeHtml ? '<div><script>alert(1)</script></div>' : '<main><h1>Checkout</h1></main>'
    );
    const htmlHash = createHash('sha256').update(htmlBytes).digest('hex');
    const htmlKey = `products/${params.scope.productId}/initiatives/${params.scope.initiativeId}/design/${params.revisionId}/ref.html`;
    await params.repository.saveScopedBinaryObject({
      record: {
        id: `bin-${params.revisionId}-html`,
        productId: params.scope.productId,
        initiativeId: params.scope.initiativeId,
        scopeKind: 'initiative',
        objectKey: htmlKey,
        originalPath: 'ref/checkout.html',
        mimeType: 'text/html',
        byteCount: htmlBytes.byteLength,
        contentHash: htmlHash,
        createdAt: NOW,
        createdBy: createActorId('founder-1')
      },
      content: htmlBytes
    });

    const manifestDigest = createHash('sha256')
      .update(`${params.artifactId}:${params.revisionId}:${pngHash}:${htmlHash}`)
      .digest('hex');

    const artifact = createDesignArtifact({
      id: params.artifactId,
      scope: params.scope,
      artifactKind: 'initiative-design-package',
      title: 'Checkout UI Design',
      companionSourceId: 'src-1',
      activeRevisionId: params.revisionId,
      createdAt: NOW,
      createdBy: 'founder-1'
    });
    const revision = createDesignArtifactRevision({
      id: params.revisionId,
      designArtifactId: params.artifactId,
      scope: params.scope,
      artifactKind: 'initiative-design-package',
      revision: params.revisionNumber,
      companionSourceRevisionId: params.companionSourceRevisionId,
      manifestDigest,
      sourceAttribution: { sourceTool: 'claude-design' },
      assets: [
        {
          assetId: 'asset-png',
          relativePath: 'screens/checkout.png',
          assetRole: 'screenshot',
          mimeType: 'image/png',
          byteCount: pngBytes.byteLength,
          contentHash: pngHash,
          objectKey: pngKey
        },
        {
          assetId: 'asset-html',
          relativePath: 'ref/checkout.html',
          assetRole: 'reference-html',
          mimeType: 'text/html',
          byteCount: htmlBytes.byteLength,
          contentHash: htmlHash,
          objectKey: htmlKey
        }
      ],
      screens: [
        {
          screenId: params.screenId ?? 'checkout',
          label: 'Checkout Screen',
          route: '/checkout',
          state: params.state ?? 'loading empty error success',
          ...(params.interactionNotes ? { interactionNotes: params.interactionNotes } : {}),
          assetPaths: params.missingAssetPath ? ['screens/missing.png'] : ['screens/checkout.png']
        }
      ],
      visualIntentStatus: 'PROPOSED_REFERENCE',
      createdAt: NOW,
      createdBy: 'founder-1'
    });

    const existingArtifact = await params.repository.getDesignArtifact(
      artifact.id,
      params.scope.productId
    );
    if (!existingArtifact) {
      await params.repository.saveDesignArtifact(artifact);
    }
    await params.repository.saveDesignArtifactRevision(revision);
    return { artifact, revision, pngHash };
  }

  it('supports brief-return round trip, Markdown export, and skip-from-waiting to no-design', async () => {
    const { app, backgroundJobWorker, repository, scope, sourceRevId } = await setupServer();

    // 1. Start in design-brief-return without package
    const startRes = await app.inject({
      method: 'POST',
      url: '/api/products/prod-1/initiatives/init-1/epic-compilation/start',
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'greenfield-planning-only',
        prospectiveRepositorySlug: 'checkout-app',
        approvedBaselineId: 'base-1',
        designBranchMode: 'design-brief-return'
      }
    });
    expect(startRes.statusCode).toBe(201);
    const started = startRes.json<StartEpicCompilationResponseDto>();

    await backgroundJobWorker.runOnce();

    const detailWaiting = await app.inject({
      method: 'GET',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${started.candidate.id}`,
      headers: FOUNDER_HEADERS
    });
    expect(detailWaiting.statusCode).toBe(200);
    expect(
      detailWaiting.json<EpicCompilationCandidateDetailResponseDto>().candidate.lifecycleStatus
    ).toBe('waiting-for-design');

    // 2. Generate & export Markdown brief
    const briefGenRes = await app.inject({
      method: 'POST',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${started.candidate.id}/design-brief/generate`,
      headers: FOUNDER_HEADERS,
      payload: { enterWaitingForDesign: true }
    });
    expect(briefGenRes.statusCode).toBe(200);
    const briefRevId = briefGenRes.json().designBrief.id;

    const mdRes = await app.inject({
      method: 'GET',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${started.candidate.id}/design-brief/${briefRevId}/markdown`,
      headers: FOUNDER_HEADERS
    });
    expect(mdRes.statusCode).toBe(200);
    expect(mdRes.json().markdown).toContain('External Design Brief');

    // 3. Test skip-from-waiting on a second initiative (single active candidate per initiative)
    await repository.saveInitiative(
      createInitiative({
        id: 'init-skip',
        productId: 'prod-1',
        name: 'Skip Design Initiative',
        slug: 'skip-design-initiative',
        lifecycleState: 'ACTIVE',
        createdAt: NOW,
        createdBy: 'founder-1'
      })
    );
    const skipScope = createInitiativeScope('prod-1', 'init-skip');
    await repository.captureSourceRevision({
      sourceId: createSourceId('src-skip'),
      sourceType: 'sop',
      markdownText: '# Skip Design Requirements\nAPI-only service endpoint.',
      scope: skipScope
    });
    const skipReqRev = createRequirementRevision({
      id: createRequirementRevisionId('reqrev-skip-1'),
      requirementId: createRequirementId('req-skip-1'),
      revision: 1,
      statement: 'Service exposes health check API endpoint.',
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      evidence: [
        {
          sourceRevisionId: createSourceRevisionId('src-skip-r1'),
          locator: createEvidenceLocator('sec#1')
        }
      ],
      rationale: 'API-only epic',
      scope: skipScope
    });
    await repository.saveRequirementRevision(skipReqRev);
    await repository.saveRequirementsBaseline(
      createRequirementsBaseline({
        id: createRequirementsBaselineId('base-skip'),
        scope: skipScope,
        requirements: [skipReqRev],
        policyConstraints: [],
        createdAt: NOW,
        createdBy: createReviewerId('founder-1')
      })
    );
    const startSkipRes = await app.inject({
      method: 'POST',
      url: '/api/products/prod-1/initiatives/init-skip/epic-compilation/start',
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'greenfield-planning-only',
        prospectiveRepositorySlug: 'checkout-app',
        approvedBaselineId: 'base-skip',
        designBranchMode: 'design-brief-return'
      }
    });
    expect(startSkipRes.statusCode).toBe(201);
    const skipCandId = startSkipRes.json<StartEpicCompilationResponseDto>().candidate.id;
    await backgroundJobWorker.runOnce();
    const skipRes = await app.inject({
      method: 'POST',
      url: `/api/products/prod-1/initiatives/init-skip/epic-compilation/candidates/${skipCandId}/refresh-resume`,
      headers: FOUNDER_HEADERS,
      payload: {
        rationale: 'Founder decided to skip external design',
        designBranchMode: 'no-design',
        designApplicabilityRationale: 'API-only epic'
      }
    });
    expect(skipRes.statusCode).toBe(200);
    expect(skipRes.json().invalidatedStages).toContain('resolve-design-branch');

    // 4. Return external design package to first candidate & resume
    const { revision } = await seedDesignPackage({
      repository,
      scope,
      companionSourceRevisionId: sourceRevId,
      artifactId: 'desart-1',
      revisionId: 'desrev-1',
      revisionNumber: 1
    });

    const resumeRes = await app.inject({
      method: 'POST',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${started.candidate.id}/refresh-resume`,
      headers: FOUNDER_HEADERS,
      payload: {
        rationale: 'Attach returned external design package',
        initiativeDesignPackageRevisionId: revision.id,
        confirmedDesignObservations: [
          {
            observationId: 'obs-1',
            designArtifactId: 'desart-1',
            designRevisionId: revision.id,
            screenId: 'checkout',
            observedElement: 'Checkout summary card'
          }
        ]
      }
    });
    expect(resumeRes.statusCode).toBe(200);

    // Reconcile (with visual inspection consent) and approve visual intent contract
    const reconcileRes = await app.inject({
      method: 'POST',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${started.candidate.id}/design-reconciliation/reconcile`,
      headers: FOUNDER_HEADERS,
      payload: {
        visualInspectionConsent: {
          granted: true,
          rationale: 'Authorize fixture visual inspection of returned design package'
        }
      }
    });
    expect(reconcileRes.statusCode).toBe(200);
    // Resolve any derived-observation findings created during reconciliation
    const derivedFindings = await repository.listCandidateFindings(scope);
    for (const f of derivedFindings) {
      if (f.disposition === 'OPEN' && f.id.startsWith('find-design-')) {
        const dispRes = await app.inject({
          method: 'POST',
          url: `/api/findings/${f.id}/disposition`,
          headers: { ...FOUNDER_HEADERS, 'x-initiative-id': 'init-1' },
          payload: {
            disposition: 'RESOLVED',
            rationale: 'Founder verified observed design element'
          }
        });
        expect(dispRes.statusCode).toBe(200);
      }
    }
    const reconcileReadyRes = await app.inject({
      method: 'POST',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${started.candidate.id}/design-reconciliation/reconcile`,
      headers: FOUNDER_HEADERS,
      payload: {
        forceReconcile: true,
        visualInspectionConsent: {
          granted: true,
          rationale: 'Re-reconcile after founder resolved observation finding'
        }
      }
    });
    expect(reconcileReadyRes.statusCode).toBe(200);
    const contractId = reconcileReadyRes.json().contractRevision.id;
    expect(reconcileReadyRes.json().contractRevision.status).toBe('READY_FOR_APPROVAL');

    const approveRes = await app.inject({
      method: 'POST',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${started.candidate.id}/visual-intent-contract/${contractId}/approve`,
      headers: FOUNDER_HEADERS,
      payload: {
        rationale: 'Verified visual intent contract',
        scopeBoundaryAck: 'visual-intent-only-not-business-logic'
      }
    });
    expect(approveRes.statusCode).toBe(200);
    expect(approveRes.json().contractRevision.status).toBe('APPROVED');
  });

  it('blocks contradictory/unsafe design until founder decision, handles unsupported provider + observation update, and marks approval stale on revision change without mutating history', async () => {
    const textOnlyFallback = new DeterministicFallbackGateway();
    const textOnlyGateway: IGenerationGateway = {
      capabilities: new AntigravityCliAdapter().capabilities,
      generate: (req) => textOnlyFallback.generate(req)
    };
    const { app, backgroundJobWorker, repository, scope, sourceRevId } =
      await setupServer(textOnlyGateway);

    const { revision: badRev } = await seedDesignPackage({
      repository,
      scope,
      companionSourceRevisionId: sourceRevId,
      artifactId: 'desart-bad',
      revisionId: 'desrev-bad-1',
      revisionNumber: 1,
      state: 'success',
      interactionNotes: 'Delete order button purges record',
      unsafeHtml: true
    });

    const startRes = await app.inject({
      method: 'POST',
      url: '/api/products/prod-1/initiatives/init-1/epic-compilation/start',
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'greenfield-planning-only',
        prospectiveRepositorySlug: 'checkout-app',
        approvedBaselineId: 'base-1',
        designBranchMode: 'design-first',
        initiativeDesignPackageRevisionId: badRev.id
      }
    });
    expect(startRes.statusCode).toBe(201);
    const candidateId = startRes.json<StartEpicCompilationResponseDto>().candidate.id;

    // 1. Reconcile unsafe/contradictory design with text-only provider
    const rec1 = await app.inject({
      method: 'POST',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${candidateId}/design-reconciliation/reconcile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(rec1.statusCode).toBe(200);
    const body1 = rec1.json();
    expect(body1.contractRevision.status).toBe('PENDING_DECISIONS');
    expect(body1.contractRevision.visualAnalysisDisclosure.providerSupportsImageInput).toBe(false);
    expect(body1.contractRevision.reconciliationSummary.linkedProposalIds.length).toBeGreaterThan(
      0
    );

    // Bounded recovery: re-running reconcile does not duplicate findings/proposals
    const rec2 = await app.inject({
      method: 'POST',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${candidateId}/design-reconciliation/reconcile`,
      headers: FOUNDER_HEADERS,
      payload: { forceReconcile: true }
    });
    expect(rec2.statusCode).toBe(200);
    expect(rec2.json().newFindingsCount).toBe(0);
    expect(rec2.json().newProposalsCount).toBe(0);

    // 2. Attach clean design revision + confirmed observations via PUT .../design-observations
    const { revision: cleanRev1 } = await seedDesignPackage({
      repository,
      scope,
      companionSourceRevisionId: sourceRevId,
      artifactId: 'desart-clean',
      revisionId: 'desrev-clean-1',
      revisionNumber: 1
    });

    await app.inject({
      method: 'PUT',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${candidateId}/design-observations`,
      headers: FOUNDER_HEADERS,
      payload: {
        observations: [
          {
            observationId: 'obs-clean-1',
            designArtifactId: 'desart-clean',
            designRevisionId: cleanRev1.id,
            screenId: 'checkout',
            observedElement: 'Checkout summary',
            behavioralNote: 'All 4 states present'
          }
        ]
      }
    });

    // Resolve open findings on scope via HTTP disposition endpoint so clean contract can be approved
    const openFindings = await repository.listCandidateFindings(scope);
    for (const f of openFindings) {
      if (f.disposition === 'OPEN') {
        const dispRes = await app.inject({
          method: 'POST',
          url: `/api/findings/${f.id}/disposition`,
          headers: {
            ...FOUNDER_HEADERS,
            'x-initiative-id': 'init-1'
          },
          payload: {
            disposition: 'RESOLVED',
            rationale: 'Resolved by switching to clean design revision'
          }
        });
        expect(dispRes.statusCode).toBe(200);
      }
    }

    await backgroundJobWorker.runOnce();
    const switchCleanRes = await app.inject({
      method: 'POST',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${candidateId}/refresh-resume`,
      headers: FOUNDER_HEADERS,
      payload: {
        rationale: 'Switch to clean design revision',
        initiativeDesignPackageRevisionId: cleanRev1.id
      }
    });
    expect(switchCleanRes.statusCode).toBe(200);

    const recClean = await app.inject({
      method: 'POST',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${candidateId}/design-reconciliation/reconcile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(recClean.statusCode).toBe(200);
    const cleanContractId = recClean.json().contractRevision.id;
    expect(recClean.json().contractRevision.status).toBe('READY_FOR_APPROVAL');

    const approveClean = await app.inject({
      method: 'POST',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${candidateId}/visual-intent-contract/${cleanContractId}/approve`,
      headers: FOUNDER_HEADERS,
      payload: {
        rationale: 'Approved clean visual intent',
        scopeBoundaryAck: 'visual-intent-only-not-business-logic'
      }
    });
    expect(approveClean.statusCode).toBe(200);
    expect(approveClean.json().contractRevision.status).toBe('APPROVED');

    // 3. Attach newer design revision -> prior approval becomes stale without mutating historical revision
    const { revision: cleanRev2 } = await seedDesignPackage({
      repository,
      scope,
      companionSourceRevisionId: sourceRevId,
      artifactId: 'desart-clean',
      revisionId: 'desrev-clean-2',
      revisionNumber: 2
    });
    await backgroundJobWorker.runOnce();
    const staleResume = await app.inject({
      method: 'POST',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${candidateId}/refresh-resume`,
      headers: FOUNDER_HEADERS,
      payload: {
        rationale: 'Upgrade to design revision 2',
        initiativeDesignPackageRevisionId: cleanRev2.id
      }
    });
    expect(staleResume.statusCode).toBe(200);
    expect(staleResume.json().invalidatedStages).toContain('resolve-design-branch');

    const liveGet = await app.inject({
      method: 'GET',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${candidateId}/visual-intent-contract`,
      headers: FOUNDER_HEADERS
    });
    expect(liveGet.statusCode).toBe(200);
    expect(liveGet.json().liveReport.isStale).toBe(true);
    expect(liveGet.json().latestRevision.status).toBe('STALE');
    expect(liveGet.json().revisions[0].status).toBe('APPROVED');
  });
});
