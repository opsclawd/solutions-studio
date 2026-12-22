import crypto from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createActorId,
  createAuthenticatedActor,
  createEvidenceLocator,
  createEvidenceReference,
  createFeatureEvidenceItem,
  createFeatureId,
  createFeatureInventoryItem,
  createFeatureRevision,
  createFeatureRevisionId,
  createInstant,
  createProductId,
  createProductScope,
  createSourceId
} from '@solutions-studio/domain';
import { PGliteDatabaseClient } from '../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { SchemaMigrationRunner } from '../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { InMemoryObjectStore } from '../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { DeterministicFallbackGateway } from '../../src/infrastructure/generation/DeterministicFallbackGateway.js';
import {
  AuthenticationError,
  type IAuthenticator
} from '../../src/application/ports/identity/index.js';
import { composeOrchestratorHttpServerAsync } from '../../src/http/composition.js';

const sha = (v: string) => crypto.createHash('sha256').update(v, 'utf8').digest('hex');
const T0 = createInstant('2026-12-22T00:00:00.000Z');
const FOUNDER_HEADERS = { authorization: 'Bearer founder-token' };
const AGENT_HEADERS = { authorization: 'Bearer agent-token' };

describe('Integration: Feature Prioritization & Prerequisite Dependencies HTTP API (#136)', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()?.();
    }
  });

  async function setupServer() {
    const db = new PGliteDatabaseClient();
    await new SchemaMigrationRunner({ db }).migrate();

    const founderActor = createAuthenticatedActor({
      id: 'founder-1',
      name: 'Alice Founder',
      actorType: 'human',
      capabilities: ['product:manage', 'candidate:approve']
    });
    const agentActor = createAuthenticatedActor({
      id: 'agent-1',
      name: 'Automation Agent',
      actorType: 'agent',
      capabilities: ['product:manage', 'candidate:approve']
    });
    const authenticator: IAuthenticator = {
      async authenticate(token?: string) {
        if (token === 'founder-token') return founderActor;
        if (token === 'agent-token') return agentActor;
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

    return composed;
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
        const body = res.json();
        if (body.job?.status === 'succeeded') return body.job;
        if (body.job?.status === 'failed') {
          throw new Error(`Job ${jobId} failed: ${body.job.failureMessage}`);
        }
      }
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error(`Timed out waiting for job ${jobId}`);
  }

  it('executes full workflow: goals -> prioritization job -> dependency graph -> override constraints -> deferral -> product decision queue', async () => {
    const { app, repository } = await setupServer();
    const { PostgresFeatureInventoryRepository } =
      await import('../../src/infrastructure/persistence/postgres/PostgresFeatureInventoryRepository.js');
    const featureInventoryRepository = new PostgresFeatureInventoryRepository(
      (repository as unknown as { db: PGliteDatabaseClient }).db
    );

    const prodRes = await app.inject({
      method: 'POST',
      url: '/api/products',
      headers: FOUNDER_HEADERS,
      payload: {
        name: 'Priority Product',
        slug: 'priority-product',
        description: 'Integration test product'
      }
    });
    expect(prodRes.statusCode).toBe(201);
    const productId = (prodRes.json().id ?? prodRes.json().product?.id) as string;
    const pid = createProductId(productId);
    const scope = createProductScope(pid);

    const srcRev = await repository.captureSourceRevision({
      sourceId: createSourceId('src-strat-1'),
      sourceType: 'knowledge-document',
      category: 'business-strategy',
      title: 'Strategy Doc',
      scope,
      actorId: createActorId('founder-1'),
      capturedAt: T0,
      markdownText: '# Strategy\n@fixture-tradeoff\nPrioritize enterprise SSO and RBAC.'
    });
    const evRef = createEvidenceReference(srcRev.revision.id, createEvidenceLocator('section:1'));

    for (const [fId, revId, title] of [
      ['feat-auth', 'frev-auth', 'Enterprise SSO'],
      ['feat-rbac', 'frev-rbac', 'Workspace RBAC']
    ] as const) {
      const rev = createFeatureRevision({
        id: createFeatureRevisionId(revId),
        featureId: createFeatureId(fId),
        productId: pid,
        revisionNumber: 1,
        revisionOrigin: 'founder-authored',
        authority: 'founder-approved',
        title,
        conciseOutcome: `${title} outcome`,
        targetUsers: ['Admin'],
        confidence: 'high',
        unknowns: [],
        evidence: [
          createFeatureEvidenceItem({
            sourceId: createSourceId('src-strat-1'),
            evidenceRef: evRef,
            sourceWording: title
          })
        ],
        contentDigest: sha(fId),
        createdBy: createActorId('founder-1'),
        createdByActorType: 'human',
        createdAt: T0
      });
      await featureInventoryRepository.createFeatureWithRevision(
        createFeatureInventoryItem({
          id: createFeatureId(fId),
          scope,
          stableKey: fId,
          initialRevision: rev
        }),
        rev
      );
    }

    // 1. Non-human actor cannot create business goal
    const agentGoalRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/business-goals`,
      headers: AGENT_HEADERS,
      payload: {
        title: 'Agent Goal',
        description: 'Should fail',
        targetOutcome: 'Fail',
        importance: 'primary',
        rank: 1
      }
    });
    expect(agentGoalRes.statusCode).toBe(403);

    // 2. Founder creates business goal
    const goalRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/business-goals`,
      headers: FOUNDER_HEADERS,
      payload: {
        title: 'Enterprise Readiness',
        description: 'Enable SSO and RBAC',
        targetOutcome: 'Enterprise pilot onboarding',
        importance: 'primary',
        rank: 1
      }
    });
    expect(goalRes.statusCode).toBe(201);

    // 3. Start prioritization job & wait
    const startRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/prioritization/run`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(startRes.statusCode).toBe(202);
    const jobId = startRes.json().jobId as string;
    await waitForJobSucceeded(app, productId, jobId);

    // 4. Inspect priorities & dependency graph
    const priosRes = await app.inject({
      method: 'GET',
      url: `/api/products/${productId}/prioritization/features`,
      headers: FOUNDER_HEADERS
    });
    expect(priosRes.statusCode).toBe(200);
    expect(priosRes.json().priorities).toHaveLength(2);

    const graphRes = await app.inject({
      method: 'GET',
      url: `/api/products/${productId}/prioritization/dependency-graph`,
      headers: FOUNDER_HEADERS
    });
    expect(graphRes.statusCode).toBe(200);
    expect(graphRes.json().isAcyclic).toBe(true);
    expect(graphRes.json().executionOrder).toEqual(['feat-auth', 'feat-rbac']);

    // 5. Incompatible rank override violates hard-prerequisite (feat-auth -> feat-rbac)
    const badOverride = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/prioritization/override-order`,
      headers: FOUNDER_HEADERS,
      payload: {
        overrides: [
          {
            featureId: 'feat-rbac',
            priorityTier: 'must-have',
            proposedRank: 1,
            rationale: 'Try putting RBAC before Auth'
          },
          {
            featureId: 'feat-auth',
            priorityTier: 'high',
            proposedRank: 2,
            rationale: 'Auth second'
          }
        ]
      }
    });
    expect(badOverride.statusCode).toBe(409);
    expect(badOverride.json().code).toBe('INCOMPATIBLE_PRIORITY_OVERRIDE');
    expect(badOverride.json().details.constraintViolations).toHaveLength(1);

    // 6. Deferring prerequisite alone fails; atomic batch deferral succeeds
    const badDefer = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/prioritization/features/feat-auth/defer`,
      headers: FOUNDER_HEADERS,
      payload: { rationale: 'Defer auth only' }
    });
    expect(badDefer.statusCode).toBe(409);

    const goodDefer = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/prioritization/features/feat-auth/defer`,
      headers: FOUNDER_HEADERS,
      payload: {
        rationale: 'Defer both auth and dependent RBAC together',
        alsoDeferFeatureIds: ['feat-rbac']
      }
    });
    expect(goodDefer.statusCode).toBe(200);

    // Revision history preserved
    const revsRes = await app.inject({
      method: 'GET',
      url: `/api/products/${productId}/prioritization/features/feat-auth/revisions`,
      headers: FOUNDER_HEADERS
    });
    expect(revsRes.statusCode).toBe(200);
    expect(revsRes.json().revisions).toHaveLength(2);

    // 7. Cycle rejection on manual edge creation
    const cycleRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/prioritization/dependencies`,
      headers: FOUNDER_HEADERS,
      payload: {
        prerequisiteFeatureId: 'feat-rbac',
        dependentFeatureId: 'feat-auth',
        edgeType: 'hard-prerequisite',
        rationale: 'Would create a cycle'
      }
    });
    expect(cycleRes.statusCode).toBe(409);
    expect(cycleRes.json().code).toBe('DEPENDENCY_CYCLE_DETECTED');

    // 8. Product-scoped decision queue proposal & founder decision
    const proposalsRes = await app.inject({
      method: 'GET',
      url: `/api/products/${productId}/decisions/proposals`,
      headers: FOUNDER_HEADERS
    });
    expect(proposalsRes.statusCode).toBe(200);
    const proposals = proposalsRes.json().proposals;
    expect(proposals.length).toBeGreaterThanOrEqual(1);

    const decideRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/decisions/proposals/${proposals[0].id}/decide`,
      headers: FOUNDER_HEADERS,
      payload: {
        action: 'approve-recommended',
        rationale: 'Prioritize foundation first'
      }
    });
    expect(decideRes.statusCode).toBe(200);
    expect(decideRes.json().proposal.status).toBe('ANSWERED');
  });
});
