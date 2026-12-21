import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import type { FastifyInstance } from 'fastify';
import { composeOrchestratorHttpServer } from '../../../src/http/composition.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { FilesystemObjectStore } from '../../../src/infrastructure/persistence/object-store/FilesystemObjectStore.js';
import { TestAuthenticator } from '../../../src/infrastructure/identity/TestAuthenticator.js';

const REVIEWER_HEADERS = {
  authorization: 'Bearer test:reviewer'
};

const VIEWER_HEADERS = {
  authorization: 'Bearer test:viewer'
};

describe('HTTP API: Context Assembly & Manifests', () => {
  let tempDir: string;
  let repo: FilesystemRequirementsRepository;
  let server: FastifyInstance;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'http-ctx-test-'));
    repo = new FilesystemRequirementsRepository({
      baseDir: tempDir,
      objectStore: new FilesystemObjectStore({ baseDir: path.join(tempDir, 'blobs') })
    });
    const composed = composeOrchestratorHttpServer({
      repository: repo,
      storeDir: tempDir,
      provider: 'fake',
      authenticator: new TestAuthenticator({ allowAnonymousFallback: false })
    });
    server = composed.app;
  });

  afterEach(async () => {
    await server.close().catch(() => {});
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  });

  async function createProduct(name: string, slug: string) {
    const res = await server.inject({
      method: 'POST',
      url: '/api/products',
      headers: REVIEWER_HEADERS,
      payload: { name, slug }
    });
    expect(res.statusCode).toBe(201);
    return res.json().id as string;
  }

  it('enforces auth, capability checks, X-Product-Id header consistency, and legacy scope rejection', async () => {
    const productId = await createProduct('Ctx Product', 'ctx-product');

    // Unauthenticated
    const unauth = await server.inject({
      method: 'POST',
      url: `/api/products/${productId}/context/preview`,
      payload: {}
    });
    expect(unauth.statusCode).toBe(401);

    // Viewer cannot persist manifest (requires product:manage)
    const viewerCreate = await server.inject({
      method: 'POST',
      url: `/api/products/${productId}/context-manifests`,
      headers: VIEWER_HEADERS,
      payload: {}
    });
    expect(viewerCreate.statusCode).toBe(403);

    // Viewer can preview & list
    const viewerPreview = await server.inject({
      method: 'POST',
      url: `/api/products/${productId}/context/preview`,
      headers: VIEWER_HEADERS,
      payload: {}
    });
    expect(viewerPreview.statusCode).toBe(200);

    // X-Product-Id mismatch rejected
    const mismatch = await server.inject({
      method: 'GET',
      url: `/api/products/${productId}/context-manifests`,
      headers: { ...VIEWER_HEADERS, 'x-product-id': 'prod-other' }
    });
    expect(mismatch.statusCode).toBe(400);

    // Legacy product ID rejected
    const legacyRes = await server.inject({
      method: 'POST',
      url: '/api/products/LEGACY-UNSCOPED-PRODUCT/context/preview',
      headers: REVIEWER_HEADERS,
      payload: {}
    });
    expect(legacyRes.statusCode).toBe(400);
  });

  it('supports preview, create, list, historical get, cross-product isolation, and 422 fail-closed errors', async () => {
    const prodA = await createProduct('Product A', 'product-a');
    const prodB = await createProduct('Product B', 'product-b');

    const initRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodA}/initiatives`,
      headers: REVIEWER_HEADERS,
      payload: { name: 'Init One', slug: 'init-one' }
    });
    expect(initRes.statusCode).toBe(201);
    const initiativeId = initRes.json().id as string;

    // Add source in Product A
    const srcRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodA}/sources`,
      headers: REVIEWER_HEADERS,
      payload: {
        title: 'Product Spec',
        category: 'business-strategy',
        intakeMethod: 'paste',
        content: 'Initial product vision v1.'
      }
    });
    expect(srcRes.statusCode).toBe(201);
    const sourceId = srcRes.json().source.id as string;

    // Import design system in Product A
    const designRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodA}/design-artifacts`,
      headers: REVIEWER_HEADERS,
      payload: {
        artifactKind: 'product-design-system',
        title: 'Alpha Design System',
        sourceTool: 'claude-design',
        files: [
          {
            relativePath: 'DESIGN.md',
            contentBase64: Buffer.from('# Alpha DS\nPrimary: #123456', 'utf8').toString('base64')
          }
        ]
      }
    });
    expect(designRes.statusCode).toBe(201);

    // Preview context
    const previewRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodA}/context/preview`,
      headers: REVIEWER_HEADERS,
      payload: {
        initiativeId,
        operationType: 'requirements-compile',
        relevanceMode: 'deterministic',
        requiredSourceIds: [sourceId],
        requireDesignArtifacts: true
      }
    });
    expect(previewRes.statusCode).toBe(200);
    const previewBody = previewRes.json();
    expect(previewBody.manifest.designContext.hasDesignArtifacts).toBe(true);
    expect(previewBody.manifest.sources).toHaveLength(1);

    // Save context manifest
    const createRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodA}/context-manifests`,
      headers: REVIEWER_HEADERS,
      payload: {
        initiativeId,
        operationType: 'requirements-compile',
        relevanceMode: 'deterministic',
        requiredSourceIds: [sourceId],
        requireDesignArtifacts: true
      }
    });
    expect(createRes.statusCode).toBe(201);
    const manifestId = createRes.json().manifest.id as string;

    // Update source to v2
    const appendRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodA}/sources/${sourceId}/revisions`,
      headers: REVIEWER_HEADERS,
      payload: {
        content: 'Updated product vision v2.'
      }
    });
    expect(appendRes.statusCode).toBe(201);

    // List manifests
    const listRes = await server.inject({
      method: 'GET',
      url: `/api/products/${prodA}/context-manifests?initiativeId=${initiativeId}`,
      headers: VIEWER_HEADERS
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().items).toHaveLength(1);
    expect(listRes.json().items[0].staleness.isStale).toBe(true);

    // Get historical manifest -> returns exact v1 text & staleness
    const getRes = await server.inject({
      method: 'GET',
      url: `/api/products/${prodA}/context-manifests/${manifestId}`,
      headers: VIEWER_HEADERS
    });
    expect(getRes.statusCode).toBe(200);
    expect(getRes.json().evidence.sourceContents[0].content).toBe('Initial product vision v1.');
    expect(getRes.json().staleness.isStale).toBe(true);

    // Cross-product isolation: Product B cannot read Product A's manifest
    const crossGet = await server.inject({
      method: 'GET',
      url: `/api/products/${prodB}/context-manifests/${manifestId}`,
      headers: VIEWER_HEADERS
    });
    expect(crossGet.statusCode).toBe(404);

    // Fail-closed 422: missing required source
    const missingReq = await server.inject({
      method: 'POST',
      url: `/api/products/${prodA}/context/preview`,
      headers: REVIEWER_HEADERS,
      payload: {
        requiredSourceIds: ['src-does-not-exist']
      }
    });
    expect(missingReq.statusCode).toBe(422);

    // Fail-closed 422: required source exceeds budget
    const budgetExceeded = await server.inject({
      method: 'POST',
      url: `/api/products/${prodA}/context/preview`,
      headers: REVIEWER_HEADERS,
      payload: {
        requiredSourceIds: [sourceId],
        bounds: {
          maxTotalBytes: 10,
          maxItemBytes: 10,
          maxDesignTextBytes: 10
        }
      }
    });
    expect(budgetExceeded.statusCode).toBe(422);
  });
});
