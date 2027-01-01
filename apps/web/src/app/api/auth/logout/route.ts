import { NextResponse } from 'next/server';
import { resolveOidcServerConfig } from '@/features/auth/server/oidcServerConfig';
import {
  NO_STORE_HEADERS,
  OIDC_REFRESH_COOKIE_NAME,
  buildClearRefreshCookieHeader,
  isSameOriginRequest,
  readCookieFromRequest,
  shouldUseSecureCookie,
  unsealRefreshSession
} from '@/features/auth/server/refreshSessionCookie';

export const dynamic = 'force-dynamic';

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
  const config = resolveOidcServerConfig();

  if (session && config.revocationEndpoint) {
    const form = new URLSearchParams({
      token: session.rt,
      token_type_hint: 'refresh_token',
      client_id: config.clientId
    });
    if (config.clientSecret) {
      form.set('client_secret', config.clientSecret);
    }

    try {
      await fetch(config.revocationEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: form.toString(),
        cache: 'no-store'
      });
    } catch {
      // Best-effort revocation: always clear local session cookie regardless of IdP availability.
    }
  }

  const headers = new Headers(NO_STORE_HEADERS);
  headers.append('Set-Cookie', buildClearRefreshCookieHeader(secure));

  return NextResponse.json({ ok: true }, { status: 200, headers });
}
