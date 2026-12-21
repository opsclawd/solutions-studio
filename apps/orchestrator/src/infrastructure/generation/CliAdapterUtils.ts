import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  AuthenticationOrConfigError,
  type GenerationGatewayError,
  GenerationQuotaExceededError,
  NonZeroExitError
} from '../../application/ports/generation/GenerationErrors.js';
import type { GenerationHealthReport } from '../../application/ports/generation/IGenerationGateway.js';
import { SensitiveDataSanitizer } from '../observability/SensitiveDataSanitizer.js';

const MAX_CLI_ERROR_SNIPPET_LENGTH = 500;

const QUOTA_ERROR_PATTERN =
  /(?:\b429\b|resource_exhausted|insufficient_quota|quota|rate[ _-]?limit|too many requests|billing|credits?\s*(?:exhausted|exceeded|insufficient))/i;

const AUTH_OR_CONFIG_ERROR_PATTERN =
  /(?:\b401\b|\b403\b|unauthenticated|unauthorized|auth(?:entication)?|api[ _-]?key|login|credentials?|token|invalid model|model not found|unknown model)/i;

/**
 * Sanitizes secrets/PII from CLI output and bounds the snippet length for safe error reporting.
 */
export function sanitizeAndTruncateCliText(
  raw: string,
  maxLength: number = MAX_CLI_ERROR_SNIPPET_LENGTH
): string {
  const sanitized = SensitiveDataSanitizer.sanitizeString(raw.trim());
  if (sanitized.length <= maxLength) {
    return sanitized;
  }
  return `${sanitized.slice(0, maxLength)}... [truncated]`;
}

function extractRetryAfterSeconds(raw: string): number | undefined {
  const match =
    raw.match(/retry[-_\s]?after[:\s=]+(\d+)/i) ?? raw.match(/try again in\s+(\d+)\s*s/i);
  if (!match) {
    return undefined;
  }
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

/**
 * Classifies CLI error text into typed GenerationGatewayError subclasses.
 * Returns null if the message does not match quota or auth/config patterns and no exitCode is given.
 */
export function classifyCliFailureMessage(
  provider: string,
  rawMessage: string,
  options?: {
    readonly exitCode?: number | null;
    readonly stderr?: string;
    readonly stdout?: string;
  }
): GenerationGatewayError | null {
  const sanitizedMessage = sanitizeAndTruncateCliText(rawMessage);

  if (QUOTA_ERROR_PATTERN.test(rawMessage)) {
    return new GenerationQuotaExceededError(
      sanitizedMessage || `${provider} quota or rate limit exceeded`,
      extractRetryAfterSeconds(rawMessage),
      provider
    );
  }

  if (AUTH_OR_CONFIG_ERROR_PATTERN.test(rawMessage)) {
    return new AuthenticationOrConfigError(
      sanitizedMessage || `${provider} authentication or configuration error`
    );
  }

  if (options?.exitCode !== undefined) {
    return new NonZeroExitError(
      options.exitCode,
      sanitizeAndTruncateCliText(options.stderr ?? ''),
      sanitizeAndTruncateCliText(options.stdout ?? '')
    );
  }

  return null;
}

/**
 * Performs a non-destructive check for authentication prerequisites without reading or logging secret values.
 */
export function checkCliAuthPrerequisite(
  provider: 'agy' | 'opencode',
  env: NodeJS.ProcessEnv = process.env
): { readonly configured: boolean; readonly detail: string } {
  const homeDir = os.homedir();

  if (provider === 'agy') {
    const hasEnvKey = Boolean(
      env.GEMINI_API_KEY?.trim() || env.GOOGLE_API_KEY?.trim() || env.ANTIGRAVITY_API_KEY?.trim()
    );
    const hasAuthDir =
      existsSync(path.join(homeDir, '.gemini')) ||
      existsSync(path.join(homeDir, '.antigravity')) ||
      existsSync(path.join(homeDir, '.config', 'antigravity'));

    if (hasEnvKey || hasAuthDir) {
      return {
        configured: true,
        detail: 'API key env var or local agy auth directory detected'
      };
    }
    return {
      configured: false,
      detail:
        'No GEMINI_API_KEY/GOOGLE_API_KEY env var or local agy auth directory detected; ensure agy login or API key is configured'
    };
  }

  const hasEnvKey = Boolean(
    env.OPENAI_API_KEY?.trim() ||
    env.ANTHROPIC_API_KEY?.trim() ||
    env.GEMINI_API_KEY?.trim() ||
    env.OPENROUTER_API_KEY?.trim() ||
    env.OPENCODE_API_KEY?.trim()
  );
  const hasAuthFile =
    existsSync(path.join(homeDir, '.local', 'share', 'opencode', 'auth.json')) ||
    existsSync(path.join(homeDir, '.config', 'opencode'));

  if (hasEnvKey || hasAuthFile) {
    return {
      configured: true,
      detail: 'Provider API key env var or local opencode auth config detected'
    };
  }
  return {
    configured: false,
    detail:
      'No provider API key env var or local opencode auth config detected; ensure opencode auth or provider API key is configured'
  };
}

/**
 * Probes a CLI executable via `--version` with a short timeout and returns a GenerationHealthReport.
 */
export async function probeCliExecutableHealth(params: {
  readonly provider: 'agy' | 'opencode';
  readonly executablePath: string;
  readonly model?: string;
  readonly cwd?: string;
  readonly timeoutMs?: number;
}): Promise<GenerationHealthReport> {
  const start = Date.now();
  const auth = checkCliAuthPrerequisite(params.provider);
  const timeoutMs = params.timeoutMs ?? 3000;

  return new Promise((resolve) => {
    let resolved = false;
    const done = (report: GenerationHealthReport) => {
      if (!resolved) {
        resolved = true;
        resolve(report);
      }
    };

    try {
      const child = spawn(params.executablePath, ['--version'], {
        cwd: params.cwd,
        stdio: ['ignore', 'pipe', 'pipe']
      });

      const timer = setTimeout(() => {
        child.kill();
        done({
          status: 'unhealthy',
          provider: params.provider,
          available: false,
          model: params.model,
          mode: 'live',
          auth,
          latencyMs: Date.now() - start,
          error: sanitizeAndTruncateCliText(`Timeout probing executable '${params.executablePath}'`)
        });
      }, timeoutMs);

      child.on('error', (err) => {
        clearTimeout(timer);
        done({
          status: 'unhealthy',
          provider: params.provider,
          available: false,
          model: params.model,
          mode: 'live',
          auth,
          latencyMs: Date.now() - start,
          error: sanitizeAndTruncateCliText(
            `Executable '${params.executablePath}' not found or cannot be spawned: ${err.message}`
          )
        });
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        if (code === 0) {
          done({
            status: auth.configured ? 'healthy' : 'degraded',
            provider: params.provider,
            available: true,
            model: params.model,
            mode: 'live',
            auth,
            latencyMs: Date.now() - start
          });
        } else {
          done({
            status: 'unhealthy',
            provider: params.provider,
            available: false,
            model: params.model,
            mode: 'live',
            auth,
            latencyMs: Date.now() - start,
            error: sanitizeAndTruncateCliText(
              `Executable '${params.executablePath}' exited with code ${code}`
            )
          });
        }
      });
    } catch (err) {
      done({
        status: 'unhealthy',
        provider: params.provider,
        available: false,
        model: params.model,
        mode: 'live',
        auth,
        latencyMs: Date.now() - start,
        error: sanitizeAndTruncateCliText((err as Error).message)
      });
    }
  });
}
