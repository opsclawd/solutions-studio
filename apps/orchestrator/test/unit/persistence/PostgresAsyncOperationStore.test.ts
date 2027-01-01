import { PGlite } from '@electric-sql/pglite';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { PostgresAsyncOperationStore } from '../../../src/infrastructure/persistence/postgres/PostgresAsyncOperationStore.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { AsyncOperationRegistry } from '../../../src/http/asyncOperationRegistry.js';
import { composeOrchestratorHttpServerAsync } from '../../../src/http/composition.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';

describe('PostgresAsyncOperationStore & Restart Persistence', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    for (const dir of tempDirs.splice(0)) {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('persists completed and failed operations across AsyncOperationRegistry restarts and purges expired rows', async () => {
    const pgliteInstance = new PGlite();
    const db = new PGliteDatabaseClient({ pgliteInstance });
    try {
      const runner = new SchemaMigrationRunner({ db });
      await runner.migrate();

      let nowMs = Date.parse('2027-01-01T00:00:00.000Z');
      const clock = () => new Date(nowMs);

      const store1 = new PostgresAsyncOperationStore(db);
      const registry1 = new AsyncOperationRegistry({ store: store1, ttlMs: 60_000, clock });

      const op = await registry1.start({
        productId: 'prod-restart',
        kind: 'baseline.projection.stories',
        run: async () => ({
          projected: true,
          token: 'raw-secret-should-be-redacted',
          authorEmail: 'founder@example.com'
        })
      });

      const failOp = await registry1.start({
        productId: 'prod-restart',
        kind: 'discovery.proposals.generate',
        run: async () => {
          throw new Error('Failed with github_pat_1234567890123456789012');
        }
      });

      await new Promise((r) => setTimeout(r, 40));

      // Simulate orchestrator restart: create a brand-new store & registry against the same DB
      const store2 = new PostgresAsyncOperationStore(db);
      const registry2 = new AsyncOperationRegistry({ store: store2, ttlMs: 60_000, clock });

      const recovered = await registry2.get(op.operationId, 'prod-restart');
      expect(recovered?.status).toBe('succeeded');
      expect(recovered?.result).toEqual({
        projected: true,
        token: '[REDACTED]',
        authorEmail: 'founder@example.com'
      });

      // Cross-product isolation still holds after restart
      expect(await registry2.get(op.operationId, 'prod-other')).toBeUndefined();

      const recoveredFail = await registry2.get(failOp.operationId, 'prod-restart');
      expect(recoveredFail?.status).toBe('failed');
      expect(recoveredFail?.error).toContain('[REDACTED_KEY]');
      expect(recoveredFail?.error).not.toContain('github_pat_');

      // Advance past TTL and verify expiry + purge
      nowMs += 120_000;
      expect(await registry2.get(op.operationId, 'prod-restart')).toBeUndefined();
      const purgedCount = await registry2.purgeExpired();
      expect(purgedCount).toBe(2);
    } finally {
      await db.close();
    }
  });

  it('keeps completed X-Async-Operation results queryable over HTTP after orchestrator restart', async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), 'ss-async-restart-'));
    tempDirs.push(tempDir);

    const pgliteInstance = new PGlite();
    const underlyingClient = new PGliteDatabaseClient({ pgliteInstance });
    const createClientFactory = () => () => ({
      query: (sql: string, params?: readonly unknown[]) => underlyingClient.query(sql, params),
      exec: (sql: string) => underlyingClient.exec(sql),
      connect: async () => ({
        query: (sql: string, params?: readonly unknown[]) => underlyingClient.query(sql, params),
        exec: (sql: string) => underlyingClient.exec(sql),
        release: () => {}
      }),
      end: async () => {}
    });

    const server1 = await composeOrchestratorHttpServerAsync({
      connectionString: 'postgresql://app_user:secret@localhost:5432/solutions_studio',
      clientFactory: createClientFactory(),
      objectStore: new InMemoryObjectStore(),
      storeDir: path.join(tempDir, 'store'),
      autoMigrate: true,
      startBackgroundWorker: false
    });

    let operationId: string;
    let productId: string;

    try {
      await server1.app.ready();

      const createProductRes = await server1.app.inject({
        method: 'POST',
        url: '/api/products',
        payload: { name: 'Restart Test Product', slug: 'restart-test-product' }
      });
      expect(createProductRes.statusCode).toBe(201);
      productId = (createProductRes.json() as { id: string }).id;

      const createInitRes = await server1.app.inject({
        method: 'POST',
        url: `/api/products/${productId}/initiatives`,
        headers: {
          'x-product-id': productId
        },
        payload: {
          name: 'Restart Initiative',
          slug: 'restart-initiative'
        }
      });
      expect(createInitRes.statusCode).toBe(201);
      const initiativeId = (createInitRes.json() as { id: string }).id;

      const asyncRes = await server1.app.inject({
        method: 'POST',
        url: `/api/baselines/baseline-restart-1/projections`,
        headers: {
          'x-product-id': productId,
          'x-initiative-id': initiativeId,
          'x-async-operation': 'true'
        },
        payload: { artifactType: 'stories' }
      });
      expect(asyncRes.statusCode).toBe(202);
      const accepted = asyncRes.json() as { operationId: string; status: string };
      operationId = accepted.operationId;
      expect(accepted.status).toBe('running');

      // Wait briefly for the async operation to finish before closing server1
      for (let i = 0; i < 40; i += 1) {
        const pollRes = await server1.app.inject({
          method: 'GET',
          url: `/api/products/${productId}/async-operations/${operationId}`
        });
        expect(pollRes.statusCode).toBe(200);
        if ((pollRes.json() as { status: string }).status !== 'running') {
          break;
        }
        await new Promise((r) => setTimeout(r, 25));
      }
    } finally {
      await server1.app.close();
    }

    // Boot a brand-new orchestrator HTTP server against the same Postgres database
    const server2 = await composeOrchestratorHttpServerAsync({
      connectionString: 'postgresql://app_user:secret@localhost:5432/solutions_studio',
      clientFactory: createClientFactory(),
      objectStore: new InMemoryObjectStore(),
      storeDir: path.join(tempDir, 'store'),
      autoMigrate: true,
      startBackgroundWorker: false
    });

    try {
      await server2.app.ready();

      const afterRestartRes = await server2.app.inject({
        method: 'GET',
        url: `/api/products/${productId}/async-operations/${operationId}`
      });
      expect(afterRestartRes.statusCode).toBe(200);
      const body = afterRestartRes.json() as {
        operationId: string;
        status: string;
        productId: string;
      };
      expect(body.operationId).toBe(operationId);
      expect(body.productId).toBe(productId);
      expect(['succeeded', 'failed']).toContain(body.status);
    } finally {
      await server2.app.close();
      await underlyingClient.close();
    }
  });
});
