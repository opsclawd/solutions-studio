import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  freezeDiscoveryBaseline,
  getDiscoveryReadiness,
  reopenDiscoveryScope
} from '../../src/features/discovery/api/discoveryApi';
import { setAuthToken } from '../../src/features/auth/tokenStore';

describe('discoveryReadinessApi', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    setAuthToken('test:reviewer');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    setAuthToken(null);
  });

  it('calls getDiscoveryReadiness with initiative scope headers', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ sessionId: 'ds-1', isReady: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const result = await getDiscoveryReadiness('prod-1', 'ds-1', {
      initiativeId: 'init-1',
      requireDesignArtifacts: true
    });
    expect(result.isReady).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain(
      '/api/products/prod-1/discovery-sessions/ds-1/readiness?requireDesignArtifacts=true'
    );
    const headers = new Headers(init.headers);
    expect(headers.get('x-product-id')).toBe('prod-1');
    expect(headers.get('x-initiative-id')).toBe('init-1');
  });

  it('calls freezeDiscoveryBaseline with confirmExactBaselineInput and digest', async () => {
    const digest = 'a'.repeat(64);
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ baseline: { id: 'BASE-001' } }), {
        status: 201,
        headers: { 'content-type': 'application/json' }
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await freezeDiscoveryBaseline(
      'prod-1',
      'ds-1',
      {
        expectedReadinessDigest: digest,
        confirmExactBaselineInput: true
      },
      'init-1'
    );
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/api/products/prod-1/discovery-sessions/ds-1/baselines/freeze');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({
      expectedReadinessDigest: digest,
      confirmExactBaselineInput: true
    });
  });

  it('calls reopenDiscoveryScope with rationale and idempotencyKey', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ session: { id: 'ds-1' }, job: { id: 'job-2' }, idempotentReplay: false }),
        {
          status: 202,
          headers: { 'content-type': 'application/json' }
        }
      )
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await reopenDiscoveryScope(
      'prod-1',
      'ds-1',
      {
        rationale: 'Add SSO requirement',
        featureIntent: 'Support OIDC',
        idempotencyKey: 'reopen-1'
      },
      'init-1'
    );
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/api/products/prod-1/discovery-sessions/ds-1/reopen');
    expect(init.method).toBe('POST');
  });
});
