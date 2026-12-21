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

const AGENT_HEADERS = {
  authorization: 'Bearer test:agent'
};

describe('HTTP API: Scoped Product Knowledge Intake & Source Management', () => {
  let tempDir: string;
  let repo: FilesystemRequirementsRepository;
  let server: FastifyInstance;

  async function buildApp(limits?: {
    maxSourceBytes?: number;
    maxSourcesPerProduct?: number;
    maxRevisionsPerSource?: number;
  }) {
    const composed = composeOrchestratorHttpServer({
      repository: repo,
      storeDir: tempDir,
      provider: 'fake',
      authenticator: new TestAuthenticator({ allowAnonymousFallback: false }),
      sourceIntakeLimits: limits
    });
    server = composed.app;
    return composed.app;
  }

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'http-sources-test-'));
    repo = new FilesystemRequirementsRepository({
      baseDir: tempDir,
      objectStore: new FilesystemObjectStore({ baseDir: path.join(tempDir, 'blobs') })
    });
    await buildApp();
  });

  afterEach(async () => {
    await server.close().catch(() => {});
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  });

  async function createProduct(name: string, slug: string): Promise<string> {
    const res = await server.inject({
      method: 'POST',
      url: '/api/products',
      headers: REVIEWER_HEADERS,
      payload: { name, slug }
    });
    expect(res.statusCode).toBe(201);
    return res.json().id as string;
  }

  async function createInitiative(productId: string, name: string, slug: string): Promise<string> {
    const res = await server.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives`,
      headers: REVIEWER_HEADERS,
      payload: { name, slug }
    });
    expect(res.statusCode).toBe(201);
    return res.json().id as string;
  }

  it('supports zero-seed product knowledge intake, DESIGN.md upload, metadata edits, and revision appending', async () => {
    const prodId = await createProduct('Empty Product', 'empty-product');

    // Empty product starts with 0 sources
    const emptyListRes = await server.inject({
      method: 'GET',
      url: `/api/products/${prodId}/sources`,
      headers: VIEWER_HEADERS
    });
    expect(emptyListRes.statusCode).toBe(200);
    expect(emptyListRes.json().sources).toEqual([]);

    // Paste business strategy source
    const pasteRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/sources`,
      headers: REVIEWER_HEADERS,
      payload: {
        title: 'Product Vision',
        category: 'business-strategy',
        description: 'Core founder vision',
        intakeMethod: 'paste',
        content: '# Vision\nDeliver fast knowledge intake.\n<script>alert(1)</script>'
      }
    });
    expect(pasteRes.statusCode).toBe(201);
    const pastedBody = pasteRes.json();
    expect(pastedBody.source.sourceType).toBe('knowledge-document');
    expect(pastedBody.source.category).toBe('business-strategy');
    expect(pastedBody.revision.revision).toBe(1);
    expect(pastedBody.rawText).toContain('<script>alert(1)</script>');

    // Upload DESIGN.md with design category
    const designRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/sources`,
      headers: REVIEWER_HEADERS,
      payload: {
        title: 'DESIGN.md',
        category: 'design',
        intakeMethod: 'upload',
        originalFilename: 'DESIGN.md',
        mimeType: 'text/markdown; charset=utf-8',
        content: '# Design Tokens\nPrimary: #0F172A'
      }
    });
    expect(designRes.statusCode).toBe(201);
    const designBody = designRes.json();
    expect(designBody.source.sourceType).toBe('knowledge-document');
    expect(designBody.source.category).toBe('design');
    expect(designBody.revision.originalFilename).toBe('DESIGN.md');
    expect(designBody.revision.mimeType).toBe('text/markdown');
    expect(designBody.revision.intakeMethod).toBe('upload');

    const designSourceId = designBody.source.id as string;
    const r1Hash = designBody.revision.contentHash as string;
    const r1Id = designBody.revision.id as string;

    // Edit metadata without altering historical revision content or hash
    const patchRes = await server.inject({
      method: 'PATCH',
      url: `/api/products/${prodId}/sources/${designSourceId}`,
      headers: REVIEWER_HEADERS,
      payload: {
        title: 'Design System Guidelines',
        description: 'Updated description'
      }
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().source.title).toBe('Design System Guidelines');
    expect(patchRes.json().source.revisionCount).toBe(1);

    // Append identical content -> deduplicated 200
    const dupRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/sources/${designSourceId}/revisions`,
      headers: REVIEWER_HEADERS,
      payload: {
        intakeMethod: 'upload',
        originalFilename: 'DESIGN.md',
        content: '# Design Tokens\nPrimary: #0F172A'
      }
    });
    expect(dupRes.statusCode).toBe(200);
    expect(dupRes.json().deduplicated).toBe(true);
    expect(dupRes.json().revision.id).toBe(r1Id);

    // Append new revision R2
    const r2Res = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/sources/${designSourceId}/revisions`,
      headers: REVIEWER_HEADERS,
      payload: {
        intakeMethod: 'upload',
        originalFilename: 'DESIGN-v2.md',
        content: '# Design Tokens v2\nPrimary: #1E293B'
      }
    });
    expect(r2Res.statusCode).toBe(201);
    expect(r2Res.json().deduplicated).toBe(false);
    expect(r2Res.json().revision.revision).toBe(2);
    expect(r2Res.json().revision.supersedes).toBe(r1Id);
    expect(r2Res.json().source.id).toBe(designSourceId);

    // Read R1 explicitly and confirm unchanged
    const r1GetRes = await server.inject({
      method: 'GET',
      url: `/api/products/${prodId}/sources/${designSourceId}/revisions/${r1Id}`,
      headers: VIEWER_HEADERS
    });
    expect(r1GetRes.statusCode).toBe(200);
    expect(r1GetRes.json().contentHash).toBe(r1Hash);
    expect(r1GetRes.json().rawText).toBe('# Design Tokens\nPrimary: #0F172A');
  });

  it('handles initiative-scoped sources in product inventory routes (witness scenario)', async () => {
    const p1 = await createProduct('Product One', 'product-one');
    const i1 = await createInitiative(p1, 'Initiative One', 'initiative-one');

    const createRes = await server.inject({
      method: 'POST',
      url: `/api/products/${p1}/sources`,
      headers: REVIEWER_HEADERS,
      payload: {
        title: 'Initiative Spec',
        category: 'architecture',
        initiativeId: i1,
        content: '# Arch\nEvent-driven'
      }
    });
    expect(createRes.statusCode).toBe(201);
    const s1 = createRes.json().source.id as string;
    expect(createRes.json().source.scope).toEqual({
      kind: 'initiative',
      productId: p1,
      initiativeId: i1
    });

    const listRes = await server.inject({
      method: 'GET',
      url: `/api/products/${p1}/sources`,
      headers: VIEWER_HEADERS
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().sources.map((s: { id: string }) => s.id)).toEqual([s1]);

    const getRes = await server.inject({
      method: 'GET',
      url: `/api/products/${p1}/sources/${s1}`,
      headers: VIEWER_HEADERS
    });
    expect(getRes.statusCode).toBe(200);
    expect(getRes.json().source.id).toBe(s1);

    const patchRes = await server.inject({
      method: 'PATCH',
      url: `/api/products/${p1}/sources/${s1}`,
      headers: REVIEWER_HEADERS,
      payload: { title: 'Updated Initiative Spec' }
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().source.title).toBe('Updated Initiative Spec');

    const revRes = await server.inject({
      method: 'POST',
      url: `/api/products/${p1}/sources/${s1}/revisions`,
      headers: REVIEWER_HEADERS,
      payload: { content: '# Arch v2\nUpdated' }
    });
    expect(revRes.statusCode).toBe(201);
    expect(revRes.json().revision.revision).toBe(2);
  });

  it('enforces auth, cross-product isolation, header/path consistency, and archived scope guards', async () => {
    const p1 = await createProduct('P1', 'p1');
    const p2 = await createProduct('P2', 'p2');
    const i2 = await createInitiative(p2, 'I2', 'i2');

    // Unauthenticated rejected (401)
    const unauthRes = await server.inject({
      method: 'GET',
      url: `/api/products/${p1}/sources`
    });
    expect(unauthRes.statusCode).toBe(401);

    // Viewer cannot mutate (403 FORBIDDEN)
    const viewerRes = await server.inject({
      method: 'POST',
      url: `/api/products/${p1}/sources`,
      headers: VIEWER_HEADERS,
      payload: { title: 'Test', category: 'other', content: 'hello' }
    });
    expect(viewerRes.statusCode).toBe(403);
    expect(viewerRes.json().code).toBe('FORBIDDEN');

    // Agent cannot mutate (403)
    const agentRes = await server.inject({
      method: 'POST',
      url: `/api/products/${p1}/sources`,
      headers: AGENT_HEADERS,
      payload: { title: 'Test', category: 'other', content: 'hello' }
    });
    expect(agentRes.statusCode).toBe(403);
    expect(['FORBIDDEN', 'HUMAN_ACTOR_REQUIRED']).toContain(agentRes.json().code);

    // Cross-product initiativeId rejected (403 CROSS_SCOPE_OWNERSHIP_VIOLATION)
    const crossInitRes = await server.inject({
      method: 'POST',
      url: `/api/products/${p1}/sources`,
      headers: REVIEWER_HEADERS,
      payload: { title: 'Cross', category: 'other', initiativeId: i2, content: 'hello' }
    });
    expect(crossInitRes.statusCode).toBe(403);
    expect(crossInitRes.json().code).toBe('CROSS_SCOPE_OWNERSHIP_VIOLATION');

    // Conflicting X-Product-Id header rejected (400 VALIDATION_ERROR)
    const badHeaderRes = await server.inject({
      method: 'GET',
      url: `/api/products/${p1}/sources`,
      headers: { ...VIEWER_HEADERS, 'x-product-id': p2 }
    });
    expect(badHeaderRes.statusCode).toBe(400);
    expect(badHeaderRes.json().code).toBe('VALIDATION_ERROR');

    // Contradictory scopeKind=product + initiativeId rejected (400 VALIDATION_ERROR)
    const badFilterRes = await server.inject({
      method: 'GET',
      url: `/api/products/${p1}/sources?scopeKind=product&initiativeId=${i2}`,
      headers: VIEWER_HEADERS
    });
    expect(badFilterRes.statusCode).toBe(400);
    expect(badFilterRes.json().code).toBe('VALIDATION_ERROR');

    // Create source in P1, ensure P2 cannot read/revise/patch it (404 SOURCE_NOT_FOUND)
    const createRes = await server.inject({
      method: 'POST',
      url: `/api/products/${p1}/sources`,
      headers: REVIEWER_HEADERS,
      payload: { title: 'P1 Secret', category: 'policy', content: 'P1 only' }
    });
    expect(createRes.statusCode).toBe(201);
    const p1SourceId = createRes.json().source.id as string;

    const p2ReadRes = await server.inject({
      method: 'GET',
      url: `/api/products/${p2}/sources/${p1SourceId}`,
      headers: VIEWER_HEADERS
    });
    expect(p2ReadRes.statusCode).toBe(404);
    expect(p2ReadRes.json().code).toBe('SOURCE_NOT_FOUND');

    const p2PatchRes = await server.inject({
      method: 'PATCH',
      url: `/api/products/${p2}/sources/${p1SourceId}`,
      headers: REVIEWER_HEADERS,
      payload: { title: 'Hijack' }
    });
    expect(p2PatchRes.statusCode).toBe(404);
    expect(p2PatchRes.json().code).toBe('SOURCE_NOT_FOUND');

    // Archive P1 -> mutations return 409 ARCHIVED_SCOPE_MUTATION, reads remain 200
    const archiveRes = await server.inject({
      method: 'POST',
      url: `/api/products/${p1}/archive`,
      headers: REVIEWER_HEADERS,
      payload: { rationale: 'Done' }
    });
    expect(archiveRes.statusCode).toBe(200);

    const archivedCreateRes = await server.inject({
      method: 'POST',
      url: `/api/products/${p1}/sources`,
      headers: REVIEWER_HEADERS,
      payload: { title: 'After Archive', category: 'other', content: 'nope' }
    });
    expect(archivedCreateRes.statusCode).toBe(409);
    expect(archivedCreateRes.json().code).toBe('ARCHIVED_SCOPE_MUTATION');

    const archivedReadRes = await server.inject({
      method: 'GET',
      url: `/api/products/${p1}/sources/${p1SourceId}`,
      headers: VIEWER_HEADERS
    });
    expect(archivedReadRes.statusCode).toBe(200);
  });

  it('rejects empty, unsafe, unsupported, oversize, and over-limit inputs with semantic error codes', async () => {
    await server.close();
    await buildApp({
      maxSourceBytes: 64,
      maxSourcesPerProduct: 1,
      maxRevisionsPerSource: 1
    });

    const prodId = await createProduct('Limited', 'limited');

    // Empty content -> 400 EMPTY_SOURCE_CONTENT
    const emptyRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/sources`,
      headers: REVIEWER_HEADERS,
      payload: { title: 'Empty', category: 'other', content: '   \n  ' }
    });
    expect(emptyRes.statusCode).toBe(400);
    expect(emptyRes.json().code).toBe('EMPTY_SOURCE_CONTENT');

    // Unsafe filename -> 400 UNSAFE_SOURCE_FILENAME
    const unsafeRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/sources`,
      headers: REVIEWER_HEADERS,
      payload: {
        title: 'Traversal',
        category: 'other',
        intakeMethod: 'upload',
        originalFilename: '../secret.md',
        content: 'hello'
      }
    });
    expect(unsafeRes.statusCode).toBe(400);
    expect(unsafeRes.json().code).toBe('UNSAFE_SOURCE_FILENAME');

    // Unsupported extension -> 415 UNSUPPORTED_SOURCE_FORMAT
    const pdfRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/sources`,
      headers: REVIEWER_HEADERS,
      payload: {
        title: 'PDF',
        category: 'other',
        intakeMethod: 'upload',
        originalFilename: 'spec.pdf',
        content: 'hello'
      }
    });
    expect(pdfRes.statusCode).toBe(415);
    expect(pdfRes.json().code).toBe('UNSUPPORTED_SOURCE_FORMAT');

    // Binary/null-byte content -> 415 UNSUPPORTED_SOURCE_FORMAT
    const binRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/sources`,
      headers: REVIEWER_HEADERS,
      payload: {
        title: 'Binary',
        category: 'other',
        intakeMethod: 'upload',
        originalFilename: 'fake.txt',
        content: 'hello\x00world'
      }
    });
    expect(binRes.statusCode).toBe(415);
    expect(binRes.json().code).toBe('UNSUPPORTED_SOURCE_FORMAT');

    // Oversize content -> 413 SOURCE_CONTENT_TOO_LARGE
    const largeRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/sources`,
      headers: REVIEWER_HEADERS,
      payload: {
        title: 'Large',
        category: 'other',
        content: 'x'.repeat(65)
      }
    });
    expect(largeRes.statusCode).toBe(413);
    expect(largeRes.json().code).toBe('SOURCE_CONTENT_TOO_LARGE');

    // Create 1st valid source -> 201
    const firstRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/sources`,
      headers: REVIEWER_HEADERS,
      payload: { title: 'First', category: 'other', content: 'ok' }
    });
    expect(firstRes.statusCode).toBe(201);
    const firstId = firstRes.json().source.id as string;

    // 2nd source exceeds maxSourcesPerProduct (1) -> 422 SOURCE_LIMIT_EXCEEDED
    const secondSourceRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/sources`,
      headers: REVIEWER_HEADERS,
      payload: { title: 'Second', category: 'other', content: 'ok 2' }
    });
    expect(secondSourceRes.statusCode).toBe(422);
    expect(secondSourceRes.json().code).toBe('SOURCE_LIMIT_EXCEEDED');

    // 2nd revision exceeds maxRevisionsPerSource (1) -> 422 SOURCE_LIMIT_EXCEEDED
    const secondRevRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodId}/sources/${firstId}/revisions`,
      headers: REVIEWER_HEADERS,
      payload: { content: 'new content' }
    });
    expect(secondRevRes.statusCode).toBe(422);
    expect(secondRevRes.json().code).toBe('SOURCE_LIMIT_EXCEEDED');
  });
});
