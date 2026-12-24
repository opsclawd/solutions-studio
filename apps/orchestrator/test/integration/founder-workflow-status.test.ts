import { afterEach, describe, expect, it } from 'vitest';
import {
  createActorId,
  createAuthenticatedActor,
  createInstant,
  createProduct,
  createInitiative
} from '@solutions-studio/domain';
import {
  AuthenticationError,
  type IAuthenticator
} from '../../src/application/ports/identity/index.js';
import { composeOrchestratorHttpServerAsync } from '../../src/http/composition.js';
import { DeterministicFallbackGateway } from '../../src/infrastructure/generation/DeterministicFallbackGateway.js';
import { InMemoryObjectStore } from '../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { PGliteDatabaseClient } from '../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { SchemaMigrationRunner } from '../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';

const NOW = createInstant('2026-12-24T00:00:00.000Z');

describe('GET /api/products/:productId/workflow-status integration', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it('returns scoped workflow status and fails closed on scope mismatches', async () => {
    const db = new PGliteDatabaseClient();
    await new SchemaMigrationRunner({ db }).migrate();

    const authenticator: IAuthenticator = {
      async authenticate(token?: string) {
        if (token === 'Bearer founder-token' || token === 'founder-token') {
          return createAuthenticatedActor({
            id: createActorId('founder-1'),
            name: 'Founder',
            actorType: 'human',
            capabilities: ['product:manage', 'baseline:create']
          });
        }
        throw new AuthenticationError('Unauthorized');
      }
    };

    const composed = await composeOrchestratorHttpServerAsync({
      dbClient: db,
      objectStore: new InMemoryObjectStore(),
      generationGateway: new DeterministicFallbackGateway(),
      authenticator
    });
    cleanups.push(() => composed.app.close());

    await composed.repository.saveProduct(
      createProduct({
        id: 'prod-a',
        name: 'Product A',
        slug: 'product-a',
        createdBy: 'founder-1',
        createdAt: NOW
      })
    );
    await composed.repository.saveProduct(
      createProduct({
        id: 'prod-b',
        name: 'Product B',
        slug: 'product-b',
        createdBy: 'founder-1',
        createdAt: NOW
      })
    );
    await composed.repository.saveInitiative(
      createInitiative({
        id: 'init-b',
        productId: 'prod-b',
        name: 'Init B',
        slug: 'init-b',
        createdBy: 'founder-1',
        createdAt: NOW
      })
    );

    const okRes = await composed.app.inject({
      method: 'GET',
      url: '/api/products/prod-a/workflow-status',
      headers: {
        authorization: 'Bearer founder-token',
        'x-product-id': 'prod-a'
      }
    });
    expect(okRes.statusCode).toBe(200);
    const okBody = okRes.json();
    expect(okBody.productId).toBe('prod-a');
    expect(okBody.currentStage).toBe('product-setup');

    const headerMismatch = await composed.app.inject({
      method: 'GET',
      url: '/api/products/prod-a/workflow-status',
      headers: {
        authorization: 'Bearer founder-token',
        'x-product-id': 'prod-b'
      }
    });
    expect(headerMismatch.statusCode).toBe(400);

    const crossInit = await composed.app.inject({
      method: 'GET',
      url: '/api/products/prod-a/workflow-status?initiativeId=init-b',
      headers: {
        authorization: 'Bearer founder-token',
        'x-product-id': 'prod-a'
      }
    });
    expect([403, 404]).toContain(crossInit.statusCode);

    const unauthRes = await composed.app.inject({
      method: 'GET',
      url: '/api/products/prod-a/workflow-status'
    });
    expect(unauthRes.statusCode).toBe(401);

    const initHeaderMismatch = await composed.app.inject({
      method: 'GET',
      url: '/api/products/prod-a/workflow-status?initiativeId=init-a',
      headers: {
        authorization: 'Bearer founder-token',
        'x-product-id': 'prod-a',
        'x-initiative-id': 'init-b'
      }
    });
    expect(initHeaderMismatch.statusCode).toBe(400);

    const missingCandidateRes = await composed.app.inject({
      method: 'GET',
      url: '/api/products/prod-a/workflow-status?candidateId=cand-does-not-exist',
      headers: {
        authorization: 'Bearer founder-token',
        'x-product-id': 'prod-a'
      }
    });
    expect([403, 404]).toContain(missingCandidateRes.statusCode);

    const missingSessionRes = await composed.app.inject({
      method: 'GET',
      url: '/api/products/prod-a/workflow-status?sessionId=sess-does-not-exist',
      headers: {
        authorization: 'Bearer founder-token',
        'x-product-id': 'prod-a'
      }
    });
    expect([403, 404]).toContain(missingSessionRes.statusCode);
  });
});
