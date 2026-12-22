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
import {
  createActorId,
  createCandidateFinding,
  createClarificationProposal,
  createClarificationProposalId,
  createDiscoverySessionId,
  createEvidenceLocator,
  createEvidenceReference,
  createFindingId,
  createInitiativeScope,
  createInstant,
  createSourceId,
  LEGACY_PRODUCT_ID
} from '@solutions-studio/domain';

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
    expect(detailRes.json().latestJob.checkpoints).toHaveLength(6);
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

  it('executes individual and bulk founder decisions with auth, strict DTO, concurrency, and persistence', async () => {
    const prodId = await createProduct('Founder Queue Prod', 'fq-prod');
    const initRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/initiatives`,
      headers: FOUNDER_HEADERS,
      payload: { name: 'Init FQ', slug: 'init-fq' }
    });
    expect(initRes.statusCode).toBe(201);
    const initiativeId = initRes.json().id as string;
    const scope = createInitiativeScope(prodId, initiativeId);

    const startRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/discovery-sessions`,
      headers: FOUNDER_HEADERS,
      payload: {
        initiativeId,
        title: 'Founder Decision Session',
        featureIntentSummary: 'Test decision queue'
      }
    });
    expect(startRes.statusCode).toBe(201);
    const sessionId = startRes.json().session.id as string;

    const nowTs = createInstant('2026-12-21T12:00:00Z');
    const captured = await composed.repository.captureSourceRevision({
      sourceId: createSourceId('src-fq-1'),
      sourceType: 'knowledge-document',
      category: 'feature-intent',
      intakeMethod: 'paste',
      markdownText: '# Intent\nCheckout flow',
      capturedAt: nowTs,
      actorId: createActorId('reviewer'),
      scope
    });
    const ev = createEvidenceReference(captured.revision.id, createEvidenceLocator('#L1'));

    const f1 = createCandidateFinding({
      id: createFindingId('find-fq-1'),
      type: 'contradiction',
      severity: 'blocker',
      impact: 'Conflict 1',
      affectedRequirementRevisions: [],
      evidence: [ev],
      discoveredBy: 'heuristic',
      disposition: 'OPEN',
      scope
    });
    const f2 = createCandidateFinding({
      id: createFindingId('find-fq-2'),
      type: 'contradiction',
      severity: 'blocker',
      impact: 'Conflict 2',
      affectedRequirementRevisions: [],
      evidence: [ev],
      discoveredBy: 'heuristic',
      disposition: 'OPEN',
      scope
    });
    await composed.repository.saveCandidateFinding(f1);
    await composed.repository.saveCandidateFinding(f2);

    const p1 = createClarificationProposal({
      id: createClarificationProposalId('prop-fq-1'),
      scope,
      sessionId: createDiscoverySessionId(sessionId),
      inputDigest: '1'.repeat(64),
      groupKey: 'a'.repeat(64),
      authorityClass: 'material-product-decision',
      requiresFounderDecision: true,
      findingIds: [f1.id],
      affectedRequirementRevisionIds: [],
      affectedScopeSummary: 'Checkout',
      question: 'Question 1?',
      whyMaterial: 'Material 1',
      alternatives: [
        { id: 'alt-1', label: 'A1', description: 'D1', tradeoffs: ['T1'] },
        { id: 'alt-2', label: 'A2', description: 'D2', tradeoffs: ['T2'] }
      ],
      recommendedAlternativeId: 'alt-1',
      recommendationRationale: 'Safe',
      recommendationTradeoffs: ['Minor'],
      evidence: [ev],
      establishedFacts: [{ statement: 'Fact', evidence: [ev] }],
      explicitAssumptions: ['Assumes single currency'],
      isDesignRelated: false,
      designReferences: [],
      createdBy: createActorId('agent-1'),
      createdAt: nowTs,
      updatedAt: nowTs
    });
    const p2 = createClarificationProposal({
      ...p1,
      id: createClarificationProposalId('prop-fq-2'),
      groupKey: 'b'.repeat(64),
      findingIds: [f2.id],
      question: 'Question 2?'
    });
    await composed.repository.saveClarificationProposal(p1);
    await composed.repository.saveClarificationProposal(p2);

    // 1. Unauthenticated -> 401
    const unauthRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/discovery-sessions/${sessionId}/proposals/${p1.id}/decide`,
      payload: {
        action: 'defer',
        expectedVersion: 1,
        expectedInputDigest: p1.inputDigest,
        rationale: 'Unauth'
      }
    });
    expect(unauthRes.statusCode).toBe(401);

    // 2. Viewer -> 403 FORBIDDEN
    const viewerRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/discovery-sessions/${sessionId}/proposals/${p1.id}/decide`,
      headers: VIEWER_HEADERS,
      payload: {
        action: 'defer',
        expectedVersion: 1,
        expectedInputDigest: p1.inputDigest,
        rationale: 'Viewer'
      }
    });
    expect(viewerRes.statusCode).toBe(403);

    // 3. Strict DTO rejects client-supplied actorId -> 400
    const spoofRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/discovery-sessions/${sessionId}/proposals/${p1.id}/decide`,
      headers: FOUNDER_HEADERS,
      payload: {
        action: 'defer',
        expectedVersion: 1,
        expectedInputDigest: p1.inputDigest,
        rationale: 'Spoof attempt',
        actorId: 'fake-founder'
      }
    });
    expect(spoofRes.statusCode).toBe(400);

    // 4. Individual defer -> 200 DEFERRED
    const deferRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/discovery-sessions/${sessionId}/proposals/${p1.id}/decide`,
      headers: FOUNDER_HEADERS,
      payload: {
        action: 'defer',
        expectedVersion: 1,
        expectedInputDigest: p1.inputDigest,
        rationale: 'Need legal input'
      }
    });
    expect(deferRes.statusCode).toBe(200);
    expect(deferRes.json().proposal.status).toBe('DEFERRED');
    expect(deferRes.json().readiness.isDecisionQueueClear).toBe(false);

    // 5. Stale version -> 409 CONCURRENCY_CONFLICT
    const staleVersionRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/discovery-sessions/${sessionId}/proposals/${p1.id}/decide`,
      headers: FOUNDER_HEADERS,
      payload: {
        action: 'approve-recommended',
        expectedVersion: 1,
        expectedInputDigest: p1.inputDigest,
        rationale: 'Stale version'
      }
    });
    expect(staleVersionRes.statusCode).toBe(409);
    expect(staleVersionRes.json().code).toBe('CONCURRENCY_CONFLICT');

    // 6. Bulk preview -> 200
    const bulkItems = [
      {
        proposalId: p1.id,
        expectedVersion: 2,
        expectedInputDigest: p1.inputDigest,
        expectedRecommendedAlternativeId: p1.recommendedAlternativeId
      },
      {
        proposalId: p2.id,
        expectedVersion: 1,
        expectedInputDigest: p2.inputDigest,
        expectedRecommendedAlternativeId: p2.recommendedAlternativeId
      }
    ];
    const previewRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/discovery-sessions/${sessionId}/decisions/bulk-preview`,
      headers: FOUNDER_HEADERS,
      payload: { items: bulkItems }
    });
    expect(previewRes.statusCode).toBe(200);
    expect(previewRes.json().eligible).toBe(true);
    const previewDigest = previewRes.json().previewDigest as string;

    // 7. Bulk approve -> 200
    const bulkApproveRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/discovery-sessions/${sessionId}/decisions/bulk-approve`,
      headers: FOUNDER_HEADERS,
      payload: {
        items: bulkItems,
        rationale: 'Bulk approved in test',
        previewDigest
      }
    });
    expect(bulkApproveRes.statusCode).toBe(200);
    expect(bulkApproveRes.json().proposals).toHaveLength(2);
    expect(bulkApproveRes.json().readiness.isDecisionQueueClear).toBe(true);

    // 8. List founder decisions -> 200 (3 records: 1 defer + 2 bulk approve)
    const listDecisionsRes = await server.inject({
      method: 'GET',
      url: `/api/products/${prodId}/discovery-sessions/${sessionId}/decisions`,
      headers: VIEWER_HEADERS
    });
    expect(listDecisionsRes.statusCode).toBe(200);
    expect(listDecisionsRes.json().decisions).toHaveLength(3);
  });

  it('evaluates readiness, fails closed on 409 blocked/stale or 403 non-human/viewer, freezes baseline, and reopens scope via HTTP', async () => {
    const prodId = await createProduct('Readiness HTTP Prod', 'readiness-http-prod');
    const initRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/initiatives`,
      headers: FOUNDER_HEADERS,
      payload: { name: 'Init R', slug: 'init-r' }
    });
    expect(initRes.statusCode).toBe(201);
    const initiativeId = initRes.json().id as string;

    // Activate initiative
    const activateRes = await server.inject({
      method: 'PATCH',
      url: `/api/products/${prodId}/initiatives/${initiativeId}`,
      headers: FOUNDER_HEADERS,
      payload: { toState: 'ACTIVE' }
    });
    expect(activateRes.statusCode).toBe(200);

    // Start discovery session
    const startRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/discovery-sessions`,
      headers: FOUNDER_HEADERS,
      payload: {
        initiativeId,
        title: 'Readiness HTTP Session',
        featureIntentSummary: 'Checkout approval workflow'
      }
    });
    expect(startRes.statusCode).toBe(201);
    const sessionId = startRes.json().session.id as string;

    // 1. GET readiness while job is queued -> 200 with isReady=false
    const blockedReadinessRes = await server.inject({
      method: 'GET',
      url: `/api/products/${prodId}/discovery-sessions/${sessionId}/readiness`,
      headers: VIEWER_HEADERS
    });
    expect(blockedReadinessRes.statusCode).toBe(200);
    const blockedReadiness = blockedReadinessRes.json();
    expect(blockedReadiness.isReady).toBe(false);
    expect(
      blockedReadiness.blockers.some(
        (b: { ruleId: string }) => b.ruleId === 'no-in-flight-discovery-job'
      )
    ).toBe(true);

    // 2. Freeze while blocked -> 409 DISCOVERY_READINESS_BLOCKED
    const blockedFreezeRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/discovery-sessions/${sessionId}/baselines/freeze`,
      headers: FOUNDER_HEADERS,
      payload: {
        expectedReadinessDigest: blockedReadiness.readinessInputDigest,
        confirmExactBaselineInput: true
      }
    });
    expect(blockedFreezeRes.statusCode).toBe(409);
    expect(blockedFreezeRes.json().code).toBe('DISCOVERY_READINESS_BLOCKED');

    // 3. Freeze with stale digest -> 409 STALE_DISCOVERY_READINESS
    const staleFreezeRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/discovery-sessions/${sessionId}/baselines/freeze`,
      headers: FOUNDER_HEADERS,
      payload: {
        expectedReadinessDigest: '0'.repeat(64),
        confirmExactBaselineInput: true
      }
    });
    expect(staleFreezeRes.statusCode).toBe(409);
    expect(staleFreezeRes.json().code).toBe('STALE_DISCOVERY_READINESS');

    // 4. Freeze by viewer (lacks baseline:create) -> 403
    const viewerFreezeRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/discovery-sessions/${sessionId}/baselines/freeze`,
      headers: VIEWER_HEADERS,
      payload: {
        expectedReadinessDigest: blockedReadiness.readinessInputDigest,
        confirmExactBaselineInput: true
      }
    });
    expect(viewerFreezeRes.statusCode).toBe(403);

    // 5. Freeze by non-human actor via /api/baselines -> 403
    const agentBaselineRes = await server.inject({
      method: 'POST',
      url: '/api/baselines',
      headers: {
        authorization: 'Bearer test:agent',
        'x-product-id': prodId,
        'x-initiative-id': initiativeId
      },
      payload: {
        requirementRevisions: ['REQ-1-r1']
      }
    });
    expect(agentBaselineRes.statusCode).toBe(403);

    // 6. Run job to completion, accept compiled requirement, verify readiness passes and freeze succeeds
    await composed.backgroundJobWorker.runOnce();

    const reqsRes = await server.inject({
      method: 'GET',
      url: `/api/requirements/review-state?productId=${prodId}&initiativeId=${initiativeId}`,
      headers: VIEWER_HEADERS
    });
    expect(reqsRes.statusCode).toBe(200);
    const reqItems = (reqsRes.json().requirementRevisions ?? []) as Array<{
      id: string;
      resolutionState?: string;
    }>;
    expect(reqItems.length).toBeGreaterThan(0);

    for (const item of reqItems) {
      let targetRevId = item.id;
      if (item.resolutionState && item.resolutionState !== 'CLEAR') {
        const resolveRes = await server.inject({
          method: 'POST',
          url: `/api/requirements/${item.id}/resolve`,
          headers: { ...FOUNDER_HEADERS, 'x-product-id': prodId, 'x-initiative-id': initiativeId },
          payload: { rationale: 'Resolved in HTTP readiness test' }
        });
        expect(resolveRes.statusCode).toBe(200);
        targetRevId =
          resolveRes.json().requirementRevision?.id ?? resolveRes.json().id ?? targetRevId;
      }
      const acceptRes = await server.inject({
        method: 'POST',
        url: `/api/requirements/${targetRevId}/accept`,
        headers: { ...FOUNDER_HEADERS, 'x-product-id': prodId, 'x-initiative-id': initiativeId },
        payload: { rationale: 'Accepted in HTTP readiness test' }
      });
      expect(acceptRes.statusCode).toBe(200);
    }

    const readyRes = await server.inject({
      method: 'GET',
      url: `/api/products/${prodId}/discovery-sessions/${sessionId}/readiness`,
      headers: FOUNDER_HEADERS
    });
    expect(readyRes.statusCode).toBe(200);
    const readyReport = readyRes.json();
    expect(readyReport.blockers).toEqual([]);
    expect(readyReport.isReady).toBe(true);

    const freezeRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/discovery-sessions/${sessionId}/baselines/freeze`,
      headers: FOUNDER_HEADERS,
      payload: {
        expectedReadinessDigest: readyReport.readinessInputDigest,
        confirmExactBaselineInput: true
      }
    });
    expect(freezeRes.statusCode).toBe(201);
    const frozenBaselineId = freezeRes.json().baseline.id as string;

    // 7. Reopen scope -> 202 with previousBaselineId
    const reopenRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/discovery-sessions/${sessionId}/reopen`,
      headers: FOUNDER_HEADERS,
      payload: {
        rationale: 'Add post-MVP refund rule',
        featureIntent: 'Checkout approval workflow with refund policy',
        idempotencyKey: 'reopen-http-1'
      }
    });
    expect(reopenRes.statusCode).toBe(202);
    expect(reopenRes.json().previousBaselineId).toBe(frozenBaselineId);
  });
});
