import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createContextManifest,
  getContextManifest,
  listContextManifests,
  previewContext
} from '../../src/features/knowledge/api/contextManifestsApi';
import { setAuthToken } from '../../src/features/auth/tokenStore';

describe('contextManifestsApi', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    setAuthToken('test:reviewer');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    setAuthToken(null);
  });

  it('calls previewContext with scoped headers and JSON payload', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ manifest: {}, staleness: {}, evidence: {} }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await previewContext('prod-1', {
      initiativeId: 'init-1',
      operationType: 'requirements-compile',
      relevanceMode: 'deterministic',
      requireRepositorySnapshot: false,
      requireDesignArtifacts: false
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toContain('/api/products/prod-1/context/preview');
    const headers = init?.headers as Headers;
    expect(headers.get('X-Product-Id')).toBe('prod-1');
    expect(headers.get('X-Initiative-Id')).toBe('init-1');
    expect(headers.get('Authorization')).toBe('Bearer test:reviewer');
  });

  it('calls createContextManifest, listContextManifests, and getContextManifest', async () => {
    const fetchMock = vi.fn().mockImplementation(
      async () =>
        new Response(JSON.stringify({ items: [], manifest: {}, staleness: {}, evidence: {} }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await createContextManifest('prod-1', {
      operationType: 'discovery',
      relevanceMode: 'deterministic',
      requireRepositorySnapshot: false,
      requireDesignArtifacts: false
    });
    await listContextManifests('prod-1', { initiativeId: 'init-1', limit: 10 });
    await getContextManifest('prod-1', 'ctx-1', 'init-1');

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[0]![0])).toContain('/api/products/prod-1/context-manifests');
    expect(String(fetchMock.mock.calls[1]![0])).toContain(
      '/api/products/prod-1/context-manifests?initiativeId=init-1&limit=10'
    );
    expect(String(fetchMock.mock.calls[2]![0])).toContain(
      '/api/products/prod-1/context-manifests/ctx-1'
    );
  });

  it('throws descriptive error when API responds with non-2xx', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: 'Required source missing' }), {
        status: 422,
        headers: { 'content-type': 'application/json' }
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await expect(
      previewContext('prod-1', {
        operationType: 'requirements-compile',
        relevanceMode: 'deterministic',
        requireRepositorySnapshot: false,
        requireDesignArtifacts: false,
        requiredSourceIds: ['src-missing']
      })
    ).rejects.toThrow(/Required source missing/);
  });
});
