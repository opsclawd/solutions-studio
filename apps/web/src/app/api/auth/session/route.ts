import { NextResponse } from 'next/server';
import { resolveOidcServerConfig } from '@/features/auth/server/oidcServerConfig';
import {
  NO_STORE_HEADERS,
  buildClearRefreshCookieHeader,
  buildSetRefreshCookieHeader,
  isSameOriginRequest,
  sealRefreshSession,
  shouldUseSecureCookie
} from '@/features/auth/server/refreshSessionCookie';

export const dynamic = 'force-dynamic';

interface SessionExchangeRequest {
  readonly code?: unknown;
  readonly codeVerifier?: unknown;
  readonly redirectUri?: unknown;
}

interface IdpTokenResponse {
  readonly access_token?: unknown;
  readonly refresh_token?: unknown;
  readonly expires_in?: unknown;
  readonly refresh_expires_in?: unknown;
  readonly token_type?: unknown;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export async function POST(request: Request): Promise<NextResponse> {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { error: 'CSRF_ORIGIN_MISMATCH' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const contentType = request.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    return NextResponse.json(
      { error: 'UNSUPPORTED_MEDIA_TYPE' },
      { status: 415, headers: NO_STORE_HEADERS }
    );
  }

  let body: SessionExchangeRequest;
  try {
    body = (await request.json()) as SessionExchangeRequest;
  } catch {
    return NextResponse.json(
      { error: 'INVALID_REQUEST' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (
    !isNonEmptyString(body.code) ||
    !isNonEmptyString(body.codeVerifier) ||
    !isNonEmptyString(body.redirectUri)
  ) {
    return NextResponse.json(
      { error: 'INVALID_REQUEST' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const config = resolveOidcServerConfig();
  const form = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: config.clientId,
    code: body.code,
    redirect_uri: body.redirectUri,
    code_verifier: body.codeVerifier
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
    return NextResponse.json(
      { error: 'IDP_UNAVAILABLE' },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  if (!idpResponse.ok) {
    const status = idpResponse.status === 400 || idpResponse.status === 401 ? 401 : 503;
    const error = status === 401 ? 'TOKEN_EXCHANGE_FAILED' : 'IDP_UNAVAILABLE';
    return NextResponse.json({ error }, { status, headers: NO_STORE_HEADERS });
  }

  let tokens: IdpTokenResponse;
  try {
    tokens = (await idpResponse.json()) as IdpTokenResponse;
  } catch {
    return NextResponse.json(
      { error: 'INVALID_TOKEN_RESPONSE' },
      { status: 502, headers: NO_STORE_HEADERS }
    );
  }

  if (!isNonEmptyString(tokens.access_token)) {
    return NextResponse.json(
      { error: 'INVALID_TOKEN_RESPONSE' },
      { status: 502, headers: NO_STORE_HEADERS }
    );
  }

  const secure = shouldUseSecureCookie(request);
  const expiresIn =
    typeof tokens.expires_in === 'number' &&
    Number.isFinite(tokens.expires_in) &&
    tokens.expires_in > 0
      ? tokens.expires_in
      : undefined;
  const tokenType = isNonEmptyString(tokens.token_type) ? tokens.token_type : 'Bearer';

  const headers = new Headers(NO_STORE_HEADERS);
  let hasRefreshSession = false;

  if (isNonEmptyString(tokens.refresh_token)) {
    const refreshExpiresIn =
      typeof tokens.refresh_expires_in === 'number' &&
      Number.isFinite(tokens.refresh_expires_in) &&
      tokens.refresh_expires_in > 0
        ? tokens.refresh_expires_in
        : undefined;
    const exp = refreshExpiresIn ? Date.now() + refreshExpiresIn * 1000 : undefined;
    const sealed = sealRefreshSession({
      rt: tokens.refresh_token,
      ...(exp !== undefined ? { exp } : {})
    });
    headers.append(
      'Set-Cookie',
      buildSetRefreshCookieHeader(sealed, {
        secure,
        ...(refreshExpiresIn !== undefined ? { maxAgeSeconds: refreshExpiresIn } : {})
      })
    );
    hasRefreshSession = true;
  } else {
    headers.append('Set-Cookie', buildClearRefreshCookieHeader(secure));
  }

  return NextResponse.json(
    {
      accessToken: tokens.access_token,
      ...(expiresIn !== undefined ? { expiresIn } : {}),
      tokenType,
      hasRefreshSession
    },
    { status: 200, headers }
  );
}
