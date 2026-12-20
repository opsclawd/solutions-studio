import { describe, it, expect } from 'vitest';
import { resolveGenerationRuntimeConfig } from '../../src/infrastructure/generation/GenerationRuntimeConfig.js';
import { AuthenticationOrConfigError } from '../../src/application/ports/generation/GenerationErrors.js';

describe('GenerationRuntimeConfig', () => {
  it('resolves agy and opencode with model, timeout, and bin path from environment variables', () => {
    const agyConfig = resolveGenerationRuntimeConfig(undefined, {
      NODE_ENV: 'production',
      GENERATION_PROVIDER: 'agy',
      GENERATION_MODEL: 'gemini-3.8-flash-high',
      GENERATION_TIMEOUT_MS: '45000',
      AGY_BIN_PATH: '/opt/bin/agy'
    });

    expect(agyConfig).toEqual({
      provider: 'agy',
      model: 'gemini-3.8-flash-high',
      timeoutMs: 45_000,
      agyBinPath: '/opt/bin/agy',
      opencodeBinPath: undefined,
      allowFixtureProvider: false,
      mode: 'live'
    });

    const opencodeConfig = resolveGenerationRuntimeConfig(undefined, {
      NODE_ENV: 'production',
      GENERATION_PROVIDER: 'OPENCODE',
      GENERATION_MODEL: 'minimax-coding-plan/MiniMax-M3',
      OPENCODE_BIN_PATH: '/usr/local/bin/opencode'
    });

    expect(opencodeConfig.provider).toBe('opencode');
    expect(opencodeConfig.model).toBe('minimax-coding-plan/MiniMax-M3');
    expect(opencodeConfig.timeoutMs).toBe(90_000);
    expect(opencodeConfig.opencodeBinPath).toBe('/usr/local/bin/opencode');
    expect(opencodeConfig.mode).toBe('live');
  });

  it('fails closed on unknown or empty GENERATION_PROVIDER', () => {
    expect(() =>
      resolveGenerationRuntimeConfig(undefined, {
        NODE_ENV: 'production',
        GENERATION_PROVIDER: 'unknown-provider'
      })
    ).toThrow(AuthenticationOrConfigError);

    expect(() =>
      resolveGenerationRuntimeConfig(undefined, {
        NODE_ENV: 'production',
        GENERATION_PROVIDER: '   '
      })
    ).toThrow(AuthenticationOrConfigError);
  });

  it('rejects flag-injection, whitespace, and empty GENERATION_MODEL values', () => {
    expect(() =>
      resolveGenerationRuntimeConfig(undefined, {
        NODE_ENV: 'production',
        GENERATION_PROVIDER: 'agy',
        GENERATION_MODEL: '--dangerously-override'
      })
    ).toThrow(AuthenticationOrConfigError);

    expect(() =>
      resolveGenerationRuntimeConfig(undefined, {
        NODE_ENV: 'production',
        GENERATION_PROVIDER: 'agy',
        GENERATION_MODEL: 'model with spaces'
      })
    ).toThrow(AuthenticationOrConfigError);

    expect(() =>
      resolveGenerationRuntimeConfig(undefined, {
        NODE_ENV: 'production',
        GENERATION_PROVIDER: 'agy',
        GENERATION_MODEL: '   '
      })
    ).toThrow(AuthenticationOrConfigError);
  });

  it('treats empty-string GENERATION_MODEL from compose env as unset (provider default)', () => {
    const config = resolveGenerationRuntimeConfig(undefined, {
      NODE_ENV: 'production',
      GENERATION_PROVIDER: 'agy',
      GENERATION_MODEL: ''
    });

    expect(config.provider).toBe('agy');
    expect(config.model).toBeUndefined();
    expect(config.mode).toBe('live');
  });

  it('rejects invalid or out-of-range GENERATION_TIMEOUT_MS', () => {
    expect(() =>
      resolveGenerationRuntimeConfig(undefined, {
        NODE_ENV: 'production',
        GENERATION_PROVIDER: 'agy',
        GENERATION_TIMEOUT_MS: 'not-a-number'
      })
    ).toThrow(AuthenticationOrConfigError);

    expect(() =>
      resolveGenerationRuntimeConfig(undefined, {
        NODE_ENV: 'production',
        GENERATION_PROVIDER: 'agy',
        GENERATION_TIMEOUT_MS: '500'
      })
    ).toThrow(AuthenticationOrConfigError);

    expect(() =>
      resolveGenerationRuntimeConfig(undefined, {
        NODE_ENV: 'production',
        GENERATION_PROVIDER: 'agy',
        GENERATION_TIMEOUT_MS: '700000'
      })
    ).toThrow(AuthenticationOrConfigError);
  });

  it('rejects fake and fixture-replay providers in live mode without explicit opt-in', () => {
    expect(() =>
      resolveGenerationRuntimeConfig(undefined, {
        NODE_ENV: 'production',
        GENERATION_PROVIDER: 'fake'
      })
    ).toThrow(AuthenticationOrConfigError);

    expect(() =>
      resolveGenerationRuntimeConfig(undefined, {
        NODE_ENV: 'development',
        GENERATION_PROVIDER: 'fixture-replay'
      })
    ).toThrow(AuthenticationOrConfigError);
  });

  it('allows fake and fixture-replay explicitly in NODE_ENV=test or with ALLOW_FIXTURE_GENERATION_PROVIDER=true', () => {
    const testMode = resolveGenerationRuntimeConfig(undefined, {
      NODE_ENV: 'test',
      GENERATION_PROVIDER: 'fake'
    });
    expect(testMode.provider).toBe('fake');
    expect(testMode.mode).toBe('fixture');

    const explicitDemo = resolveGenerationRuntimeConfig(undefined, {
      NODE_ENV: 'production',
      GENERATION_PROVIDER: 'fixture-replay',
      ALLOW_FIXTURE_GENERATION_PROVIDER: 'true'
    });
    expect(explicitDemo.provider).toBe('fixture-replay');
    expect(explicitDemo.allowFixtureProvider).toBe(true);
    expect(explicitDemo.mode).toBe('fixture');
  });
});
