import { afterEach, describe, expect, it } from 'vitest';
import type {
  CompileEpicStorySetResponseDto,
  GetIndependentEpicReviewResponseDto,
  ResolveIndependentReviewEscalationResponseDto,
  RunIndependentEpicReviewResponseDto,
  StartEpicCompilationResponseDto
} from '@solutions-studio/contracts';
import {
  createActorId,
  createAuthenticatedActor,
  createInitiative,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createProduct,
  createProductId,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createRequirementsBaseline,
  createRequirementsBaselineId,
  createReviewerId
} from '@solutions-studio/domain';
import {
  AuthenticationError,
  type IAuthenticator
} from '../../src/application/ports/identity/index.js';
import type { IGenerationGateway } from '../../src/application/ports/generation/IGenerationGateway.js';
import { composeOrchestratorHttpServerAsync } from '../../src/http/composition.js';
import { DeterministicFallbackGateway } from '../../src/infrastructure/generation/DeterministicFallbackGateway.js';
import { InMemoryObjectStore } from '../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { PGliteDatabaseClient } from '../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { SchemaMigrationRunner } from '../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';

const NOW = createInstant('2026-12-23T06:00:00.000Z');
const FOUNDER_HEADERS = { authorization: 'Bearer founder-token', 'x-product-id': 'prod-1' };
const AGENT_HEADERS = { authorization: 'Bearer agent-token', 'x-product-id': 'prod-1' };
const OTHER_PRODUCT_HEADERS = { authorization: 'Bearer founder-token', 'x-product-id': 'prod-2' };

describe('Epic independent review HTTP API integration (#145)', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  async function setupServer(gateway?: IGenerationGateway) {
    const db = new PGliteDatabaseClient();
    await new SchemaMigrationRunner({ db }).migrate();

    const authenticator: IAuthenticator = {
      async authenticate(token?: string) {
        if (token === 'Bearer founder-token' || token === 'founder-token') {
          return createAuthenticatedActor({
            id: createActorId('founder-1'),
            name: 'Founder',
            actorType: 'human',
            capabilities: [
              'product:manage',
              'policy-constraint:author',
              'baseline:create',
              'projection:generate',
              'requirements:reconcile',
              'candidate:approve'
            ]
          });
        }
        if (token === 'Bearer agent-token' || token === 'agent-token') {
          return createAuthenticatedActor({
            id: createActorId('agent-1'),
            name: 'Automation Agent',
            actorType: 'agent',
            capabilities: [
              'product:manage',
              'policy-constraint:author',
              'baseline:create',
              'projection:generate',
              'requirements:reconcile',
              'candidate:approve'
            ]
          });
        }
        throw new AuthenticationError('Missing or invalid auth token');
      }
    };

    const composed = await composeOrchestratorHttpServerAsync({
      dbClient: db,
      objectStore: new InMemoryObjectStore(),
      generationGateway: gateway ?? new DeterministicFallbackGateway(),
      authenticator,
      startBackgroundWorker: false
    });
    cleanups.push(async () => {
      await composed.app.close();
      await db.close();
    });

    const productId = createProductId('prod-1');
    const initiativeId = createInitiativeId('init-1');
    await composed.repository.saveProduct(
      createProduct({
        id: productId,
        slug: 'prod-1',
        name: 'Product 1',
        createdBy: 'founder-1',
        createdAt: NOW
      })
    );
    await composed.repository.saveProduct(
      createProduct({
        id: createProductId('prod-2'),
        slug: 'prod-2',
        name: 'Product 2',
        createdBy: 'founder-1',
        createdAt: NOW
      })
    );
    await composed.repository.saveInitiative(
      createInitiative({
        id: initiativeId,
        productId,
        slug: 'init-1',
        name: 'Initiative 1',
        createdBy: 'founder-1',
        createdAt: NOW
      })
    );

    const scope = createInitiativeScope(productId, initiativeId);
    const req1 = createRequirementRevision({
      id: createRequirementRevisionId('REQ-1-R1'),
      requirementId: createRequirementId('REQ-1'),
      revision: 1,
      statement: 'Users can sign in with email and password',
      category: 'business-rule',
      origin: 'ASSUMED',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      scope
    });
    const req2 = createRequirementRevision({
      id: createRequirementRevisionId('REQ-2-R1'),
      requirementId: createRequirementId('REQ-2'),
      revision: 1,
      statement: 'Users can view monthly billing invoices',
      category: 'business-rule',
      origin: 'ASSUMED',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      scope
    });
    await composed.repository.saveRequirementRevision(req1);
    await composed.repository.saveRequirementRevision(req2);

    const baselineId = createRequirementsBaselineId('BASE-1');
    await composed.repository.saveRequirementsBaseline(
      createRequirementsBaseline({
        id: baselineId,
        requirements: [req1, req2],
        createdBy: createReviewerId('founder-1'),
        createdAt: NOW,
        scope
      })
    );

    const policyCreateRes = await composed.app.inject({
      method: 'POST',
      url: `/api/products/${productId}/architecture-policies`,
      headers: FOUNDER_HEADERS,
      payload: {
        slug: 'default-arch-policy',
        name: 'Default Architecture Policy',
        profileKind: 'clean-architecture-pragmatic-ddd-modular-monolith'
      }
    });
    expect(policyCreateRes.statusCode).toBe(201);
    const createdPolicy = policyCreateRes.json();
    const policyApproveRes = await composed.app.inject({
      method: 'POST',
      url: `/api/products/${productId}/architecture-policies/${createdPolicy.policy.id}/revisions/${createdPolicy.revision.id}/approve`,
      headers: FOUNDER_HEADERS,
      payload: { rationale: 'Approved baseline product architecture policy' }
    });
    expect(policyApproveRes.statusCode).toBe(200);

    return { composed, productId, initiativeId, baselineId };
  }

  function makeStorySetGateway(options?: {
    semanticFindings?: unknown[];
    injectCodeLeakage?: boolean;
  }): IGenerationGateway {
    const fallback = new DeterministicFallbackGateway();
    return {
      async generate(req) {
        if (req.prompt.includes('EPIC_INDEPENDENT_REVIEW_V1')) {
          return {
            text: JSON.stringify({ findings: options?.semanticFindings ?? [] }),
            metadata: { provider: 'fake', model: 'fake-reviewer' }
          };
        }
        if (req.prompt.includes('Decompose this epic')) {
          return {
            text: JSON.stringify({
              strategy: 'brownfield-capability-slices',
              slicingRationale: 'Split auth and billing into independent slices',
              slices: [
                {
                  sliceKey: 'auth',
                  title: 'User Authentication',
                  sliceKind: 'domain-capability',
                  objective: 'Enable email sign-in',
                  inScope: ['Email sign-in'],
                  outOfScope: ['Billing'],
                  requirementRevisionIds: ['REQ-1-R1'],
                  prerequisiteSliceKeys: [],
                  independentVerificationSummary: 'Verify sign-in flow',
                  dependsOnPreviousSlices: []
                },
                {
                  sliceKey: 'billing',
                  title: 'Billing Invoices',
                  sliceKind: 'domain-capability',
                  objective: 'View monthly invoices',
                  inScope: ['Invoice list'],
                  outOfScope: ['Payments'],
                  requirementRevisionIds: ['REQ-2-R1'],
                  prerequisiteSliceKeys: [],
                  independentVerificationSummary: 'Verify invoice list',
                  dependsOnPreviousSlices: []
                }
              ]
            }),
            metadata: { model: 'fake-model' }
          };
        }
        if (req.prompt.includes('Feature:')) {
          return fallback.generate(req);
        }
        const match = req.prompt.match(/REQ-\d+-R\d+/);
        const reqId = match ? match[0] : 'REQ-1-R1';
        return {
          text: [
            `Feature: ${reqId}`,
            `  @requirements:${reqId}`,
            `  Scenario: ${reqId === 'REQ-1-R1' ? 'Sign in' : 'View invoices'}`,
            '    Given a registered user',
            '    When they perform the action',
            ...(options?.injectCodeLeakage
              ? ['    Then verify apps/orchestrator/src/auth.ts succeeds']
              : ['    Then it succeeds'])
          ].join('\n'),
          metadata: { model: 'fake-model' }
        };
      }
    };
  }

  it('enforces product scoping, retry idempotency, human-only escalation resolution, and waivable vs non-waivable dispositions', async () => {
    const gateway = makeStorySetGateway({
      semanticFindings: [
        {
          category: 'material-assumption',
          ruleCode: 'SEM_MATERIAL_ASSUMPTION',
          severity: 'blocking',
          materiality: 'material',
          remediationEligibility: 'founder-decision-required',
          visualEvidenceMode: 'visual-inference',
          title: 'Material assumption on invoice retention',
          description: 'Assumes 12-month invoice retention without explicit requirement',
          recommendedAction: 'Confirm retention window with founder'
        }
      ]
    });

    const { composed, productId, initiativeId, baselineId } = await setupServer(gateway);

    const startRes = await composed.app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/start`,
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'greenfield-planning-only',
        prospectiveRepositorySlug: 'my-app',
        approvedBaselineId: baselineId,
        designBranchMode: 'no-design'
      }
    });
    expect(startRes.statusCode).toBe(201);
    const { candidate } = startRes.json<StartEpicCompilationResponseDto>();

    const compileRes = await composed.app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidate.id}/story-set/compile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(compileRes.statusCode).toBe(200);
    expect(compileRes.json<CompileEpicStorySetResponseDto>().storySetRevision.id).toBeTruthy();

    // Run independent review
    const runRes = await composed.app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidate.id}/independent-review/run`,
      headers: FOUNDER_HEADERS,
      payload: { idempotencyKey: 'http-run-1' }
    });
    expect(runRes.statusCode).toBe(200);
    const runBody = runRes.json<RunIndependentEpicReviewResponseDto>();
    expect(runBody.reusedExisting).toBe(false);
    expect(runBody.review.status).toBe('ESCALATED_TO_FOUNDER');
    expect(runBody.review.escalations).toHaveLength(1);
    const escalationId = runBody.review.escalations[0]!.id;

    // Retry with same idempotencyKey reuses existing review without duplicating findings
    const retryRes = await composed.app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidate.id}/independent-review/run`,
      headers: FOUNDER_HEADERS,
      payload: { idempotencyKey: 'http-run-1' }
    });
    expect(retryRes.statusCode).toBe(200);
    expect(retryRes.json<RunIndependentEpicReviewResponseDto>().reusedExisting).toBe(true);
    expect(retryRes.json<RunIndependentEpicReviewResponseDto>().review.id).toBe(runBody.review.id);

    // Cross-product GET is rejected
    const wrongProductGet = await composed.app.inject({
      method: 'GET',
      url: `/api/products/prod-2/initiatives/${initiativeId}/epic-compilation/candidates/${candidate.id}/independent-review`,
      headers: OTHER_PRODUCT_HEADERS
    });
    expect([403, 404]).toContain(wrongProductGet.statusCode);

    // Header-scope enforcement: x-product-id mismatch against path :productId is rejected
    const headerMismatchGet = await composed.app.inject({
      method: 'GET',
      url: `/api/products/prod-2/initiatives/${initiativeId}/epic-compilation/candidates/${candidate.id}/independent-review`,
      headers: FOUNDER_HEADERS
    });
    expect(headerMismatchGet.statusCode).toBe(403);

    // Body validation: invalid maxRemediationAttempts on /independent-review/run is rejected
    const invalidRunBody = await composed.app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidate.id}/independent-review/run`,
      headers: FOUNDER_HEADERS,
      payload: { maxRemediationAttempts: 99 }
    });
    expect(invalidRunBody.statusCode).toBe(400);

    // Body validation: empty rationale on escalation resolve is rejected
    const invalidResolveBody = await composed.app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidate.id}/independent-review/${runBody.review.id}/escalations/${escalationId}/resolve`,
      headers: FOUNDER_HEADERS,
      payload: { disposition: 'accepted-by-founder', rationale: '' }
    });
    expect(invalidResolveBody.statusCode).toBe(400);

    // GET independent review returns latest review and live report
    const getRes = await composed.app.inject({
      method: 'GET',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidate.id}/independent-review`,
      headers: FOUNDER_HEADERS
    });
    expect(getRes.statusCode).toBe(200);
    const getBody = getRes.json<GetIndependentEpicReviewResponseDto>();
    expect(getBody.latestReview?.id).toBe(runBody.review.id);
    expect(getBody.reviews).toHaveLength(1);

    // Non-human agent cannot resolve escalation
    const agentResolveRes = await composed.app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidate.id}/independent-review/${runBody.review.id}/escalations/${escalationId}/resolve`,
      headers: AGENT_HEADERS,
      payload: {
        disposition: 'accepted-by-founder',
        rationale: 'Agent attempt to waive'
      }
    });
    expect(agentResolveRes.statusCode).toBe(403);

    // Human founder resolves waivable semantic judgment escalation
    const humanResolveRes = await composed.app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidate.id}/independent-review/${runBody.review.id}/escalations/${escalationId}/resolve`,
      headers: FOUNDER_HEADERS,
      payload: {
        disposition: 'accepted-by-founder',
        rationale: '12-month retention is approved'
      }
    });
    expect(humanResolveRes.statusCode).toBe(200);
    const resolvedBody = humanResolveRes.json<ResolveIndependentReviewEscalationResponseDto>();
    expect(resolvedBody.review.status).toBe('PASSED');
    expect(resolvedBody.liveReport.isPassed).toBe(true);
  });

  it('rejects accepted-by-founder on non-waivable deterministic structural escalations over HTTP', async () => {
    const gateway = makeStorySetGateway({ injectCodeLeakage: true });
    const { composed, productId, initiativeId, baselineId } = await setupServer(gateway);

    const startRes = await composed.app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/start`,
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'greenfield-planning-only',
        prospectiveRepositorySlug: 'my-app',
        approvedBaselineId: baselineId,
        designBranchMode: 'no-design'
      }
    });
    const { candidate } = startRes.json<StartEpicCompilationResponseDto>();

    await composed.app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidate.id}/story-set/compile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });

    const runRes = await composed.app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidate.id}/independent-review/run`,
      headers: FOUNDER_HEADERS,
      payload: { maxRemediationAttempts: 0 }
    });
    expect(runRes.statusCode).toBe(200);
    const runBody = runRes.json<RunIndependentEpicReviewResponseDto>();
    expect(runBody.review.status).toBe('BLOCKED_EXHAUSTED');
    const esc = runBody.review.escalations[0]!;
    expect(esc.waivableByFounderDecision).toBe(false);

    const waiveRes = await composed.app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidate.id}/independent-review/${runBody.review.id}/escalations/${esc.id}/resolve`,
      headers: FOUNDER_HEADERS,
      payload: {
        disposition: 'accepted-by-founder',
        rationale: 'Attempt to waive deterministic blocker'
      }
    });
    expect(waiveRes.statusCode).toBe(400);

    // requires-upstream-change-and-rerun is accepted for non-waivable escalations, but keeps review non-PASSED
    const ackRes = await composed.app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidate.id}/independent-review/${runBody.review.id}/escalations/${esc.id}/resolve`,
      headers: FOUNDER_HEADERS,
      payload: {
        disposition: 'requires-upstream-change-and-rerun',
        rationale: 'Remove file path leakage in story set and rerun'
      }
    });
    expect(ackRes.statusCode).toBe(200);
    const ackBody = ackRes.json<ResolveIndependentReviewEscalationResponseDto>();
    expect(ackBody.review.status).not.toBe('PASSED');
    expect(ackBody.liveReport.isPassed).toBe(false);
  });
});
