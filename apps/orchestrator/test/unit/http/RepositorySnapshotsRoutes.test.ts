import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { composeOrchestratorHttpServer } from '../../../src/http/composition.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { FilesystemObjectStore } from '../../../src/infrastructure/persistence/object-store/FilesystemObjectStore.js';
import { TestAuthenticator } from '../../../src/infrastructure/identity/TestAuthenticator.js';
import type { FetchLike } from '../../../src/infrastructure/repository/GitHubRepositoryReaderAdapter.js';

const SHA_1 = '1111111111111111111111111111111111111111';
const SHA_2 = '2222222222222222222222222222222222222222';

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers }
  });
}

function b64(content: string): string {
  return Buffer.from(content, 'utf8').toString('base64');
}

function sha1(content: string): string {
  return createHash('sha1').update(content, 'utf8').digest('hex');
}

describe('HTTP API: Repository Context Snapshots', () => {
  let tempDir: string;
  let server: FastifyInstance;
  let currentSha: string;

  beforeEach(async () => {
    currentSha = SHA_1;
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'http-repo-snaps-'));
    const repo = new FilesystemRequirementsRepository({
      baseDir: tempDir,
      objectStore: new FilesystemObjectStore({ baseDir: path.join(tempDir, 'blobs') })
    });

    const readme = '# Alpha\nProvides `/api/missing` endpoint.\n';
    const routeTs = 'export const ping = () => "pong";\n';
    const pkgJson = JSON.stringify({ dependencies: { tailwindcss: '^4.0.0' } });

    const fileMap = new Map<string, string>([
      ['README.md', readme],
      ['src/routes/ping.ts', routeTs],
      ['package.json', pkgJson]
    ]);

    const fetchImpl: FetchLike = async (input) => {
      const url = String(input);
      if (url.endsWith('/repos/acme/alpha')) {
        return jsonResponse({
          id: 1001,
          full_name: 'acme/alpha',
          default_branch: 'main',
          private: false
        });
      }
      if (url.includes('/commits/main')) {
        return jsonResponse({ sha: currentSha });
      }
      if (url.includes('/git/trees/')) {
        return jsonResponse({
          sha: currentSha,
          truncated: false,
          tree: [...fileMap.entries()].map(([p, content]) => ({
            path: p,
            type: 'blob',
            size: Buffer.byteLength(content, 'utf8'),
            sha: sha1(content)
          }))
        });
      }
      if (url.includes('/contents/')) {
        const afterContents = url.split('/contents/')[1]?.split('?')[0] ?? '';
        const decodedPath = decodeURIComponent(afterContents);
        const content = fileMap.get(decodedPath);
        if (content === undefined) {
          return jsonResponse({ message: 'Not Found' }, 404);
        }
        return jsonResponse({
          type: 'file',
          encoding: 'base64',
          size: Buffer.byteLength(content, 'utf8'),
          sha: sha1(content),
          content: b64(content)
        });
      }
      if (url.includes('/issues')) {
        return jsonResponse([
          {
            number: 10,
            title: 'Add webhook',
            state: 'open',
            labels: [{ name: 'feature' }],
            html_url: 'https://github.com/acme/alpha/issues/10',
            updated_at: '2026-03-01T00:00:00Z',
            created_at: '2026-03-01T00:00:00Z'
          }
        ]);
      }
      if (url.includes('/pulls')) {
        return jsonResponse([]);
      }
      return jsonResponse({ message: 'Not Found' }, 404);
    };

    const composed = composeOrchestratorHttpServer({
      repository: repo,
      storeDir: tempDir,
      provider: 'fake',
      authenticator: new TestAuthenticator(),
      repositoryReaderOptions: {
        github: {
          allowedRepositories: 'acme/*',
          fetchImpl
        }
      }
    });
    server = composed.app;
  });

  afterEach(async () => {
    await server.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  const founderHeaders = {
    'x-test-actor': 'operator-1'
  };
  const viewerHeaders = {
    authorization: 'Bearer test:viewer'
  };

  it('captures, lists, inspects, and checks staleness of repository snapshots with RBAC and product scope', async () => {
    const prodRes = await server.inject({
      method: 'POST',
      url: '/api/products',
      headers: founderHeaders,
      payload: { name: 'Alpha', slug: 'alpha' }
    });
    expect(prodRes.statusCode).toBe(201);
    const product = prodRes.json();

    const prodBRes = await server.inject({
      method: 'POST',
      url: '/api/products',
      headers: founderHeaders,
      payload: { name: 'Beta', slug: 'beta' }
    });
    const productB = prodBRes.json();

    const regRes = await server.inject({
      method: 'POST',
      url: `/api/products/${product.id}/repositories`,
      headers: founderHeaders,
      payload: { provider: 'github', repositorySlug: 'acme/alpha' }
    });
    expect(regRes.statusCode).toBe(201);
    const repository = regRes.json().repository;

    // Viewer cannot refresh snapshot (403)
    const forbiddenRes = await server.inject({
      method: 'POST',
      url: `/api/products/${product.id}/repositories/${repository.id}/snapshots`,
      headers: viewerHeaders,
      payload: {}
    });
    expect(forbiddenRes.statusCode).toBe(403);

    // Founder refreshes snapshot (201)
    const snapRes = await server.inject({
      method: 'POST',
      url: `/api/products/${product.id}/repositories/${repository.id}/snapshots`,
      headers: founderHeaders,
      payload: { disableGeneration: true }
    });
    expect(snapRes.statusCode).toBe(201);
    const created = snapRes.json();
    expect(created.snapshot.commitSha).toBe(SHA_1);
    expect(created.snapshot.designEvidence.authorityDistinction).toBe(
      'observed_repository_convention'
    );

    // Cross-product isolation returns 404
    const crossRes = await server.inject({
      method: 'GET',
      url: `/api/products/${productB.id}/repositories/${repository.id}/snapshots/${created.snapshot.id}`,
      headers: viewerHeaders
    });
    expect(crossRes.statusCode).toBe(404);

    // Viewer can list and inspect
    const listRes = await server.inject({
      method: 'GET',
      url: `/api/products/${product.id}/repositories/${repository.id}/snapshots`,
      headers: viewerHeaders
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().snapshots).toHaveLength(1);
    expect(listRes.json().snapshots[0].staleness.isStale).toBe(false);

    // Commit SHA advances -> staleness check flags stale and persists on GET
    currentSha = SHA_2;
    const staleRes = await server.inject({
      method: 'POST',
      url: `/api/products/${product.id}/repositories/${repository.id}/snapshots/${created.snapshot.id}/staleness`,
      headers: founderHeaders
    });
    expect(staleRes.statusCode).toBe(200);
    expect(staleRes.json().staleness.isStale).toBe(true);
    expect(staleRes.json().staleness.reasons).toContain('COMMIT_SHA_CHANGED');
    expect(staleRes.json().repository.refreshStatus).toBe('STALE');

    const getAfterStale = await server.inject({
      method: 'GET',
      url: `/api/products/${product.id}/repositories/${repository.id}/snapshots/${created.snapshot.id}`,
      headers: viewerHeaders
    });
    expect(getAfterStale.statusCode).toBe(200);
    expect(getAfterStale.json().staleness.isStale).toBe(true);
    expect(getAfterStale.json().staleness.reasons).toContain('COMMIT_SHA_CHANGED');
  });

  it('supports opt-in async operation mode (202 Accepted + polling) when X-Async-Operation header is set', async () => {
    const prodRes = await server.inject({
      method: 'POST',
      url: '/api/products',
      headers: founderHeaders,
      payload: { name: 'Gamma', slug: 'gamma' }
    });
    expect(prodRes.statusCode).toBe(201);
    const product = prodRes.json();

    const regRes = await server.inject({
      method: 'POST',
      url: `/api/products/${product.id}/repositories`,
      headers: founderHeaders,
      payload: { provider: 'github', repositorySlug: 'acme/alpha' }
    });
    expect(regRes.statusCode).toBe(201);
    const repository = regRes.json().repository;

    const asyncStart = await server.inject({
      method: 'POST',
      url: `/api/products/${product.id}/repositories/${repository.id}/snapshots`,
      headers: { ...founderHeaders, 'x-async-operation': 'true' },
      payload: { disableGeneration: true }
    });
    expect(asyncStart.statusCode).toBe(202);
    const op = asyncStart.json();
    expect(op.kind).toBe('repository.snapshot.capture');
    expect(typeof op.operationId).toBe('string');

    let polled = op;
    for (let i = 0; i < 20 && polled.status === 'running'; i += 1) {
      await new Promise((r) => setTimeout(r, 25));
      const pollRes = await server.inject({
        method: 'GET',
        url: `/api/products/${product.id}/async-operations/${op.operationId}`,
        headers: { ...founderHeaders, 'x-product-id': product.id }
      });
      expect(pollRes.statusCode).toBe(200);
      polled = pollRes.json();
    }
    expect(polled.status).toBe('succeeded');
    expect(polled.result?.snapshot?.commitSha).toBe(SHA_1);
  });
});
