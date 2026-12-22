import { afterEach, describe, expect, it } from 'vitest';
import type {
  ApproveRoadmapRevisionResponse,
  CreateDirectEpicInitiativeResponse,
  EditRoadmapRevisionResponse,
  GetInitiativeSelectionResponse,
  GetProductRoadmapResponse,
  GetRoadmapStalenessResponse,
  ListRoadmapApprovalAuditsResponse,
  SelectRoadmapEpicInitiativeResponse,
  StartRoadmapGenerationResponse
} from '@solutions-studio/contracts';
import {
  createActorId,
  createAuthenticatedActor,
  createEvidenceLocator,
  createFeatureId,
  createFeatureInventoryItem,
  createFeatureRevision,
  createFeatureRevisionId,
  createInitiative,
  createInstant,
  createProduct,
  createProductId,
  createProductScope,
  createRegisteredRepository,
  createRegisteredRepositoryId,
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
import { PostgresFeatureInventoryRepository } from '../../src/infrastructure/persistence/postgres/PostgresFeatureInventoryRepository.js';
import { SchemaMigrationRunner } from '../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';

const DIGEST = 'e'.repeat(64);
const NOW = createInstant('2026-01-01T00:00:00.000Z');
const ACTOR_ID = createActorId('founder-1');
const FOUNDER_HEADERS = { authorization: 'Bearer founder-token' };
const VIEWER_HEADERS = { authorization: 'Bearer viewer-token' };
const SYSTEM_HEADERS = { authorization: 'Bearer system-token' };

describe('Roadmap review, approval, and initiative selection (#138)', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  async function setupServer() {
    const db = new PGliteDatabaseClient();
    await new SchemaMigrationRunner({ db }).migrate();

    const founderActor = createAuthenticatedActor({
      id: 'founder-1',
      name: 'Founder',
      actorType: 'human',
      capabilities: ['product:manage', 'candidate:approve']
    });
    const viewerActor = createAuthenticatedActor({
      id: 'viewer-1',
      name: 'Viewer',
      actorType: 'human',
      capabilities: ['product:manage']
    });
    const systemActor = createAuthenticatedActor({
      id: 'system-1',
      name: 'System Bot',
      actorType: 'system',
      capabilities: ['product:manage', 'candidate:approve']
    });
    const authenticator: IAuthenticator = {
      async authenticate(token?: string) {
        if (token === 'founder-token') return founderActor;
        if (token === 'viewer-token') return viewerActor;
        if (token === 'system-token') return systemActor;
        throw new AuthenticationError('Missing or invalid token', { reason: 'UNAUTHENTICATED' });
      }
    };

    const composed = await composeOrchestratorHttpServerAsync({
      dbClient: db,
      objectStore: new InMemoryObjectStore(),
      authenticator,
      generationGateway: new DeterministicFallbackGateway(),
      startBackgroundWorker: true
    });
    await composed.app.ready();

    cleanups.push(async () => {
      await composed.backgroundJobWorker.stop();
      await composed.app.close();
      await db.close();
    });

    return { db, ...composed };
  }

  async function seedProductWithAcceptedFeatures(
    db: PGliteDatabaseClient,
    repository: Awaited<ReturnType<typeof setupServer>>['repository']
  ) {
    const productId = createProductId('prod-review-1');
    const scope = createProductScope(productId);
    await repository.saveProduct(
      createProduct({
        id: productId,
        name: 'Review Product',
        slug: 'review-product',
        createdBy: ACTOR_ID,
        createdAt: NOW
      })
    );

    const repo1 = createRegisteredRepository({
      id: createRegisteredRepositoryId('repo-api'),
      productId,
      provider: 'github',
      repositorySlug: 'org/api',
      registeredBy: ACTOR_ID,
      registeredAt: NOW
    });
    await repository.saveRegisteredRepository(repo1);

    const srcRev = await repository.captureSourceRevision({
      sourceId: createSourceId('src-wishlist'),
      sourceType: 'knowledge-document',
      category: 'feature-intent',
      title: 'Wish List',
      scope,
      actorId: ACTOR_ID,
      capturedAt: NOW,
      markdownText: '- Core Auth\n- Billing Webhooks'
    });

    const featureRepo = new PostgresFeatureInventoryRepository(db);

    for (const [idx, title] of [
      [1, 'Core Auth'],
      [2, 'Billing Webhooks']
    ] as const) {
      const fid = createFeatureId(`feat-${idx}`);
      const frevId = createFeatureRevisionId(`frev-${idx}`);
      const rev = createFeatureRevision({
        id: frevId,
        featureId: fid,
        productId,
        revisionNumber: 1,
        revisionOrigin: 'founder-authored',
        authority: 'founder-approved',
        title,
        conciseOutcome: `Deliver ${title}`,
        targetUsers: ['founders'],
        confidence: 'high',
        unknowns: [],
        evidence: [
          {
            sourceId: createSourceId('src-wishlist'),
            evidenceRef: {
              sourceRevisionId: srcRev.revision.id,
              locator: createEvidenceLocator(`line:${idx}`)
            },
            sourceWording: title
          }
        ],
        contentDigest: DIGEST,
        createdBy: ACTOR_ID,
        createdByActorType: 'human',
        createdAt: NOW
      });
      const item = createFeatureInventoryItem({
        id: fid,
        scope,
        stableKey: `feat-${idx}`,
        initialRevision: rev,
        lifecycleState: 'accepted'
      });
      await featureRepo.createFeatureWithRevision(item, rev);
    }

    return { productId, repo1, featureRepo, sourceRevisionId: srcRev.revision.id };
  }

  async function waitForJob(
    app: Awaited<ReturnType<typeof setupServer>>['app'],
    productId: string,
    jobId: string
  ) {
    for (let i = 0; i < 60; i++) {
      const res = await app.inject({
        method: 'GET',
        url: `/api/products/${productId}/jobs/${jobId}`,
        headers: FOUNDER_HEADERS
      });
      const body = res.json<{ job: { status: string } }>();
      if (body.job.status === 'succeeded') return;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error(`Timed out waiting for job ${jobId}`);
  }

  it('supports editing, fail-closed checks, auditable approval, immutable initiative selection, and direct one-off epic', async () => {
    const { app, db, repository } = await setupServer();
    const { productId, repo1, featureRepo, sourceRevisionId } =
      await seedProductWithAcceptedFeatures(db, repository);

    // 1. Generate initial advisory roadmap (Rev #1)
    const genRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/roadmap/generate`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(genRes.statusCode).toBe(202);
    const { jobId } = genRes.json<StartRoadmapGenerationResponse>();
    await waitForJob(app, productId, jobId);

    const rmRes1 = await app.inject({
      method: 'GET',
      url: `/api/products/${productId}/roadmap`,
      headers: FOUNDER_HEADERS
    });
    expect(rmRes1.statusCode).toBe(200);
    const rm1 = rmRes1.json<GetProductRoadmapResponse>();
    const rev1 = rm1.activeRevision;
    expect(rev1.revisionNumber).toBe(1);
    expect(rev1.authority).toBe('ai-advisory');

    // 2. Selecting epic from unapproved advisory revision fails closed (409)
    const unapprovedSelect = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/roadmap/revisions/${rev1.id}/epics/${rev1.epics[0]!.id}/select-initiative`,
      headers: FOUNDER_HEADERS,
      payload: { mode: 'create' }
    });
    expect(unapprovedSelect.statusCode).toBe(409);

    // 3. Edit roadmap -> creates immutable Rev #2 (founder-revised, still ai-advisory)
    const editRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/roadmap/revisions/${rev1.id}/edit`,
      headers: FOUNDER_HEADERS,
      payload: {
        epics: [...rev1.epics].reverse().map((e, idx) => ({ ...e, sequenceOrder: idx + 1 })),
        unassignedFeatures: rev1.unassignedFeatures,
        epicDependencies: rev1.epicDependencies,
        changeSummary: 'Founder reordered epics',
        expectedVersion: rm1.roadmap.version
      }
    });
    expect(editRes.statusCode).toBe(200);
    const edited = editRes.json<EditRoadmapRevisionResponse>();
    expect(edited.revision.revisionNumber).toBe(2);
    expect(edited.revision.revisionOrigin).toBe('founder-revised');
    expect(edited.revision.authority).toBe('ai-advisory');

    // 4. Unauthorized & digest-mismatch approval checks
    const unauthApprove = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/roadmap/revisions/${edited.revision.id}/approve`,
      payload: {}
    });
    expect(unauthApprove.statusCode).toBe(401);

    const viewerApprove = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/roadmap/revisions/${edited.revision.id}/approve`,
      headers: VIEWER_HEADERS,
      payload: {}
    });
    expect(viewerApprove.statusCode).toBe(403);

    const systemApprove = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/roadmap/revisions/${edited.revision.id}/approve`,
      headers: SYSTEM_HEADERS,
      payload: {}
    });
    expect(systemApprove.statusCode).toBe(403);

    const staleDigestApprove = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/roadmap/revisions/${edited.revision.id}/approve`,
      headers: FOUNDER_HEADERS,
      payload: { expectedContentDigest: '0'.repeat(64) }
    });
    expect(staleDigestApprove.statusCode).toBe(409);

    // 5. Approve exact revision -> creates Rev #3 (founder-approved) + RoadmapApprovalAuditRecord
    const approveRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/roadmap/revisions/${edited.revision.id}/approve`,
      headers: FOUNDER_HEADERS,
      payload: {
        expectedContentDigest: edited.revision.contentDigest,
        expectedGraphDigest: edited.revision.graphDigest,
        rationale: 'Approved by founder'
      }
    });
    expect(approveRes.statusCode).toBe(200);
    const approved = approveRes.json<ApproveRoadmapRevisionResponse>();
    expect(approved.approvedRevision.revisionNumber).toBe(3);
    expect(approved.approvalAudit.approvedRevisionId).toBe(approved.approvedRevision.id);

    const auditsRes = await app.inject({
      method: 'GET',
      url: `/api/products/${productId}/roadmap/approvals`,
      headers: FOUNDER_HEADERS
    });
    expect(auditsRes.statusCode).toBe(200);
    expect(auditsRes.json<ListRoadmapApprovalAuditsResponse>().approvals).toHaveLength(1);

    // 6. Select a single executable epic -> creates scoped Initiative with pinned revisions
    const targetEpic = approved.approvedRevision.epics[0]!;
    const selectRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/roadmap/revisions/${approved.approvedRevision.id}/epics/${targetEpic.id}/select-initiative`,
      headers: FOUNDER_HEADERS,
      payload: {
        mode: 'create',
        name: 'Selected Epic Initiative',
        expectedContentDigest: approved.approvedRevision.contentDigest,
        rationale: 'Kick off first wave'
      }
    });
    expect(selectRes.statusCode).toBe(201);
    const selected = selectRes.json<SelectRoadmapEpicInitiativeResponse>();
    expect(selected.initiative.lifecycleState).toBe('ACTIVE');
    expect(selected.initiative.selectedRepositoryId).toBe(repo1.id);
    expect(selected.selection.roadmapRevisionId).toBe(approved.approvedRevision.id);
    expect(selected.selection.roadmapContentDigest).toBe(approved.approvedRevision.contentDigest);

    // 7. Later roadmap edits NEVER silently rewrite the selected initiative
    const laterEditRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/roadmap/revisions/${approved.approvedRevision.id}/edit`,
      headers: FOUNDER_HEADERS,
      payload: {
        epics: approved.approvedRevision.epics.map((e) => ({
          ...e,
          title: `${e.title} (Edited Later)`
        })),
        unassignedFeatures: approved.approvedRevision.unassignedFeatures,
        epicDependencies: approved.approvedRevision.epicDependencies,
        changeSummary: 'Subsequent edit after selection'
      }
    });
    expect(laterEditRes.statusCode).toBe(200);
    const laterEdited = laterEditRes.json<EditRoadmapRevisionResponse>();

    const getSelRes = await app.inject({
      method: 'GET',
      url: `/api/products/${productId}/initiatives/${selected.initiative.id}/selection`,
      headers: FOUNDER_HEADERS
    });
    expect(getSelRes.statusCode).toBe(200);
    const selHistory = getSelRes.json<GetInitiativeSelectionResponse>();
    expect(selHistory.selection?.roadmapRevisionId).toBe(approved.approvedRevision.id);
    expect(selHistory.selection?.roadmapEpicTitle).toBe(targetEpic.title);

    // 7b. Approve Rev #4 -> Rev #5 and verify reuse flow (repo mismatch, unset repo binding, idempotency, human-only)
    const reApproveRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/roadmap/revisions/${laterEdited.revision.id}/approve`,
      headers: FOUNDER_HEADERS,
      payload: {
        expectedContentDigest: laterEdited.revision.contentDigest,
        expectedGraphDigest: laterEdited.revision.graphDigest,
        rationale: 'Approve edited revision for reuse check'
      }
    });
    expect(reApproveRes.statusCode).toBe(200);
    const reApproved = reApproveRes.json<ApproveRoadmapRevisionResponse>();
    const reuseEpic = reApproved.approvedRevision.epics[0]!;

    const otherRepo = createRegisteredRepository({
      id: createRegisteredRepositoryId('repo-other'),
      productId,
      provider: 'github',
      repositorySlug: 'org/other',
      registeredBy: ACTOR_ID,
      registeredAt: NOW
    });
    await repository.saveRegisteredRepository(otherRepo);

    const mismatchedInit = createInitiative({
      id: 'init-mismatched-repo',
      productId,
      name: 'Mismatched Repo Initiative',
      slug: 'mismatched-repo-initiative',
      lifecycleState: 'DRAFT',
      selectedRepositoryId: otherRepo.id,
      createdBy: ACTOR_ID,
      createdAt: NOW
    });
    await repository.saveInitiative(mismatchedInit);

    const mismatchRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/roadmap/revisions/${reApproved.approvedRevision.id}/epics/${reuseEpic.id}/select-initiative`,
      headers: FOUNDER_HEADERS,
      payload: {
        mode: 'reuse',
        existingInitiativeId: mismatchedInit.id,
        expectedContentDigest: reApproved.approvedRevision.contentDigest
      }
    });
    expect(mismatchRes.statusCode).toBe(409);

    const reusableUnboundInit = createInitiative({
      id: 'init-reusable-unbound',
      productId,
      name: 'Reusable Unbound Initiative',
      slug: 'reusable-unbound-initiative',
      lifecycleState: 'DRAFT',
      createdBy: ACTOR_ID,
      createdAt: NOW
    });
    await repository.saveInitiative(reusableUnboundInit);

    const reuseRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/roadmap/revisions/${reApproved.approvedRevision.id}/epics/${reuseEpic.id}/select-initiative`,
      headers: FOUNDER_HEADERS,
      payload: {
        mode: 'reuse',
        existingInitiativeId: reusableUnboundInit.id,
        expectedContentDigest: reApproved.approvedRevision.contentDigest,
        rationale: 'Reuse existing DRAFT initiative'
      }
    });
    expect(reuseRes.statusCode).toBe(200);
    const reused = reuseRes.json<SelectRoadmapEpicInitiativeResponse>();
    expect(reused.reusedExistingInitiative).toBe(true);
    expect(reused.initiative.id).toBe(reusableUnboundInit.id);
    expect(reused.initiative.lifecycleState).toBe('ACTIVE');
    expect(reused.initiative.selectedRepositoryId).toBe(reuseEpic.targetRepositoryId);
    expect(reused.selection.targetRepositoryId).toBe(reuseEpic.targetRepositoryId);

    // Idempotent re-selection returns 200 with the same selection
    const idempotentRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/roadmap/revisions/${reApproved.approvedRevision.id}/epics/${reuseEpic.id}/select-initiative`,
      headers: FOUNDER_HEADERS,
      payload: {
        mode: 'reuse',
        existingInitiativeId: reusableUnboundInit.id,
        expectedContentDigest: reApproved.approvedRevision.contentDigest
      }
    });
    expect(idempotentRes.statusCode).toBe(200);
    expect(idempotentRes.json<SelectRoadmapEpicInitiativeResponse>().selection.id).toBe(
      reused.selection.id
    );

    // Non-human actor is rejected even on idempotent replay
    const systemSelectRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/roadmap/revisions/${reApproved.approvedRevision.id}/epics/${reuseEpic.id}/select-initiative`,
      headers: SYSTEM_HEADERS,
      payload: {
        mode: 'reuse',
        existingInitiativeId: reusableUnboundInit.id
      }
    });
    expect(systemSelectRes.statusCode).toBe(403);

    // 8. Staleness check detects feature inventory drift
    const existingFeat = (await featureRepo.listFeatures(productId))[0]!;
    const v2Rev = createFeatureRevision({
      id: createFeatureRevisionId('frev-drift-v2'),
      featureId: existingFeat.id,
      productId,
      revisionNumber: 2,
      supersedesRevisionId: existingFeat.activeRevisionId,
      revisionOrigin: 'founder-edited',
      authority: 'founder-approved',
      title: 'Core Auth Updated',
      conciseOutcome: 'Updated outcome',
      targetUsers: ['founders'],
      confidence: 'high',
      unknowns: [],
      evidence: [
        {
          sourceId: createSourceId('src-wishlist'),
          evidenceRef: {
            sourceRevisionId,
            locator: createEvidenceLocator('line:1')
          },
          sourceWording: 'Core Auth'
        }
      ],
      contentDigest: DIGEST,
      createdBy: ACTOR_ID,
      createdByActorType: 'human',
      createdAt: NOW
    });
    await featureRepo.appendFeatureRevisionAndUpdateItem(
      { ...existingFeat, activeRevisionId: v2Rev.id, latestRevisionNumber: 2, version: 2 },
      v2Rev,
      existingFeat.version
    );

    const staleCheckRes = await app.inject({
      method: 'GET',
      url: `/api/products/${productId}/roadmap/revisions/${approved.approvedRevision.id}/staleness`,
      headers: FOUNDER_HEADERS
    });
    expect(staleCheckRes.statusCode).toBe(200);
    expect(staleCheckRes.json<GetRoadmapStalenessResponse>().staleness.isStale).toBe(true);

    // 9. Direct one-off epic path without any roadmap on a clean product
    const cleanProdId = createProductId('prod-direct-only');
    await repository.saveProduct(
      createProduct({
        id: cleanProdId,
        name: 'Direct Product',
        slug: 'direct-product',
        createdBy: ACTOR_ID,
        createdAt: NOW
      })
    );
    const cleanRepo = createRegisteredRepository({
      id: createRegisteredRepositoryId('repo-direct'),
      productId: cleanProdId,
      provider: 'github',
      repositorySlug: 'org/direct',
      registeredBy: ACTOR_ID,
      registeredAt: NOW
    });
    await repository.saveRegisteredRepository(cleanRepo);

    const directMissingRepo = await app.inject({
      method: 'POST',
      url: `/api/products/${cleanProdId}/initiatives/direct-epic`,
      headers: FOUNDER_HEADERS,
      payload: {
        name: 'Direct Fix',
        slug: 'direct-fix',
        founderIntentSummary: 'Fix auth redirect',
        targetRepositoryId: 'repo-nonexistent'
      }
    });
    expect(directMissingRepo.statusCode).toBe(400);

    const directOk = await app.inject({
      method: 'POST',
      url: `/api/products/${cleanProdId}/initiatives/direct-epic`,
      headers: FOUNDER_HEADERS,
      payload: {
        name: 'Direct Fix',
        slug: 'direct-fix',
        founderIntentSummary: 'Fix auth redirect',
        targetRepositoryId: cleanRepo.id
      }
    });
    expect(directOk.statusCode).toBe(201);
    const directBody = directOk.json<CreateDirectEpicInitiativeResponse>();
    expect(directBody.selection.originKind).toBe('direct-epic');
    expect(directBody.initiative.selectedRepositoryId).toBe(cleanRepo.id);
    expect(directBody.intentSourceId).toBeTruthy();
  });
});
