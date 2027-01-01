import { defineConfig, devices } from '@playwright/test';

const WEB_PORT = Number(process.env.PLAYWRIGHT_WEB_PORT ?? '3100');
const ORCHESTRATOR_PORT = Number(process.env.PLAYWRIGHT_ORCHESTRATOR_PORT ?? '4100');
const WEB_BASE_URL = `http://localhost:${WEB_PORT}`;
const ORCHESTRATOR_URL =
  process.env.NEXT_PUBLIC_ORCHESTRATOR_URL ?? `http://localhost:${ORCHESTRATOR_PORT}`;

export default defineConfig({
  testDir: './test/browser',
  timeout: 30000,
  expect: {
    timeout: 5000
  },
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: WEB_BASE_URL,
    trace: 'on-first-retry'
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome']
      }
    }
  ],
  webServer: [
    {
      command: `pnpm --filter @solutions-studio/orchestrator exec tsx scripts/seed-review-fixture.ts --out .review-fixture-store && pnpm --filter @solutions-studio/orchestrator exec tsx scripts/run-http-server.ts --store .review-fixture-store --port ${ORCHESTRATOR_PORT}`,
      url: `http://localhost:${ORCHESTRATOR_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 120000,
      env: {
        AUTH_PROVIDER: 'test',
        GENERATION_PROVIDER: 'fake',
        ALLOW_FIXTURE_GENERATION_PROVIDER: 'true',
        CORS_ORIGINS: `${WEB_BASE_URL},http://127.0.0.1:${WEB_PORT}`
      }
    },
    {
      command: `pnpm exec next start -p ${WEB_PORT}`,
      url: `${WEB_BASE_URL}/dev/sandbox`,
      reuseExistingServer: false,
      timeout: 120000,
      env: {
        NEXT_PUBLIC_ORCHESTRATOR_URL: ORCHESTRATOR_URL
      }
    }
  ]
});
