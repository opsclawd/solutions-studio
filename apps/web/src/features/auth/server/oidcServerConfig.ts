export interface OidcServerConfig {
  readonly tokenEndpoint: string;
  readonly clientId: string;
  readonly clientSecret?: string;
  readonly revocationEndpoint?: string;
}

const DEFAULT_ISSUER = 'http://localhost:8080/realms/solutions-studio';

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

/**
 * Resolves OIDC endpoints for server-side Next.js route handlers.
 * Prefers server-only internal container URLs (e.g. http://keycloak:8080/...)
 * before falling back to browser-facing NEXT_PUBLIC_* configuration.
 */
export function resolveOidcServerConfig(): OidcServerConfig {
  const explicitTokenEndpoint = process.env.OIDC_TOKEN_ENDPOINT?.trim();
  const internalIssuer = process.env.OIDC_INTERNAL_ISSUER?.trim();
  const publicTokenEndpoint = process.env.NEXT_PUBLIC_OIDC_TOKEN_ENDPOINT?.trim();
  const publicIssuer = process.env.NEXT_PUBLIC_OIDC_ISSUER?.trim() || DEFAULT_ISSUER;

  const tokenEndpoint =
    explicitTokenEndpoint ||
    (internalIssuer ? `${trimTrailingSlash(internalIssuer)}/protocol/openid-connect/token` : '') ||
    publicTokenEndpoint ||
    `${trimTrailingSlash(publicIssuer)}/protocol/openid-connect/token`;

  const clientId =
    process.env.OIDC_CLIENT_ID?.trim() ||
    process.env.NEXT_PUBLIC_OIDC_CLIENT_ID?.trim() ||
    'solutions-studio-web';

  const clientSecret = process.env.OIDC_CLIENT_SECRET?.trim() || undefined;
  const revocationEndpoint = process.env.OIDC_REVOCATION_ENDPOINT?.trim() || undefined;

  return {
    tokenEndpoint,
    clientId,
    clientSecret,
    revocationEndpoint
  };
}
