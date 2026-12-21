import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  listRepositories,
  registerRepository,
  removeRepository,
  selectInitiativeRepository,
  verifyRepository
} from '../../src/features/products/api/repositoriesApi';

describe('Repositories API client', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('calls register, list, verify, remove, and selectInitiativeRepository endpoints', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true })
    } as Response);

    await registerRepository(
      'prod-1',
      { provider: 'github', repositorySlug: 'acme/app', defaultBranch: 'main' },
      'http://test-server'
    );
    expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]).toBe(
      'http://test-server/api/products/prod-1/repositories'
    );
    expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls[0]?.[1]?.method).toBe('POST');

    await listRepositories('prod-1', { includeArchived: true, baseUrl: 'http://test-server' });
    expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls[1]?.[0]).toBe(
      'http://test-server/api/products/prod-1/repositories?includeArchived=true'
    );

    await verifyRepository('prod-1', 'repo-1', 'http://test-server');
    expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls[2]?.[0]).toBe(
      'http://test-server/api/products/prod-1/repositories/repo-1/verify'
    );

    await removeRepository('prod-1', 'repo-1', { rationale: 'cleanup' }, 'http://test-server');
    expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls[3]?.[1]?.method).toBe('DELETE');

    await selectInitiativeRepository('prod-1', 'init-1', null, 'http://test-server');
    const selectCall = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[4];
    expect(selectCall?.[0]).toBe(
      'http://test-server/api/products/prod-1/initiatives/init-1/repository'
    );
    expect(selectCall?.[1]?.method).toBe('PUT');
    expect(selectCall?.[1]?.body).toBe(JSON.stringify({ repositoryId: null }));
  });
});
