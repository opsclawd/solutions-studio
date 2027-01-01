import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { resolveOidcServerConfig } from '@/features/auth/server/oidcServerConfig';
import {
  NO_STORE_HEADERS,
  OIDC_REFRESH_COOKIE_NAME,
  buildClearRefreshCookieHeader,
  buildSetRefreshCookieHeader,
  isSameOriginRequest,
  readCookieFromRequest,
  sealRefreshSession,
  shouldUseSecureCookie,
  unsealRefreshSession,
  type SealedRefreshPayload
} from '@/features/auth/server/refreshSessionCookie';

export const dynamic = 'force-dynamic';

interface IdpTokenResponse {
  readonly access_token?: unknown;
  readonly refresh_token?: unknown;
  readonly expires_in?: unknown;
  readonly refresh_expires_in?: unknown;
  readonly token_type?: unknown;
}

type RefreshOutcome =
  | {
      readonly ok: true;
      readonly accessToken: string;
      readonly expiresIn?: number;
      readonly tokenType: string;
      readonly sealedCookie: string;
      readonly maxAgeSeconds?: number;
    }
  | {
      readonly ok: false;
      readonly status: 401 | 502 | 503;
      readonly error: string;
      readonly clearCookie: boolean;
    };

const inFlightRefreshes = new Map<string, Promise<RefreshOutcome>>();

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

async function performIdpRefresh(session: SealedRefreshPayload): Promise<RefreshOutcome> {
  const config = resolveOidcServerConfig();
  const form = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: config.clientId,
    refresh_token: session.rt
  });
  if (config.clientSecret) {
    form.set('client_secret', config.clientSecret);
  }

  let idpResponse: Response;
  try {
    idpResponse = await fetch(config.tokenEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: form.toString(),
      cache: 'no-store'
    });
  } catch {
    return {
      ok: false,
      status: 503,
      error: 'IDP_UNAVAILABLE',
      clearCookie: false
    };
  }

  if (!idpResponse.ok) {
    if (idpResponse.status === 400 || idpResponse.status === 401) {
      return {
        ok: false,
        status: 401,
        error: 'REFRESH_REVOKED',
        clearCookie: true
      };
    }
    return {
      ok: false,
      status: 503,
      error: 'IDP_UNAVAILABLE',
      clearCookie: false
    };
  }

  let tokens: IdpTokenResponse;
  try {
    tokens = (await idpResponse.json()) as IdpTokenResponse;
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'INVALID_TOKEN_RESPONSE',
      clearCookie: false
    };
  }

  if (!isNonEmptyString(tokens.access_token)) {
    return {
      ok: false,
      status: 502,
      error: 'INVALID_TOKEN_RESPONSE',
      clearCookie: false
    };
  }

  const nextRefreshToken = isNonEmptyString(tokens.refresh_token)
    ? tokens.refresh_token
    : session.rt;
  const refreshExpiresIn =
    typeof tokens.refresh_expires_in === 'number' &&
    Number.isFinite(tokens.refresh_expires_in) &&
    tokens.refresh_expires_in > 0
      ? tokens.refresh_expires_in
      : undefined;
  const exp = refreshExpiresIn ? Date.now() + refreshExpiresIn * 1000 : session.exp;

  const sealedCookie = sealRefreshSession({
    rt: nextRefreshToken,
    ...(exp !== undefined ? { exp } : {})
  });
  const expiresIn =
    typeof tokens.expires_in === 'number' &&
    Number.isFinite(tokens.expires_in) &&
    tokens.expires_in > 0
      ? tokens.expires_in
      : undefined;
  const tokenType = isNonEmptyString(tokens.token_type) ? tokens.token_type : 'Bearer';

  return {
    ok: true,
    accessToken: tokens.access_token,
    ...(expiresIn !== undefined ? { expiresIn } : {}),
    tokenType,
    sealedCookie,
    ...(refreshExpiresIn !== undefined ? { maxAgeSeconds: refreshExpiresIn } : {})
  };
}

export async function POST(request: Request): Promise<NextResponse> {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { error: 'CSRF_ORIGIN_MISMATCH' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const secure = shouldUseSecureCookie(request);
  const rawCookie = readCookieFromRequest(request, OIDC_REFRESH_COOKIE_NAME);
  const session = rawCookie ? unsealRefreshSession(rawCookie) : null;

  if (!rawCookie || !session) {
    const headers = new Headers(NO_STORE_HEADERS);
    headers.append('Set-Cookie', buildClearRefreshCookieHeader(secure));
    return NextResponse.json({ error: 'REFRESH_UNAVAILABLE' }, { status: 401, headers });
  }

  const dedupeKey = createHash('sha256').update(rawCookie, 'utf8').digest('hex');
  let refreshPromise = inFlightRefreshes.get(dedupeKey);
  if (!refreshPromise) {
    refreshPromise = performIdpRefresh(session).finally(() => {
      inFlightRefreshes.delete(dedupeKey);
    });
    inFlightRefreshes.set(dedupeKey, refreshPromise);
  }

  const outcome = await refreshPromise;
  const headers = new Headers(NO_STORE_HEADERS);

  if (!outcome.ok) {
    if (outcome.clearCookie) {
      headers.append('Set-Cookie', buildClearRefreshCookieHeader(secure));
    }
    return NextResponse.json({ error: outcome.error }, { status: outcome.status, headers });
  }

  headers.append(
    'Set-Cookie',
    buildSetRefreshCookieHeader(outcome.sealedCookie, {
      secure,
      ...(outcome.maxAgeSeconds !== undefined ? { maxAgeSeconds: outcome.maxAgeSeconds } : {})
    })
  );

  return NextResponse.json(
    {
      accessToken: outcome.accessToken,
      ...(outcome.expiresIn !== undefined ? { expiresIn: outcome.expiresIn } : {}),
      tokenType: outcome.tokenType,
      hasRefreshSession: true
    },
    { status: 200, headers }
  );
}
