import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  bulkApproveFounderDecisions,
  cancelBackgroundJob,
  getBackgroundJob,
  getDiscoverySession,
  listBackgroundJobs,
  listDiscoverySessions,
  listFounderDecisions,
  previewBulkFounderDecisions,
  recordFounderDecision,
  resumeBackgroundJob,
  startDiscoverySession
} from '../../src/features/discovery/api/discoveryApi';
import { setAuthToken } from '../../src/features/auth/tokenStore';

describe('discoveryApi', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    setAuthToken('test:reviewer');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    setAuthToken(null);
  });

  it('calls startDiscoverySession with scoped headers and JSON payload', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ session: { id: 'ds-1' }, job: { id: 'job-1' }, idempotentReplay: false }),
        {
          status: 201,
          headers: { 'content-type': 'application/json' }
        }
      )
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await startDiscoverySession('prod-1', {
      initiativeId: 'init-1',
      title: 'Billing Discovery',
      featureIntentSummary: 'Explore Stripe metering',
      idempotencyKey: 'idem-1'
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toContain('/api/products/prod-1/discovery-sessions');
    const headers = init?.headers as Headers;
    expect(headers.get('X-Product-Id')).toBe('prod-1');
    expect(headers.get('X-Initiative-Id')).toBe('init-1');
    expect(headers.get('Authorization')).toBe('Bearer test:reviewer');
  });

  it('calls list/get/cancel/resume endpoints with product scope headers', async () => {
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ sessions: [], jobs: [], job: { id: 'job-1' } }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
      )
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await listDiscoverySessions('prod-1', { status: 'active' });
    await getDiscoverySession('prod-1', 'ds-1');
    await listBackgroundJobs('prod-1', { kind: 'discovery' });
    await getBackgroundJob('prod-1', 'job-1');
    await cancelBackgroundJob('prod-1', 'job-1', { reason: 'Stop' });
    await resumeBackgroundJob('prod-1', 'job-1', { rationale: 'Approved' });

    expect(fetchMock).toHaveBeenCalledTimes(6);
    expect(String(fetchMock.mock.calls[0]![0])).toContain(
      '/api/products/prod-1/discovery-sessions?status=active'
    );
    expect(String(fetchMock.mock.calls[1]![0])).toContain(
      '/api/products/prod-1/discovery-sessions/ds-1'
    );
    expect(String(fetchMock.mock.calls[2]![0])).toContain(
      '/api/products/prod-1/jobs?kind=discovery'
    );
    expect(String(fetchMock.mock.calls[3]![0])).toContain('/api/products/prod-1/jobs/job-1');
    expect(String(fetchMock.mock.calls[4]![0])).toContain('/api/products/prod-1/jobs/job-1/cancel');
    expect(String(fetchMock.mock.calls[5]![0])).toContain('/api/products/prod-1/jobs/job-1/resume');
  });

  it('calls founder decision queue endpoints with scoped headers and payloads', async () => {
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
      )
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const digest = 'a'.repeat(64);
    await recordFounderDecision(
      'prod-1',
      'ds-1',
      'prop-1',
      {
        action: 'defer',
        expectedVersion: 1,
        expectedInputDigest: digest,
        rationale: 'Wait for legal'
      },
      'init-1'
    );
    await previewBulkFounderDecisions(
      'prod-1',
      'ds-1',
      {
        items: [
          {
            proposalId: 'prop-1',
            expectedVersion: 1,
            expectedInputDigest: digest,
            expectedRecommendedAlternativeId: 'alt-1'
          }
        ]
      },
      'init-1'
    );
    await bulkApproveFounderDecisions(
      'prod-1',
      'ds-1',
      {
        items: [
          {
            proposalId: 'prop-1',
            expectedVersion: 1,
            expectedInputDigest: digest,
            expectedRecommendedAlternativeId: 'alt-1'
          }
        ],
        rationale: 'Approved together',
        previewDigest: digest
      },
      'init-1'
    );
    await listFounderDecisions('prod-1', 'ds-1', 'prop-1', 'init-1');

    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(String(fetchMock.mock.calls[0]![0])).toContain(
      '/api/products/prod-1/discovery-sessions/ds-1/proposals/prop-1/decide'
    );
    expect(String(fetchMock.mock.calls[1]![0])).toContain(
      '/api/products/prod-1/discovery-sessions/ds-1/decisions/bulk-preview'
    );
    expect(String(fetchMock.mock.calls[2]![0])).toContain(
      '/api/products/prod-1/discovery-sessions/ds-1/decisions/bulk-approve'
    );
    expect(String(fetchMock.mock.calls[3]![0])).toContain(
      '/api/products/prod-1/discovery-sessions/ds-1/decisions?proposalId=prop-1'
    );
  });
});
