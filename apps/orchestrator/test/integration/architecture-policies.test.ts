import { afterEach, describe, expect, it } from 'vitest';
import type {
  EpicCompilationCandidateDetailResponseDto,
  StartEpicCompilationResponseDto
} from '@solutions-studio/contracts';
import {
  createActorId,
  createAuthenticatedActor,
  createInitiative,
  createInstant,
  createProduct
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

const NOW = createInstant('2026-12-22T12:00:00.000Z');
const FOUNDER_HEADERS = {
  authorization: 'Bearer founder-token',
  'x-product-id': 'prod-1'
};
const AGENT_HEADERS = {
  authorization: 'Bearer agent-token',
  'x-product-id': 'prod-1'
};
const VIEWER_HEADERS = {
  authorization: 'Bearer viewer-token',
  'x-product-id': 'prod-1'
};

describe('Product Architecture Policies HTTP & Epic Compilation Integration (#181)', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  async function setupServer() {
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
            name: 'Planner Agent',
            actorType: 'agent',
            capabilities: ['product:manage', 'policy-constraint:author']
          });
        }
        if (token === 'Bearer viewer-token' || token === 'viewer-token') {
          return createAuthenticatedActor({
            id: createActorId('viewer-1'),
            name: 'Viewer',
            actorType: 'human',
            capabilities: ['product:manage']
          });
        }
        throw new AuthenticationError('Missing or invalid auth token');
      }
    };

    const composed = await composeOrchestratorHttpServerAsync({
      dbClient: db,
      objectStore: new InMemoryObjectStore(),
      generationGateway: new DeterministicFallbackGateway(),
      authenticator,
      startBackgroundWorker: false
    });

    await composed.repository.saveProduct(
      createProduct({
        id: 'prod-1',
        name: 'Product One',
        slug: 'product-one',
        createdAt: NOW,
        createdBy: 'founder-1'
      })
    );
    await composed.repository.saveInitiative(
      createInitiative({
        id: 'init-1',
        productId: 'prod-1',
        name: 'Initiative One',
        slug: 'initiative-one',
        lifecycleState: 'ACTIVE',
        createdAt: NOW,
        createdBy: 'founder-1'
      })
    );

    cleanups.push(async () => {
      await composed.app.close();
      await db.close();
    });

    return composed;
  }

  it('enforces authz, X-Product-Id scope, human-only approval, idempotent retries, and pins/stales epic compilation', async () => {
    const { app } = await setupServer();

    // 1. Profiles endpoint
    const profilesRes = await app.inject({
      method: 'GET',
      url: '/api/architecture-policy-profiles',
      headers: { authorization: 'Bearer founder-token' }
    });
    expect(profilesRes.statusCode).toBe(200);
    expect(profilesRes.json().profiles).toHaveLength(4);

    // 2. X-Product-Id mismatch rejected
    const mismatchRes = await app.inject({
      method: 'GET',
      url: '/api/products/prod-1/architecture-policies',
      headers: { authorization: 'Bearer founder-token', 'x-product-id': 'prod-other' }
    });
    expect(mismatchRes.statusCode).toBe(400);

    // 3. Viewer cannot create policy (403)
    const viewerCreate = await app.inject({
      method: 'POST',
      url: '/api/products/prod-1/architecture-policies',
      headers: VIEWER_HEADERS,
      payload: {
        slug: 'arch-pol',
        name: 'Arch Policy',
        profileKind: 'clean-architecture-pragmatic-ddd-modular-monolith'
      }
    });
    expect(viewerCreate.statusCode).toBe(403);

    // 4. Create policy with Idempotency-Key and retry
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/products/prod-1/architecture-policies',
      headers: { ...FOUNDER_HEADERS, 'idempotency-key': 'http-create-1' },
      payload: {
        slug: 'arch-pol',
        name: 'Arch Policy',
        profileKind: 'clean-architecture-pragmatic-ddd-modular-monolith'
      }
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json();

    const createRetry = await app.inject({
      method: 'POST',
      url: '/api/products/prod-1/architecture-policies',
      headers: { ...FOUNDER_HEADERS, 'idempotency-key': 'http-create-1' },
      payload: {
        slug: 'arch-pol',
        name: 'Arch Policy',
        profileKind: 'clean-architecture-pragmatic-ddd-modular-monolith'
      }
    });
    expect(createRetry.statusCode).toBe(200);
    expect(createRetry.json().replayed).toBe(true);

    // 5. Agent cannot approve revision (403)
    const agentApprove = await app.inject({
      method: 'POST',
      url: `/api/products/prod-1/architecture-policies/${created.policy.id}/revisions/${created.revision.id}/approve`,
      headers: AGENT_HEADERS,
      payload: { rationale: 'Agent trying to approve' }
    });
    expect(agentApprove.statusCode).toBe(403);

    // 6. Founder approves v1
    const approveV1 = await app.inject({
      method: 'POST',
      url: `/api/products/prod-1/architecture-policies/${created.policy.id}/revisions/${created.revision.id}/approve`,
      headers: { ...FOUNDER_HEADERS, 'idempotency-key': 'http-approve-1' },
      payload: { rationale: 'Founder approved v1' }
    });
    expect(approveV1.statusCode).toBe(200);
    expect(approveV1.json().revision.status).toBe('APPROVED');

    // Retry approve v1 idempotently
    const approveV1Retry = await app.inject({
      method: 'POST',
      url: `/api/products/prod-1/architecture-policies/${created.policy.id}/revisions/${created.revision.id}/approve`,
      headers: { ...FOUNDER_HEADERS, 'idempotency-key': 'http-approve-1' },
      payload: { rationale: 'Founder approved v1' }
    });
    expect(approveV1Retry.statusCode).toBe(200);
    expect(approveV1Retry.json().replayed).toBe(true);

    // 7. Start epic compilation — automatically pins v1
    const startRes = await app.inject({
      method: 'POST',
      url: '/api/products/prod-1/initiatives/init-1/epic-compilation/start',
      headers: FOUNDER_HEADERS,
      payload: {
        originKind: 'direct-epic',
        targetMode: 'greenfield-planning-only',
        prospectiveRepositorySlug: 'acme-green',
        designBranchMode: 'no-design'
      }
    });
    expect(startRes.statusCode).toBe(201);
    const started = startRes.json() as StartEpicCompilationResponseDto;
    expect(started.candidate.inputManifest.architecturePolicyRef?.policyRevisionId).toBe(
      created.revision.id
    );

    // 8. Create and approve v2 -> candidate live readiness reports STALE_ARCHITECTURE_POLICY
    const createV2 = await app.inject({
      method: 'POST',
      url: `/api/products/prod-1/architecture-policies/${created.policy.id}/revisions`,
      headers: FOUNDER_HEADERS,
      payload: {
        specification: {
          ...created.revision.specification,
          explicitNonGoals: ['Updated non-goal for v2']
        },
        rationale: 'Material update v2'
      }
    });
    expect(createV2.statusCode).toBe(201);
    const rev2 = createV2.json().revision;

    const approveV2 = await app.inject({
      method: 'POST',
      url: `/api/products/prod-1/architecture-policies/${created.policy.id}/revisions/${rev2.id}/approve`,
      headers: FOUNDER_HEADERS,
      payload: { rationale: 'Approve v2' }
    });
    expect(approveV2.statusCode).toBe(200);

    const detailRes = await app.inject({
      method: 'GET',
      url: `/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/${started.candidate.id}`,
      headers: FOUNDER_HEADERS
    });
    expect(detailRes.statusCode).toBe(200);
    const detail = detailRes.json() as EpicCompilationCandidateDetailResponseDto;
    expect(detail.candidate.readiness.blockers.map((b) => b.code)).toContain(
      'STALE_ARCHITECTURE_POLICY'
    );
  });
});
