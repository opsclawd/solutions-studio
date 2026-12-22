import { afterEach, describe, expect, it } from 'vitest';
import {
  createAuthenticatedActor,
  createProductId,
  createProductScope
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

const FOUNDER_HEADERS = {
  authorization: 'Bearer founder-token'
};
const AGENT_HEADERS = {
  authorization: 'Bearer agent-token'
};

describe('Integration: Feature Inventory & Deduplication HTTP API (#134)', () => {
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
        if (token === 'founder-token') {
          return founderActor;
        }
        if (token === 'agent-token') {
          return agentActor;
        }
        throw new AuthenticationError('Missing or invalid token', { reason: 'UNAUTHENTICATED' });
      }
    };

    const composed = await composeOrchestratorHttpServerAsync({
      dbClient: db,
      objectStore: new InMemoryObjectStore(),
      authenticator,
      generationGateway: new DeterministicFallbackGateway(),
      fastifyOptions: { logger: false }
    });
    composed.backgroundJobWorker.start();

    cleanups.push(async () => {
      await composed.backgroundJobWorker.stop();
      await composed.app.close();
      await db.close();
    });

    return composed;
  }

  it('enforces authentication, product scope isolation, and human-only founder approvals end-to-end', async () => {
    const { app, repository } = await setupServer();

    // 1. Unauthenticated -> 401
    const unauth = await app.inject({
      method: 'GET',
      url: '/api/products/prod-1/feature-inventory'
    });
    expect(unauth.statusCode).toBe(401);

    // 2. Create two products
    const p1Res = await app.inject({
      method: 'POST',
      url: '/api/products',
      headers: FOUNDER_HEADERS,
      payload: { name: 'Product One', slug: 'product-one' }
    });
    expect(p1Res.statusCode).toBe(201);
    const prod1 = p1Res.json() as { id: string };

    const p2Res = await app.inject({
      method: 'POST',
      url: '/api/products',
      headers: FOUNDER_HEADERS,
      payload: { name: 'Product Two', slug: 'product-two' }
    });
    expect(p2Res.statusCode).toBe(201);
    const prod2 = p2Res.json() as { id: string };

    // 3. Header x-product-id mismatch -> 400
    const mismatch = await app.inject({
      method: 'GET',
      url: `/api/products/${prod1.id}/feature-inventory`,
      headers: { ...FOUNDER_HEADERS, 'x-product-id': prod2.id }
    });
    expect(mismatch.statusCode).toBe(400);

    // 4. Ingest two wish list sources in Product 1
    const srcARes = await app.inject({
      method: 'POST',
      url: `/api/products/${prod1.id}/sources`,
      headers: FOUNDER_HEADERS,
      payload: {
        category: 'feature-intent',
        intakeMethod: 'paste',
        title: 'wish-a.md',
        content:
          '# Auth\n- Allow enterprise teams to sign in using OIDC single sign-on. Priority: P1\n'
      }
    });
    expect(srcARes.statusCode, srcARes.body).toBe(201);
    const srcBRes = await app.inject({
      method: 'POST',
      url: `/api/products/${prod1.id}/sources`,
      headers: FOUNDER_HEADERS,
      payload: {
        category: 'feature-intent',
        intakeMethod: 'paste',
        title: 'wish-b.md',
        content: '# Security\n- Enterprise teams sign in using OIDC single sign-on\n'
      }
    });
    expect(srcBRes.statusCode, srcBRes.body).toBe(201);

    // 5. Enqueue extraction job
    const extractRes = await app.inject({
      method: 'POST',
      url: `/api/products/${prod1.id}/feature-inventory/extract`,
      headers: FOUNDER_HEADERS,
      payload: { idempotencyKey: 'api-extract-1' }
    });
    expect(extractRes.statusCode, extractRes.body).toBe(202);
    const { job } = extractRes.json() as { job: { id: string } };

    // Wait for job completion
    const deadline = Date.now() + 8000;
    let status = 'queued';
    while (Date.now() < deadline && status !== 'succeeded' && status !== 'failed') {
      const jobRes = await app.inject({
        method: 'GET',
        url: `/api/products/${prod1.id}/jobs/${job.id}`,
        headers: FOUNDER_HEADERS
      });
      status =
        (jobRes.json() as { job?: { status?: string }; status?: string }).job?.status ??
        (jobRes.json() as { status?: string }).status ??
        'unknown';
      if (status !== 'succeeded' && status !== 'failed') {
        await new Promise((r) => setTimeout(r, 25));
      }
    }
    expect(status).toBe('succeeded');

    // 6. List features in Product 1 and verify Product 2 is isolated
    const list1 = await app.inject({
      method: 'GET',
      url: `/api/products/${prod1.id}/feature-inventory`,
      headers: FOUNDER_HEADERS
    });
    expect(list1.statusCode).toBe(200);
    const features1 = (
      list1.json() as { features: Array<{ item: { id: string; version: number } }> }
    ).features;
    expect(features1).toHaveLength(2);

    const list2 = await app.inject({
      method: 'GET',
      url: `/api/products/${prod2.id}/feature-inventory`,
      headers: FOUNDER_HEADERS
    });
    expect((list2.json() as { features: unknown[] }).features).toHaveLength(0);

    // 7. Resolve evidence links
    const targetFeature = features1[0]!;
    const evRes = await app.inject({
      method: 'GET',
      url: `/api/products/${prod1.id}/feature-inventory/${targetFeature.item.id}/evidence`,
      headers: FOUNDER_HEADERS
    });
    expect(evRes.statusCode).toBe(200);
    const evBody = evRes.json() as { evidenceLinks: Array<{ resolved: boolean }> };
    expect(evBody.evidenceLinks[0]?.resolved).toBe(true);

    // 8. Non-human agent blocked from founder approval -> 403
    const agentApprove = await app.inject({
      method: 'POST',
      url: `/api/products/${prod1.id}/feature-inventory/${targetFeature.item.id}/lifecycle`,
      headers: AGENT_HEADERS,
      payload: { expectedVersion: targetFeature.item.version, action: 'accept' }
    });
    expect(agentApprove.statusCode).toBe(403);

    // 9. Human founder accepts feature -> 200
    const founderApprove = await app.inject({
      method: 'POST',
      url: `/api/products/${prod1.id}/feature-inventory/${targetFeature.item.id}/lifecycle`,
      headers: FOUNDER_HEADERS,
      payload: { expectedVersion: targetFeature.item.version, action: 'accept' }
    });
    expect(founderApprove.statusCode).toBe(200);

    // 10. Manual creation, edit, and archive
    const manualRes = await app.inject({
      method: 'POST',
      url: `/api/products/${prod1.id}/feature-inventory`,
      headers: FOUNDER_HEADERS,
      payload: {
        title: 'Audit log retention',
        conciseOutcome: 'Retain audit logs for 90 days',
        targetUsers: ['Compliance Officer']
      }
    });
    expect(manualRes.statusCode).toBe(201);
    const manual = manualRes.json() as { item: { id: string; version: number } };

    const editRes = await app.inject({
      method: 'PATCH',
      url: `/api/products/${prod1.id}/feature-inventory/${manual.item.id}`,
      headers: FOUNDER_HEADERS,
      payload: {
        expectedVersion: manual.item.version,
        conciseOutcome: 'Retain immutable audit logs for 365 days'
      }
    });
    expect(editRes.statusCode).toBe(200);
    const edited = editRes.json() as { item: { version: number; latestRevisionNumber: number } };
    expect(edited.item.latestRevisionNumber).toBe(2);

    const archiveRes = await app.inject({
      method: 'POST',
      url: `/api/products/${prod1.id}/feature-inventory/${manual.item.id}/archive`,
      headers: FOUNDER_HEADERS,
      payload: { expectedVersion: edited.item.version, archived: true, rationale: 'Out of scope' }
    });
    expect(archiveRes.statusCode).toBe(200);
    expect((archiveRes.json() as { archived: boolean }).archived).toBe(true);

    // Verify source count is intact
    const sources = await repository.listSourcesForScope(
      createProductScope(createProductId(prod1.id))
    );
    expect(sources).toHaveLength(2);
  });
});
