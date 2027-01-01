import {
  getAuthToken,
  hasRefreshSession,
  isAccessTokenExpiringSoon,
  resetAuthStore,
  setAuthToken
} from './tokenStore';

export interface RefreshResponseBody {
  readonly accessToken: string;
  readonly expiresIn?: number;
  readonly tokenType?: string;
  readonly hasRefreshSession?: boolean;
}

export type SessionRefreshFetcher = () => Promise<Response>;

let inFlightRefresh: Promise<string | null> | null = null;
let terminalRefreshFailure = false;
let sessionExpiredNotified = false;
let customRefreshFetcher: SessionRefreshFetcher | null = null;

const sessionExpiredHandlers = new Set<() => void>();
const tokenRefreshedHandlers = new Set<(token: string | null) => void>();

export function registerSessionExpiredHandler(handler: () => void): () => void {
  sessionExpiredHandlers.add(handler);
  return () => {
    sessionExpiredHandlers.delete(handler);
  };
}

export function registerTokenRefreshedHandler(handler: (token: string | null) => void): () => void {
  tokenRefreshedHandlers.add(handler);
  return () => {
    tokenRefreshedHandlers.delete(handler);
  };
}

function notifyTokenRefreshed(token: string | null): void {
  for (const handler of tokenRefreshedHandlers) {
    handler(token);
  }
}

function notifySessionExpiredOnce(): void {
  if (sessionExpiredNotified) {
    return;
  }
  sessionExpiredNotified = true;
  for (const handler of sessionExpiredHandlers) {
    handler();
  }
}

export function markSessionExpired(): void {
  terminalRefreshFailure = true;
  resetAuthStore();
  notifyTokenRefreshed(null);
  notifySessionExpiredOnce();
}

export function resetRefreshState(): void {
  inFlightRefresh = null;
  terminalRefreshFailure = false;
  sessionExpiredNotified = false;
}

export function clearTerminalRefreshFailure(): void {
  terminalRefreshFailure = false;
  sessionExpiredNotified = false;
}

export function configureSessionRefresh(options?: {
  refreshFetcher?: SessionRefreshFetcher | null;
}): void {
  customRefreshFetcher = options?.refreshFetcher ?? null;
}

function canAttemptRefresh(): boolean {
  return customRefreshFetcher !== null || typeof window !== 'undefined';
}

async function executeRefreshRequest(): Promise<string | null> {
  let response: Response;
  try {
    response = customRefreshFetcher
      ? await customRefreshFetcher()
      : await fetch('/api/auth/refresh', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store'
        });
  } catch {
    return null;
  }

  if (response.status === 401 || response.status === 403) {
    markSessionExpired();
    return null;
  }

  if (!response.ok) {
    // Transient upstream failure (e.g., 503 IDP_UNAVAILABLE): keep cookie and avoid forced logout.
    return null;
  }

  let body: Partial<RefreshResponseBody>;
  try {
    body = (await response.json()) as Partial<RefreshResponseBody>;
  } catch {
    return null;
  }

  if (typeof body.accessToken !== 'string' || body.accessToken.length === 0) {
    return null;
  }

  terminalRefreshFailure = false;
  sessionExpiredNotified = false;
  setAuthToken(body.accessToken, {
    expiresIn: body.expiresIn,
    hasRefreshSession: body.hasRefreshSession ?? true
  });
  notifyTokenRefreshed(body.accessToken);
  return body.accessToken;
}

/**
 * Performs single-flight OIDC access token renewal via POST /api/auth/refresh.
 * Concurrent callers share one in-flight request; staggered callers with an
 * already-rotated failedToken receive the newer token without re-rotating.
 */
export async function refreshAccessToken(failedToken?: string | null): Promise<string | null> {
  if (!canAttemptRefresh()) {
    return null;
  }

  if (terminalRefreshFailure) {
    notifySessionExpiredOnce();
    return null;
  }

  const currentToken = getAuthToken();
  if (currentToken && failedToken && currentToken !== failedToken) {
    return currentToken;
  }

  if (!inFlightRefresh) {
    inFlightRefresh = executeRefreshRequest().finally(() => {
      inFlightRefresh = null;
    });
  }

  return inFlightRefresh;
}

/**
 * Proactively refreshes the access token when a refresh session is active and
 * the current token is missing or within `skewMs` of expiry.
 */
export async function ensureFreshAccessToken(skewMs: number = 60_000): Promise<string | null> {
  const currentToken = getAuthToken();
  if (!hasRefreshSession() || terminalRefreshFailure || !canAttemptRefresh()) {
    return currentToken;
  }

  if (currentToken && !isAccessTokenExpiringSoon(skewMs)) {
    return currentToken;
  }

  const refreshed = await refreshAccessToken(currentToken);
  return refreshed ?? getAuthToken();
}
