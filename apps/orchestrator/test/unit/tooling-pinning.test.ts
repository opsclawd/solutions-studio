import { describe, it, expect } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';

const REPO_ROOT = path.resolve(import.meta.dirname, '../../../..');

describe('Tooling and container pinning consistency', () => {
  it('declares pinned packageManager and Node 22 engines in root package.json', async () => {
    const raw = await fs.readFile(path.join(REPO_ROOT, 'package.json'), 'utf8');
    const pkg = JSON.parse(raw) as {
      packageManager?: string;
      engines?: { node?: string; pnpm?: string };
    };

    expect(pkg.packageManager).toMatch(/^pnpm@9\.\d+\.\d+$/);
    expect(pkg.engines?.node).toBe('>=22.12.0 <23.0.0');
    expect(pkg.engines?.pnpm).toBe('>=9.12.0 <10.0.0');
  });

  it('pins matching pnpm version and copies all workspace manifests in Dockerfiles', async () => {
    const rootPkg = JSON.parse(await fs.readFile(path.join(REPO_ROOT, 'package.json'), 'utf8')) as {
      packageManager: string;
    };
    const pinnedPnpmVersion = rootPkg.packageManager.replace(/^pnpm@/, '');

    for (const dockerfilePath of ['apps/web/Dockerfile', 'apps/orchestrator/Dockerfile']) {
      const content = await fs.readFile(path.join(REPO_ROOT, dockerfilePath), 'utf8');

      expect(content).not.toContain('pnpm@latest');
      expect(content).toContain(`ARG PNPM_VERSION=${pinnedPnpmVersion}`);
      expect(content).toContain('corepack prepare pnpm@${PNPM_VERSION} --activate');
      expect(content).toContain('COPY packages/contracts/package.json ./packages/contracts/');
      expect(content).toContain('COPY packages/domain/package.json ./packages/domain/');
      expect(content).toContain('COPY apps/orchestrator/package.json ./apps/orchestrator/');
      expect(content).toContain('COPY apps/web/package.json ./apps/web/');
    }
  });

  it('defers pnpm version selection in CI workflow to root packageManager', async () => {
    const ciContent = await fs.readFile(path.join(REPO_ROOT, '.github/workflows/ci.yml'), 'utf8');

    expect(ciContent).toContain('uses: pnpm/action-setup@v4');
    expect(ciContent).not.toMatch(/pnpm\/action-setup@v4\s+with:\s+version:/);
  });
});
