import { UnsafeHandoffPackagePathError } from './errors.js';

const MAX_PACKAGE_PATH_LENGTH = 240;
const MAX_PACKAGE_SEGMENT_LENGTH = 100;
// Allow internal ASCII spaces in real uploaded filenames (e.g. "Sync failed.png")
// while disallowing leading/trailing whitespace, control characters, traversal, and metacharacters.
const SAFE_SEGMENT_REGEX = /^[a-zA-Z0-9._-](?:[a-zA-Z0-9 ._-]*[a-zA-Z0-9._-])?$/;
// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;
const WINDOWS_DRIVE_REGEX = /^[a-zA-Z]:/;

/**
 * Validates that an archive entry path is strictly relative, normalized, free of traversal
 * or control characters, and safe to extract on POSIX and Windows filesystems.
 */
export function validateSafePackagePath(rawPath: string): string {
  if (typeof rawPath !== 'string') {
    throw new UnsafeHandoffPackagePathError(String(rawPath), 'Path must be a string');
  }
  const trimmed = rawPath.trim();
  if (trimmed.length === 0) {
    throw new UnsafeHandoffPackagePathError(rawPath, 'Path must not be empty');
  }
  if (trimmed.length > MAX_PACKAGE_PATH_LENGTH) {
    throw new UnsafeHandoffPackagePathError(
      rawPath,
      `Path exceeds maximum length of ${MAX_PACKAGE_PATH_LENGTH} characters`
    );
  }
  if (CONTROL_CHAR_REGEX.test(trimmed)) {
    throw new UnsafeHandoffPackagePathError(rawPath, 'Path contains ASCII control characters');
  }
  if (trimmed.includes('\\')) {
    throw new UnsafeHandoffPackagePathError(
      rawPath,
      'Backslashes are not allowed in package paths'
    );
  }
  if (trimmed.startsWith('/')) {
    throw new UnsafeHandoffPackagePathError(rawPath, 'Absolute paths are not allowed');
  }
  if (WINDOWS_DRIVE_REGEX.test(trimmed)) {
    throw new UnsafeHandoffPackagePathError(rawPath, 'Windows drive prefixes are not allowed');
  }
  if (trimmed.endsWith('/')) {
    throw new UnsafeHandoffPackagePathError(rawPath, 'Trailing slash is not allowed');
  }

  const segments = trimmed.split('/');
  for (const segment of segments) {
    if (segment.length === 0) {
      throw new UnsafeHandoffPackagePathError(rawPath, 'Empty path segments are not allowed');
    }
    if (segment === '.' || segment === '..') {
      throw new UnsafeHandoffPackagePathError(
        rawPath,
        `Relative traversal segment '${segment}' is not allowed`
      );
    }
    if (segment.length > MAX_PACKAGE_SEGMENT_LENGTH) {
      throw new UnsafeHandoffPackagePathError(
        rawPath,
        `Segment '${segment}' exceeds ${MAX_PACKAGE_SEGMENT_LENGTH} characters`
      );
    }
    if (!SAFE_SEGMENT_REGEX.test(segment)) {
      throw new UnsafeHandoffPackagePathError(
        rawPath,
        `Segment '${segment}' contains disallowed characters`
      );
    }
  }

  return trimmed;
}

/**
 * Ensures all package paths are safe and unique even on case-insensitive filesystems.
 */
export function assertUniqueSafePackagePaths(paths: readonly string[]): void {
  const seenExact = new Set<string>();
  const seenLower = new Set<string>();

  for (const raw of paths) {
    const safe = validateSafePackagePath(raw);
    if (seenExact.has(safe)) {
      throw new UnsafeHandoffPackagePathError(safe, 'Duplicate package path');
    }
    const lower = safe.toLowerCase();
    if (seenLower.has(lower)) {
      throw new UnsafeHandoffPackagePathError(
        safe,
        'Case-insensitive collision with another package path'
      );
    }
    seenExact.add(safe);
    seenLower.add(lower);
  }
}

const SENSITIVE_PATH_PATTERNS: readonly RegExp[] = [
  /(^|\/)\.env($|\.)/i,
  /\.pem$/i,
  /\.key$/i,
  /\.p12$/i,
  /\.pfx$/i,
  /\.jks$/i,
  /(^|\/)\.npmrc$/i,
  /(^|\/)\.pypirc$/i,
  /(^|\/)\.netrc$/i,
  /(^|\/)id_(rsa|ed25519|ecdsa|dsa)(\.pub)?$/i,
  /(^|\/|[_-])(secret|secrets|credential|credentials|private[_-]?key|internal[_-]?only)([._/-]|$)/i
];

export function isSensitiveAssetPath(relativePath: string): boolean {
  const normalized = relativePath.replace(/\\/g, '/').trim();
  return SENSITIVE_PATH_PATTERNS.some((pattern) => pattern.test(normalized));
}

export interface SecretScanFinding {
  readonly location: string;
  readonly patternKey: string;
  readonly message: string;
}

interface SecretPatternRule {
  readonly key: string;
  readonly message: string;
  readonly pattern: RegExp;
}

const SECRET_PATTERN_RULES: readonly SecretPatternRule[] = [
  {
    key: 'PEM_PRIVATE_KEY',
    message: 'PEM private key header detected',
    pattern: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/
  },
  {
    key: 'GITHUB_TOKEN',
    message: 'GitHub personal access or app token detected',
    pattern: /\b(?:github_pat_[A-Za-z0-9_]{20,}|gh[opusr]_[A-Za-z0-9]{20,})\b/
  },
  {
    key: 'AWS_ACCESS_KEY',
    message: 'AWS access key ID detected',
    pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/
  },
  {
    key: 'OPENAI_OR_ANTHROPIC_KEY',
    message: 'Provider API key (sk-*) detected',
    pattern: /\bsk-[A-Za-z0-9_-]{20,}\b/
  },
  {
    key: 'GOOGLE_API_KEY',
    message: 'Google API key (AIza*) detected',
    pattern: /\bAIza[0-9A-Za-z_-]{35}\b/
  },
  {
    key: 'BEARER_TOKEN',
    message: 'Bearer authorization token detected',
    pattern: /\bBearer\s+[A-Za-z0-9._-]{20,}\b/i
  },
  {
    key: 'JWT_TOKEN',
    message: 'JWT token detected',
    pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/
  },
  {
    key: 'CONNECTION_STRING_PASSWORD',
    message: 'Credentialed connection URI detected',
    pattern: /\b(?:postgres|postgresql|mysql|mongodb|redis|amqps?):\/\/[^:\s]+:[^@\s]{4,}@/i
  },
  {
    key: 'URL_EMBEDDED_CREDENTIALS',
    message: 'HTTPS/HTTP URL with embedded credentials detected',
    pattern: /\bhttps?:\/\/[^:\s/]+:[^@\s/]+@[^\s]+/i
  },
  {
    key: 'QUERY_TOKEN_SECRET',
    message: 'URL query parameter secret/token detected',
    pattern: /[?&](?:token|access_token|api_key|apikey|secret|password|sig|signature)=[^&\s]{6,}/i
  }
];

export function scanTextForSecrets(text: string, location: string): readonly SecretScanFinding[] {
  if (!text) return [];
  const findings: SecretScanFinding[] = [];
  for (const rule of SECRET_PATTERN_RULES) {
    if (rule.pattern.test(text)) {
      findings.push(
        Object.freeze({
          location,
          patternKey: rule.key,
          message: rule.message
        })
      );
    }
  }
  return Object.freeze(findings);
}

const UNSAFE_HTML_PATTERNS: readonly { readonly reason: string; readonly pattern: RegExp }[] = [
  { reason: '<script> tag is forbidden', pattern: /<\s*script\b/i },
  { reason: 'Inline event handler (on*=) is forbidden', pattern: /\son[a-z]+\s*=/i },
  { reason: 'javascript: URI is forbidden', pattern: /javascript\s*:/i },
  { reason: 'vbscript: URI is forbidden', pattern: /vbscript\s*:/i },
  { reason: '<iframe>/<object>/<embed> is forbidden', pattern: /<\s*(?:iframe|object|embed)\b/i },
  { reason: 'Inline <svg> is forbidden in HTML design references', pattern: /<\s*svg\b/i },
  {
    reason: 'Remote http(s):// resource URL is forbidden in inert HTML reference',
    pattern: /\b(?:src|href|action|poster)\s*=\s*["']\s*https?:\/\//i
  }
];

const UNSAFE_CSS_PATTERNS: readonly { readonly reason: string; readonly pattern: RegExp }[] = [
  { reason: 'CSS expression() is forbidden', pattern: /expression\s*\(/i },
  {
    reason: 'CSS @import remote URL is forbidden',
    pattern: /@import\s+(?:url\s*\(\s*)?["']?\s*https?:\/\//i
  },
  {
    reason: 'CSS url(https://...) remote resource is forbidden',
    pattern: /url\s*\(\s*["']?\s*https?:\/\//i
  },
  { reason: 'CSS behavior/moz-binding is forbidden', pattern: /(?:behavior|-moz-binding)\s*:/i }
];

export interface InertDesignCheckResult {
  readonly safe: boolean;
  readonly reasons: readonly string[];
}

export function checkDesignMarkupInertness(
  content: string,
  mimeType: string
): InertDesignCheckResult {
  const reasons: string[] = [];
  if (mimeType === 'text/html') {
    for (const rule of UNSAFE_HTML_PATTERNS) {
      if (rule.pattern.test(content)) {
        reasons.push(rule.reason);
      }
    }
  } else if (mimeType === 'text/css') {
    for (const rule of UNSAFE_CSS_PATTERNS) {
      if (rule.pattern.test(content)) {
        reasons.push(rule.reason);
      }
    }
  }
  return Object.freeze({
    safe: reasons.length === 0,
    reasons: Object.freeze(reasons)
  });
}
