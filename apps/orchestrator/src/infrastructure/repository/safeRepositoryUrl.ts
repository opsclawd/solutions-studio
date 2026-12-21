import net from 'node:net';
import { isLoopbackEndpoint } from '../backlog/safeEndpoint.js';
import {
  RepositoryInvalidIdentifierError,
  RepositoryNotAllowlistedError,
  RepositoryUnsafeEndpointError,
  RepositoryUnsafePathError
} from '../../application/ports/repository/RepositoryReaderErrors.js';

// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;
const WINDOWS_DRIVE_PREFIX_REGEX = /^[A-Za-z]:/;
const ALLOWED_ENV_EXAMPLES = new Set(['.env.example', '.env.sample', '.env.template']);

function isDisallowedPrivateOrMetadataIp(hostname: string): boolean {
  let host = hostname.toLowerCase();
  if (host.startsWith('[') && host.endsWith(']')) {
    host = host.slice(1, -1);
  }

  if (net.isIPv4(host)) {
    const octets = host.split('.').map((p) => Number.parseInt(p, 10));
    if (octets.length !== 4 || octets.some((o) => Number.isNaN(o))) {
      return true;
    }
    const [a, b] = octets;
    if (a === 127) {
      return false; // loopback handled by isLoopbackEndpoint
    }
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b !== undefined && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b !== undefined && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    return false;
  }

  if (net.isIPv6(host)) {
    if (host === '::1' || host === '0:0:0:0:0:0:0:1') {
      return false;
    }
    if (
      host === '::' ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80:')
    ) {
      return true;
    }
    if (host.startsWith('::ffff:')) {
      return true;
    }
  }

  return false;
}

export function validateRepositoryApiBaseUrl(rawUrl: string): URL {
  if (typeof rawUrl !== 'string' || rawUrl.trim().length === 0) {
    throw new RepositoryUnsafeEndpointError('Repository API base URL must be a non-empty string');
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch (err) {
    throw new RepositoryUnsafeEndpointError(`Invalid repository API base URL: '${rawUrl}'`, err);
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new RepositoryUnsafeEndpointError(
      `Unsupported repository API URL scheme '${parsed.protocol}'; only HTTPS (or HTTP loopback) is permitted`
    );
  }

  if (parsed.username || parsed.password) {
    throw new RepositoryUnsafeEndpointError('Repository API base URL must not contain credentials');
  }

  if (parsed.search || parsed.hash) {
    throw new RepositoryUnsafeEndpointError(
      'Repository API base URL must not contain query parameters or fragments'
    );
  }

  const loopback = isLoopbackEndpoint(parsed.toString());
  if (parsed.protocol === 'http:' && !loopback) {
    throw new RepositoryUnsafeEndpointError(
      `Non-HTTPS repository API base URL '${parsed.origin}' is forbidden for non-loopback hosts`
    );
  }

  if (!loopback && isDisallowedPrivateOrMetadataIp(parsed.hostname)) {
    throw new RepositoryUnsafeEndpointError(
      `Repository API base URL host '${parsed.hostname}' is in a disallowed private or metadata IP range`
    );
  }

  return parsed;
}

export function parseAllowlistPatterns(
  raw: string | readonly string[] | undefined
): readonly string[] {
  if (!raw) {
    return [];
  }
  const items = typeof raw === 'string' ? raw.split(',') : raw;
  const normalized: string[] = [];
  for (const item of items) {
    const trimmed = item.trim().toLowerCase();
    if (trimmed.length > 0) {
      normalized.push(trimmed);
    }
  }
  return Object.freeze(normalized);
}

export function assertRepositoryAllowlisted(
  repositorySlug: string,
  allowlist: readonly string[]
): void {
  if (allowlist.length === 0) {
    throw new RepositoryNotAllowlistedError(
      repositorySlug,
      `Repository '${repositorySlug}' rejected: no repositories are configured in GITHUB_ALLOWED_REPOS`
    );
  }
  const normalized = repositorySlug.trim().toLowerCase();
  const [owner] = normalized.split('/');
  if (!owner) {
    throw new RepositoryInvalidIdentifierError(`Invalid repository slug '${repositorySlug}'`);
  }

  const allowed = allowlist.some((pattern) => pattern === normalized || pattern === `${owner}/*`);
  if (!allowed) {
    throw new RepositoryNotAllowlistedError(repositorySlug);
  }
}

export function validateSafeRepoRelativePath(rawPath: string): string {
  if (typeof rawPath !== 'string' || rawPath.trim().length === 0) {
    throw new RepositoryUnsafePathError(String(rawPath), 'Repository file path must be non-empty');
  }
  const trimmed = rawPath.trim();

  if (CONTROL_CHAR_REGEX.test(trimmed)) {
    throw new RepositoryUnsafePathError(trimmed, 'Repository path contains control characters');
  }
  if (trimmed.startsWith('/') || trimmed.startsWith('\\') || trimmed.includes('\\')) {
    throw new RepositoryUnsafePathError(
      trimmed,
      `Repository path '${trimmed}' must be relative using '/'`
    );
  }
  if (WINDOWS_DRIVE_PREFIX_REGEX.test(trimmed)) {
    throw new RepositoryUnsafePathError(
      trimmed,
      `Repository path '${trimmed}' must not contain drive prefix`
    );
  }
  if (/%2e/i.test(trimmed) || /%2f/i.test(trimmed) || /%5c/i.test(trimmed)) {
    throw new RepositoryUnsafePathError(
      trimmed,
      `Repository path '${trimmed}' must not contain percent-encoded traversal characters`
    );
  }

  const segments = trimmed.split('/');
  if (segments.some((seg) => seg.length === 0 || seg === '.' || seg === '..')) {
    throw new RepositoryUnsafePathError(
      trimmed,
      `Repository path '${trimmed}' contains invalid or traversal segment`
    );
  }

  return trimmed;
}

export function isBlockedSecretPath(relativePath: string): boolean {
  const normalized = relativePath.trim().toLowerCase();
  const segments = normalized.split('/');
  const basename = segments[segments.length - 1] ?? '';

  if (segments.includes('.git') || segments.includes('secrets')) {
    return true;
  }

  if (
    basename === '.env' ||
    (basename.startsWith('.env.') && !ALLOWED_ENV_EXAMPLES.has(basename))
  ) {
    return true;
  }

  if (
    basename.endsWith('.pem') ||
    basename.endsWith('.key') ||
    basename.endsWith('.p12') ||
    basename.endsWith('.pfx')
  ) {
    return true;
  }

  if (
    basename === 'id_rsa' ||
    basename === 'id_ed25519' ||
    basename === 'id_ecdsa' ||
    basename === 'id_dsa'
  ) {
    return true;
  }

  return false;
}

export function buildSameOriginRepoUrl(
  baseUrl: URL,
  pathSegments: readonly string[],
  queryParams?: Readonly<Record<string, string | number | undefined>>
): URL {
  const basePath = baseUrl.pathname.replace(/\/+$/, '');
  const encodedSegments = pathSegments.map((segment) => {
    if (segment === '.' || segment === '..' || segment.length === 0) {
      throw new RepositoryUnsafePathError(segment, 'Invalid URL path segment');
    }
    return encodeURIComponent(segment);
  });

  const target = new URL(baseUrl.origin);
  target.pathname = `${basePath}/${encodedSegments.join('/')}`;

  if (queryParams) {
    for (const [key, value] of Object.entries(queryParams)) {
      if (value !== undefined) {
        target.searchParams.set(key, String(value));
      }
    }
  }

  if (target.origin !== baseUrl.origin) {
    throw new RepositoryUnsafeEndpointError(
      `Constructed URL origin '${target.origin}' does not match expected origin '${baseUrl.origin}'`
    );
  }

  return target;
}

export function parseSafeNextLinkHeader(
  linkHeader: string | null,
  expectedBaseUrl: URL,
  expectedApiSubpathPrefix: string
): URL | undefined {
  if (!linkHeader || linkHeader.trim().length === 0) {
    return undefined;
  }

  const parts = linkHeader.split(',');
  for (const part of parts) {
    const match = /^\s*<([^>]+)>\s*;\s*rel=["']?next["']?\s*$/i.exec(part);
    if (!match || !match[1]) {
      continue;
    }

    let nextUrl: URL;
    try {
      nextUrl = new URL(match[1]);
    } catch (err) {
      throw new RepositoryUnsafeEndpointError(
        `Pagination Link header contains invalid URL: '${match[1]}'`,
        err
      );
    }

    if (nextUrl.username || nextUrl.password) {
      throw new RepositoryUnsafeEndpointError('Pagination Link URL must not contain credentials');
    }
    if (nextUrl.origin !== expectedBaseUrl.origin) {
      throw new RepositoryUnsafeEndpointError(
        `Pagination Link URL origin '${nextUrl.origin}' does not match expected origin '${expectedBaseUrl.origin}'`
      );
    }

    const basePath = expectedBaseUrl.pathname.replace(/\/+$/, '');
    const fullExpectedPrefix = `${basePath}${expectedApiSubpathPrefix}`;
    if (
      nextUrl.pathname !== fullExpectedPrefix &&
      !nextUrl.pathname.startsWith(`${fullExpectedPrefix}/`)
    ) {
      throw new RepositoryUnsafeEndpointError(
        `Pagination Link URL path '${nextUrl.pathname}' escapes expected prefix '${fullExpectedPrefix}'`
      );
    }

    return nextUrl;
  }

  return undefined;
}
