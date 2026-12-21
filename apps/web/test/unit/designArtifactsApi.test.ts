import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
  fetchDesignAssetPreviewBlob,
  importDesignArtifactMultipart,
  listDesignArtifacts
} from '../../src/features/knowledge/api/designArtifactsApi';
import { setAuthToken } from '../../src/features/auth/tokenStore';

describe('designArtifactsApi', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    setAuthToken('test:reviewer');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    setAuthToken(null);
  });

  it('lists design artifacts with product and initiative scope headers', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ artifacts: [], limits: {} }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await listDesignArtifacts('prod-1', { initiativeId: 'init-1' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0]!;
    const headers = init?.headers as Headers;
    expect(headers.get('X-Product-Id')).toBe('prod-1');
    expect(headers.get('X-Initiative-Id')).toBe('init-1');
    expect(headers.get('Authorization')).toBe('Bearer test:reviewer');
  });

  it('does not force application/json Content-Type when sending FormData', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ artifact: {}, revision: {}, reused: false }), {
        status: 201,
        headers: { 'content-type': 'application/json' }
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const fd = new FormData();
    fd.set('metadata', '{}');
    await importDesignArtifactMultipart('prod-1', fd);
    const [, init] = fetchMock.mock.calls[0]!;
    const headers = init?.headers as Headers;
    expect(headers.get('Content-Type')).toBeNull();
  });

  it('fetches authenticated asset preview blob with Authorization header', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
        headers: { 'content-type': 'image/png' }
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const blob = await fetchDesignAssetPreviewBlob('prod-1', 'des-1', 'desrev-1', 'da-1');
    expect(blob.size).toBe(3);
    const [, init] = fetchMock.mock.calls[0]!;
    const headers = init?.headers as Headers;
    expect(headers.get('Authorization')).toBe('Bearer test:reviewer');
  });
});
