import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import {
  ArchivedSourceAuthorityError,
  SupersededSourceRevisionError,
  createActorId,
  createEvidenceLocator,
  createEvidenceReference,
  createInitiativeScope,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createRequirementsBaseline,
  createRequirementsBaselineId,
  createReviewerId,
  createSourceRevisionId
} from '@solutions-studio/domain';
import { composeOrchestratorHttpServer } from '../../../src/http/composition.js';
import { CompileRequirementsUseCase } from '../../../src/application/use-cases/CompileRequirementsUseCase.js';
import type { IGenerationGateway } from '../../../src/application/ports/generation/IGenerationGateway.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { FilesystemObjectStore } from '../../../src/infrastructure/persistence/object-store/FilesystemObjectStore.js';
import { TestAuthenticator } from '../../../src/infrastructure/identity/TestAuthenticator.js';

const REVIEWER_HEADERS = {
  authorization: 'Bearer test:reviewer'
};

describe('HTTP API & Compilation: Knowledge Revision Lineage, Diff, Locators, and Staleness', () => {
  let tempDir: string;
  let repo: FilesystemRequirementsRepository;
  let server: FastifyInstance;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'http-source-lineage-'));
    repo = new FilesystemRequirementsRepository({
      baseDir: tempDir,
      objectStore: new FilesystemObjectStore({
        baseDir: path.join(tempDir, 'blobs')
      })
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
    await server?.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  async function seedProductsAndInitiative() {
    await server.inject({
      method: 'POST',
      url: '/api/products',
      headers: REVIEWER_HEADERS,
      payload: { id: 'PROD-1', name: 'Product One', slug: 'product-one' }
    });
    await server.inject({
      method: 'POST',
      url: '/api/products',
      headers: REVIEWER_HEADERS,
      payload: { id: 'PROD-2', name: 'Product Two', slug: 'product-two' }
    });
    await server.inject({
      method: 'POST',
      url: '/api/products/PROD-1/initiatives',
      headers: REVIEWER_HEADERS,
      payload: { id: 'INIT-1', name: 'Initiative One', slug: 'init-one' }
    });
  }

  it('tracks design-text revision lineage, diff, locators, active switching, archival, and non-destructive baseline staleness', async () => {
    await seedProductsAndInitiative();

    // 1. Create design source (R1)
    const createRes = await server.inject({
      method: 'POST',
      url: '/api/products/PROD-1/sources',
      headers: REVIEWER_HEADERS,
      payload: {
        title: 'DESIGN.md',
        category: 'design',
        content: '# Color Tokens\nPrimary is #0055FF.\n\n# Typography\nUse Inter.'
      }
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json();
    const sourceId = created.source.id as string;
    const r1Id = created.revision.id as string;
    expect(created.source.lifecycleState).toBe('ACTIVE');
    expect(created.source.activeRevisionId).toBe(r1Id);

    // 2. Duplicate retry returns 200 deduplicated
    const dupRes = await server.inject({
      method: 'POST',
      url: `/api/products/PROD-1/sources/${sourceId}/revisions`,
      headers: REVIEWER_HEADERS,
      payload: {
        content: '# Color Tokens\nPrimary is #0055FF.\n\n# Typography\nUse Inter.'
      }
    });
    expect(dupRes.statusCode).toBe(200);
    expect(dupRes.json().deduplicated).toBe(true);

    // 3. Append R2
    const r2Res = await server.inject({
      method: 'POST',
      url: `/api/products/PROD-1/sources/${sourceId}/revisions`,
      headers: REVIEWER_HEADERS,
      payload: {
        content: '# Color Tokens\nPrimary is #00AAFF.\n\n# Spacing\nGrid is 8px.'
      }
    });
    expect(r2Res.statusCode).toBe(201);
    const r2Id = r2Res.json().revision.id as string;
    expect(r2Res.json().revision.supersedes).toBe(r1Id);

    // 4. Inspect source detail: R1 is SUPERSEDED, R2 is ACTIVE
    const detailRes = await server.inject({
      method: 'GET',
      url: `/api/products/PROD-1/sources/${sourceId}`,
      headers: REVIEWER_HEADERS
    });
    expect(detailRes.statusCode).toBe(200);
    const detail = detailRes.json();
    expect(detail.revisions.find((r: { id: string }) => r.id === r1Id).status).toBe('SUPERSEDED');
    expect(detail.revisions.find((r: { id: string }) => r.id === r2Id).status).toBe('ACTIVE');
    expect(detail.activeRevision.locators.length).toBeGreaterThan(0);

    // 5. Diff R1 -> R2
    const diffRes = await server.inject({
      method: 'GET',
      url: `/api/products/PROD-1/sources/${sourceId}/diff?fromRevisionId=${r1Id}&toRevisionId=${r2Id}`,
      headers: REVIEWER_HEADERS
    });
    expect(diffRes.statusCode).toBe(200);
    const diff = diffRes.json();
    expect(diff.identicalContent).toBe(false);
    expect(diff.addedLineCount).toBeGreaterThan(0);
    expect(diff.removedLineCount).toBeGreaterThan(0);

    // 6. Resolve valid and invalid locators
    const firstLocator = detail.activeRevision.locators[0].locator as string;
    const validLocRes = await server.inject({
      method: 'GET',
      url: `/api/products/PROD-1/sources/${sourceId}/revisions/${r2Id}/locators/resolve?locator=${encodeURIComponent(firstLocator)}`,
      headers: REVIEWER_HEADERS
    });
    expect(validLocRes.statusCode).toBe(200);
    expect(validLocRes.json().locator.locator).toBe(firstLocator);

    const invalidLocRes = await server.inject({
      method: 'GET',
      url: `/api/products/PROD-1/sources/${sourceId}/revisions/${r2Id}/locators/resolve?locator=nonexistent-locator`,
      headers: REVIEWER_HEADERS
    });
    expect(invalidLocRes.statusCode).toBe(400);
    expect(invalidLocRes.json().code).toBe('UNRESOLVED_LOCATOR');

    // 7. Create an approved baseline referencing R1 (now superseded)
    const initScope = createInitiativeScope('PROD-1', 'INIT-1');
    const r1Detail = await server.inject({
      method: 'GET',
      url: `/api/products/PROD-1/sources/${sourceId}/revisions/${r1Id}`,
      headers: REVIEWER_HEADERS
    });
    const r1Loc = r1Detail.json().locators[0].locator as string;

    const reqRev = createRequirementRevision({
      id: createRequirementRevisionId('REQ-DES-1-R1'),
      requirementId: createRequirementId('REQ-DES-1'),
      revision: 1,
      statement: 'Primary button uses #0055FF.',
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      rationale: 'Matches design tokens',
      actorId: createActorId('reviewer'),
      evidence: [
        createEvidenceReference(createSourceRevisionId(r1Id), createEvidenceLocator(r1Loc))
      ],
      scope: initScope
    });
    await repo.saveRequirementRevision(reqRev);
    const baseline = createRequirementsBaseline({
      id: createRequirementsBaselineId('BASE-DES-1'),
      requirements: [reqRev],
      createdBy: createReviewerId('reviewer'),
      scope: initScope
    });
    await repo.saveRequirementsBaseline(baseline);

    // 8. Baseline staleness and review-state report stale input WITHOUT modifying baseline
    const staleBaselineRes = await server.inject({
      method: 'GET',
      url: `/api/baselines/BASE-DES-1/source-staleness`,
      headers: { ...REVIEWER_HEADERS, 'x-product-id': 'PROD-1', 'x-initiative-id': 'INIT-1' }
    });
    expect(staleBaselineRes.statusCode).toBe(200);
    expect(staleBaselineRes.json().staleness.isStale).toBe(true);
    expect(staleBaselineRes.json().staleness.staleInputs[0].referencedRevisionId).toBe(r1Id);

    const reviewStateRes = await server.inject({
      method: 'GET',
      url: `/api/requirements/review-state?baselineId=BASE-DES-1`,
      headers: { ...REVIEWER_HEADERS, 'x-product-id': 'PROD-1', 'x-initiative-id': 'INIT-1' }
    });
    expect(reviewStateRes.statusCode).toBe(200);
    expect(reviewStateRes.json().sourceStaleness.isStale).toBe(true);
    expect(reviewStateRes.json().evidenceExcerpts[0].revisionStatus).toBe('SUPERSEDED');
    expect(reviewStateRes.json().evidenceExcerpts[0].isStale).toBe(true);
    // Approved baseline remains intact
    expect(reviewStateRes.json().baseline.requirementRevisions).toEqual(['REQ-DES-1-R1']);

    // 9. Impact endpoint lists BASE-DES-1
    const impactRes = await server.inject({
      method: 'GET',
      url: `/api/products/PROD-1/sources/${sourceId}/impact`,
      headers: REVIEWER_HEADERS
    });
    expect(impactRes.statusCode).toBe(200);
    expect(impactRes.json().affectedBaselines[0].baselineId).toBe('BASE-DES-1');

    // 10. Resolve-selection enforces current vs historical & cross-product isolation
    const currentSupersededRes = await server.inject({
      method: 'POST',
      url: `/api/products/PROD-1/sources/resolve-selection`,
      headers: REVIEWER_HEADERS,
      payload: {
        selectionMode: 'current',
        selections: [{ sourceRevisionId: r1Id }]
      }
    });
    expect(currentSupersededRes.statusCode).toBe(409);
    expect(currentSupersededRes.json().code).toBe('SUPERSEDED_SOURCE_REVISION');

    const historicalRes = await server.inject({
      method: 'POST',
      url: `/api/products/PROD-1/sources/resolve-selection`,
      headers: REVIEWER_HEADERS,
      payload: {
        selectionMode: 'historical',
        selections: [{ sourceRevisionId: r1Id }]
      }
    });
    expect(historicalRes.statusCode).toBe(200);
    expect(historicalRes.json().staleness.isStale).toBe(true);
    expect(historicalRes.json().resolvedSelections[0].isCurrentAuthority).toBe(false);

    // Cross-product reference is rejected
    const crossProductRes = await server.inject({
      method: 'POST',
      url: `/api/products/PROD-2/sources/resolve-selection`,
      headers: REVIEWER_HEADERS,
      payload: {
        selectionMode: 'historical',
        selections: [{ sourceRevisionId: r1Id }]
      }
    });
    expect(crossProductRes.statusCode).toBe(404);

    // 11. Switch active revision back to R1, then archive source
    const switchRes = await server.inject({
      method: 'POST',
      url: `/api/products/PROD-1/sources/${sourceId}/active-revision`,
      headers: REVIEWER_HEADERS,
      payload: { revisionId: r1Id }
    });
    expect(switchRes.statusCode).toBe(200);
    expect(switchRes.json().source.activeRevisionId).toBe(r1Id);

    // Default GET without ?revisionId returns the rolled-back active revision (R1)
    const rolledBackDetailRes = await server.inject({
      method: 'GET',
      url: `/api/products/PROD-1/sources/${sourceId}`,
      headers: REVIEWER_HEADERS
    });
    expect(rolledBackDetailRes.statusCode).toBe(200);
    expect(rolledBackDetailRes.json().activeRevision.id).toBe(r1Id);

    // Retrying R1's content while R1 is active deduplicates (HTTP 200)
    const rolledBackDupRes = await server.inject({
      method: 'POST',
      url: `/api/products/PROD-1/sources/${sourceId}/revisions`,
      headers: REVIEWER_HEADERS,
      payload: {
        content: '# Color Tokens\nPrimary is #0055FF.\n\n# Typography\nUse Inter.'
      }
    });
    expect(rolledBackDupRes.statusCode).toBe(200);
    expect(rolledBackDupRes.json().deduplicated).toBe(true);
    expect(rolledBackDupRes.json().revision.id).toBe(r1Id);

    const archiveRes = await server.inject({
      method: 'POST',
      url: `/api/products/PROD-1/sources/${sourceId}/archive`,
      headers: REVIEWER_HEADERS,
      payload: { rationale: 'Retired design tokens' }
    });
    expect(archiveRes.statusCode).toBe(200);
    expect(archiveRes.json().source.lifecycleState).toBe('ARCHIVED');

    // Archived source rejects current planning authority
    const archivedCurrentRes = await server.inject({
      method: 'POST',
      url: `/api/products/PROD-1/sources/resolve-selection`,
      headers: REVIEWER_HEADERS,
      payload: {
        selectionMode: 'current',
        selections: [{ sourceRevisionId: r1Id }]
      }
    });
    expect(archivedCurrentRes.statusCode).toBe(409);
    expect(archivedCurrentRes.json().code).toBe('ARCHIVED_SOURCE_AUTHORITY');
  });

  it('enforces fail-closed current authority in CompileRequirementsUseCase while allowing explicit historical lookup', async () => {
    await seedProductsAndInitiative();
    const initScope = createInitiativeScope('PROD-1', 'INIT-1');
    const createRes = await server.inject({
      method: 'POST',
      url: '/api/products/PROD-1/sources',
      headers: REVIEWER_HEADERS,
      payload: {
        title: 'Spec',
        category: 'feature-intent',
        content: '# Auth\nUsers sign in with SSO.'
      }
    });
    const sourceId = createRes.json().source.id as string;
    const r1Id = createSourceRevisionId(createRes.json().revision.id as string);

    await server.inject({
      method: 'POST',
      url: `/api/products/PROD-1/sources/${sourceId}/revisions`,
      headers: REVIEWER_HEADERS,
      payload: { content: '# Auth\nUsers sign in with Passkeys.' }
    });

    const fakeGateway: IGenerationGateway = {
      generate: async () => ({
        text: JSON.stringify({
          requirements: [],
          findings: []
        }),
        metadata: {
          provider: 'fake',
          model: 'fake',
          durationMs: 1
        }
      })
    };
    const compiler = new CompileRequirementsUseCase(fakeGateway, repo);

    // Default current mode rejects superseded R1
    await expect(
      compiler.compile({
        sourceRevisionIds: [r1Id],
        scope: initScope
      })
    ).rejects.toThrow(SupersededSourceRevisionError);

    // Explicit historical mode succeeds and reports stale input
    const histResult = await compiler.compile({
      sourceRevisionIds: [r1Id],
      selectionMode: 'historical',
      scope: initScope
    });
    expect(histResult.sourceStaleness?.isStale).toBe(true);
    expect(histResult.resolvedSelections?.[0]?.revisionStatus).toBe('SUPERSEDED');

    // Archiving source rejects current authority
    await server.inject({
      method: 'POST',
      url: `/api/products/PROD-1/sources/${sourceId}/archive`,
      headers: REVIEWER_HEADERS,
      payload: { rationale: 'Deprecated spec' }
    });
    await expect(
      compiler.compile({
        sourceRevisionIds: [r1Id],
        selectionMode: 'current',
        scope: initScope
      })
    ).rejects.toThrow(ArchivedSourceAuthorityError);
  });
});
