import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, afterEach } from 'vitest';
import { resolveSecretFileVariables } from '../../../src/infrastructure/config/secretFileLoader.js';
import {
  assertLiveDeploymentCredentials,
  resolveDeploymentMode
} from '../../../src/infrastructure/config/deploymentMode.js';
import { redactSensitiveText } from '../../../src/application/ports/observability/RedactionUtils.js';
import { FixtureReplayGenerationGateway } from '../../../src/infrastructure/generation/FixtureReplayGenerationGateway.js';
import { probeCliExecutableHealth } from '../../../src/infrastructure/generation/CliAdapterUtils.js';

describe('Deployment Hardening & Secrets Hygiene', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  function makeTempDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-deploy-test-'));
    tempDirs.push(dir);
    return dir;
  }

  it('resolveSecretFileVariables loads *_FILE secrets without overwriting explicit env vars', () => {
    const dir = makeTempDir();
    const secretFile = path.join(dir, 'db_url');
    fs.writeFileSync(secretFile, 'postgresql://user:secret@db:5432/app\n', 'utf8');

    const env: NodeJS.ProcessEnv = {
      DATABASE_URL_FILE: secretFile,
      EXISTING_VAR: 'keep-me',
      EXISTING_VAR_FILE: secretFile
    };

    resolveSecretFileVariables(env);
    expect(env.DATABASE_URL).toBe('postgresql://user:secret@db:5432/app');
    expect(env.EXISTING_VAR).toBe('keep-me');
  });

  it('resolveSecretFileVariables fails closed when configured *_FILE path does not exist', () => {
    const env: NodeJS.ProcessEnv = {
      GITHUB_READ_TOKEN_FILE: '/tmp/non-existent-secret-file-12345'
    };

    expect(() => resolveSecretFileVariables(env)).toThrow(/GITHUB_READ_TOKEN_FILE/);
  });

  it('assertLiveDeploymentCredentials rejects demo/placeholder passwords in production live mode', () => {
    expect(() =>
      assertLiveDeploymentCredentials({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://solutions_user:solutions_pass@postgres:5432/solutions_studio'
      })
    ).toThrow(/demo or placeholder credentials/);

    expect(() =>
      assertLiveDeploymentCredentials({
        NODE_ENV: 'production',
        DATABASE_URL:
          'postgresql://solutions_user:CHANGE_ME_STRONG_POSTGRES_PASSWORD@postgres:5432/solutions_studio'
      })
    ).toThrow(/demo or placeholder credentials/);
  });

  it('assertLiveDeploymentCredentials allows demo credentials only when explicitly in demo mode', () => {
    const res = assertLiveDeploymentCredentials({
      NODE_ENV: 'production',
      DEPLOYMENT_MODE: 'demo',
      DATABASE_URL: 'postgresql://solutions_user:solutions_pass@postgres:5432/solutions_studio'
    });
    expect(res.deploymentMode).toBe('demo');
    expect(res.allowDemoCredentials).toBe(true);

    const liveRes = resolveDeploymentMode({ NODE_ENV: 'production' });
    expect(liveRes.deploymentMode).toBe('live');
    expect(liveRes.allowDemoCredentials).toBe(false);
  });

  it('redactSensitiveText redacts GitHub fine-grained and classic/OAuth/app tokens', () => {
    const tokens = [
      'github_pat_11ABCDEFG0123456789_abcdefghijklmnopqrstuvwxyz',
      'ghp_1234567890abcdefghijklmnopqrstuvwxyz',
      'gho_1234567890abcdefghijklmnopqrstuvwxyz',
      'ghu_1234567890abcdefghijklmnopqrstuvwxyz',
      'ghs_1234567890abcdefghijklmnopqrstuvwxyz',
      'ghr_1234567890abcdefghijklmnopqrstuvwxyz'
    ];

    for (const token of tokens) {
      const redacted = redactSensitiveText(`auth failure with token ${token}`);
      expect(redacted).not.toContain(token);
      expect(redacted).toContain('[REDACTED_KEY]');
    }
  });

  it('FixtureReplayGenerationGateway.checkHealth reports fixture mode', async () => {
    const gateway = new FixtureReplayGenerationGateway();
    const health = await gateway.checkHealth();
    expect(health.status).toBe('healthy');
    expect(health.mode).toBe('fixture');
    expect(health.provider).toBe('fixture-replay');
  });

  it('probeCliExecutableHealth reports degraded when binary runs but auth is unconfigured', async () => {
    const dir = makeTempDir();
    const mockBin = path.join(dir, 'mock-agy.sh');
    fs.writeFileSync(mockBin, '#!/usr/bin/env sh\necho "agy 1.0.0"\nexit 0\n', 'utf8');
    fs.chmodSync(mockBin, 0o755);

    const origHome = process.env.HOME;
    const origGemini = process.env.GEMINI_API_KEY;
    const origGoogle = process.env.GOOGLE_API_KEY;
    try {
      process.env.HOME = dir;
      delete process.env.GEMINI_API_KEY;
      delete process.env.GOOGLE_API_KEY;

      const report = await probeCliExecutableHealth({
        provider: 'agy',
        executablePath: mockBin
      });

      expect(report.available).toBe(true);
      expect(report.mode).toBe('live');
      expect(report.auth?.configured).toBe(false);
      expect(report.status).toBe('degraded');
    } finally {
      process.env.HOME = origHome;
      if (origGemini !== undefined) process.env.GEMINI_API_KEY = origGemini;
      if (origGoogle !== undefined) process.env.GOOGLE_API_KEY = origGoogle;
    }
  });

  it('static config hygiene: docker-compose, live realm, gitignore, and web bundle', () => {
    const rootDir = fs.existsSync(path.resolve(process.cwd(), 'infra/pilot/docker-compose.yml'))
      ? process.cwd()
      : path.resolve(process.cwd(), '../..');

    const compose = fs.readFileSync(path.join(rootDir, 'infra/pilot/docker-compose.yml'), 'utf8');
    expect(compose).not.toContain(':-solutions_pass');
    expect(compose).not.toContain('KEYCLOAK_ADMIN_PASSWORD: ${KEYCLOAK_ADMIN_PASSWORD:-admin}');
    expect(compose).toContain('solutions_studio_keycloak_data:/opt/keycloak/data/h2');
    expect(compose).toContain("command: ['crond', '-f', '-l', '8']");
    expect(compose).toContain('POSTGRES_BIND_ADDRESS:-127.0.0.1');
    expect(compose).toContain('OIDC_ISSUER: ${OIDC_ISSUER:-${NEXT_PUBLIC_OIDC_ISSUER:-');
    expect(compose).toContain('OIDC_JWKS_URI: ${OIDC_JWKS_URI:-http://keycloak:8080');
    expect(compose).toContain('GITHUB_ALLOWED_REPOS: ${GITHUB_ALLOWED_REPOS:-}');
    expect(compose).toContain('JOB_STAGE_TIMEOUT_MS: ${JOB_STAGE_TIMEOUT_MS:-}');
    expect(compose).toContain('solutions_studio_cli_home:/data/cli-home');
    expect(compose).toContain('${CLI_BIN_HOST_DIR:-./bin}:/opt/pilot-bin:ro');

    const liveRealm = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'infra/keycloak/realm-export.live.json'), 'utf8')
    ) as {
      users?: unknown[];
      clients: Array<{ clientId: string; directAccessGrantsEnabled?: boolean }>;
    };
    expect(liveRealm.users).toBeUndefined();
    const webClient = liveRealm.clients.find((c) => c.clientId === 'solutions-studio-web');
    expect(webClient?.directAccessGrantsEnabled).toBe(false);

    const gitignore = fs.readFileSync(path.join(rootDir, '.gitignore'), 'utf8');
    expect(gitignore).toContain('.env');
    expect(gitignore).toContain('infra/pilot/secrets/*');
  });
});
