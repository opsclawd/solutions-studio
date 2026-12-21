import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {
  createActorId,
  createInstant,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createRequirementsBaseline,
  createRequirementsBaselineId,
  createReviewerId,
  createSourceId,
  createStoryId,
  createInitiativeScope
} from '@solutions-studio/domain';
import { composeOrchestratorHttpServer } from '../../../src/http/composition.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { FilesystemObjectStore } from '../../../src/infrastructure/persistence/object-store/FilesystemObjectStore.js';
import { TestAuthenticator } from '../../../src/infrastructure/identity/TestAuthenticator.js';
import type { FastifyInstance } from 'fastify';

describe('HTTP API: Products Routes & Server-Side Scope Enforcement', () => {
  let tempDir: string;
  let repo: FilesystemRequirementsRepository;
  let server: FastifyInstance;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'http-scope-test-'));
    repo = new FilesystemRequirementsRepository({
      baseDir: tempDir,
      objectStore: new FilesystemObjectStore({ baseDir: path.join(tempDir, 'blobs') })
    });
    const composed = composeOrchestratorHttpServer({
      repository: repo,
      storeDir: tempDir,
      provider: 'fake',
      authenticator: new TestAuthenticator()
    });
    server = composed.app;
  });

  afterEach(async () => {
    await server.close().catch(() => {});
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  });

  it('creates, lists, opens, renames, and archives products & initiatives; enforces auth and archived mutation guards', async () => {
    // Viewer cannot create product (403)
    const viewerRes = await server.inject({
      method: 'POST',
      url: '/api/products',
      headers: { authorization: 'Bearer test:viewer' },
      payload: { name: 'Forbidden', slug: 'forbidden' }
    });
    expect(viewerRes.statusCode).toBe(403);

    // Agent cannot create product (403)
    const agentRes = await server.inject({
      method: 'POST',
      url: '/api/products',
      headers: { authorization: 'Bearer test:agent' },
      payload: { name: 'Forbidden Agent', slug: 'forbidden-agent' }
    });
    expect(agentRes.statusCode).toBe(403);

    // Operator creates product
    const createRes = await server.inject({
      method: 'POST',
      url: '/api/products',
      headers: { 'x-test-actor': 'operator-1' },
      payload: { name: 'Studio One', slug: 'studio-one', description: 'Main workspace' }
    });
    expect(createRes.statusCode).toBe(201);
    const createdProduct = createRes.json();
    expect(createdProduct.slug).toBe('studio-one');
    expect(createdProduct.lifecycleState).toBe('ACTIVE');

    // Create initiative
    const initRes = await server.inject({
      method: 'POST',
      url: `/api/products/${createdProduct.id}/initiatives`,
      headers: { 'x-test-actor': 'operator-1' },
      payload: { name: 'MVP 1', slug: 'mvp-1' }
    });
    expect(initRes.statusCode).toBe(201);
    const createdInit = initRes.json();

    // List products & get detail
    const listRes = await server.inject({
      method: 'GET',
      url: '/api/products',
      headers: { 'x-test-actor': 'viewer-1' }
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().products.some((p: { id: string }) => p.id === createdProduct.id)).toBe(
      true
    );

    const detailRes = await server.inject({
      method: 'GET',
      url: `/api/products/${createdProduct.id}`,
      headers: { 'x-test-actor': 'viewer-1' }
    });
    expect(detailRes.statusCode).toBe(200);
    expect(detailRes.json().initiatives).toHaveLength(1);

    // Rename product
    const renameRes = await server.inject({
      method: 'PATCH',
      url: `/api/products/${createdProduct.id}`,
      headers: { 'x-test-actor': 'operator-1' },
      payload: { name: 'Studio One Renamed' }
    });
    expect(renameRes.statusCode).toBe(200);
    expect(renameRes.json().name).toBe('Studio One Renamed');

    // Archive product
    const archiveRes = await server.inject({
      method: 'POST',
      url: `/api/products/${createdProduct.id}/archive`,
      headers: { 'x-test-actor': 'operator-1' },
      payload: { rationale: 'End of cycle' }
    });
    expect(archiveRes.statusCode).toBe(200);
    expect(archiveRes.json().lifecycleState).toBe('ARCHIVED');

    // Archived product rejects new initiative creation & scoped planning mutations
    const lateInitRes = await server.inject({
      method: 'POST',
      url: `/api/products/${createdProduct.id}/initiatives`,
      headers: { 'x-test-actor': 'operator-1' },
      payload: { name: 'Late', slug: 'late' }
    });
    expect(lateInitRes.statusCode).toBe(409);
    expect(lateInitRes.json().code).toBe('ARCHIVED_SCOPE_MUTATION');

    const archivedBaselinesMutate = await server.inject({
      method: 'POST',
      url: '/api/baselines',
      headers: {
        'x-product-id': createdProduct.id,
        'x-initiative-id': createdInit.id
      },
      payload: { requirementRevisions: ['REQ-1-R1'] }
    });
    expect(archivedBaselinesMutate.statusCode).toBe(409);
    expect(archivedBaselinesMutate.json().code).toBe('ARCHIVED_SCOPE_MUTATION');
  });

  it('fails closed on cross-scope requests, mismatched product/initiative, and unscoped mutations while allowing read-only story readiness on archived products', async () => {
    const p1 = (
      await server.inject({
        method: 'POST',
        url: '/api/products',
        headers: { 'x-test-actor': 'operator-1' },
        payload: { name: 'Prod 1', slug: 'prod-1' }
      })
    ).json();
    const i1 = (
      await server.inject({
        method: 'POST',
        url: `/api/products/${p1.id}/initiatives`,
        headers: { 'x-test-actor': 'operator-1' },
        payload: { name: 'Init 1', slug: 'init-1' }
      })
    ).json();

    const p2 = (
      await server.inject({
        method: 'POST',
        url: '/api/products',
        headers: { 'x-test-actor': 'operator-1' },
        payload: { name: 'Prod 2', slug: 'prod-2' }
      })
    ).json();
    const i2 = (
      await server.inject({
        method: 'POST',
        url: `/api/products/${p2.id}/initiatives`,
        headers: { 'x-test-actor': 'operator-1' },
        payload: { name: 'Init 2', slug: 'init-2' }
      })
    ).json();

    // Seed baseline + story in Prod 2 / Init 2
    const actor = createActorId('operator-1');
    const reviewer = createReviewerId('reviewer-1');
    const ts = createInstant('2026-01-01T00:00:00.000Z');
    const scope2 = createInitiativeScope(p2.id, i2.id);
    const srcRecord2 = await repo.captureSourceRevision({
      sourceId: createSourceId('SRC-P2'),
      sourceType: 'interview',
      markdownText: '# P2 Spec\n\nP2 requirement\n',
      capturedAt: ts,
      actorId: actor,
      scope: scope2
    });
    const reqRev2 = createRequirementRevision({
      id: createRequirementRevisionId('REQ-P2-R1'),
      requirementId: createRequirementId('REQ-P2'),
      revision: 1,
      statement: 'P2 requirement',
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      evidence: [
        { sourceRevisionId: srcRecord2.revision.id, locator: srcRecord2.locatorIndex[0].locator }
      ],
      actorId: actor,
      scope: scope2
    });
    await repo.saveRequirementRevision(reqRev2);
    const base2 = createRequirementsBaseline({
      id: createRequirementsBaselineId('BASE-P2'),
      requirements: [reqRev2],
      createdAt: ts,
      createdBy: reviewer,
      scope: scope2
    });
    await repo.saveRequirementsBaseline(base2);
    await repo.saveProjectionRecord({
      id: 'PROJ-P2',
      baselineId: base2.id,
      requirementRevisionIds: [reqRev2.id],
      artifactType: 'gherkin_stories',
      content: 'Feature: Story P2',
      metadata: {
        baselineId: base2.id,
        requirementRevisionIds: [reqRev2.id],
        artifactType: 'gherkin_stories',
        declaredProvenance: {
          baselineId: base2.id,
          requirementRevisionIds: [reqRev2.id]
        },
        configuredExecution: {
          provider: 'fake',
          model: 'test',
          artifactType: 'gherkin_stories'
        },
        measuredVerification: {
          repairsNeeded: 0,
          attemptCount: 1,
          contentHash: 'hash-proj-p2',
          verifiedAt: ts
        }
      },
      createdAt: ts,
      scope: scope2
    });
    await repo.saveStory({
      id: createStoryId('STORY-P2'),
      baselineId: base2.id,
      projectionId: 'PROJ-P2',
      title: 'Story P2',
      narrative: {
        role: 'operator',
        feature: 'check readiness',
        benefit: 'archived products stay readable'
      },
      requirementRevisionIds: [reqRev2.id],
      scenarios: [
        {
          id: 'SCEN-P2-1',
          title: 'Story P2 scenario',
          requirementRevisionIds: [reqRev2.id],
          steps: [
            { keyword: 'Given', text: 'Product 2' },
            { keyword: 'When', text: 'Readiness is evaluated' },
            { keyword: 'Then', text: 'Readiness succeeds' }
          ]
        }
      ],
      acceptanceCriteria: ['AC 1'],
      gherkinText:
        'Feature: Story P2\n  Scenario: Story P2 scenario\n    Given Product 2\n    When Readiness is evaluated\n    Then Readiness succeeds',
      metadata: {
        baselineId: base2.id,
        requirementRevisionIds: [reqRev2.id],
        artifactType: 'gherkin_stories',
        declaredProvenance: {
          baselineId: base2.id,
          requirementRevisionIds: [reqRev2.id]
        },
        configuredExecution: {
          provider: 'fake',
          model: 'test',
          artifactType: 'gherkin_stories'
        },
        measuredVerification: {
          repairsNeeded: 0,
          attemptCount: 1,
          contentHash: 'hash-proj-p2',
          verifiedAt: ts
        }
      },
      createdAt: ts,
      dependencies: [],
      scope: scope2
    });

    // Mismatched product/initiative header fails closed with 403 CROSS_SCOPE_OWNERSHIP_VIOLATION
    const mismatchRes = await server.inject({
      method: 'GET',
      url: '/api/requirements/review-state',
      headers: {
        'x-test-actor': 'viewer-1',
        'x-product-id': p1.id,
        'x-initiative-id': i2.id
      }
    });
    expect(mismatchRes.statusCode).toBe(403);
    expect(mismatchRes.json().code).toBe('CROSS_SCOPE_OWNERSHIP_VIOLATION');

    // Cross-product indirect ID lookup (Prod 1 requesting Prod 2's baseline/handoff/story) fails closed
    const crossHandoff = await server.inject({
      method: 'GET',
      url: `/api/baselines/${base2.id}/handoff`,
      headers: {
        'x-test-actor': 'viewer-1',
        'x-product-id': p1.id,
        'x-initiative-id': i1.id
      }
    });
    expect(crossHandoff.statusCode).toBe(404);

    // Unscoped mutation fails closed against read-only legacy workspace (409 ARCHIVED_SCOPE_MUTATION)
    const unscopedMutate = await server.inject({
      method: 'POST',
      url: '/api/baselines',
      payload: { requirementRevisions: ['REQ-1-R1'] }
    });
    expect(unscopedMutate.statusCode).toBe(409);
    expect(unscopedMutate.json().code).toBe('ARCHIVED_SCOPE_MUTATION');

    // Archive Prod 2, then verify POST /api/stories/:storyId/readiness (read-only evaluation) still succeeds
    await server.inject({
      method: 'POST',
      url: `/api/products/${p2.id}/archive`,
      headers: { 'x-test-actor': 'operator-1' },
      payload: { rationale: 'Frozen for audit' }
    });

    const readinessRes = await server.inject({
      method: 'POST',
      url: `/api/stories/STORY-P2/readiness`,
      headers: {
        authorization: 'Bearer test:viewer',
        'x-product-id': p2.id,
        'x-initiative-id': i2.id
      },
      payload: { requireSqlProjection: false }
    });
    expect(readinessRes.statusCode, readinessRes.body).toBe(200);
  });
});
