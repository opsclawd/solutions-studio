import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

export const OIDC_REFRESH_COOKIE_NAME = 'ss_oidc_rt';

const COOKIE_VERSION = 'v1';
const COOKIE_AAD = Buffer.from('ss_oidc_rt:v1', 'utf8');
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;

export const NO_STORE_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
  Pragma: 'no-cache'
};

export interface SealedRefreshPayload {
  readonly rt: string;
  readonly exp?: number;
}

const globalForOidcKey = globalThis as typeof globalThis & {
  __ssOidcSessionKey?: Buffer;
};

function getSessionKey(): Buffer {
  const configuredSecret = process.env.OIDC_SESSION_SECRET?.trim();
  if (configuredSecret) {
    return createHash('sha256').update(configuredSecret, 'utf8').digest();
  }
  if (!globalForOidcKey.__ssOidcSessionKey) {
    globalForOidcKey.__ssOidcSessionKey = randomBytes(32);
  }
  return globalForOidcKey.__ssOidcSessionKey;
}

/**
 * Encrypts and authenticates a refresh token payload using AES-256-GCM.
 */
export function sealRefreshSession(payload: SealedRefreshPayload): string {
  const key = getSessionKey();
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(COOKIE_AAD);

  const serialized = JSON.stringify(payload);
  const encrypted = Buffer.concat([cipher.update(serialized, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return [
    COOKIE_VERSION,
    iv.toString('base64url'),
    authTag.toString('base64url'),
    encrypted.toString('base64url')
  ].join('.');
}

/**
 * Verifies and decrypts a sealed refresh token cookie value.
 * Returns null if the cookie is malformed, tampered with, or expired.
 */
export function unsealRefreshSession(sealedValue: string): SealedRefreshPayload | null {
  if (!sealedValue || typeof sealedValue !== 'string') {
    return null;
  }

  const parts = sealedValue.split('.');
  if (parts.length !== 4 || parts[0] !== COOKIE_VERSION) {
    return null;
  }

  try {
    const iv = Buffer.from(parts[1], 'base64url');
    const authTag = Buffer.from(parts[2], 'base64url');
    const ciphertext = Buffer.from(parts[3], 'base64url');

    if (iv.length !== IV_BYTES || authTag.length !== AUTH_TAG_BYTES || ciphertext.length === 0) {
      return null;
    }

    const key = getSessionKey();
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(COOKIE_AAD);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString(
      'utf8'
    );
    const parsed = JSON.parse(decrypted) as Partial<SealedRefreshPayload>;

    if (typeof parsed.rt !== 'string' || parsed.rt.length === 0) {
      return null;
    }
    if (parsed.exp !== undefined) {
      if (
        typeof parsed.exp !== 'number' ||
        !Number.isFinite(parsed.exp) ||
        Date.now() >= parsed.exp
      ) {
        return null;
      }
    }

    return {
      rt: parsed.rt,
      ...(parsed.exp !== undefined ? { exp: parsed.exp } : {})
    };
  } catch {
    return null;
  }
}

export function shouldUseSecureCookie(request: Request): boolean {
  const override = process.env.OIDC_COOKIE_SECURE?.trim().toLowerCase();
  if (override === 'true') return true;
  if (override === 'false') return false;

  const forwardedProto = request.headers
    .get('x-forwarded-proto')
    ?.split(',')[0]
    ?.trim()
    .toLowerCase();
  if (forwardedProto === 'https') {
    return true;
  }
  return request.url.startsWith('https://');
}

export function buildSetRefreshCookieHeader(
  sealedValue: string,
  options: { secure: boolean; maxAgeSeconds?: number }
): string {
  const parts = [
    `${OIDC_REFRESH_COOKIE_NAME}=${sealedValue}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/api/auth'
  ];
  if (options.maxAgeSeconds !== undefined && Number.isFinite(options.maxAgeSeconds)) {
    parts.push(`Max-Age=${Math.max(0, Math.floor(options.maxAgeSeconds))}`);
  }
  if (options.secure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function buildClearRefreshCookieHeader(secure: boolean): string {
  const parts = [
    `${OIDC_REFRESH_COOKIE_NAME}=`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/api/auth',
    'Max-Age=0'
  ];
  if (secure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function readCookieFromRequest(request: Request, cookieName: string): string | null {
  const cookieHeader = request.headers.get('cookie');
  if (!cookieHeader) {
    return null;
  }
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex <= 0) continue;
    const name = pair.slice(0, eqIndex).trim();
    if (name === cookieName) {
      const value = pair.slice(eqIndex + 1).trim();
      return value.length > 0 ? value : null;
    }
  }
  return null;
}

/**
 * Validates that browser-supplied Origin matches the request target host/protocol.
 * Requests without an Origin header (e.g. non-browser clients / server tests) are allowed.
 */
export function isSameOriginRequest(request: Request): boolean {
  const originHeader = request.headers.get('origin');
  if (!originHeader) {
    return true;
  }

  try {
    const originUrl = new URL(originHeader);
    const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
    const host = forwardedHost || request.headers.get('host')?.trim();
    if (host) {
      const forwardedProto = request.headers
        .get('x-forwarded-proto')
        ?.split(',')[0]
        ?.trim()
        .toLowerCase();
      const requestProto =
        forwardedProto || (request.url.startsWith('https://') ? 'https' : 'http');
      return originUrl.origin === `${requestProto}://${host}`;
    }

    const requestUrl = new URL(request.url);
    return originUrl.origin === requestUrl.origin;
  } catch {
    return false;
  }
}
