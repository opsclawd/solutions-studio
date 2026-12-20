import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  createInstant,
  createRequirementRevisionId,
  createRequirementsBaselineId,
  createReviewerId,
  createStory,
  createStoryId
} from '@solutions-studio/domain';
import { GitHubIssuesBacklogExportAdapter } from '../../../src/infrastructure/backlog/GitHubIssuesBacklogExportAdapter.js';
import {
  ProviderAuthenticationError,
  RealBacklogMutationForbiddenError,
  type BacklogExportPayload
} from '../../../src/application/ports/backlog/index.js';

function makePayload(): BacklogExportPayload {
  const baselineId = createRequirementsBaselineId('BL-TEST-1');
  const reqRevId = createRequirementRevisionId('REQ-1-R1');
  const storyId = createStoryId('ST-TEST-1');
  return {
    baseline: {
      id: baselineId,
      requirementRevisions: [reqRevId],
      policyConstraintRevisions: [],
      createdBy: createReviewerId('reviewer-1'),
      createdAt: createInstant('2026-09-20T10:00:00Z')
    },
    story: createStory({
      id: storyId,
      baselineId,
      title: 'Test Story',
      narrative: {
        role: 'operator',
        feature: 'verify GitHub connectivity',
        benefit: 'readiness is safe'
      },
      acceptanceCriteria: ['Read-only probe succeeds'],
      scenarios: [
        {
          title: 'Read-only probe',
          requirementRevisionIds: [reqRevId],
          steps: [{ keyword: 'Given', text: 'a configured read token' }]
        }
      ],
      requirementRevisionIds: [reqRevId],
      gherkinText: 'Feature: Probe\nScenario: Read-only probe\nGiven a configured read token'
    }),
    requirements: [],
    policyConstraints: [],
    engineeringDecisions: [],
    contentHash: 'abc1234567890',
    targetContainer: 'org/repo',
    prerequisites: []
  };
}

describe('GitHubIssuesBacklogExportAdapter Readiness & Credential Separation', () => {
  const origEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...origEnv };
  });

  it('uses GITHUB_READ_TOKEN for checkHealth and findWorkItem, and never falls back to it for createWorkItem', async () => {
    process.env.GITHUB_READ_TOKEN = 'github_pat_read_only_token_12345678901234567890';
    delete process.env.GITHUB_EXPORT_TOKEN;
    delete process.env.GITHUB_TOKEN;
    process.env.ALLOW_REAL_BACKLOG_MUTATION = 'false';

    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      expect(init?.method).toBe('GET');
      expect((init?.headers as Record<string, string>)?.Authorization).toBe(
        `Bearer ${process.env.GITHUB_READ_TOKEN}`
      );
      if (url.endsWith('/repos/org/repo')) {
        return new Response(JSON.stringify({ id: 1, full_name: 'org/repo' }), { status: 200 });
      }
      return new Response(JSON.stringify([]), { status: 200 });
    });

    const adapter = new GitHubIssuesBacklogExportAdapter({
      baseUrl: 'http://127.0.0.1:19999',
      targetRepo: 'org/repo',
      fetchFn: fetchMock as unknown as typeof fetch
    });

    const health = await adapter.checkHealth();
    expect(health.status).toBe('healthy');
    expect(health.reachable).toBe(true);
    expect(health.writeEnabled).toBe(false);
    expect(health.targetRepo).toBe('org/repo');
    expect(health.verifiedEndpoint).toBe('/repos/org/repo');
    expect(health.credentials).toEqual({
      readConfigured: true,
      exportConfigured: false,
      separated: false
    });

    const found = await adapter.findWorkItem({
      targetContainer: 'org/repo',
      payload: makePayload()
    });
    expect(found).toBeUndefined();

    await expect(
      adapter.createWorkItem({
        targetContainer: 'org/repo',
        payload: makePayload()
      })
    ).rejects.toThrow(ProviderAuthenticationError);
  });

  it('uses separate GITHUB_EXPORT_TOKEN for mutations when allowed on loopback and reports separated=true', async () => {
    process.env.GITHUB_READ_TOKEN = 'github_pat_read_only_token_12345678901234567890';
    process.env.GITHUB_EXPORT_TOKEN = 'github_pat_export_only_token_12345678901234567890';
    process.env.ALLOW_REAL_BACKLOG_MUTATION = 'false';

    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'GET') {
        expect(url).toContain('/rate_limit');
        expect((init?.headers as Record<string, string>)?.Authorization).toBe(
          `Bearer ${process.env.GITHUB_READ_TOKEN}`
        );
        return new Response(JSON.stringify({ resources: {} }), { status: 200 });
      }
      expect(init?.method).toBe('POST');
      expect((init?.headers as Record<string, string>)?.Authorization).toBe(
        `Bearer ${process.env.GITHUB_EXPORT_TOKEN}`
      );
      return new Response(JSON.stringify({ id: 42, number: 7, state: 'open' }), { status: 201 });
    });

    const adapter = new GitHubIssuesBacklogExportAdapter({
      baseUrl: 'http://127.0.0.1:19999',
      fetchFn: fetchMock as unknown as typeof fetch
    });

    const health = await adapter.checkHealth();
    expect(health.status).toBe('healthy');
    expect(health.verifiedEndpoint).toBe('/rate_limit');
    expect(health.credentials).toEqual({
      readConfigured: true,
      exportConfigured: true,
      separated: true
    });

    const created = await adapter.createWorkItem({
      targetContainer: 'org/repo',
      payload: makePayload()
    });
    expect(created.externalWorkItemId).toBe('7');
  });

  it('blocks non-loopback mutation when ALLOW_REAL_BACKLOG_MUTATION=false while allowing non-mutating checkHealth', async () => {
    process.env.GITHUB_READ_TOKEN = 'github_pat_read_only_token_12345678901234567890';
    process.env.GITHUB_EXPORT_TOKEN = 'github_pat_export_only_token_12345678901234567890';
    process.env.ALLOW_REAL_BACKLOG_MUTATION = 'false';

    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.method).toBe('GET');
      return new Response(JSON.stringify({ resources: {} }), { status: 200 });
    });

    const adapter = new GitHubIssuesBacklogExportAdapter({
      baseUrl: 'https://api.github.com',
      fetchFn: fetchMock as unknown as typeof fetch
    });

    const health = await adapter.checkHealth();
    expect(health.status).toBe('healthy');
    expect(health.writeEnabled).toBe(false);

    await expect(
      adapter.createWorkItem({
        targetContainer: 'org/repo',
        payload: makePayload()
      })
    ).rejects.toThrow(RealBacklogMutationForbiddenError);
  });

  it('falls back to https://api.github.com when GITHUB_API_BASE_URL is whitespace-only', async () => {
    const prevBaseUrl = process.env.GITHUB_API_BASE_URL;
    process.env.GITHUB_API_BASE_URL = '   ';
    const seenUrls: string[] = [];
    try {
      const adapter = new GitHubIssuesBacklogExportAdapter({
        readToken: 'github_pat_read_only_12345678901234567890',
        fetchFn: (async (url: string | URL | Request) => {
          seenUrls.push(String(url));
          return new Response(JSON.stringify({ resources: {} }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
          });
        }) as typeof fetch
      });

      const health = await adapter.checkHealth();
      expect(health.status).toBe('healthy');
      expect(seenUrls).toEqual(['https://api.github.com/rate_limit']);
    } finally {
      if (prevBaseUrl === undefined) {
        delete process.env.GITHUB_API_BASE_URL;
      } else {
        process.env.GITHUB_API_BASE_URL = prevBaseUrl;
      }
    }
  });
});
