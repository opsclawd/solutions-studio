import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  listSources,
  getSource,
  getSourceRevision,
  createSource,
  appendSourceRevision,
  updateSourceMetadata,
  setActiveSourceRevision,
  archiveSource,
  diffSourceRevisions,
  getSourceImpact,
  resolveSourceLocator,
  resolveSourceSelection
} from '../../src/features/knowledge/api/sourcesApi';

describe('Knowledge sourcesApi client', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('encodes productId, sourceId, revisionId, and query filters accurately', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        sources: [],
        limits: { maxSourceBytes: 1, maxSourcesPerProduct: 1, maxRevisionsPerSource: 1 }
      })
    } as Response);

    await listSources('PROD/1', {
      scopeKind: 'initiative',
      initiativeId: 'INIT-1',
      category: 'design'
    });
    const [url1, init1] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url1).toContain('/api/products/PROD%2F1/sources?');
    expect(url1).toContain('scopeKind=initiative');
    expect(url1).toContain('initiativeId=INIT-1');
    expect(url1).toContain('category=design');
    expect(new Headers(init1.headers).get('X-Product-Id')).toBe('PROD/1');
    expect(new Headers(init1.headers).get('X-Initiative-Id')).toBeNull();

    await getSource('PROD-1', 'SRC-1', 'SRC-1-R2');
    const [url2] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[1];
    expect(url2).toContain('/api/products/PROD-1/sources/SRC-1?revisionId=SRC-1-R2');

    await getSourceRevision('PROD-1', 'SRC-1', 'SRC-1-R1');
    const [url3] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[2];
    expect(url3).toContain('/api/products/PROD-1/sources/SRC-1/revisions/SRC-1-R1');

    await createSource('PROD-1', {
      title: 'DESIGN.md',
      category: 'design',
      intakeMethod: 'upload',
      originalFilename: 'DESIGN.md',
      content: '# Design'
    });
    const [url4, init4] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[3];
    expect(url4).toContain('/api/products/PROD-1/sources');
    expect(init4.method).toBe('POST');

    await appendSourceRevision('PROD-1', 'SRC-1', {
      intakeMethod: 'paste',
      content: 'v2'
    });
    const [url5, init5] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[4];
    expect(url5).toContain('/api/products/PROD-1/sources/SRC-1/revisions');
    expect(init5.method).toBe('POST');

    await updateSourceMetadata('PROD-1', 'SRC-1', { title: 'New Title' });
    const [url6, init6] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[5];
    expect(url6).toContain('/api/products/PROD-1/sources/SRC-1');
    expect(init6.method).toBe('PATCH');

    await setActiveSourceRevision('PROD-1', 'SRC-1', { revisionId: 'SRC-1-R1' });
    const [url7, init7] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[6];
    expect(url7).toContain('/api/products/PROD-1/sources/SRC-1/active-revision');
    expect(init7.method).toBe('POST');

    await archiveSource('PROD-1', 'SRC-1', { rationale: 'Retired' });
    const [url8, init8] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[7];
    expect(url8).toContain('/api/products/PROD-1/sources/SRC-1/archive');
    expect(init8.method).toBe('POST');

    await diffSourceRevisions('PROD-1', 'SRC-1', 'SRC-1-R1', 'SRC-1-R2');
    const [url9] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[8];
    expect(url9).toContain(
      '/api/products/PROD-1/sources/SRC-1/diff?fromRevisionId=SRC-1-R1&toRevisionId=SRC-1-R2'
    );

    await getSourceImpact('PROD-1', 'SRC-1');
    const [url10] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[9];
    expect(url10).toContain('/api/products/PROD-1/sources/SRC-1/impact');

    await resolveSourceLocator('PROD-1', 'SRC-1', 'SRC-1-R1', 'sec-1#p1');
    const [url11] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[10];
    expect(url11).toContain(
      '/api/products/PROD-1/sources/SRC-1/revisions/SRC-1-R1/locators/resolve?locator=sec-1%23p1'
    );

    await resolveSourceSelection('PROD-1', {
      selectionMode: 'historical',
      selections: [{ sourceRevisionId: 'SRC-1-R1' }]
    });
    const [url12, init12] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[11];
    expect(url12).toContain('/api/products/PROD-1/sources/resolve-selection');
    expect(init12.method).toBe('POST');
  });
});
