import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  OIDC_REFRESH_COOKIE_NAME,
  sealRefreshSession,
  unsealRefreshSession,
  readCookieFromRequest
} from '../../src/features/auth/server/refreshSessionCookie';
import { resolveOidcServerConfig } from '../../src/features/auth/server/oidcServerConfig';
import { POST as postSession } from '../../src/app/api/auth/session/route';
import { POST as postRefresh } from '../../src/app/api/auth/refresh/route';
import { POST as postLogout } from '../../src/app/api/auth/logout/route';

describe('Server OIDC BFF Auth Routes & Cookie Sealing', () => {
  const originalFetch = global.fetch;
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
    process.env.OIDC_SESSION_SECRET = 'test-session-secret-32-chars-minimum';
  });

  afterEach(() => {
    global.fetch = originalFetch;
    process.env = originalEnv;
  });

  it('seals and unseals refresh session payloads and rejects tampering or expiry', () => {
    const sealed = sealRefreshSession({
      rt: 'refresh-token-secret-xyz',
      exp: Date.now() + 60_000
    });
    expect(sealed.startsWith('v1.')).toBe(true);
    expect(sealed).not.toContain('refresh-token-secret-xyz');

    const unsealed = unsealRefreshSession(sealed);
    expect(unsealed).toEqual({
      rt: 'refresh-token-secret-xyz',
      exp: expect.any(Number)
    });

    // Tamper with ciphertext segment (flip first char so full payload bits change, avoiding base64url trailing pad bits)
    const parts = sealed.split('.');
    parts[3] = `${parts[3].startsWith('A') ? 'B' : 'A'}${parts[3].slice(1)}`;
    expect(unsealRefreshSession(parts.join('.'))).toBeNull();

    // Expired payload
    const expired = sealRefreshSession({
      rt: 'expired-rt',
      exp: Date.now() - 1_000
    });
    expect(unsealRefreshSession(expired)).toBeNull();
  });

  it('resolves OIDC token endpoint with server-only precedence', () => {
    process.env.NEXT_PUBLIC_OIDC_ISSUER = 'http://localhost:8080/realms/solutions-studio';
    expect(resolveOidcServerConfig().tokenEndpoint).toBe(
      'http://localhost:8080/realms/solutions-studio/protocol/openid-connect/token'
    );

    process.env.OIDC_INTERNAL_ISSUER = 'http://keycloak:8080/realms/solutions-studio/';
    expect(resolveOidcServerConfig().tokenEndpoint).toBe(
      'http://keycloak:8080/realms/solutions-studio/protocol/openid-connect/token'
    );

    process.env.OIDC_TOKEN_ENDPOINT = 'http://custom-internal:9000/token';
    expect(resolveOidcServerConfig().tokenEndpoint).toBe('http://custom-internal:9000/token');
  });

  it('POST /api/auth/session exchanges PKCE code, sets HttpOnly cookie, and omits refresh_token from JSON', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        access_token: 'access-jwt-1',
        refresh_token: 'refresh-secret-1',
        expires_in: 300,
        refresh_expires_in: 1800,
        token_type: 'Bearer'
      })
    } as Response);

    const request = new Request('http://localhost:3000/api/auth/session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:3000'
      },
      body: JSON.stringify({
        code: 'auth-code-123',
        codeVerifier: 'verifier-abc',
        redirectUri: 'http://localhost:3000/epic'
      })
    });

    const response = await postSession(request);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toContain('no-store');

    const setCookie = response.headers.get('set-cookie') || '';
    expect(setCookie).toContain(`${OIDC_REFRESH_COOKIE_NAME}=v1.`);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toContain('Path=/api/auth');

    const json = (await response.json()) as Record<string, unknown>;
    expect(json).toEqual({
      accessToken: 'access-jwt-1',
      expiresIn: 300,
      tokenType: 'Bearer',
      hasRefreshSession: true
    });
    expect(JSON.stringify(json)).not.toContain('refresh-secret-1');
    expect(json.refresh_token).toBeUndefined();
    expect(json.refreshToken).toBeUndefined();
  });

  it('POST /api/auth/refresh rotates HttpOnly cookie and returns new accessToken', async () => {
    const sealed = sealRefreshSession({ rt: 'refresh-token-1' });
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        access_token: 'access-jwt-2',
        refresh_token: 'refresh-token-2',
        expires_in: 300,
        token_type: 'Bearer'
      })
    } as Response);

    const request = new Request('http://localhost:3000/api/auth/refresh', {
      method: 'POST',
      headers: {
        Origin: 'http://localhost:3000',
        Cookie: `${OIDC_REFRESH_COOKIE_NAME}=${sealed}`
      }
    });

    const response = await postRefresh(request);
    expect(response.status).toBe(200);

    const setCookie = response.headers.get('set-cookie') || '';
    expect(setCookie).toContain(`${OIDC_REFRESH_COOKIE_NAME}=v1.`);
    expect(setCookie).toContain('HttpOnly');

    const rotatedCookie = readCookieFromRequest(
      new Request('http://localhost:3000', { headers: { Cookie: setCookie } }),
      OIDC_REFRESH_COOKIE_NAME
    );
    expect(rotatedCookie).toBeTruthy();
    expect(unsealRefreshSession(rotatedCookie!)?.rt).toBe('refresh-token-2');

    const json = (await response.json()) as Record<string, unknown>;
    expect(json).toEqual({
      accessToken: 'access-jwt-2',
      expiresIn: 300,
      tokenType: 'Bearer',
      hasRefreshSession: true
    });
    expect(JSON.stringify(json)).not.toContain('refresh-token-2');
  });

  it('POST /api/auth/refresh clears cookie and returns 401 when refresh token is revoked (invalid_grant)', async () => {
    const sealed = sealRefreshSession({ rt: 'revoked-rt' });
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({ error: 'invalid_grant' })
    } as Response);

    const request = new Request('http://localhost:3000/api/auth/refresh', {
      method: 'POST',
      headers: {
        Cookie: `${OIDC_REFRESH_COOKIE_NAME}=${sealed}`
      }
    });

    const response = await postRefresh(request);
    expect(response.status).toBe(401);
    const setCookie = response.headers.get('set-cookie') || '';
    expect(setCookie).toContain(`${OIDC_REFRESH_COOKIE_NAME}=;`);
    expect(setCookie).toContain('Max-Age=0');

    const json = (await response.json()) as Record<string, unknown>;
    expect(json.error).toBe('REFRESH_REVOKED');
  });

  it('POST /api/auth/refresh clears cookie and returns 401 when cookie is missing', async () => {
    const request = new Request('http://localhost:3000/api/auth/refresh', {
      method: 'POST'
    });

    const response = await postRefresh(request);
    expect(response.status).toBe(401);
    expect(response.headers.get('set-cookie')).toContain('Max-Age=0');
  });

  it('POST /api/auth/refresh preserves cookie and returns 503 on transient IdP outage', async () => {
    const sealed = sealRefreshSession({ rt: 'valid-rt' });
    global.fetch = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));

    const request = new Request('http://localhost:3000/api/auth/refresh', {
      method: 'POST',
      headers: {
        Cookie: `${OIDC_REFRESH_COOKIE_NAME}=${sealed}`
      }
    });

    const response = await postRefresh(request);
    expect(response.status).toBe(503);
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('POST /api/auth/logout clears refresh cookie and optionally revokes at IdP', async () => {
    process.env.OIDC_REVOCATION_ENDPOINT =
      'http://keycloak:8080/realms/solutions-studio/protocol/openid-connect/revoke';
    const sealed = sealRefreshSession({ rt: 'logout-rt' });
    global.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200 } as Response);

    const request = new Request('http://localhost:3000/api/auth/logout', {
      method: 'POST',
      headers: {
        Cookie: `${OIDC_REFRESH_COOKIE_NAME}=${sealed}`
      }
    });

    const response = await postLogout(request);
    expect(response.status).toBe(200);
    expect(response.headers.get('set-cookie')).toContain('Max-Age=0');
    expect(global.fetch).toHaveBeenCalledWith(
      'http://keycloak:8080/realms/solutions-studio/protocol/openid-connect/revoke',
      expect.objectContaining({ method: 'POST' })
    );
  });
});
