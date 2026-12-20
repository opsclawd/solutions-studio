/**
 * Pure redaction utilities safe for use across application and HTTP boundaries
 * without introducing infrastructure dependencies.
 */
export function redactSensitiveText(input: string): string {
  let sanitized = input;
  // Redact bearer tokens
  sanitized = sanitized.replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED]');
  // Redact common LLM / VCS API keys
  sanitized = sanitized.replace(/\bsk-[A-Za-z0-9_-]{16,}\b/g, '[REDACTED_KEY]');
  sanitized = sanitized.replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_KEY]');
  sanitized = sanitized.replace(/\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, '[REDACTED_KEY]');
  sanitized = sanitized.replace(/\bgh[opusr]_[A-Za-z0-9]{20,}\b/g, '[REDACTED_KEY]');
  sanitized = sanitized.replace(
    /\b((?:x-api-key|api[_-]?key)\s*[:=]\s*)([^\s"']+)/gi,
    '$1[REDACTED]'
  );
  // Redact query parameter secrets: ?token=..., &password=..., etc.
  sanitized = sanitized.replace(
    /([?&](?:token|code|password|secret|apiKey|client_secret)=)[^&\s]+/gi,
    '$1[REDACTED]'
  );
  // Redact raw JWTs
  sanitized = sanitized.replace(
    /\b[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\b/g,
    '[REDACTED_TOKEN]'
  );
  // Redact passwords in connection strings or log strings: e.g. :password@ or password=...
  sanitized = sanitized.replace(/(:\/\/[^:]+:)[^@]+(@)/g, '$1[REDACTED]$2');
  // Redact email addresses
  sanitized = sanitized.replace(
    /[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+/g,
    '[REDACTED_IDENTITY]'
  );
  return sanitized;
}

export function redactErrorForLog(error: unknown): Record<string, unknown> {
  if (!error) return { message: 'Unknown error' };
  if (typeof error !== 'object') {
    return { message: redactSensitiveText(String(error)) };
  }
  const err = error as Record<string, unknown>;
  const name = typeof err.name === 'string' ? err.name : 'Error';
  const message =
    typeof err.message === 'string' ? redactSensitiveText(err.message) : 'Unknown error';
  const stack = typeof err.stack === 'string' ? redactSensitiveText(err.stack) : undefined;
  const code = err.code;
  const status = err.status ?? err.statusCode;
  return {
    name,
    message,
    ...(code !== undefined ? { code } : {}),
    ...(status !== undefined ? { status } : {}),
    ...(stack !== undefined ? { stack } : {})
  };
}
