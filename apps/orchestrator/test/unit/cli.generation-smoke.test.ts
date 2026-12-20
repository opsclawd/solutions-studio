import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { runGenerationSmoke } from '../../scripts/run-generation-smoke.js';
import {
  AuthenticationOrConfigError,
  ExecutableNotFoundError,
  GenerationQuotaExceededError,
  MalformedOutputError
} from '../../src/application/ports/generation/GenerationErrors.js';

describe('CLI: Generation Smoke Command', () => {
  let tempDir: string;
  const savedEnv: Record<string, string | undefined> = {};
  const envKeys = [
    'NODE_ENV',
    'GENERATION_PROVIDER',
    'GENERATION_MODEL',
    'AGY_BIN_PATH',
    'OPENCODE_BIN_PATH',
    'ALLOW_FIXTURE_GENERATION_PROVIDER',
    'STORAGE_TYPE',
    'DATABASE_URL',
    'AUTH_PROVIDER',
    'OIDC_ISSUER',
    'OIDC_AUDIENCE'
  ];

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cli-gen-smoke-'));
    for (const k of envKeys) {
      savedEnv[k] = process.env[k];
    }
  });

  afterEach(async () => {
    for (const k of envKeys) {
      if (savedEnv[k] === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = savedEnv[k];
      }
    }
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('passes smoke check with a mock real agy provider and records runtime/model identity', async () => {
    const mockAgy = path.join(tempDir, 'mock-agy-smoke.sh');
    await fs.writeFile(
      mockAgy,
      `#!/bin/sh
if [ "$1" = "--version" ]; then
  echo "agy 1.0.0"
  exit 0
fi
cat << 'EOF'
{"status":"SUCCESS","response":"graph TD;\\n  Validate[Validate Payload] --> Audit[Record Audit];","model":"gemini-3.8-flash-high","duration_seconds":0.2}
EOF
exit 0
`,
      { mode: 0o755 }
    );

    process.env.NODE_ENV = 'development';
    process.env.GENERATION_PROVIDER = 'agy';
    process.env.GENERATION_MODEL = 'gemini-3.8-flash-high';
    process.env.AGY_BIN_PATH = mockAgy;

    const report = await runGenerationSmoke();
    expect(report.ok).toBe(true);
    expect(report.mode).toBe('in-process');
    expect(report.provider).toBe('agy');
    expect(report.model).toBe('gemini-3.8-flash-high');
    expect(report.artifactType).toBe('process-diagram');
    expect(report.contentHash).toMatch(/^[a-f0-9]{64}$/);
    expect(report.artifact).toContain('graph TD;');
  });

  it('fails with actionable error when executable is missing, quota is exceeded, or output is malformed', async () => {
    process.env.NODE_ENV = 'development';
    process.env.GENERATION_PROVIDER = 'agy';
    process.env.AGY_BIN_PATH = '/tmp/missing-smoke-agy-binary';

    await expect(runGenerationSmoke()).rejects.toThrow(ExecutableNotFoundError);

    const quotaScript = path.join(tempDir, 'mock-agy-quota.sh');
    await fs.writeFile(
      quotaScript,
      `#!/bin/sh
if [ "$1" = "--version" ]; then exit 0; fi
echo "429 RESOURCE_EXHAUSTED" >&2
exit 1
`,
      { mode: 0o755 }
    );
    process.env.AGY_BIN_PATH = quotaScript;
    await expect(runGenerationSmoke()).rejects.toThrow(GenerationQuotaExceededError);

    const malformedScript = path.join(tempDir, 'mock-agy-malformed.sh');
    await fs.writeFile(
      malformedScript,
      `#!/bin/sh
if [ "$1" = "--version" ]; then exit 0; fi
echo "not valid json"
exit 0
`,
      { mode: 0o755 }
    );
    process.env.AGY_BIN_PATH = malformedScript;
    await expect(runGenerationSmoke()).rejects.toThrow(MalformedOutputError);
  });

  it('enforces live-mode fixture gating and succeeds when explicitly opted in', async () => {
    process.env.NODE_ENV = 'development';
    process.env.GENERATION_PROVIDER = 'fake';
    delete process.env.ALLOW_FIXTURE_GENERATION_PROVIDER;

    await expect(runGenerationSmoke()).rejects.toThrow(AuthenticationOrConfigError);

    process.env.ALLOW_FIXTURE_GENERATION_PROVIDER = 'true';
    const report = await runGenerationSmoke();
    expect(report.ok).toBe(true);
    expect(report.provider).toBe('fake');
    expect(report.model).toBe('deterministic-fallback');
  });

  it('uses ephemeral filesystem store and non-OIDC auth even when postgres/oidc production env vars are set', async () => {
    process.env.NODE_ENV = 'production';
    process.env.STORAGE_TYPE = 'postgres';
    process.env.DATABASE_URL = 'postgresql://invalid:invalid@127.0.0.1:5999/nonexistent';
    process.env.AUTH_PROVIDER = 'oidc';
    delete process.env.OIDC_ISSUER;
    delete process.env.OIDC_AUDIENCE;
    process.env.GENERATION_PROVIDER = 'fake';
    process.env.ALLOW_FIXTURE_GENERATION_PROVIDER = 'true';

    const report = await runGenerationSmoke();
    expect(report.ok).toBe(true);
    expect(report.provider).toBe('fake');
  });
});
