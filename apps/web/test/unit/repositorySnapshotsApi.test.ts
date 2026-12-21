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
});
