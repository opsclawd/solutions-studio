import { AuthenticationOrConfigError } from '../../application/ports/generation/GenerationErrors.js';

export type ProviderType = 'fake' | 'agy' | 'opencode' | 'fixture-replay';

const SUPPORTED_PROVIDERS: readonly ProviderType[] = ['agy', 'opencode', 'fake', 'fixture-replay'];

export const DEFAULT_GENERATION_TIMEOUT_MS = 90_000;
export const MIN_GENERATION_TIMEOUT_MS = 1_000;
export const MAX_GENERATION_TIMEOUT_MS = 600_000;

export interface GenerationRuntimeConfig {
  readonly provider: ProviderType;
  readonly model?: string;
  readonly timeoutMs: number;
  readonly agyBinPath?: string;
  readonly opencodeBinPath?: string;
  readonly allowFixtureProvider: boolean;
  readonly mode: 'live' | 'fixture';
}

export interface GenerationRuntimeConfigOverrides {
  readonly provider?: string;
  readonly defaultProvider?: ProviderType;
  readonly model?: string;
  readonly timeoutMs?: number | string;
  readonly agyBinPath?: string;
  readonly opencodeBinPath?: string;
  readonly allowFixtureProvider?: boolean;
}

function hasControlCharacters(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 32 || code === 127) {
      return true;
    }
  }
  return false;
}

function validateModel(rawModel: string | undefined): string | undefined {
  if (rawModel === undefined) {
    return undefined;
  }
  const trimmed = rawModel.trim();
  if (trimmed.length === 0) {
    throw new AuthenticationOrConfigError('GENERATION_MODEL must not be empty when set.');
  }
  if (/\s/.test(trimmed) || hasControlCharacters(trimmed)) {
    throw new AuthenticationOrConfigError(
      'GENERATION_MODEL must not contain whitespace or control characters.'
    );
  }
  if (trimmed.startsWith('-')) {
    throw new AuthenticationOrConfigError(
      'GENERATION_MODEL must not start with "-" (flag-like values are rejected).'
    );
  }
  return trimmed;
}

function validateTimeoutMs(rawTimeout: number | string | undefined): number {
  if (rawTimeout === undefined) {
    return DEFAULT_GENERATION_TIMEOUT_MS;
  }

  let parsed: number;
  if (typeof rawTimeout === 'number') {
    parsed = rawTimeout;
  } else {
    const trimmed = rawTimeout.trim();
    if (!/^\d+$/.test(trimmed)) {
      throw new AuthenticationOrConfigError(
        `GENERATION_TIMEOUT_MS must be an integer between ${MIN_GENERATION_TIMEOUT_MS} and ${MAX_GENERATION_TIMEOUT_MS}.`
      );
    }
    parsed = Number(trimmed);
  }

  if (
    !Number.isInteger(parsed) ||
    parsed < MIN_GENERATION_TIMEOUT_MS ||
    parsed > MAX_GENERATION_TIMEOUT_MS
  ) {
    throw new AuthenticationOrConfigError(
      `GENERATION_TIMEOUT_MS must be an integer between ${MIN_GENERATION_TIMEOUT_MS} and ${MAX_GENERATION_TIMEOUT_MS}.`
    );
  }
  return parsed;
}

function validateBinPath(rawPath: string | undefined, envVarName: string): string | undefined {
  if (rawPath === undefined) {
    return undefined;
  }
  const trimmed = rawPath.trim();
  if (trimmed.length === 0 || hasControlCharacters(trimmed)) {
    throw new AuthenticationOrConfigError(
      `${envVarName} must be a non-empty valid executable path without control characters.`
    );
  }
  return trimmed;
}

function resolveAllowFixtureProvider(
  override: boolean | undefined,
  env: NodeJS.ProcessEnv
): boolean {
  if (override !== undefined) {
    return override;
  }
  const raw = env.ALLOW_FIXTURE_GENERATION_PROVIDER;
  if (raw === undefined || raw.trim() === '') {
    return false;
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'true') {
    return true;
  }
  if (normalized === 'false') {
    return false;
  }
  throw new AuthenticationOrConfigError(
    `ALLOW_FIXTURE_GENERATION_PROVIDER must be 'true' or 'false' when set.`
  );
}

/**
 * Resolves and validates generation runtime configuration from explicit overrides
 * and environment variables, enforcing fail-closed live-mode fixture gating.
 */
export function resolveGenerationRuntimeConfig(
  overrides?: GenerationRuntimeConfigOverrides,
  env: NodeJS.ProcessEnv = process.env
): GenerationRuntimeConfig {
  const rawProvider =
    overrides?.provider !== undefined
      ? overrides.provider
      : env.GENERATION_PROVIDER !== undefined
        ? env.GENERATION_PROVIDER
        : (overrides?.defaultProvider ?? 'agy');

  const normalizedProvider = rawProvider.trim().toLowerCase();
  if (!SUPPORTED_PROVIDERS.includes(normalizedProvider as ProviderType)) {
    throw new AuthenticationOrConfigError(
      `Unsupported generation provider: '${rawProvider}'. Supported providers: ${SUPPORTED_PROVIDERS.join(', ')}.`
    );
  }
  const provider = normalizedProvider as ProviderType;

  const rawEnvModel = env.GENERATION_MODEL === '' ? undefined : env.GENERATION_MODEL;
  const model = validateModel(overrides?.model ?? rawEnvModel);
  const timeoutMs = validateTimeoutMs(overrides?.timeoutMs ?? env.GENERATION_TIMEOUT_MS);
  const agyBinPath = validateBinPath(overrides?.agyBinPath ?? env.AGY_BIN_PATH, 'AGY_BIN_PATH');
  const opencodeBinPath = validateBinPath(
    overrides?.opencodeBinPath ?? env.OPENCODE_BIN_PATH,
    'OPENCODE_BIN_PATH'
  );
  const allowFixtureProvider = resolveAllowFixtureProvider(overrides?.allowFixtureProvider, env);

  const isFixture = provider === 'fake' || provider === 'fixture-replay';
  const isTestEnv = env.NODE_ENV === 'test';

  if (isFixture && !isTestEnv && !allowFixtureProvider) {
    throw new AuthenticationOrConfigError(
      `Fixture generation provider '${provider}' is disabled in live mode (NODE_ENV=${env.NODE_ENV ?? 'unset'}). Configure GENERATION_PROVIDER=agy or GENERATION_PROVIDER=opencode, or set ALLOW_FIXTURE_GENERATION_PROVIDER=true for explicit test/demo mode.`
    );
  }

  return {
    provider,
    model,
    timeoutMs,
    agyBinPath,
    opencodeBinPath,
    allowFixtureProvider,
    mode: isFixture ? 'fixture' : 'live'
  };
}
