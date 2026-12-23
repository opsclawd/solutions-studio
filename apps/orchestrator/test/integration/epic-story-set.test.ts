import { afterEach, describe, expect, it } from 'vitest';
import type {
  ApproveEpicStorySetResponseDto,
  CompileEpicStorySetResponseDto,
  GetEpicStorySetResponseDto,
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

describe('Epic whole-epic decomposition and story-set compilation integration (#143)', () => {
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
      payload: { rationale: 'Approved baseline product architecture policy for story-set tests' }
    });
    expect(policyApproveRes.statusCode).toBe(200);

    return { composed, productId, initiativeId, baselineId, scope };
  }

  it('compiles staged story set without mutating live stories, blocks agent approval, and promotes atomically on human approval', async () => {
    const gateway: IGenerationGateway = {
      async generate({ prompt }) {
        if (prompt.includes('Decompose this epic')) {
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
                  architectureTraceability: {
                    layerScope: ['domain', 'application'],
                    requiredPolicyRuleKeys: ['clean-architecture-boundaries']
                  }
                },
                {
                  sliceKey: 'billing',
                  title: 'Billing Invoices',
                  sliceKind: 'domain-capability',
                  objective: 'Enable invoice viewing',
                  inScope: ['Invoice list'],
                  outOfScope: ['Authentication'],
                  requirementRevisionIds: ['REQ-2-R1'],
                  prerequisiteSliceKeys: [],
                  independentVerificationSummary: 'Verify invoice listing',
                  architectureTraceability: {
                    layerScope: ['domain', 'application'],
                    requiredPolicyRuleKeys: ['clean-architecture-boundaries']
                  }
                }
              ],
              uncoveredRequirements: [],
              excludedOperatorSeedTaskIds: [],
              splitDecisions: []
            }),
            metadata: { model: 'fake-model' }
          };
        }

        const reqId = prompt.includes('REQ-1-R1') ? 'REQ-1-R1' : 'REQ-2-R1';
        return {
          text: [
            '# @baseline BASE-1',
            `# @requirements ${reqId}`,
            `Feature: ${reqId === 'REQ-1-R1' ? 'Authentication' : 'Billing'}`,
            '  As a user',
            `  I want ${reqId === 'REQ-1-R1' ? 'to sign in' : 'to view invoices'}`,
            '  So that I can use the platform',
            '',
            `  @requirements:${reqId}`,
            `  Scenario: ${reqId === 'REQ-1-R1' ? 'Sign in' : 'View invoices'}`,
            '    Given a registered user',
            '    When they perform the action',
            '    Then it succeeds'
          ].join('\n'),
          metadata: { model: 'fake-model' }
        };
      }
    };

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
    const compiled = compileRes.json<CompileEpicStorySetResponseDto>();
    expect(compiled.storySetRevision.status).toBe('READY_FOR_APPROVAL');
    expect(compiled.storySetRevision.promotionStatus).toBe('staged');
    expect(compiled.storySetRevision.stagedStories).toHaveLength(2);

    // Live stories endpoint must still be empty before human approval
    const liveBeforeRes = await composed.app.inject({
      method: 'GET',
      url: `/api/baselines/${baselineId}/stories`,
      headers: { ...FOUNDER_HEADERS, 'x-initiative-id': initiativeId }
    });
    expect(liveBeforeRes.statusCode).toBe(200);
    expect(liveBeforeRes.json()).toHaveLength(0);

    // Cross-product access is rejected
    const wrongScopeRes = await composed.app.inject({
      method: 'GET',
      url: `/api/products/prod-2/initiatives/${initiativeId}/epic-compilation/candidates/${candidate.id}/story-set`,
      headers: OTHER_PRODUCT_HEADERS
    });
    expect([403, 404]).toContain(wrongScopeRes.statusCode);

    // Non-human agent cannot approve
    const agentApproveRes = await composed.app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidate.id}/story-set/revisions/${compiled.storySetRevision.id}/approve`,
      headers: AGENT_HEADERS,
      payload: {
        expectedStorySetContentDigest: compiled.storySetRevision.storySetContentDigest
      }
    });
    expect(agentApproveRes.statusCode).toBe(403);

    // Human approval promotes all stories atomically
    const approveRes = await composed.app.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidate.id}/story-set/revisions/${compiled.storySetRevision.id}/approve`,
      headers: FOUNDER_HEADERS,
      payload: {
        expectedStorySetContentDigest: compiled.storySetRevision.storySetContentDigest,
        rationale: 'Verified story set coverage and slicing'
      }
    });
    expect(approveRes.statusCode).toBe(200);
    const approved = approveRes.json<ApproveEpicStorySetResponseDto>();
    expect(approved.storySetRevision.status).toBe('APPROVED');
    expect(approved.storySetRevision.promotionStatus).toBe('promoted');
    expect(approved.promotedStoryIds).toHaveLength(2);

    // Live stories endpoint now has both promoted stories
    const liveAfterRes = await composed.app.inject({
      method: 'GET',
      url: `/api/baselines/${baselineId}/stories`,
      headers: { ...FOUNDER_HEADERS, 'x-initiative-id': initiativeId }
    });
    expect(liveAfterRes.statusCode).toBe(200);
    expect(liveAfterRes.json()).toHaveLength(2);

    const getRes = await composed.app.inject({
      method: 'GET',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidate.id}/story-set`,
      headers: FOUNDER_HEADERS
    });
    expect(getRes.statusCode).toBe(200);
    expect(getRes.json<GetEpicStorySetResponseDto>().latestRevision?.status).toBe('APPROVED');
  });
});
