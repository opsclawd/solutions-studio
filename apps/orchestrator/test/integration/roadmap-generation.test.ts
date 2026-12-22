import { afterEach, describe, expect, it } from 'vitest';
import type {
  ApproveRoadmapRevisionResponse,
  GetProductRoadmapResponse,
  ListRoadmapRevisionsResponse,
  RoadmapEpicGraphDto,
  StartRoadmapGenerationResponse
} from '@solutions-studio/contracts';
import {
  createActorId,
  createAuthenticatedActor,
  createEvidenceLocator,
  createFeatureAlignmentId,
  createFeatureAlignmentRecord,
  createFeatureAlignmentRevision,
  createFeatureAlignmentRevisionId,
  createFeatureDependencyEdge,
  createFeatureDependencyEdgeId,
  createFeatureDependencyEdgeRevision,
  createFeatureDependencyEdgeRevisionId,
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
import { PostgresCapabilityAlignmentRepository } from '../../src/infrastructure/persistence/postgres/PostgresCapabilityAlignmentRepository.js';
import { PostgresFeatureInventoryRepository } from '../../src/infrastructure/persistence/postgres/PostgresFeatureInventoryRepository.js';
import { PostgresFeaturePrioritizationRepository } from '../../src/infrastructure/persistence/postgres/PostgresFeaturePrioritizationRepository.js';
import { SchemaMigrationRunner } from '../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';

const DIGEST = 'f'.repeat(64);
const NOW = createInstant('2026-01-01T00:00:00.000Z');
const FOUNDER_HEADERS = { authorization: 'Bearer founder-token' };
const SYSTEM_HEADERS = { authorization: 'Bearer system-token' };

describe('Roadmap generation HTTP workflow (#137)', () => {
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
    const systemActor = createAuthenticatedActor({
      id: 'system-1',
      name: 'System Bot',
      actorType: 'system',
      capabilities: ['product:manage', 'candidate:approve']
    });
    const authenticator: IAuthenticator = {
      async authenticate(token?: string) {
        if (token === 'founder-token') return founderActor;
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

    return { ...composed, db };
  }

  async function waitForJobSucceeded(
    app: Awaited<ReturnType<typeof setupServer>>['app'],
    productId: string,
    jobId: string
  ) {
    for (let i = 0; i < 100; i++) {
      const res = await app.inject({
        method: 'GET',
        url: `/api/products/${productId}/jobs/${jobId}`,
        headers: FOUNDER_HEADERS
      });
      if (res.statusCode === 200) {
        const body = res.json<{ job?: { status?: string; failureMessage?: string } }>();
        if (body.job?.status === 'succeeded') return body.job;
        if (body.job?.status === 'failed') {
          throw new Error(`Job ${jobId} failed: ${body.job.failureMessage}`);
        }
      }
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error(`Timed out waiting for job ${jobId}`);
  }

  it('generates advisory roadmap, supports human-only approval without mutating R1, and regenerates R3 without mutating approved R2', async () => {
    const { app, repository, db } = await setupServer();

    const productId = createProductId('prod-int-137');
    const scope = createProductScope(productId);
    const actorId = createActorId('founder-1');

    const featRepo = new PostgresFeatureInventoryRepository(db);
    const alignRepo = new PostgresCapabilityAlignmentRepository(db);
    const prioRepo = new PostgresFeaturePrioritizationRepository(db);

    await repository.saveProduct(
      createProduct({
        id: productId,
        name: 'Integration Product',
        slug: 'integration-product',
        createdBy: actorId,
        createdAt: NOW
      })
    );
    await repository.saveRegisteredRepository(
      createRegisteredRepository({
        id: createRegisteredRepositoryId('repo-api'),
        productId,
        provider: 'github',
        repositorySlug: 'org/api',
        status: 'ACTIVE',
        registeredBy: actorId,
        registeredAt: NOW
      })
    );
    await repository.saveRegisteredRepository(
      createRegisteredRepository({
        id: createRegisteredRepositoryId('repo-web'),
        productId,
        provider: 'github',
        repositorySlug: 'org/web',
        status: 'ACTIVE',
        registeredBy: actorId,
        registeredAt: NOW
      })
    );
    await repository.saveInitiative(
      createInitiative({
        id: 'init-api-1',
        productId,
        name: 'API Foundation',
        slug: 'org-api-foundation',
        lifecycleState: 'DRAFT',
        selectedRepositoryId: createRegisteredRepositoryId('repo-api'),
        createdBy: actorId,
        createdAt: NOW
      })
    );

    const srcRev = await repository.captureSourceRevision({
      sourceId: createSourceId('src-1'),
      sourceType: 'knowledge-document',
      category: 'business-strategy',
      title: 'Product Brief',
      scope,
      actorId,
      capturedAt: NOW,
      markdownText: '# Brief\nAuth foundation and portal UI.'
    });

    const addFeature = async (
      id: string,
      title: string,
      lifecycleState: 'accepted' | 'deferred',
      repoId: string
    ) => {
      const fid = createFeatureId(id);
      const revId = createFeatureRevisionId(`frev-${id}`);
      const rev = createFeatureRevision({
        id: revId,
        featureId: fid,
        productId,
        revisionNumber: 1,
        revisionOrigin: 'founder-authored',
        authority: 'founder-approved',
        title,
        conciseOutcome: `Deliver ${title}`,
        targetUsers: ['Founders'],
        confidence: 'high',
        unknowns: [],
        evidence: [
          {
            sourceId: createSourceId('src-1'),
            evidenceRef: {
              sourceRevisionId: srcRev.revision.id,
              locator: createEvidenceLocator('section:1')
            },
            sourceWording: title
          }
        ],
        contentDigest: DIGEST,
        createdBy: actorId,
        createdByActorType: 'human',
        createdAt: NOW
      });
      const item = createFeatureInventoryItem({
        id: fid,
        scope,
        stableKey: id,
        initialRevision: rev,
        lifecycleState
      });
      await featRepo.createFeatureWithRevision(item, rev);

      const aid = createFeatureAlignmentId(`align-${id}`);
      const arev = createFeatureAlignmentRevision({
        id: createFeatureAlignmentRevisionId(`farev-${id}`),
        alignmentId: aid,
        featureId: fid,
        productId,
        revisionNumber: 1,
        revisionOrigin: 'ai-aligned',
        authority: 'ai-advisory',
        classification: 'new',
        confidence: 'high',
        rationale: `Implement in ${repoId}`,
        suggestedDelta: `Add ${title} to ${repoId}`,
        alignedFeatureRevisionId: revId,
        alignedFeatureContentDigest: DIGEST,
        repositoryId: createRegisteredRepositoryId(repoId),
        snapshotAvailability: 'complete',
        contentDigest: DIGEST,
        createdBy: actorId,
        createdByActorType: 'system',
        createdAt: NOW
      });
      await alignRepo.createAlignmentWithRevision(
        createFeatureAlignmentRecord({
          id: aid,
          scope,
          featureId: fid,
          repositoryId: createRegisteredRepositoryId(repoId),
          initialRevision: arev,
          createdBy: actorId,
          createdAt: NOW
        }),
        arev
      );
    };

    await addFeature('f-api', 'Auth Foundation', 'accepted', 'repo-api');
    await addFeature('f-web', 'Portal UI', 'accepted', 'repo-web');
    await addFeature('f-def', 'Future Billing', 'deferred', 'repo-api');

    const edgeRev = createFeatureDependencyEdgeRevision({
      id: createFeatureDependencyEdgeRevisionId('erev-1'),
      edgeId: createFeatureDependencyEdgeId('edge-1'),
      productId,
      revisionNumber: 1,
      revisionOrigin: 'ai-proposed',
      authority: 'ai-advisory',
      status: 'accepted',
      edgeType: 'hard-prerequisite',
      rationale: 'Portal UI depends on Auth Foundation.',
      evidence: [],
      missingEvidence: ['Awaiting architecture review'],
      confidence: 'medium',
      contentDigest: DIGEST,
      createdBy: actorId,
      createdByActorType: 'human',
      createdAt: NOW
    });
    await prioRepo.saveDependencyEdge(
      createFeatureDependencyEdge({
        id: createFeatureDependencyEdgeId('edge-1'),
        scope,
        prerequisiteFeatureId: createFeatureId('f-api'),
        dependentFeatureId: createFeatureId('f-web'),
        edgeType: 'hard-prerequisite',
        activeRevision: edgeRev
      }),
      edgeRev
    );

    // 1. Trigger roadmap generation
    const genRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/roadmap/generate`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(genRes.statusCode).toBe(202);
    const { jobId } = genRes.json<StartRoadmapGenerationResponse>();

    await waitForJobSucceeded(app, productId, jobId);

    // 2. Inspect active advisory roadmap R1
    const getRes = await app.inject({
      method: 'GET',
      url: `/api/products/${productId}/roadmap`,
      headers: FOUNDER_HEADERS
    });
    expect(getRes.statusCode).toBe(200);
    const roadmap1 = getRes.json<GetProductRoadmapResponse>();
    expect(roadmap1.roadmap.authority).toBe('ai-advisory');
    expect(roadmap1.activeRevision.epics).toHaveLength(2);
    expect(roadmap1.activeRevision.unassignedFeatures.map((u) => u.featureId)).toEqual(['f-def']);

    // 3. Inspect epic graph
    const graphRes = await app.inject({
      method: 'GET',
      url: `/api/products/${productId}/roadmap/revisions/${roadmap1.activeRevision.id}/graph`,
      headers: FOUNDER_HEADERS
    });
    expect(graphRes.statusCode).toBe(200);
    const graph = graphRes.json<RoadmapEpicGraphDto>();
    expect(graph.epicDependencies).toHaveLength(1);
    expect(graph.epicDependencies[0]!.isCrossRepository).toBe(true);
    expect(graph.epicDependencies[0]!.canShareExecutionBatch).toBe(false);

    // 4. Non-human approval must fail closed (403)
    const botApprove = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/roadmap/revisions/${roadmap1.activeRevision.id}/approve`,
      headers: SYSTEM_HEADERS,
      payload: {}
    });
    expect(botApprove.statusCode).toBe(403);

    // 5. Human approval appends R2 without mutating R1
    const approveRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/roadmap/revisions/${roadmap1.activeRevision.id}/approve`,
      headers: FOUNDER_HEADERS,
      payload: { changeSummary: 'Founder approved wave plan' }
    });
    expect(approveRes.statusCode).toBe(200);
    const approved = approveRes.json<ApproveRoadmapRevisionResponse>();
    expect(approved.approvedRevision.revisionNumber).toBe(2);
    expect(approved.approvedRevision.supersedesRevisionId).toBe(roadmap1.activeRevision.id);
    expect(approved.roadmap.approvedRevisionId).toBe(approved.approvedRevision.id);

    // 6. Regenerate R3 -> leaves approvedRevisionId intact and sets pendingRevisionId
    const regenRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/roadmap/generate`,
      headers: FOUNDER_HEADERS,
      payload: { forceRegenerate: true }
    });
    expect(regenRes.statusCode).toBe(202);
    const { jobId: regenJobId } = regenRes.json<StartRoadmapGenerationResponse>();
    await waitForJobSucceeded(app, productId, regenJobId);

    const revsRes = await app.inject({
      method: 'GET',
      url: `/api/products/${productId}/roadmap/revisions`,
      headers: FOUNDER_HEADERS
    });
    expect(revsRes.statusCode).toBe(200);
    const { revisions } = revsRes.json<ListRoadmapRevisionsResponse>();
    expect(revisions).toHaveLength(3);

    const afterRegen = (
      await app.inject({
        method: 'GET',
        url: `/api/products/${productId}/roadmap`,
        headers: FOUNDER_HEADERS
      })
    ).json<GetProductRoadmapResponse>();
    expect(afterRegen.roadmap.approvedRevisionId).toBe(approved.approvedRevision.id);
    expect(afterRegen.roadmap.activeRevisionId).toBe(approved.approvedRevision.id);
    expect(afterRegen.pendingRevision?.revisionNumber).toBe(3);
  });
});
