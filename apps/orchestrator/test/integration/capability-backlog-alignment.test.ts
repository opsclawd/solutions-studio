import crypto from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createActorId,
  createAuthenticatedActor,
  createInstant,
  createProductId,
  createRegisteredRepository,
  createRegisteredRepositoryId,
  createRepositoryContextSnapshot,
  createRepositorySnapshotId
} from '@solutions-studio/domain';
import { PGliteDatabaseClient } from '../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { SchemaMigrationRunner } from '../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { InMemoryObjectStore } from '../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { DeterministicFallbackGateway } from '../../src/infrastructure/generation/DeterministicFallbackGateway.js';
import {
  AuthenticationError,
  type IAuthenticator
} from '../../src/application/ports/identity/index.js';
import { composeOrchestratorHttpServerAsync } from '../../src/http/composition.js';

const sha = (v: string) => crypto.createHash('sha256').update(v, 'utf8').digest('hex');
const T0 = createInstant('2026-12-22T00:00:00.000Z');
const FOUNDER_HEADERS = { authorization: 'Bearer founder-token' };
const AGENT_HEADERS = { authorization: 'Bearer agent-token' };

describe('Integration: Capability & Backlog Alignment HTTP API (#135)', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()?.();
    }
  });

  async function setupServer() {
    const db = new PGliteDatabaseClient();
    await new SchemaMigrationRunner({ db }).migrate();

    const founderActor = createAuthenticatedActor({
      id: 'founder-1',
      name: 'Alice Founder',
      actorType: 'human',
      capabilities: ['product:manage', 'candidate:approve']
    });
    const agentActor = createAuthenticatedActor({
      id: 'agent-1',
      name: 'Automation Agent',
      actorType: 'agent',
      capabilities: ['product:manage', 'candidate:approve']
    });
    const authenticator: IAuthenticator = {
      async authenticate(token?: string) {
        if (token === 'founder-token') return founderActor;
        if (token === 'agent-token') return agentActor;
        throw new AuthenticationError('Missing or invalid token', { reason: 'UNAUTHENTICATED' });
      }
    };

    const composed = await composeOrchestratorHttpServerAsync({
      dbClient: db,
      objectStore: new InMemoryObjectStore(),
      authenticator,
      generationGateway: new DeterministicFallbackGateway(),
      startBackgroundWorker: true
    });
    await composed.app.ready();

    cleanups.push(async () => {
      await composed.app.close();
      await db.close();
    });

    return composed;
  }

  async function waitForJobSucceeded(
    app: Awaited<ReturnType<typeof setupServer>>['app'],
    productId: string,
    jobId: string
  ) {
    for (let i = 0; i < 60; i += 1) {
      const res = await app.inject({
        method: 'GET',
        url: `/api/products/${productId}/jobs/${jobId}`,
        headers: FOUNDER_HEADERS
      });
      const body = res.json();
      const status = body.job?.status ?? body.status;
      if (status === 'succeeded') return body;
      if (status === 'failed') {
        throw new Error(`Job ${jobId} failed: ${body.job?.failureMessage ?? body.failureMessage}`);
      }
      await new Promise((r) => setTimeout(r, 25));
    }
    throw new Error(`Timed out waiting for job ${jobId}`);
  }

  it('executes capability alignment lifecycle, multi-repo disambiguation, human authority, and live staleness', async () => {
    const { app, repository } = await setupServer();

    const prodRes = await app.inject({
      method: 'POST',
      url: '/api/products',
      headers: FOUNDER_HEADERS,
      payload: { name: 'Roadmap Alignment App', slug: 'roadmap-alignment-app' }
    });
    expect(prodRes.statusCode).toBe(201);
    const productId = prodRes.json().id as string;
    const pId = createProductId(productId);
    const actorId = createActorId('founder-1');

    // Seed two registered repositories & snapshots
    const repo1Id = createRegisteredRepositoryId('REPO-1');
    const repo2Id = createRegisteredRepositoryId('REPO-2');
    await repository.saveRegisteredRepository(
      createRegisteredRepository({
        id: repo1Id,
        productId: pId,
        provider: 'github',
        repositorySlug: 'acme/api',
        defaultBranch: 'main',
        refreshStatus: 'VERIFIED',
        registeredBy: actorId,
        registeredAt: T0
      })
    );
    await repository.saveRegisteredRepository(
      createRegisteredRepository({
        id: repo2Id,
        productId: pId,
        provider: 'github',
        repositorySlug: 'acme/web',
        defaultBranch: 'main',
        refreshStatus: 'VERIFIED',
        registeredBy: actorId,
        registeredAt: T0
      })
    );

    const makeSnapshot = (
      snapId: string,
      repoId: typeof repo1Id,
      slug: string,
      seq: number,
      shaChar: string
    ) =>
      createRepositoryContextSnapshot({
        id: createRepositorySnapshotId(snapId),
        productId: pId,
        repositoryId: repoId,
        provider: 'github',
        repositorySlug: slug,
        branch: 'main',
        commitSha: shaChar.repeat(40),
        sequenceNumber: seq,
        capturedAt: T0,
        capturedBy: actorId,
        manifestDigest: sha(`manifest-${snapId}`),
        manifest: {
          commitSha: shaChar.repeat(40),
          selectionPolicyVersion: '1',
          treeEntryCount: 1,
          treeTruncated: false,
          omittedSecretPathCount: 0,
          collectedFiles: [
            {
              path: 'src/audit/export.ts',
              blobSha: 'a'.repeat(40),
              contentHash: sha('export-ts'),
              byteCount: 120,
              lineCount: 30,
              category: 'source',
              untrusted: true
            }
          ],
          omissions: [],
          totalBytesRead: 120,
          bounds: {
            maxTreeEntries: 1000,
            maxFiles: 100,
            maxFileBytes: 100000,
            maxTotalBytes: 1000000,
            maxTrackerItems: 100
          },
          completeness: 'complete',
          mutableMetadata: {
            capturedAt: T0,
            issues: {
              available: true,
              itemCount: 1,
              truncated: false,
              snapshotHash: sha(`issues-${snapId}`),
              capturedAt: T0,
              items: [
                {
                  number: 42,
                  title: 'Audit log export',
                  state: 'open',
                  labels: ['audit'],
                  htmlUrl: `https://github.com/${slug}/issues/42`,
                  updatedAt: T0,
                  untrusted: true
                }
              ]
            },
            pullRequests: {
              available: true,
              itemCount: 0,
              truncated: false,
              snapshotHash: sha(`prs-${snapId}`),
              capturedAt: T0,
              items: []
            }
          },
          modelMetadata: { analysisMode: 'deterministic_fallback' }
        },
        capabilityMap: {
          entries: [
            {
              id: 'CAP-AUDIT',
              name: 'Audit Log Export',
              summary: 'Partial audit log export in src/audit/export.ts',
              classification: 'observed_implementation',
              authorityNotice: 'untrusted_repository_evidence',
              citations: [
                {
                  kind: 'file',
                  path: 'src/audit/export.ts',
                  contentHash: sha('export-ts'),
                  locator: 'L1-L30',
                  fileCategory: 'source'
                }
              ]
            }
          ],
          contradictions: [],
          evidenceGaps: []
        },
        designEvidence: {
          status: 'missing',
          authorityDistinction: 'observed_repository_convention',
          designDocs: [],
          tokensAndThemes: [],
          componentLibraries: [],
          uiRoutes: [],
          visualAndInteractionTests: [],
          contradictions: [],
          missingSignals: ['No design tokens observed']
        }
      });

    await repository.saveRepositoryContextSnapshot(
      makeSnapshot('SNAP-R1-1', repo1Id, 'acme/api', 1, '1')
    );
    await repository.saveRepositoryContextSnapshot(
      makeSnapshot('SNAP-R2-1', repo2Id, 'acme/web', 1, '2')
    );

    // Create a feature
    const featRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/feature-inventory`,
      headers: FOUNDER_HEADERS,
      payload: {
        title: 'Audit log export',
        conciseOutcome: 'Allow admins to export audit logs'
      }
    });
    expect(featRes.statusCode).toBe(201);
    const featureId = featRes.json().item.id as string;

    // Without repositoryId when 2 active repos exist -> 400
    const missingRepoRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/feature-inventory/alignment/run`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(missingRepoRes.statusCode).toBe(400);

    // Run alignment for REPO-1 and REPO-2
    const run1Res = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/feature-inventory/alignment/run`,
      headers: FOUNDER_HEADERS,
      payload: { repositoryId: 'REPO-1' }
    });
    expect(run1Res.statusCode).toBe(202);
    await waitForJobSucceeded(app, productId, run1Res.json().job.id);

    const run2Res = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/feature-inventory/alignment/run`,
      headers: FOUNDER_HEADERS,
      payload: { repositoryId: 'REPO-2' }
    });
    expect(run2Res.statusCode).toBe(202);
    await waitForJobSucceeded(app, productId, run2Res.json().job.id);

    // Single-feature read without repositoryId/alignmentId -> 400 disambiguation error
    const ambigGet = await app.inject({
      method: 'GET',
      url: `/api/products/${productId}/feature-inventory/${featureId}/alignment`,
      headers: FOUNDER_HEADERS
    });
    expect(ambigGet.statusCode).toBe(400);

    // Disambiguated read with repositoryId=REPO-1 -> 200
    const getR1 = await app.inject({
      method: 'GET',
      url: `/api/products/${productId}/feature-inventory/${featureId}/alignment?repositoryId=REPO-1`,
      headers: FOUNDER_HEADERS
    });
    expect(getR1.statusCode).toBe(200);
    expect(getR1.json().activeRevision.classification).toBe('partial');
    expect(getR1.json().staleness.isStale).toBe(false);

    // Agent cannot approve alignment (403 HUMAN_ACTOR_REQUIRED)
    const agentApprove = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/feature-inventory/${featureId}/alignment/review`,
      headers: AGENT_HEADERS,
      payload: { action: 'approve', repositoryId: 'REPO-1' }
    });
    expect(agentApprove.statusCode).toBe(403);

    // Founder approves alignment
    const founderApprove = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/feature-inventory/${featureId}/alignment/review`,
      headers: FOUNDER_HEADERS,
      payload: { action: 'approve', repositoryId: 'REPO-1' }
    });
    expect(founderApprove.statusCode).toBe(200);
    expect(founderApprove.json().alignment.authority).toBe('founder-approved');

    // Tracker overlaps scoped per repository
    const overlapsRes = await app.inject({
      method: 'GET',
      url: `/api/products/${productId}/feature-inventory/alignment/tracker-overlaps?repositoryId=REPO-1`,
      headers: FOUNDER_HEADERS
    });
    expect(overlapsRes.statusCode).toBe(200);
    expect(overlapsRes.json().overlaps).toHaveLength(1);
    const overlapId = overlapsRes.json().overlaps[0].id as string;

    const resolveOverlapRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/feature-inventory/alignment/tracker-overlaps/${overlapId}/resolve`,
      headers: FOUNDER_HEADERS,
      payload: { resolution: 'confirmed-overlap', rationale: 'Matches #42 in acme/api' }
    });
    expect(resolveOverlapRes.statusCode).toBe(200);
    expect(resolveOverlapRes.json().status).toBe('confirmed-overlap');

    // Capture newer snapshot for REPO-1 -> live staleness becomes true
    await repository.saveRepositoryContextSnapshot(
      makeSnapshot('SNAP-R1-2', repo1Id, 'acme/api', 2, '3')
    );
    const staleGet = await app.inject({
      method: 'GET',
      url: `/api/products/${productId}/feature-inventory/${featureId}/alignment?repositoryId=REPO-1`,
      headers: FOUNDER_HEADERS
    });
    expect(staleGet.statusCode).toBe(200);
    expect(staleGet.json().staleness.isStale).toBe(true);
    expect(staleGet.json().staleness.reasons).toContain('SUPERSEDED_BY_NEWER_SNAPSHOT');
  });
});
