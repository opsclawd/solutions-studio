import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  createStory,
  createRequirementsBaselineId,
  createRequirementRevisionId,
  createStoryId,
  createActorId,
  createReviewerId,
  createInstant,
  createBacklogExportMapping,
  createBacklogExportMappingId,
  now,
  parseSdlcGitHubIssueMarkdown,
  SdlcIssueRenderBlockedError
} from '@solutions-studio/domain';
import {
  GitHubIssuesBacklogExportAdapter,
  formatGitHubIssueBody
} from '../../src/infrastructure/backlog/GitHubIssuesBacklogExportAdapter.js';
import { GitHubHttpStubServer } from '../support/GitHubHttpStubServer.js';
import {
  ProviderAuthenticationError,
  ProviderRateLimitError,
  RealBacklogMutationForbiddenError
} from '../../src/application/ports/backlog/BacklogExportErrors.js';
import type { BacklogExportPayload } from '../../src/application/ports/backlog/IBacklogExportGateway.js';

describe('GitHubIssuesBacklogExportAdapter Contract & Protocol Tests', () => {
  let stubServer: GitHubHttpStubServer;

  beforeEach(async () => {
    stubServer = new GitHubHttpStubServer();
    await stubServer.start();
  });

  afterEach(async () => {
    await stubServer.stop();
  });

  const baselineId = createRequirementsBaselineId('BASE-001');
  const reqRevId = createRequirementRevisionId('REQ-001-R1');
  const storyId = createStoryId('STORY-001');

  const sampleStory = createStory({
    id: storyId,
    baselineId,
    title: 'User Login with MFA',
    narrative: {
      role: 'security officer',
      feature: 'TOTP MFA verification',
      benefit: 'prevent credential stuffing attacks'
    },
    requirementRevisionIds: [reqRevId],
    scenarios: [
      {
        title: 'Successful TOTP prompt',
        requirementRevisionIds: [reqRevId],
        steps: [
          { keyword: 'Given', text: 'user has valid credentials' },
          { keyword: 'When', text: 'user submits TOTP code 123456' },
          { keyword: 'Then', text: 'session is authenticated' }
        ]
      }
    ],
    acceptanceCriteria: ['Must prompt for 6-digit TOTP', 'Must lock out after 5 attempts'],
    gherkinText:
      'Feature: MFA Login\nScenario: Successful TOTP\nGiven user has valid credentials\nWhen user submits TOTP code 123456\nThen session is authenticated'
  });

  const samplePayload: BacklogExportPayload = {
    story: sampleStory,
    baseline: {
      id: baselineId,
      requirementRevisions: [reqRevId],
      policyConstraintRevisions: [],
      createdAt: createInstant('2026-09-20T10:00:00Z'),
      createdBy: createReviewerId('LEAD')
    },
    requirements: [
      {
        id: reqRevId,
        requirementId: 'REQ-001' as any,
        revision: 1,
        statement: 'System must enforce TOTP MFA.',
        category: 'business-rule',
        origin: 'EXPLICIT',
        reviewState: 'ACCEPTED',
        resolutionState: 'CLEAR',
        evidence: [],
        rationale: 'Security baseline'
      }
    ],
    policyConstraints: [],
    engineeringDecisions: [
      {
        id: 'DEC-001' as any,
        baselineId,
        statement: 'Use RFC 6238 TOTP algorithms',
        rationale: 'Standardized security',
        requirementRevisionIds: [reqRevId],
        policyConstraintRevisionIds: [],
        state: 'ACCEPTED',
        createdAt: now(),
        createdBy: createActorId('ARCHITECT')
      }
    ],
    contentHash: '1234567890abcdef'.repeat(4),
    targetContainer: 'acme/security-app',
    prerequisites: [
      {
        storyId: createStoryId('STORY-000'),
        externalWorkItemId: '41',
        title: 'User Registration'
      }
    ]
  };

  it('formats issue markdown body with human narrative, Gherkin syntax, and machine-readable provenance', () => {
    const body = formatGitHubIssueBody(samplePayload, 'acme/security-app');

    expect(body).toContain('**As a** security officer, **I want** TOTP MFA verification');
    expect(body).toContain('Must prompt for 6-digit TOTP');
    expect(body).toContain('```gherkin');
    expect(body).toContain('Given user has valid credentials');
    expect(body).toContain('- #41 ([STORY-000]) — User Registration');
    expect(body).toContain(
      '| **Content SHA-256** | `1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef` |'
    );
    expect(body).toContain('<!-- solutions-studio-provenance:start');
    expect(body).toContain('"provider": "github-issues"');
    expect(body).toContain('"externalContainer": "acme/security-app"');
    expect(body).toContain('solutions-studio-provenance:end -->');
  });

  it('sends correct headers, serialized payload, and maps created issue response', async () => {
    const adapter = new GitHubIssuesBacklogExportAdapter({
      baseUrl: stubServer.url,
      defaultToken: 'ghp_testToken12345',
      allowRealExternalMutation: true
    });

    const result = await adapter.createWorkItem({
      targetContainer: 'acme/security-app',
      payload: samplePayload
    });

    expect(result.externalWorkItemId).toBe('43');
    expect(result.externalUrl).toContain('/issues/43');
    expect(stubServer.requests).toHaveLength(1);

    const req = stubServer.requests[0];
    expect(req.method).toBe('POST');
    expect(req.url).toBe('/repos/acme/security-app/issues');
    expect(req.headers['authorization']).toBe('Bearer ghp_testToken12345');
    expect(req.headers['accept']).toBe('application/vnd.github+json');
    expect(req.headers['x-github-api-version']).toBe('2022-11-28');
    expect(req.headers['user-agent']).toBe('Solutions-Studio-Backlog-Export/1.0');

    const body = req.jsonBody as { title: string; body: string; labels: string[] };
    expect(body.title).toBe('[STORY-001] User Login with MFA');
    expect(body.labels).toEqual(['solutions-studio', 'baseline:BASE-001']);
    expect(body.body).toContain('<!-- solutions-studio-provenance:start');
  });

  it('handles updateWorkItem by sending PATCH request to issue number', async () => {
    const adapter = new GitHubIssuesBacklogExportAdapter({
      baseUrl: stubServer.url,
      defaultToken: 'ghp_testToken12345',
      allowRealExternalMutation: true
    });

    const existingMapping = createBacklogExportMapping({
      id: createBacklogExportMappingId('bmap-1'),
      storyId: sampleStory.id,
      baselineId,
      provider: 'github-issues',
      externalContainer: 'acme/security-app',
      externalWorkItemId: '43',
      externalUrl: 'https://github.com/acme/security-app/issues/43',
      exportContentHash: '0'.repeat(60) + 'beef',
      exportedAt: '2026-09-20T10:00:00Z',
      exportedBy: 'actor-1'
    });

    const result = await adapter.updateWorkItem({
      targetContainer: 'acme/security-app',
      payload: samplePayload,
      existingMapping
    });

    expect(result.externalWorkItemId).toBe('43');
    expect(stubServer.requests).toHaveLength(1);

    const req = stubServer.requests[0];
    expect(req.method).toBe('PATCH');
    expect(req.url).toBe('/repos/acme/security-app/issues/43');
  });

  it('retries on HTTP 429 with Retry-After header and succeeds on retry', async () => {
    // Queue HTTP 429 on first request, then default handler responds with 201
    stubServer.queueResponse(
      429,
      { message: 'You have exceeded a secondary rate limit.' },
      { 'Retry-After': '0.05', 'content-type': 'application/json' }
    );

    const adapter = new GitHubIssuesBacklogExportAdapter({
      baseUrl: stubServer.url,
      defaultToken: 'ghp_testToken12345',
      maxRetries: 3
    });

    const result = await adapter.createWorkItem({
      targetContainer: 'acme/security-app',
      payload: samplePayload
    });

    expect(result.externalWorkItemId).toBeDefined();
    expect(stubServer.requests).toHaveLength(2);
    expect(stubServer.requests[0].method).toBe('POST');
    expect(stubServer.requests[1].method).toBe('POST');
  });

  it('throws ProviderRateLimitError when retries are exhausted on 429', async () => {
    stubServer.queueResponse(429, { message: 'Rate limited' }, { 'Retry-After': '0.01' });
    stubServer.queueResponse(429, { message: 'Rate limited' }, { 'Retry-After': '0.01' });

    const adapter = new GitHubIssuesBacklogExportAdapter({
      baseUrl: stubServer.url,
      defaultToken: 'ghp_testToken12345',
      maxRetries: 1
    });

    await expect(
      adapter.createWorkItem({
        targetContainer: 'acme/security-app',
        payload: samplePayload
      })
    ).rejects.toThrow(ProviderRateLimitError);
  });

  it('reconciles lost acknowledgements on HTTP 502 when GitHub committed the issue before error', async () => {
    // Stub POST /issues returns 502, but issue was committed in GitHub issues store
    stubServer.issues.push({
      id: 55555,
      number: 43,
      title: '[STORY-001] User Login with MFA',
      body: formatGitHubIssueBody(samplePayload, 'acme/security-app'),
      html_url: 'https://github.com/acme/security-app/issues/43',
      state: 'open'
    });
    stubServer.queueResponse(502, { message: 'Bad Gateway' });

    const adapter = new GitHubIssuesBacklogExportAdapter({
      baseUrl: stubServer.url,
      defaultToken: 'ghp_testToken12345',
      allowRealExternalMutation: true
    });

    const result = await adapter.createWorkItem({
      targetContainer: 'acme/security-app',
      payload: samplePayload
    });

    expect(result.externalWorkItemId).toBe('43');
    // Expect 1 POST request (which failed with 502) and 1 GET request (which reconciled the committed issue)
    expect(stubServer.requests.filter((r) => r.method === 'POST')).toHaveLength(1);
    expect(stubServer.requests.filter((r) => r.method === 'GET')).toHaveLength(1);
  });

  it('fails safely and does NOT retry create POST on HTTP 502 when issue was not committed', async () => {
    stubServer.queueResponse(502, { message: 'Bad Gateway' });

    const adapter = new GitHubIssuesBacklogExportAdapter({
      baseUrl: stubServer.url,
      defaultToken: 'ghp_testToken12345',
      allowRealExternalMutation: true
    });

    await expect(
      adapter.createWorkItem({
        targetContainer: 'acme/security-app',
        payload: samplePayload
      })
    ).rejects.toThrow();

    // Exactly 1 POST request made - no blind second POST!
    expect(stubServer.requests.filter((r) => r.method === 'POST')).toHaveLength(1);
  });

  it('retries on HTTP 502 server error for idempotent updateWorkItem (PATCH) and succeeds', async () => {
    stubServer.queueResponse(502, { message: 'Bad Gateway' });

    const adapter = new GitHubIssuesBacklogExportAdapter({
      baseUrl: stubServer.url,
      defaultToken: 'ghp_testToken12345',
      allowRealExternalMutation: true,
      maxRetries: 3
    });

    const existingMapping = createBacklogExportMapping({
      id: createBacklogExportMappingId('bmap-1'),
      storyId: sampleStory.id,
      baselineId,
      provider: 'github-issues',
      externalContainer: 'acme/security-app',
      externalWorkItemId: '43',
      externalUrl: 'https://github.com/acme/security-app/issues/43',
      exportContentHash: '0'.repeat(60) + 'beef',
      exportedAt: '2026-09-20T10:00:00Z',
      exportedBy: 'actor-1'
    });

    const result = await adapter.updateWorkItem({
      targetContainer: 'acme/security-app',
      payload: samplePayload,
      existingMapping
    });

    expect(result.externalWorkItemId).toBe('43');
    expect(stubServer.requests).toHaveLength(2);
    expect(stubServer.requests[0].method).toBe('PATCH');
    expect(stubServer.requests[1].method).toBe('PATCH');
  });

  it('handles HTTP 403 secondary rate limit with Retry-After header and succeeds on retry', async () => {
    stubServer.queueResponse(
      403,
      { message: 'You have exceeded a secondary rate limit. Please wait a few minutes.' },
      { 'Retry-After': '0.05', 'content-type': 'application/json' }
    );

    const adapter = new GitHubIssuesBacklogExportAdapter({
      baseUrl: stubServer.url,
      defaultToken: 'ghp_testToken12345',
      allowRealExternalMutation: true,
      maxRetries: 3
    });

    const result = await adapter.createWorkItem({
      targetContainer: 'acme/security-app',
      payload: samplePayload
    });

    expect(result.externalWorkItemId).toBeDefined();
    expect(stubServer.requests).toHaveLength(2);
  });

  it('classifies HTTP 403 with x-ratelimit-remaining: 0 as ProviderRateLimitError with bounded reset delay', async () => {
    const futureEpoch = Math.floor(Date.now() / 1000) + 30;
    stubServer.queueResponse(
      403,
      { message: 'API rate limit exceeded' },
      {
        'x-ratelimit-remaining': '0',
        'x-ratelimit-reset': String(futureEpoch),
        'content-type': 'application/json'
      }
    );

    const adapter = new GitHubIssuesBacklogExportAdapter({
      baseUrl: stubServer.url,
      defaultToken: 'ghp_testToken12345',
      allowRealExternalMutation: true,
      maxRetries: 1
    });

    await expect(
      adapter.createWorkItem({
        targetContainer: 'acme/security-app',
        payload: samplePayload
      })
    ).rejects.toThrow(ProviderRateLimitError);
  });

  it('rejects malformed 2xx response missing issue number with ProviderValidationError', async () => {
    // Malformed body: number is missing
    stubServer.queueResponse(201, { id: 12345, state: 'open' });

    const adapter = new GitHubIssuesBacklogExportAdapter({
      baseUrl: stubServer.url,
      defaultToken: 'ghp_testToken12345',
      allowRealExternalMutation: true
    });

    await expect(
      adapter.createWorkItem({
        targetContainer: 'acme/security-app',
        payload: samplePayload
      })
    ).rejects.toThrow();
  });

  it('rejects HTTP redirects with ProviderValidationError to prevent SSRF', async () => {
    stubServer.queueResponse(302, undefined, { location: 'http://attacker.example/hijack' });

    const adapter = new GitHubIssuesBacklogExportAdapter({
      baseUrl: stubServer.url,
      defaultToken: 'ghp_testToken12345',
      allowRealExternalMutation: true
    });

    await expect(
      adapter.createWorkItem({
        targetContainer: 'acme/security-app',
        payload: samplePayload
      })
    ).rejects.toThrow();
  });

  it('maps standard HTTP 401 to typed ProviderAuthenticationError', async () => {
    stubServer.queueResponse(401, { message: 'Bad credentials' });

    const adapter = new GitHubIssuesBacklogExportAdapter({
      baseUrl: stubServer.url,
      defaultToken: 'bad_token'
    });

    await expect(
      adapter.createWorkItem({
        targetContainer: 'acme/security-app',
        payload: samplePayload
      })
    ).rejects.toThrow(ProviderAuthenticationError);
  });

  it('enforces safety rail rejecting deceptive non-loopback hostnames without explicit permission', async () => {
    const deceptiveHosts = [
      'https://api.github.com',
      'http://localhost.attacker.example',
      'http://127.0.0.1.attacker.example',
      'http://user:pass@localhost:8080'
    ];

    for (const host of deceptiveHosts) {
      const liveAdapter = new GitHubIssuesBacklogExportAdapter({
        baseUrl: host,
        defaultToken: 'dummy_token',
        allowRealExternalMutation: false
      });

      await expect(
        liveAdapter.createWorkItem({
          targetContainer: 'acme/security-app',
          payload: samplePayload
        })
      ).rejects.toThrow(RealBacklogMutationForbiddenError);
    }
  });

  it('allows valid loopback IPv4 and IPv6 addresses', () => {
    expect(() => {
      new GitHubIssuesBacklogExportAdapter({
        baseUrl: 'http://127.0.0.1:8080',
        allowRealExternalMutation: false
      });
      new GitHubIssuesBacklogExportAdapter({
        baseUrl: 'http://127.0.0.2:8080',
        allowRealExternalMutation: false
      });
      new GitHubIssuesBacklogExportAdapter({
        baseUrl: 'http://[::1]:8080',
        allowRealExternalMutation: false
      });
      new GitHubIssuesBacklogExportAdapter({
        baseUrl: 'http://localhost:8080',
        allowRealExternalMutation: false
      });
    }).not.toThrow();
  });

  it('renders storyVersion, exportVersion, and export history table when present', () => {
    const payloadWithHistory: BacklogExportPayload = {
      ...samplePayload,
      exportVersion: 2,
      history: [
        {
          exportVersion: 1,
          storyVersion: 1,
          baselineId: createRequirementsBaselineId('BASE-000'),
          exportContentHash: 'a'.repeat(64),
          requirementRevisionIds: [createRequirementRevisionId('REQ-001-R1')],
          policyConstraintRevisionIds: [],
          exportedAt: createInstant('2026-09-19T10:00:00Z'),
          exportedBy: createActorId('operator-1'),
          externalWorkItemId: '43',
          updateRationale: 'Initial release'
        }
      ]
    };

    const body = formatGitHubIssueBody(payloadWithHistory, 'acme/security-app');
    expect(body).toContain('| **Story Version** | `v1` |');
    expect(body).toContain('| **Export Version** | `v2` |');
    expect(body).toContain('### Export History');
    expect(body).toContain(
      '| v1 | v1 | `BASE-000` | `aaaaaaaa...` | 2026-09-19T10:00:00Z | Initial release |'
    );
    expect(body).toContain('"storyVersion": 1');
    expect(body).toContain('"exportVersion": 2');
  });

  it('renders SDLC-compatible GitHub issue via formatGitHubIssueBody and createWorkItem when sdlcContext is present', async () => {
    const sdlcStory = createStory({
      id: createStoryId('STORY-SDLC-01'),
      baselineId,
      title: 'SDLC Auth Verification',
      narrative: sampleStory.narrative,
      requirementRevisionIds: [reqRevId],
      scenarios: sampleStory.scenarios,
      acceptanceCriteria: sampleStory.acceptanceCriteria,
      gherkinText: sampleStory.gherkinText,
      richSpecification: {
        objective: 'Implement SDLC-compliant MFA verification.',
        inScope: ['TOTP verification'],
        outOfScope: ['SMS'],
        businessRules: [
          {
            ruleId: 'BR-1',
            normativeText: 'Reject invalid TOTP codes.',
            sourceRefIds: [reqRevId],
            authorityKind: 'requirement-revision'
          }
        ],
        nfrs: [],
        sharedContractInputsOutputs: [],
        behavioralAc: [
          {
            acId: 'AC-1',
            statement: 'Valid TOTP succeeds.',
            verificationMethod: 'Unit test',
            requirementRevisionIds: [reqRevId]
          }
        ],
        negativeCases: [
          {
            caseId: 'NEG-1',
            category: 'validation',
            trigger: 'Invalid code',
            expectedOutcome: 'Rejected',
            requirementRevisionIds: [reqRevId]
          }
        ],
        prerequisiteLinks: []
      }
    });

    const sdlcPayload: BacklogExportPayload = {
      ...samplePayload,
      story: sdlcStory,
      prerequisites: [
        {
          storyId: createStoryId('STORY-FOUNDATION'),
          externalWorkItemId: '101',
          externalContainer: 'acme/security-app',
          title: 'Foundation'
        }
      ],
      sdlcContext: {
        targetMode: 'registered-execution',
        targetCommitSha: '1234567890abcdef1234567890abcdef12345678',
        candidateId: 'cand-1',
        candidateVersion: 1,
        candidateDigest: 'a'.repeat(64),
        baselineDigest: 'b'.repeat(64),
        trackingIssueNumber: 115
      }
    };

    const body = formatGitHubIssueBody(sdlcPayload, 'acme/security-app');
    const parsed = parseSdlcGitHubIssueMarkdown(body);
    expect(parsed.dependsOnIssueNumbers).toEqual([101]);
    expect(parsed.provenance?.rendererVersion).toBe('sdlc-github-issue/v1');

    const adapter = new GitHubIssuesBacklogExportAdapter({
      baseUrl: stubServer.url,
      exportToken: 'test-export-token',
      readToken: 'test-read-token'
    });
    const created = await adapter.createWorkItem({
      targetContainer: 'acme/security-app',
      payload: sdlcPayload
    });
    expect(created.externalWorkItemId).toBe('43');
    const found = await adapter.findWorkItem({
      targetContainer: 'acme/security-app',
      payload: sdlcPayload
    });
    expect(found?.externalWorkItemId).toBe('43');
  });

  it('fails closed in formatGitHubIssueBody when sdlcContext has unmapped or cross-repo prerequisite', () => {
    const sdlcPayload: BacklogExportPayload = {
      ...samplePayload,
      prerequisites: [{ storyId: createStoryId('STORY-UNMAPPED') }],
      sdlcContext: {
        targetMode: 'registered-execution',
        targetCommitSha: '1234567890abcdef1234567890abcdef12345678'
      }
    };
    expect(() => formatGitHubIssueBody(sdlcPayload, 'acme/security-app')).toThrow(
      SdlcIssueRenderBlockedError
    );
  });

  it('verifies target permissions with dedicated export token without falling back to readToken', async () => {
    const adapterMissingExport = new GitHubIssuesBacklogExportAdapter({
      baseUrl: stubServer.url,
      readToken: 'ghp_read_only_token'
    });
    const missingRes = await adapterMissingExport.verifyTargetPermissions({
      targetContainer: 'acme/security-app'
    });
    expect(missingRes.permitted).toBe(false);
    expect(missingRes.blockerCode).toBe('EXPORT_CREDENTIALS_UNCONFIGURED');

    stubServer.on('GET', '/repos/acme/archived-repo', () => ({
      status: 200,
      body: {
        full_name: 'acme/archived-repo',
        archived: true,
        has_issues: true,
        permissions: { push: true }
      }
    }));

    const adapterWithExport = new GitHubIssuesBacklogExportAdapter({
      baseUrl: stubServer.url,
      readToken: 'ghp_read_only_token',
      exportToken: 'ghp_export_write_token'
    });

    const archivedRes = await adapterWithExport.verifyTargetPermissions({
      targetContainer: 'acme/archived-repo'
    });
    expect(archivedRes.permitted).toBe(false);
    expect(archivedRes.blockerCode).toBe('TARGET_PERMISSION_DENIED');

    const okRes = await adapterWithExport.verifyTargetPermissions({
      targetContainer: 'acme/security-app'
    });
    expect(okRes.permitted).toBe(true);
  });

  it('getWorkItem returns snapshot on 200, undefined on 404, and throws on 500 (fail-closed)', async () => {
    stubServer.issues.push({
      id: 901,
      number: 77,
      title: '[STORY-1] Test',
      body:
        'Body content\n<!-- solutions-studio-provenance:start\n{"storyId":"STORY-1","renderedContentHash":"' +
        'a'.repeat(64) +
        '"}\nsolutions-studio-provenance:end -->',
      html_url: 'https://github.com/acme/security-app/issues/77',
      state: 'open'
    });

    const adapter = new GitHubIssuesBacklogExportAdapter({
      baseUrl: stubServer.url,
      readToken: 'ghp_read_token'
    });

    const found = await adapter.getWorkItem({
      targetContainer: 'acme/security-app',
      externalWorkItemId: '77'
    });
    expect(found?.externalWorkItemId).toBe('77');
    expect(found?.parsedProvenance?.storyId).toBe('STORY-1');
    expect(found?.remoteContentSha256).toMatch(/^[a-f0-9]{64}$/);

    const missing = await adapter.getWorkItem({
      targetContainer: 'acme/security-app',
      externalWorkItemId: '9999'
    });
    expect(missing).toBeUndefined();

    stubServer.queueResponse(500, { message: 'Internal Server Error' });
    await expect(
      adapter.getWorkItem({
        targetContainer: 'acme/security-app',
        externalWorkItemId: '77'
      })
    ).rejects.toThrow(/500/);
  });

  it('findWorkItemByMarker skips pull requests and matches exact exportMarker', async () => {
    const marker = 'solutions-studio:export:v1:prod-1:init-1:STORY-1';
    stubServer.on('GET', '/repos/acme/security-app/issues', () => ({
      status: 200,
      body: [
        {
          id: 1,
          number: 10,
          title: '[STORY-1] PR',
          body: `<!-- solutions-studio-provenance:start\n{"exportMarker":"${marker}"}\nsolutions-studio-provenance:end -->`,
          html_url: 'https://github.com/acme/security-app/pull/10',
          state: 'open',
          pull_request: { url: 'https://api.github.com/repos/acme/security-app/pulls/10' }
        },
        {
          id: 2,
          number: 11,
          title: '[STORY-1] Real Issue',
          body: `<!-- solutions-studio-provenance:start\n{"exportMarker":"${marker}","renderedContentHash":"${'b'.repeat(64)}"}\nsolutions-studio-provenance:end -->`,
          html_url: 'https://github.com/acme/security-app/issues/11',
          state: 'open'
        }
      ]
    }));

    const adapter = new GitHubIssuesBacklogExportAdapter({
      baseUrl: stubServer.url,
      readToken: 'ghp_read_token'
    });

    const found = await adapter.findWorkItemByMarker({
      targetContainer: 'acme/security-app',
      exportMarker: marker
    });
    expect(found?.externalWorkItemId).toBe('11');
  });

  it('keeps baseline labels within GitHub 50-char limit and surfaces 422 validation error details', async () => {
    let capturedLabels: string[] | undefined;
    let calls = 0;
    stubServer.on('POST', '/repos/acme/security-app/issues', (req) => {
      calls++;
      if (calls === 1) {
        const body = req.jsonBody as { labels?: string[] };
        capturedLabels = body.labels;
        return {
          status: 201,
          body: {
            id: 999,
            number: 99,
            title: 'Created',
            body: '',
            html_url: 'https://github.com/acme/security-app/issues/99',
            state: 'open'
          }
        };
      }
      return {
        status: 422,
        body: {
          message: 'Validation Failed',
          errors: [
            {
              resource: 'Issue',
              field: 'labels',
              code: 'invalid',
              message: 'label name is too long (maximum is 50 characters)'
            }
          ]
        }
      };
    });

    const adapter = new GitHubIssuesBacklogExportAdapter({
      baseUrl: stubServer.url,
      exportToken: 'test-export-token',
      readToken: 'test-read-token'
    });

    const uuidBaselineId = createRequirementsBaselineId(
      'BASELINE-b5f4d54e-60f2-4c1f-bf91-70288a7b0d41'
    );
    await adapter.createWorkItem({
      targetContainer: 'acme/security-app',
      payload: {
        ...samplePayload,
        baseline: {
          ...samplePayload.baseline,
          id: uuidBaselineId
        }
      }
    });

    expect(capturedLabels).toEqual([
      'solutions-studio',
      'baseline:b5f4d54e-60f2-4c1f-bf91-70288a7b0d41'
    ]);
    expect(capturedLabels!.every((l) => l.length <= 50)).toBe(true);

    await expect(
      adapter.createWorkItem({
        targetContainer: 'acme/security-app',
        payload: samplePayload
      })
    ).rejects.toThrow(/field=labels code=invalid label name is too long/);
  });

  it('includes sdlc:story label on createWorkItem when sdlcContext is present (#245)', async () => {
    let capturedLabels: string[] | undefined;
    stubServer.on('POST', '/repos/acme/security-app/issues', (req) => {
      const body = req.jsonBody as { labels?: string[] };
      capturedLabels = body.labels;
      return {
        status: 201,
        body: {
          id: 1001,
          number: 101,
          title: 'SDLC Story',
          body: '',
          html_url: 'https://github.com/acme/security-app/issues/101',
          state: 'open'
        }
      };
    });

    const adapter = new GitHubIssuesBacklogExportAdapter({
      baseUrl: stubServer.url,
      exportToken: 'test-export-token',
      readToken: 'test-read-token'
    });

    const sdlcPayload: BacklogExportPayload = {
      ...samplePayload,
      story: {
        ...samplePayload.story,
        richSpecification: {
          objective: 'Implement deterministic TOTP verification',
          inScope: ['TOTP verification'],
          outOfScope: ['SMS OTP'],
          businessRules: [
            {
              ruleId: 'BR-1',
              normativeText: 'Enforce 30s TOTP window',
              sourceRefIds: [samplePayload.requirements[0]!.id],
              authorityKind: 'requirement-revision'
            }
          ],
          nfrs: [],
          sharedContractInputsOutputs: [],
          behavioralAc: [
            {
              acId: 'AC-1',
              statement: 'Verify TOTP code within 30s window',
              verificationMethod: 'Unit tests',
              requirementRevisionIds: [samplePayload.requirements[0]!.id]
            }
          ],
          negativeCases: [
            {
              caseId: 'NEG-1',
              category: 'validation',
              trigger: 'Expired TOTP code submitted',
              expectedOutcome: 'Reject deterministically',
              requirementRevisionIds: [samplePayload.requirements[0]!.id]
            }
          ],
          prerequisiteLinks: []
        }
      },
      sdlcContext: {
        targetCommitSha: 'a'.repeat(40),
        candidateId: 'cand-1',
        candidateVersion: 1,
        candidateDigest: 'b'.repeat(64),
        epicSummary: 'Auth epic'
      }
    };

    await adapter.createWorkItem({
      targetContainer: 'acme/security-app',
      payload: sdlcPayload
    });

    expect(capturedLabels).toEqual(['solutions-studio', 'baseline:BASE-001', 'sdlc:story']);
    expect(capturedLabels!.every((l) => l.length <= 50)).toBe(true);
  });
});
