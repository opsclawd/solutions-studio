import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  GitHubRepositoryReaderAdapter,
  type FetchLike
} from '../../../src/infrastructure/repository/GitHubRepositoryReaderAdapter.js';
import {
  RepositoryAccessDeniedError,
  RepositoryInvalidIdentifierError,
  RepositoryNotAllowlistedError,
  RepositoryNotFoundError,
  RepositoryRateLimitError,
  RepositoryTimeoutError,
  RepositoryUnsafeEndpointError,
  RepositoryUnsafePathError
} from '../../../src/application/ports/repository/RepositoryReaderErrors.js';

const COMMIT_SHA = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      ...headers
    }
  });
}

describe('GitHubRepositoryReaderAdapter', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('fails closed when allowlist is empty and enforces owner/repo and owner/* patterns', async () => {
    delete process.env['GITHUB_ALLOWED_REPOS'];
    const fetchMock = vi.fn<FetchLike>();
    const unconfigured = new GitHubRepositoryReaderAdapter({ fetchImpl: fetchMock });

    await expect(unconfigured.verifyRepository({ repositorySlug: 'acme/studio' })).rejects.toThrow(
      RepositoryNotAllowlistedError
    );
    expect(fetchMock).not.toHaveBeenCalled();

    const scoped = new GitHubRepositoryReaderAdapter({
      allowedRepositories: 'acme/*,partner/docs',
      fetchImpl: vi.fn<FetchLike>(async (input) => {
        const url = String(input);
        if (url.endsWith('/repos/acme/studio')) {
          return jsonResponse({
            id: 101,
            full_name: 'acme/studio',
            default_branch: 'main',
            private: false
          });
        }
        return jsonResponse({ sha: COMMIT_SHA });
      })
    });

    await expect(scoped.verifyRepository({ repositorySlug: 'other/repo' })).rejects.toThrow(
      RepositoryNotAllowlistedError
    );

    const verified = await scoped.verifyRepository({ repositorySlug: 'acme/studio' });
    expect(verified.externalRepositoryId).toBe('101');
    expect(verified.commitSha).toBe(COMMIT_SHA);
    expect(verified.visibility).toBe('public');
  });

  it('isolates read-only credentials and never reuses GITHUB_EXPORT_TOKEN or GITHUB_TOKEN', async () => {
    process.env['GITHUB_EXPORT_TOKEN'] = 'ghp_write_export_secret';
    process.env['GITHUB_TOKEN'] = 'ghp_broad_token_secret';
    delete process.env['GITHUB_READ_TOKEN'];

    const capturedHeaders: Record<string, string>[] = [];
    const capturedMethods: string[] = [];
    const capturedRedirects: (RequestRedirect | undefined)[] = [];

    const publicAdapter = new GitHubRepositoryReaderAdapter({
      allowedRepositories: 'acme/studio',
      fetchImpl: async (_input, init) => {
        capturedMethods.push(init?.method ?? '');
        capturedRedirects.push(init?.redirect);
        capturedHeaders.push((init?.headers ?? {}) as Record<string, string>);
        if (String(_input).endsWith('/repos/acme/studio')) {
          return jsonResponse({
            id: 55,
            full_name: 'acme/studio',
            default_branch: 'main',
            private: false
          });
        }
        return jsonResponse({ sha: COMMIT_SHA });
      }
    });

    expect(publicAdapter.authMode).toBe('public');
    await publicAdapter.verifyRepository({ repositorySlug: 'acme/studio' });

    expect(capturedMethods).toEqual(['GET', 'GET']);
    expect(capturedRedirects).toEqual(['manual', 'manual']);
    for (const h of capturedHeaders) {
      expect(h['Authorization']).toBeUndefined();
    }

    process.env['GITHUB_READ_TOKEN'] = 'ghp_readonly_only_token';
    const tokenHeaders: Record<string, string>[] = [];
    const tokenAdapter = new GitHubRepositoryReaderAdapter({
      allowedRepositories: 'acme/studio',
      fetchImpl: async (_input, init) => {
        tokenHeaders.push((init?.headers ?? {}) as Record<string, string>);
        if (String(_input).endsWith('/repos/acme/studio')) {
          return jsonResponse({
            id: 55,
            full_name: 'acme/studio',
            default_branch: 'main',
            private: true
          });
        }
        return jsonResponse({ sha: COMMIT_SHA });
      }
    });

    expect(tokenAdapter.authMode).toBe('token');
    const verified = await tokenAdapter.verifyRepository({ repositorySlug: 'acme/studio' });
    expect(verified.visibility).toBe('private');
    expect(tokenHeaders[0]?.['Authorization']).toBe('Bearer ghp_readonly_only_token');
  });

  it('reads tree and files pinned to exact commit SHA and blocks unsafe or secret paths', async () => {
    const adapter = new GitHubRepositoryReaderAdapter({
      allowedRepositories: 'acme/studio',
      maxFileBytes: 100,
      maxTotalReadBytes: 150,
      fetchImpl: async (input) => {
        const url = String(input);
        if (url.includes('/git/trees/')) {
          return jsonResponse({
            sha: COMMIT_SHA,
            truncated: false,
            tree: [
              { path: 'README.md', type: 'blob', size: 12, sha: '111' },
              { path: '.env', type: 'blob', size: 20, sha: '222' },
              { path: '.env.example', type: 'blob', size: 15, sha: '333' },
              { path: 'src/index.ts', type: 'blob', size: 30, sha: '444' }
            ]
          });
        }
        if (url.includes('/contents/README.md')) {
          return jsonResponse({
            type: 'file',
            path: 'README.md',
            sha: '111',
            encoding: 'base64',
            content: Buffer.from('# Hello\n').toString('base64')
          });
        }
        if (url.includes('/contents/.env.example')) {
          return jsonResponse({
            type: 'file',
            path: '.env.example',
            sha: '333',
            encoding: 'base64',
            content: Buffer.from('PORT=4000\n').toString('base64')
          });
        }
        return jsonResponse({ message: 'Not Found' }, 404);
      }
    });

    await expect(
      adapter.listTreeAtCommit({ repositorySlug: 'acme/studio', commitSha: 'main' })
    ).rejects.toThrow(RepositoryInvalidIdentifierError);

    const tree = await adapter.listTreeAtCommit({
      repositorySlug: 'acme/studio',
      commitSha: COMMIT_SHA
    });
    expect(tree.omittedSecretPaths).toBe(1);
    expect(tree.entries.map((e) => e.path)).toEqual(['README.md', '.env.example', 'src/index.ts']);

    const files = await adapter.readFilesAtCommit({
      repositorySlug: 'acme/studio',
      commitSha: COMMIT_SHA,
      paths: ['README.md', '.env.example', 'missing.txt']
    });
    expect(files.files).toHaveLength(2);
    expect(files.files[0]?.untrusted).toBe(true);
    expect(files.files[0]?.content).toBe('# Hello\n');
    expect(files.omitted).toEqual([{ path: 'missing.txt', reason: 'not_found' }]);

    const unsafePaths = [
      '../secret.txt',
      '/etc/passwd',
      'src/%2e%2e/secret.txt',
      'C:\\Windows\\win.ini',
      '.env',
      '.env.local',
      'certs/server.pem',
      '.git/config',
      'secrets/token.json'
    ];
    for (const p of unsafePaths) {
      await expect(
        adapter.readFilesAtCommit({
          repositorySlug: 'acme/studio',
          commitSha: COMMIT_SHA,
          paths: [p]
        })
      ).rejects.toThrow(RepositoryUnsafePathError);
    }
  });

  it('paginates issues/PRs with bounds, filters PRs from issues, and computes snapshotHash', async () => {
    let remoteTitle = 'First issue';
    const adapter = new GitHubRepositoryReaderAdapter({
      allowedRepositories: 'acme/studio',
      perPage: 2,
      maxPages: 2,
      fetchImpl: async (input) => {
        const url = new URL(String(input));
        if (url.pathname.endsWith('/issues')) {
          const page = url.searchParams.get('page');
          if (page === '1') {
            return jsonResponse(
              [
                { number: 1, title: remoteTitle, state: 'open', labels: [{ name: 'bug' }] },
                { number: 2, title: 'PR disguised as issue', state: 'open', pull_request: {} }
              ],
              200,
              {
                link: `<https://api.github.com/repos/acme/studio/issues?state=open&per_page=2&page=2>; rel="next"`
              }
            );
          }
          return jsonResponse([{ number: 3, title: 'Second issue', state: 'open', labels: [] }]);
        }
        return jsonResponse([
          {
            number: 10,
            title: 'Add read-only adapter',
            state: 'open',
            draft: false,
            head: { ref: 'feat/repo' },
            base: { ref: 'main' }
          }
        ]);
      }
    });

    const snap1 = await adapter.listIssuesMetadata({ repositorySlug: 'acme/studio' });
    expect(snap1.mutable).toBe(true);
    expect(snap1.untrusted).toBe(true);
    expect(snap1.pagesFetched).toBe(2);
    expect(snap1.items.map((i) => i.number)).toEqual([1, 3]);

    remoteTitle = 'First issue (edited)';
    const snap2 = await adapter.listIssuesMetadata({ repositorySlug: 'acme/studio' });
    expect(snap2.snapshotHash).not.toBe(snap1.snapshotHash);

    const prs = await adapter.listPullRequestsMetadata({ repositorySlug: 'acme/studio' });
    expect(prs.snapshotKind).toBe('pull_requests');
    expect(prs.items).toHaveLength(1);
    expect(prs.items[0]?.headRef).toBe('feat/repo');
  });

  it('rejects redirects, unsafe endpoints, unsafe Link headers, rate limits, auth failures, and timeouts', async () => {
    expect(
      () =>
        new GitHubRepositoryReaderAdapter({
          apiBaseUrl: 'http://api.github.com',
          allowedRepositories: 'acme/studio'
        })
    ).toThrow(RepositoryUnsafeEndpointError);

    expect(
      () =>
        new GitHubRepositoryReaderAdapter({
          apiBaseUrl: 'https://169.254.169.254',
          allowedRepositories: 'acme/studio'
        })
    ).toThrow(RepositoryUnsafeEndpointError);

    expect(
      () =>
        new GitHubRepositoryReaderAdapter({
          apiBaseUrl: 'https://user:pass@api.github.com',
          allowedRepositories: 'acme/studio'
        })
    ).toThrow(RepositoryUnsafeEndpointError);

    // HTTP loopback is permitted
    expect(
      () =>
        new GitHubRepositoryReaderAdapter({
          apiBaseUrl: 'http://127.0.0.1:18080',
          allowedRepositories: 'acme/studio'
        })
    ).not.toThrow();

    const redirectAdapter = new GitHubRepositoryReaderAdapter({
      allowedRepositories: 'acme/studio',
      fetchImpl: async () =>
        new Response(null, { status: 302, headers: { location: 'https://evil.test' } })
    });
    await expect(
      redirectAdapter.verifyRepository({ repositorySlug: 'acme/studio' })
    ).rejects.toThrow(RepositoryUnsafeEndpointError);

    const crossOriginLinkAdapter = new GitHubRepositoryReaderAdapter({
      allowedRepositories: 'acme/studio',
      fetchImpl: async () =>
        jsonResponse([{ number: 1, title: 'Issue' }], 200, {
          link: `<https://evil.example/repos/acme/studio/issues?page=2>; rel="next"`
        })
    });
    await expect(
      crossOriginLinkAdapter.listIssuesMetadata({ repositorySlug: 'acme/studio' })
    ).rejects.toThrow(RepositoryUnsafeEndpointError);

    const rateLimitAdapter = new GitHubRepositoryReaderAdapter({
      allowedRepositories: 'acme/studio',
      fetchImpl: async () =>
        jsonResponse({ message: 'API rate limit exceeded' }, 403, {
          'x-ratelimit-remaining': '0',
          'retry-after': '60'
        })
    });
    await expect(
      rateLimitAdapter.verifyRepository({ repositorySlug: 'acme/studio' })
    ).rejects.toThrow(RepositoryRateLimitError);

    const deniedAdapter = new GitHubRepositoryReaderAdapter({
      allowedRepositories: 'acme/studio',
      fetchImpl: async () => jsonResponse({ message: 'Bad credentials' }, 401)
    });
    await expect(deniedAdapter.verifyRepository({ repositorySlug: 'acme/studio' })).rejects.toThrow(
      RepositoryAccessDeniedError
    );

    const notFoundAdapter = new GitHubRepositoryReaderAdapter({
      allowedRepositories: 'acme/studio',
      fetchImpl: async () => jsonResponse({ message: 'Not Found' }, 404)
    });
    await expect(
      notFoundAdapter.verifyRepository({ repositorySlug: 'acme/studio' })
    ).rejects.toThrow(RepositoryNotFoundError);

    const timeoutAdapter = new GitHubRepositoryReaderAdapter({
      allowedRepositories: 'acme/studio',
      timeoutMs: 25,
      fetchImpl: async (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
          });
        })
    });
    await expect(
      timeoutAdapter.verifyRepository({ repositorySlug: 'acme/studio' })
    ).rejects.toThrow(RepositoryTimeoutError);
  });

  it('readBinaryFileAtCommit falls back to Git Blobs API when Contents API omits content for files > 1 MB and rejects oversized files before blob fetch', async () => {
    const commitSha = 'a'.repeat(40);
    const blobSha = 'b'.repeat(40);
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02]);
    const requestedUrls: string[] = [];

    const blobFallbackAdapter = new GitHubRepositoryReaderAdapter({
      allowedRepositories: 'acme/studio',
      fetchImpl: async (input) => {
        const url = String(input);
        requestedUrls.push(url);
        if (url.includes('/contents/docs/design/all-tasks.png')) {
          return jsonResponse({
            type: 'file',
            path: 'docs/design/all-tasks.png',
            sha: blobSha,
            size: 1_400_000,
            encoding: 'none',
            content: ''
          });
        }
        if (url.endsWith(`/git/blobs/${blobSha}`)) {
          return jsonResponse({
            sha: blobSha,
            size: pngBytes.byteLength,
            encoding: 'base64',
            content: pngBytes.toString('base64')
          });
        }
        return jsonResponse({ message: 'Not Found' }, 404);
      }
    });

    const result = await blobFallbackAdapter.readBinaryFileAtCommit({
      repositorySlug: 'acme/studio',
      commitSha,
      path: 'docs/design/all-tasks.png',
      maxBytes: 5 * 1024 * 1024
    });

    expect(result.found).toBe(true);
    expect(result.content?.equals(pngBytes)).toBe(true);
    expect(result.sha).toBe(blobSha);
    expect(requestedUrls.some((u) => u.endsWith(`/git/blobs/${blobSha}`))).toBe(true);

    // Oversized file is rejected before making a /git/blobs request
    const blobRequestsWhenOversized: string[] = [];
    const oversizedAdapter = new GitHubRepositoryReaderAdapter({
      allowedRepositories: 'acme/studio',
      fetchImpl: async (input) => {
        const url = String(input);
        blobRequestsWhenOversized.push(url);
        return jsonResponse({
          type: 'file',
          path: 'docs/design/huge.png',
          sha: blobSha,
          size: 8 * 1024 * 1024,
          encoding: 'none',
          content: ''
        });
      }
    });

    const oversizedRes = await oversizedAdapter.readBinaryFileAtCommit({
      repositorySlug: 'acme/studio',
      commitSha,
      path: 'docs/design/huge.png',
      maxBytes: 5 * 1024 * 1024
    });
    expect(oversizedRes.found).toBe(false);
    expect(oversizedRes.omittedReason).toBe('too_large');
    expect(blobRequestsWhenOversized).toHaveLength(1);
  });
});
