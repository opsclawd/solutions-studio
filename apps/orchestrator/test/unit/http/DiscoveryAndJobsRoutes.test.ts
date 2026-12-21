import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import {
  composeOrchestratorHttpServer,
  type ComposedHttpServer
} from '../../../src/http/composition.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { FilesystemObjectStore } from '../../../src/infrastructure/persistence/object-store/FilesystemObjectStore.js';
import { TestAuthenticator } from '../../../src/infrastructure/identity/TestAuthenticator.js';
import { LEGACY_PRODUCT_ID } from '@solutions-studio/domain';

const FOUNDER_HEADERS = {
  authorization: 'Bearer test:reviewer'
};

const VIEWER_HEADERS = {
  authorization: 'Bearer test:viewer'
};

describe('HTTP API: Discovery Sessions & Background Jobs', () => {
  let tempDir: string;
  let composed: ComposedHttpServer;
  let server: FastifyInstance;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'http-discovery-test-'));
    const repo = new FilesystemRequirementsRepository({
      baseDir: tempDir,
      objectStore: new FilesystemObjectStore({ baseDir: path.join(tempDir, 'blobs') })
    });
    composed = composeOrchestratorHttpServer({
      repository: repo,
      storeDir: tempDir,
      provider: 'fake',
      startBackgroundWorker: false,
      authenticator: new TestAuthenticator({ allowAnonymousFallback: false })
    });
    server = composed.app;
  });

  afterEach(async () => {
    await server.close().catch(() => {});
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  });

  async function createProduct(name: string, slug: string): Promise<string> {
    const res = await server.inject({
      method: 'POST',
      url: '/api/products',
      headers: FOUNDER_HEADERS,
      payload: { name, slug }
    });
    expect(res.statusCode).toBe(201);
    return res.json().id as string;
  }

  it('starts discovery session, deduplicates idempotency key, runs background job to completion, and survives restart', async () => {
    const productId = await createProduct('Discovery Product', 'discovery-product');

    // Start discovery
    const startRes = await server.inject({
      method: 'POST',
      url: `/api/products/${productId}/discovery-sessions`,
      headers: { ...FOUNDER_HEADERS, 'x-product-id': productId },
      payload: {
        title: 'Billing Discovery',
        featureIntentSummary: 'Explore Stripe usage metering',
        idempotencyKey: 'idem-billing-1'
      }
    });
    expect(startRes.statusCode).toBe(201);
    const startBody = startRes.json();
    expect(startBody.idempotentReplay).toBe(false);
    expect(startBody.session.status).toBe('active');
    expect(startBody.job.status).toBe('queued');

    // Idempotent replay -> 200 with same IDs
    const replayRes = await server.inject({
      method: 'POST',
      url: `/api/products/${productId}/discovery-sessions`,
      headers: FOUNDER_HEADERS,
      payload: {
        title: 'Billing Discovery',
        featureIntentSummary: 'Explore Stripe usage metering',
        idempotencyKey: 'idem-billing-1'
      }
    });
    expect(replayRes.statusCode).toBe(200);
    expect(replayRes.json().idempotentReplay).toBe(true);
    expect(replayRes.json().job.id).toBe(startBody.job.id);

    // Idempotency conflict -> 409
    const conflictRes = await server.inject({
      method: 'POST',
      url: `/api/products/${productId}/discovery-sessions`,
      headers: FOUNDER_HEADERS,
      payload: {
        title: 'Different Title',
        featureIntentSummary: 'Different intent',
        idempotencyKey: 'idem-billing-1'
      }
    });
    expect(conflictRes.statusCode).toBe(409);
    expect(conflictRes.json().code).toBe('IDEMPOTENCY_CONFLICT');

    // Run worker once -> completes all 4 baseline discovery stages
    await composed.backgroundJobWorker.runOnce();

    const detailRes = await server.inject({
      method: 'GET',
      url: `/api/products/${productId}/discovery-sessions/${startBody.session.id}`,
      headers: VIEWER_HEADERS
    });
    expect(detailRes.statusCode).toBe(200);
    expect(detailRes.json().session.status).toBe('completed');
    expect(detailRes.json().latestJob.status).toBe('succeeded');
    expect(detailRes.json().latestJob.checkpoints).toHaveLength(5);
    expect(detailRes.json().attempts).toHaveLength(1);

    // Simulate process restart against same storeDir
    await server.close();
    const restarted = composeOrchestratorHttpServer({
      storeDir: tempDir,
      provider: 'fake',
      startBackgroundWorker: false,
      authenticator: new TestAuthenticator({ allowAnonymousFallback: false })
    });
    try {
      const afterRestartRes = await restarted.app.inject({
        method: 'GET',
        url: `/api/products/${productId}/jobs/${startBody.job.id}`,
        headers: VIEWER_HEADERS
      });
      expect(afterRestartRes.statusCode).toBe(200);
      expect(afterRestartRes.json().job.status).toBe('succeeded');
    } finally {
      await restarted.app.close();
    }
  });

  it('enforces auth, capability checks, cross-product isolation, X-Product-Id consistency, and cancellation', async () => {
    const prodA = await createProduct('Prod A', 'prod-a');
    const prodB = await createProduct('Prod B', 'prod-b');

    // Unauthenticated -> 401
    const unauth = await server.inject({
      method: 'POST',
      url: `/api/products/${prodA}/discovery-sessions`,
      payload: { title: 'T', featureIntentSummary: 'I' }
    });
    expect(unauth.statusCode).toBe(401);

    // Viewer lacks product:manage -> 403
    const forbidden = await server.inject({
      method: 'POST',
      url: `/api/products/${prodA}/discovery-sessions`,
      headers: VIEWER_HEADERS,
      payload: { title: 'T', featureIntentSummary: 'I' }
    });
    expect(forbidden.statusCode).toBe(403);

    // X-Product-Id mismatch -> 400
    const mismatch = await server.inject({
      method: 'GET',
      url: `/api/products/${prodA}/discovery-sessions`,
      headers: { ...VIEWER_HEADERS, 'x-product-id': prodB }
    });
    expect(mismatch.statusCode).toBe(400);

    // Legacy scope -> 400/403
    const legacyRes = await server.inject({
      method: 'POST',
      url: `/api/products/${LEGACY_PRODUCT_ID}/discovery-sessions`,
      headers: FOUNDER_HEADERS,
      payload: { title: 'T', featureIntentSummary: 'I' }
    });
    expect(legacyRes.statusCode).toBe(400);

    // Start in Prod A
    const startRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodA}/discovery-sessions`,
      headers: FOUNDER_HEADERS,
      payload: { title: 'Cancelable', featureIntentSummary: 'Test cancel' }
    });
    const jobId = startRes.json().job.id as string;
    const sessionId = startRes.json().session.id as string;

    // Cross-product lookup -> 404
    const crossGet = await server.inject({
      method: 'GET',
      url: `/api/products/${prodB}/discovery-sessions/${sessionId}`,
      headers: VIEWER_HEADERS
    });
    expect(crossGet.statusCode).toBe(404);

    // Cancel queued job -> 200 cancelled
    const cancelRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodA}/jobs/${jobId}/cancel`,
      headers: FOUNDER_HEADERS,
      payload: { reason: 'No longer needed' }
    });
    expect(cancelRes.statusCode).toBe(200);
    expect(cancelRes.json().job.status).toBe('cancelled');

    // Cannot resume cancelled job -> 409
    const resumeCancelled = await server.inject({
      method: 'POST',
      url: `/api/products/${prodA}/jobs/${jobId}/resume`,
      headers: FOUNDER_HEADERS,
      payload: { rationale: 'Try resume' }
    });
    expect(resumeCancelled.statusCode).toBe(409);
    expect(resumeCancelled.json().code).toBe('INVALID_JOB_STATE_TRANSITION');
  });

  it('generates, lists, and fetches clarification proposals with cross-product isolation', async () => {
    const prodA = await createProduct('Proposal Prod A', 'prop-prod-a');
    const prodB = await createProduct('Proposal Prod B', 'prop-prod-b');
    const initRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodA}/initiatives`,
      headers: FOUNDER_HEADERS,
      payload: { name: 'Init A', slug: 'init-a' }
    });
    expect(initRes.statusCode).toBe(201);
    const initiativeId = initRes.json().id as string;

    const startRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodA}/discovery-sessions`,
      headers: FOUNDER_HEADERS,
      payload: {
        initiativeId,
        title: 'Proposal Session',
        featureIntentSummary: 'Test proposals'
      }
    });
    expect(startRes.statusCode).toBe(201);
    const sessionId = startRes.json().session.id as string;

    const genRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodA}/discovery-sessions/${sessionId}/proposals/generate`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(genRes.statusCode).toBe(200);
    expect(genRes.json().proposals).toEqual([]);

    const listRes = await server.inject({
      method: 'GET',
      url: `/api/products/${prodA}/discovery-sessions/${sessionId}/proposals`,
      headers: VIEWER_HEADERS
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().proposals).toEqual([]);

    const missingPropRes = await server.inject({
      method: 'GET',
      url: `/api/products/${prodA}/discovery-sessions/${sessionId}/proposals/prop-nonexistent`,
      headers: VIEWER_HEADERS
    });
    expect(missingPropRes.statusCode).toBe(404);

    const crossListRes = await server.inject({
      method: 'GET',
      url: `/api/products/${prodB}/discovery-sessions/${sessionId}/proposals`,
      headers: VIEWER_HEADERS
    });
    expect(crossListRes.statusCode).toBe(404);
  });
});
