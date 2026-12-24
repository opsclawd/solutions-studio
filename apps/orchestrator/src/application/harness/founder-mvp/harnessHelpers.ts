import type { FastifyInstance } from 'fastify';
import {
  createActorId,
  createInitiativeId,
  createInitiativeScope,
  createProductId,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createRequirementsBaseline,
  createRequirementsBaselineId,
  createReviewerId,
  now as nowInstant
} from '@solutions-studio/domain';
import { PGliteDatabaseClient } from '../../../infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { SchemaMigrationRunner } from '../../../infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { InMemoryObjectStore } from '../../../infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { RepositoryReaderFactory } from '../../../infrastructure/repository/RepositoryReaderFactory.js';
import { BacklogExportGatewayFactory } from '../../../infrastructure/backlog/BacklogExportGatewayFactory.js';
import {
  composeOrchestratorHttpServerAsync,
  type ComposedHttpServer
} from '../../../http/composition.js';
import type {
  FounderMvpExitGateAdapter,
  FounderMvpFakeBacklogGateway,
  FounderMvpFakeRepoConfig,
  FounderMvpFakeRepositoryPort
} from './types.js';

export const REVIEWER_TOKEN = 'Bearer test:reviewer';
export const ARCHITECT_TOKEN = 'Bearer test:architect';
export const EXPORTER_TOKEN = 'Bearer test:exporter';
export const AGENT_TOKEN = 'Bearer test:agent';
export const VIEWER_TOKEN = 'Bearer test:viewer';

export interface BootedScenarioContext {
  readonly db: PGliteDatabaseClient;
  readonly objectStore: InMemoryObjectStore;
  readonly migrationsApplied: number;
  readonly schemaVersion: number;
  readonly repoReader: FounderMvpFakeRepositoryPort;
  readonly backlogGateway: FounderMvpFakeBacklogGateway;
  readonly composed: ComposedHttpServer;
  readonly app: FastifyInstance;
  close(): Promise<void>;
}

export async function bootScenarioServer(
  adapter: FounderMvpExitGateAdapter,
  options?: {
    readonly initialRepos?: readonly FounderMvpFakeRepoConfig[];
    readonly useVisualGateway?: boolean;
    readonly dataDir?: string;
  }
): Promise<BootedScenarioContext> {
  const db = new PGliteDatabaseClient(options?.dataDir ? { dataDir: options.dataDir } : undefined);
  const migrationRunner = new SchemaMigrationRunner({ db });
  const migrationResult = await migrationRunner.migrate();
  const applied = await migrationRunner.getAppliedMigrations();
  const schemaVersion = applied.length > 0 ? Math.max(...applied.map((m) => m.version)) : 0;

  const objectStore = new InMemoryObjectStore();
  const repoReader = adapter.createRepositoryReader(options?.initialRepos ?? []);
  const backlogGateway = adapter.createBacklogGateway();

  const repositoryReaderFactory = new RepositoryReaderFactory({
    overrides: { github: repoReader }
  });
  const backlogGatewayFactory = new BacklogExportGatewayFactory({
    defaultProvider: 'github-issues',
    customGateways: { 'github-issues': backlogGateway }
  });

  const generationGateway = options?.useVisualGateway
    ? adapter.createVisualInspectionGateway()
    : adapter.createGenerationGateway();

  const composed = await composeOrchestratorHttpServerAsync({
    dbClient: db,
    objectStore,
    generationGateway,
    authenticator: adapter.createAuthenticator(),
    repositoryReaderFactory,
    backlogGatewayFactory,
    startBackgroundWorker: false
  });

  return {
    db,
    objectStore,
    migrationsApplied: migrationResult.applied.length || applied.length,
    schemaVersion,
    repoReader,
    backlogGateway,
    composed,
    app: composed.app,
    async close() {
      await composed.app.close();
      await db.close();
    }
  };
}

export async function injectJson<T = Record<string, unknown>>(
  app: FastifyInstance,
  params: {
    readonly method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    readonly url: string;
    readonly headers?: Record<string, string>;
    readonly payload?: unknown;
    readonly expectedStatus?: number | readonly number[];
  }
): Promise<{ statusCode: number; body: T; rawBody: string }> {
  const res = await app.inject({
    method: params.method,
    url: params.url,
    headers: params.headers,
    ...(params.payload !== undefined ? { payload: params.payload as Record<string, unknown> } : {})
  });
  const expected = params.expectedStatus
    ? Array.isArray(params.expectedStatus)
      ? params.expectedStatus
      : [params.expectedStatus]
    : undefined;
  if (expected && !expected.includes(res.statusCode)) {
    throw new Error(
      `HTTP ${params.method} ${params.url} returned ${res.statusCode} (expected ${expected.join(', ')}): ${res.body}`
    );
  }
  let parsed: T;
  try {
    parsed = res.body ? (res.json() as T) : ({} as T);
  } catch {
    parsed = {} as T;
  }
  return { statusCode: res.statusCode, body: parsed, rawBody: res.body };
}

export async function runBackgroundJobsUntilIdle(
  composed: ComposedHttpServer,
  maxJobs = 50
): Promise<number> {
  const worker = composed.backgroundJobWorker;
  if (!worker) {
    throw new Error('BackgroundJobWorker is not initialized on composed server');
  }
  let processed = 0;
  for (let i = 0; i < maxJobs; i++) {
    const ran = await worker.runOnce();
    if (ran === 0) break;
    processed += ran;
  }
  return processed;
}

export function productHeaders(
  productId: string,
  token = REVIEWER_TOKEN,
  initiativeId?: string
): Record<string, string> {
  return {
    authorization: token,
    'x-product-id': productId,
    ...(initiativeId ? { 'x-initiative-id': initiativeId } : {})
  };
}

export async function createProductAndInitiative(
  app: FastifyInstance,
  params: {
    readonly productId?: string;
    readonly productName: string;
    readonly productSlug: string;
    readonly initiativeId?: string;
    readonly initiativeName: string;
    readonly initiativeSlug: string;
  }
): Promise<{ productId: string; initiativeId: string }> {
  const prodRes = await injectJson<{ id: string }>(app, {
    method: 'POST',
    url: '/api/products',
    headers: { authorization: REVIEWER_TOKEN },
    payload: {
      ...(params.productId ? { id: params.productId } : {}),
      name: params.productName,
      slug: params.productSlug,
      description: `${params.productName} scope`
    },
    expectedStatus: 201
  });
  const productId = prodRes.body.id;

  const initRes = await injectJson<{ id: string }>(app, {
    method: 'POST',
    url: `/api/products/${productId}/initiatives`,
    headers: productHeaders(productId),
    payload: {
      ...(params.initiativeId ? { id: params.initiativeId } : {}),
      name: params.initiativeName,
      slug: params.initiativeSlug,
      lifecycleState: 'ACTIVE'
    },
    expectedStatus: 201
  });
  return { productId, initiativeId: initRes.body.id };
}

export async function createAndApproveArchitecturePolicy(
  app: FastifyInstance,
  productId: string,
  params: {
    readonly slug: string;
    readonly name: string;
    readonly profileKind: string;
  }
): Promise<{ policyId: string; revisionId: string }> {
  const created = await injectJson<{ policy: { id: string }; revision: { id: string } }>(app, {
    method: 'POST',
    url: `/api/products/${productId}/architecture-policies`,
    headers: productHeaders(productId, ARCHITECT_TOKEN),
    payload: {
      slug: params.slug,
      name: params.name,
      profileKind: params.profileKind
    },
    expectedStatus: 201
  });

  await injectJson(app, {
    method: 'POST',
    url: `/api/products/${productId}/architecture-policies/${created.body.policy.id}/revisions/${created.body.revision.id}/approve`,
    headers: productHeaders(productId, ARCHITECT_TOKEN),
    payload: {
      rationale: `[SYNTHETIC FIXTURE] Approved ${params.profileKind} policy for cumulative technical exit gate`
    },
    expectedStatus: 200
  });

  return {
    policyId: created.body.policy.id,
    revisionId: created.body.revision.id
  };
}

export async function seedApprovedBaseline(
  composed: ComposedHttpServer,
  productId: string,
  initiativeId: string,
  suffix: string
): Promise<string> {
  const scope = createInitiativeScope(createProductId(productId), createInitiativeId(initiativeId));
  const actorId = createActorId('lead-reviewer');
  const req1 = createRequirementRevision({
    id: createRequirementRevisionId(`REQ-${suffix}-1-R1`),
    requirementId: createRequirementId(`REQ-${suffix}-1`),
    revision: 1,
    statement: `The ${suffix} service must enforce product-scoped authentication and fail closed on invalid tokens.`,
    category: 'business-rule',
    origin: 'ASSUMED',
    rationale: '[SYNTHETIC FIXTURE] Approved baseline security requirement',
    scope,
    actorId,
    reviewState: 'ACCEPTED',
    resolutionState: 'CLEAR'
  });
  const req2 = createRequirementRevision({
    id: createRequirementRevisionId(`REQ-${suffix}-2-R1`),
    requirementId: createRequirementId(`REQ-${suffix}-2`),
    revision: 1,
    statement: `The ${suffix} service must provide deterministic audit logs and idempotent workflow execution.`,
    category: 'business-rule',
    origin: 'ASSUMED',
    rationale: '[SYNTHETIC FIXTURE] Approved baseline functional requirement',
    scope,
    actorId,
    reviewState: 'ACCEPTED',
    resolutionState: 'CLEAR'
  });
  await composed.repository.saveRequirementRevision(req1);
  await composed.repository.saveRequirementRevision(req2);
  const baselineId = createRequirementsBaselineId(`BASE-${suffix}-1`);
  await composed.repository.saveRequirementsBaseline(
    createRequirementsBaseline({
      id: baselineId,
      requirements: [req1, req2],
      createdBy: createReviewerId('lead-reviewer'),
      createdAt: nowInstant(),
      scope
    })
  );
  return baselineId;
}

export async function compileAndApproveEpicStages(
  app: FastifyInstance,
  productId: string,
  initiativeId: string,
  candidateId: string,
  options?: {
    readonly skipBehavioralSpec?: boolean;
    readonly runIndependentReviewBeforeStorySetApprove?: boolean;
  }
): Promise<void> {
  const base = `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}`;

  if (!options?.skipBehavioralSpec) {
    const specRes = await injectJson<{ revision?: { id: string }; specRevision?: { id: string } }>(
      app,
      {
        method: 'POST',
        url: `${base}/behavioral-spec/compile`,
        headers: productHeaders(productId, ARCHITECT_TOKEN),
        payload: {},
        expectedStatus: [200, 201]
      }
    );
    const specId = specRes.body.revision?.id ?? specRes.body.specRevision?.id;
    if (specId) {
      await injectJson(app, {
        method: 'POST',
        url: `${base}/behavioral-spec/revisions/${specId}/approve`,
        headers: productHeaders(productId, REVIEWER_TOKEN),
        payload: { rationale: '[SYNTHETIC FIXTURE] Approve behavioral spec' },
        expectedStatus: 200
      });
    }
  }

  const foundationRes = await injectJson<{
    revision?: { id: string };
    foundationRevision?: { id: string };
  }>(app, {
    method: 'POST',
    url: `${base}/architecture-foundation/compile`,
    headers: productHeaders(productId, ARCHITECT_TOKEN),
    payload: {},
    expectedStatus: [200, 201]
  });
  const foundationId = foundationRes.body.revision?.id ?? foundationRes.body.foundationRevision?.id;
  if (foundationId) {
    await injectJson(app, {
      method: 'POST',
      url: `${base}/architecture-foundation/revisions/${foundationId}/approve`,
      headers: productHeaders(productId, REVIEWER_TOKEN),
      payload: { rationale: '[SYNTHETIC FIXTURE] Approve architecture foundation' },
      expectedStatus: 200
    });
  }

  const designRes = await injectJson<{
    revision?: { id: string };
    designRevision?: { id: string };
  }>(app, {
    method: 'POST',
    url: `${base}/shared-solution-design/compile`,
    headers: productHeaders(productId, ARCHITECT_TOKEN),
    payload: {},
    expectedStatus: [200, 201]
  });
  const designId = designRes.body.revision?.id ?? designRes.body.designRevision?.id;
  if (designId) {
    await injectJson(app, {
      method: 'POST',
      url: `${base}/shared-solution-design/revisions/${designId}/approve`,
      headers: productHeaders(productId, REVIEWER_TOKEN),
      payload: { rationale: '[SYNTHETIC FIXTURE] Approve shared solution design' },
      expectedStatus: 200
    });
  }

  const condRes = await injectJson<{
    revision?: { id: string };
    planRevision?: { id: string };
  }>(app, {
    method: 'POST',
    url: `${base}/conditional-artifacts/compile`,
    headers: productHeaders(productId, ARCHITECT_TOKEN),
    payload: {},
    expectedStatus: [200, 201]
  });
  const condId = condRes.body.revision?.id ?? condRes.body.planRevision?.id;
  if (condId) {
    await injectJson(app, {
      method: 'POST',
      url: `${base}/conditional-artifacts/revisions/${condId}/approve`,
      headers: productHeaders(productId, REVIEWER_TOKEN),
      payload: { rationale: '[SYNTHETIC FIXTURE] Approve conditional artifacts' },
      expectedStatus: 200
    });
  }

  const storySetRes = await injectJson<{
    revision?: {
      id: string;
      status?: string;
      storySetContentDigest?: string;
      validationReport?: unknown;
      decompositionPlan?: unknown;
      pinnedInputs?: unknown;
    };
    storySetRevision?: {
      id: string;
      status?: string;
      storySetContentDigest?: string;
      validationReport?: unknown;
      decompositionPlan?: unknown;
      pinnedInputs?: unknown;
    };
  }>(app, {
    method: 'POST',
    url: `${base}/story-set/compile`,
    headers: productHeaders(productId, ARCHITECT_TOKEN),
    payload: {},
    expectedStatus: [200, 201]
  });
  const storySetObj = storySetRes.body.revision ?? storySetRes.body.storySetRevision;
  if (storySetObj?.id) {
    if (storySetObj.status === 'PENDING_DECISIONS') {
      throw new Error(
        `Story set '${storySetObj.id}' is PENDING_DECISIONS: ${JSON.stringify(storySetObj.validationReport)} | plan=${JSON.stringify(storySetObj.decompositionPlan)} | pinned=${JSON.stringify(storySetObj.pinnedInputs)}`
      );
    }
    if (options?.runIndependentReviewBeforeStorySetApprove) {
      const revRes = await injectJson<{
        review: {
          id: string;
          status: string;
          findings: Array<{ category: string; title: string; description: string; status: string }>;
          escalations: Array<{ id: string; status: string }>;
        };
      }>(app, {
        method: 'POST',
        url: `${base}/independent-review/run`,
        headers: productHeaders(productId, REVIEWER_TOKEN),
        payload: { idempotencyKey: `pre-story-approve-${storySetObj.id}`, forceRerun: true },
        expectedStatus: 200
      });
      for (const esc of revRes.body.review.escalations) {
        if (esc.status === 'open') {
          const res = await injectJson(app, {
            method: 'POST',
            url: `${base}/independent-review/${revRes.body.review.id}/escalations/${esc.id}/resolve`,
            headers: productHeaders(productId, REVIEWER_TOKEN),
            payload: {
              disposition: 'accepted-by-founder',
              rationale: '[SYNTHETIC FIXTURE] Resolved independent review escalation'
            },
            expectedStatus: [200, 422]
          });
          if (res.statusCode === 422) {
            throw new Error(
              `Non-waivable independent review findings: ${JSON.stringify(revRes.body.review.findings)}`
            );
          }
        }
      }
      const latestSs = await injectJson<{
        latestRevision?: { id: string; storySetContentDigest: string };
      }>(app, {
        method: 'GET',
        url: `${base}/story-set`,
        headers: productHeaders(productId),
        expectedStatus: 200
      });
      if (latestSs.body.latestRevision) {
        storySetObj.id = latestSs.body.latestRevision.id;
        storySetObj.storySetContentDigest = latestSs.body.latestRevision.storySetContentDigest;
      }
    }
    await injectJson(app, {
      method: 'POST',
      url: `${base}/story-set/revisions/${storySetObj.id}/approve`,
      headers: productHeaders(productId, REVIEWER_TOKEN),
      payload: {
        expectedStorySetContentDigest: storySetObj.storySetContentDigest,
        rationale: '[SYNTHETIC FIXTURE] Approve story set'
      },
      expectedStatus: 200
    });
  }
}
