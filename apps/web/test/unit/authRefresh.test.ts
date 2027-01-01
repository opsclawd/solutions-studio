import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  getAuthToken,
  setAuthToken,
  hasRefreshSession,
  resetAuthStore
} from '../../src/features/auth/tokenStore';
import {
  configureSessionRefresh,
  refreshAccessToken,
  registerSessionExpiredHandler,
  resetRefreshState
} from '../../src/features/auth/sessionRefresh';
import {
  getAndClearPkceState,
  sanitizeReturnTo,
  savePkceState
} from '../../src/features/auth/pkce';
import { apiClient, type ApiError } from '../../src/features/review/api/client';

describe('Client Silent Refresh, Single-Flight Coalescing & Route Preservation', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    resetAuthStore();
    resetRefreshState();
    configureSessionRefresh();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    resetAuthStore();
    resetRefreshState();
    configureSessionRefresh();
  });

  it('silently refreshes on 401 and retries the failed apiClient request once', async () => {
    setAuthToken('expired-access-token', { expiresIn: 300, hasRefreshSession: true });

    const refreshFetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          accessToken: 'rotated-access-token',
          expiresIn: 300,
          hasRefreshSession: true
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    configureSessionRefresh({ refreshFetcher });

    global.fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: 'UNAUTHORIZED', message: 'Expired' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: 'RUNNING', progress: 50 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      );

    const data = await apiClient<{ status: string; progress: number }>('/api/jobs/job-1', {
      baseUrl: 'http://test-server'
    });

    expect(data).toEqual({ status: 'RUNNING', progress: 50 });
    expect(refreshFetcher).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(getAuthToken()).toBe('rotated-access-token');

    const retryHeaders = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[1][1]
      .headers as Headers;
    expect(retryHeaders.get('Authorization')).toBe('Bearer rotated-access-token');
  });

  it('proactively refreshes expiring access token before issuing API request', async () => {
    // Token expires in 10 seconds (within default 60s skew window)
    setAuthToken('soon-to-expire-token', { expiresIn: 10, hasRefreshSession: true });

    const refreshFetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          accessToken: 'proactively-rotated-token',
          expiresIn: 300,
          hasRefreshSession: true
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    configureSessionRefresh({ refreshFetcher });

    global.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    );

    await apiClient('/api/epic/status', { baseUrl: 'http://test-server' });

    expect(refreshFetcher).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const requestHeaders = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0][1]
      .headers as Headers;
    expect(requestHeaders.get('Authorization')).toBe('Bearer proactively-rotated-token');
  });

  it('coalesces concurrent 401 polling requests into a single refresh call', async () => {
    setAuthToken('expired-token-concurrent', { expiresIn: 300, hasRefreshSession: true });

    let resolveRefresh!: (res: Response) => void;
    const refreshFetcher = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveRefresh = resolve;
        })
    );
    configureSessionRefresh({ refreshFetcher });

    global.fetch = vi.fn(async (_url, init) => {
      const headers = init?.headers as Headers;
      if (headers.get('Authorization') === 'Bearer fresh-concurrent-token') {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ code: 'UNAUTHORIZED', message: 'Expired' }), {
        status: 401
      });
    });

    const requests = Promise.all([
      apiClient('/api/poll/1', { baseUrl: 'http://test-server' }),
      apiClient('/api/poll/2', { baseUrl: 'http://test-server' }),
      apiClient('/api/poll/3', { baseUrl: 'http://test-server' }),
      apiClient('/api/poll/4', { baseUrl: 'http://test-server' }),
      apiClient('/api/poll/5', { baseUrl: 'http://test-server' })
    ]);

    // Wait a tick for all 5 initial 401s to enter refreshAccessToken
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(refreshFetcher).toHaveBeenCalledTimes(1);

    resolveRefresh(
      new Response(
        JSON.stringify({
          accessToken: 'fresh-concurrent-token',
          expiresIn: 300,
          hasRefreshSession: true
        }),
        { status: 200 }
      )
    );

    const results = await requests;
    expect(results).toHaveLength(5);
    expect(refreshFetcher).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledTimes(10);
  });

  it('reuses already-rotated token for staggered 401 without triggering a second refresh', async () => {
    setAuthToken('old-token-1', { expiresIn: 300, hasRefreshSession: true });

    const refreshFetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          accessToken: 'new-token-2',
          expiresIn: 300,
          hasRefreshSession: true
        }),
        { status: 200 }
      )
    );
    configureSessionRefresh({ refreshFetcher });

    const firstResult = await refreshAccessToken('old-token-1');
    expect(firstResult).toBe('new-token-2');
    expect(refreshFetcher).toHaveBeenCalledTimes(1);

    // Staggered caller still holding old-token-1 gets new-token-2 without another refresh call
    const staggeredResult = await refreshAccessToken('old-token-1');
    expect(staggeredResult).toBe('new-token-2');
    expect(refreshFetcher).toHaveBeenCalledTimes(1);
  });

  it('clears auth state, fires onSessionExpired once, and throws ApiError(401) when refresh token is revoked', async () => {
    setAuthToken('expired-token', { expiresIn: 300, hasRefreshSession: true });

    const onExpired = vi.fn();
    const unsubscribe = registerSessionExpiredHandler(onExpired);

    const refreshFetcher = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'REFRESH_REVOKED' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      })
    );
    configureSessionRefresh({ refreshFetcher });

    global.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ code: 'UNAUTHORIZED', message: 'Invalid token' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      })
    );

    await expect(
      apiClient('/api/epic/jobs', { baseUrl: 'http://test-server' })
    ).rejects.toMatchObject({
      name: 'ApiError',
      statusCode: 401
    } satisfies Partial<ApiError>);

    // Subsequent failing call must NOT spam refresh or onExpired again
    await expect(
      apiClient('/api/epic/jobs', { baseUrl: 'http://test-server' })
    ).rejects.toMatchObject({
      name: 'ApiError',
      statusCode: 401
    });

    expect(refreshFetcher).toHaveBeenCalledTimes(1);
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(getAuthToken()).toBeNull();
    expect(hasRefreshSession()).toBe(false);

    unsubscribe();
  });

  it('never retries more than once and marks session expired if the retried request also returns 401', async () => {
    setAuthToken('token-a', { expiresIn: 300, hasRefreshSession: true });

    const onExpired = vi.fn();
    const unsubscribe = registerSessionExpiredHandler(onExpired);

    const refreshFetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          accessToken: 'token-b',
          expiresIn: 300,
          hasRefreshSession: true
        }),
        { status: 200 }
      )
    );
    configureSessionRefresh({ refreshFetcher });

    global.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ code: 'UNAUTHORIZED', message: 'Still rejected' }), {
        status: 401
      })
    );

    await expect(
      apiClient('/api/review/state', { baseUrl: 'http://test-server' })
    ).rejects.toMatchObject({ statusCode: 401 });

    // Subsequent poll must fail closed without triggering another refresh
    await expect(
      apiClient('/api/review/state', { baseUrl: 'http://test-server' })
    ).rejects.toMatchObject({ statusCode: 401 });

    expect(refreshFetcher).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledTimes(3);
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(getAuthToken()).toBeNull();
    expect(hasRefreshSession()).toBe(false);

    unsubscribe();
  });

  it('does not trigger refresh or session expiry on 401 for non-auth endpoints when no token or refresh session is active', async () => {
    resetAuthStore();
    const onExpired = vi.fn();
    const unsubscribe = registerSessionExpiredHandler(onExpired);

    const refreshFetcher = vi.fn();
    configureSessionRefresh({ refreshFetcher });

    global.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 'UNAUTHENTICATED',
          message: 'Explicit authentication required for backlog export operations'
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await expect(
      apiClient('/api/baselines/BASE-001/export/backlog/staleness', {
        baseUrl: 'http://test-server'
      })
    ).rejects.toMatchObject({
      name: 'ApiError',
      statusCode: 401
    });

    expect(refreshFetcher).not.toHaveBeenCalled();
    expect(onExpired).not.toHaveBeenCalled();
    unsubscribe();
  });

  it('sanitizes returnTo routes and preserves scoped workflow query params across PKCE state', () => {
    expect(sanitizeReturnTo('/epic?productId=p1&initiativeId=i2&code=abc&state=xyz')).toBe(
      '/epic?productId=p1&initiativeId=i2'
    );
    expect(sanitizeReturnTo('//evil.example.com/steal')).toBeNull();
    expect(sanitizeReturnTo('https://evil.example.com/steal')).toBeNull();
    expect(sanitizeReturnTo('/login?returnTo=/epic')).toBeNull();

    savePkceState('pkce-state-1', 'pkce-verifier-1', '/epic?productId=p1&jobId=j9');
    expect(getAndClearPkceState()).toEqual({
      state: 'pkce-state-1',
      verifier: 'pkce-verifier-1',
      returnTo: '/epic?productId=p1&jobId=j9'
    });
  });
});
