import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  checkRepositorySnapshotStaleness,
  getRepositorySnapshot,
  listRepositorySnapshots,
  refreshRepositorySnapshot
} from '../../src/features/products/api/repositorySnapshotsApi';

describe('Repository Snapshots API client', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('calls refresh, list, get, and checkStaleness endpoints', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true })
    } as Response);

    await refreshRepositorySnapshot(
      'prod-1',
      'repo-1',
      { disableGeneration: true },
      'http://test-server'
    );
    expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]).toBe(
      'http://test-server/api/products/prod-1/repositories/repo-1/snapshots'
    );
    expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls[0]?.[1]?.method).toBe('POST');

    await listRepositorySnapshots('prod-1', 'repo-1', 'http://test-server');
    expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls[1]?.[0]).toBe(
      'http://test-server/api/products/prod-1/repositories/repo-1/snapshots'
    );

    await getRepositorySnapshot('prod-1', 'repo-1', 'snap-1', 'http://test-server');
    expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls[2]?.[0]).toBe(
      'http://test-server/api/products/prod-1/repositories/repo-1/snapshots/snap-1'
    );

    await checkRepositorySnapshotStaleness('prod-1', 'repo-1', 'snap-1', 'http://test-server');
    const staleCall = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[3];
    expect(staleCall?.[0]).toBe(
      'http://test-server/api/products/prod-1/repositories/repo-1/snapshots/snap-1/staleness'
    );
    expect(staleCall?.[1]?.method).toBe('POST');
  });

  it('sends X-Async-Operation header and polls async operation until succeeded on refresh', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 202,
        json: async () => ({
          operationId: 'op-snap-1',
          kind: 'repository.snapshot.capture',
          status: 'running',
          startedAt: '2026-12-30T12:00:00.000Z'
        })
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          operationId: 'op-snap-1',
          kind: 'repository.snapshot.capture',
          status: 'succeeded',
          startedAt: '2026-12-30T12:00:00.000Z',
          completedAt: '2026-12-30T12:00:01.000Z',
          result: { snapshot: { id: 'snap-99' } }
        })
      } as Response);
    global.fetch = fetchMock;

    const result = await refreshRepositorySnapshot('prod-1', 'repo-1', {}, 'http://test-server');
    expect(result).toEqual({ snapshot: { id: 'snap-99' } });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const headers = fetchMock.mock.calls[0]?.[1]?.headers as Headers;
    expect(headers.get('X-Async-Operation')).toBe('true');
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      'http://test-server/api/products/prod-1/async-operations/op-snap-1'
    );
  });
});
