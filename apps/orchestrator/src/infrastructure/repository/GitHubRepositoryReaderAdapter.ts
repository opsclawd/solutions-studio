import { createHash } from 'node:crypto';
import {
  now,
  validateBranchName,
  validateCommitSha,
  validateRepositorySlug,
  type RepositoryVisibility
} from '@solutions-studio/domain';
import { redactSensitiveText } from '../../application/ports/observability/RedactionUtils.js';
import type {
  IRepositoryReaderPort,
  ListTrackerMetadataParams,
  ListTreeAtCommitParams,
  ReadBinaryFileAtCommitParams,
  ReadFilesAtCommitParams,
  RepositoryBinaryFileResult,
  RepositoryFileContent,
  RepositoryFilesSnapshot,
  RepositoryIssueMetadata,
  RepositoryOmittedFile,
  RepositoryPullRequestMetadata,
  RepositoryTreeEntry,
  RepositoryTreeSnapshot,
  ResolveCommitShaParams,
  ResolvedCommitRef,
  TrackerMetadataSnapshot,
  VerifiedRepositoryMetadata,
  VerifyRepositoryParams
} from '../../application/ports/repository/IRepositoryReaderPort.js';
import {
  RepositoryAccessDeniedError,
  RepositoryInvalidIdentifierError,
  RepositoryMutationForbiddenError,
  RepositoryNotFoundError,
  RepositoryRateLimitError,
  RepositoryReaderError,
  RepositoryTimeoutError,
  RepositoryUnavailableError,
  RepositoryUnsafeEndpointError,
  RepositoryUnsafePathError
} from '../../application/ports/repository/RepositoryReaderErrors.js';
import {
  assertRepositoryAllowlisted,
  buildSameOriginRepoUrl,
  isBlockedSecretPath,
  parseAllowlistPatterns,
  parseSafeNextLinkHeader,
  validateRepositoryApiBaseUrl,
  validateSafeRepoRelativePath
} from './safeRepositoryUrl.js';

const DEFAULT_GITHUB_API_BASE_URL = 'https://api.github.com';
const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_TIMEOUT_MS_CAP = 30_000;
const DEFAULT_PER_PAGE = 50;
const MAX_PER_PAGE_CAP = 100;
const DEFAULT_MAX_PAGES = 5;
const MAX_PAGES_CAP = 10;
const DEFAULT_MAX_ITEMS = 200;
const MAX_ITEMS_CAP = 500;
const DEFAULT_MAX_TREE_ENTRIES = 2_000;
const MAX_TREE_ENTRIES_CAP = 5_000;
const DEFAULT_MAX_FILES_PER_READ = 50;
const MAX_FILES_PER_READ_CAP = 100;
const DEFAULT_MAX_FILE_BYTES = 262_144;
const MAX_FILE_BYTES_CAP = 1_048_576;
const DEFAULT_MAX_TOTAL_READ_BYTES = 2_097_152;

export type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

export interface GitHubRepositoryReaderOptions {
  /**
   * Read-only token. Defaults strictly to `process.env.GITHUB_READ_TOKEN`.
   * Never falls back to `GITHUB_EXPORT_TOKEN` or `GITHUB_TOKEN`.
   */
  readonly readToken?: string;
  readonly apiBaseUrl?: string;
  readonly allowedRepositories?: string | readonly string[];
  readonly timeoutMs?: number;
  readonly perPage?: number;
  readonly maxPages?: number;
  readonly maxItems?: number;
  readonly maxTreeEntries?: number;
  readonly maxFilesPerRead?: number;
  readonly maxFileBytes?: number;
  readonly maxTotalReadBytes?: number;
  readonly fetchImpl?: FetchLike;
}

interface GitHubRepoApiResponse {
  readonly id?: number | string;
  readonly full_name?: string;
  readonly default_branch?: string;
  readonly private?: boolean;
}

interface GitHubCommitApiResponse {
  readonly sha?: string;
}

interface GitHubTreeApiResponse {
  readonly sha?: string;
  readonly truncated?: boolean;
  readonly tree?: readonly {
    readonly path?: string;
    readonly type?: string;
    readonly size?: number;
    readonly sha?: string;
  }[];
}

interface GitHubContentApiResponse {
  readonly type?: string;
  readonly path?: string;
  readonly sha?: string;
  readonly size?: number;
  readonly encoding?: string;
  readonly content?: string;
}

interface GitHubBlobApiResponse {
  readonly sha?: string;
  readonly size?: number;
  readonly encoding?: string;
  readonly content?: string;
}

interface GitHubIssueApiItem {
  readonly number?: number;
  readonly title?: string;
  readonly state?: string;
  readonly labels?: readonly { readonly name?: string }[];
  readonly user?: { readonly login?: string } | null;
  readonly html_url?: string;
  readonly updated_at?: string;
  readonly created_at?: string;
  readonly pull_request?: unknown;
}

interface GitHubPullRequestApiItem {
  readonly number?: number;
  readonly title?: string;
  readonly state?: string;
  readonly draft?: boolean;
  readonly head?: { readonly ref?: string } | null;
  readonly base?: { readonly ref?: string } | null;
  readonly user?: { readonly login?: string } | null;
  readonly html_url?: string;
  readonly updated_at?: string;
  readonly created_at?: string;
  readonly merged_at?: string | null;
}

function clampPositive(value: number | undefined, fallback: number, cap: number): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return Math.min(Math.floor(value), cap);
}

function sha256Hex(data: string | Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

export class GitHubRepositoryReaderAdapter implements IRepositoryReaderPort {
  readonly provider = 'github' as const;

  private readonly baseUrl: URL;
  private readonly readToken: string | undefined;
  private readonly allowlist: readonly string[];
  private readonly timeoutMs: number;
  private readonly defaultPerPage: number;
  private readonly defaultMaxPages: number;
  private readonly defaultMaxItems: number;
  private readonly defaultMaxTreeEntries: number;
  private readonly maxFilesPerRead: number;
  private readonly defaultMaxFileBytes: number;
  private readonly defaultMaxTotalReadBytes: number;
  private readonly fetchImpl: FetchLike;

  constructor(options: GitHubRepositoryReaderOptions = {}) {
    const rawBaseUrl =
      options.apiBaseUrl ?? process.env['GITHUB_API_BASE_URL'] ?? DEFAULT_GITHUB_API_BASE_URL;
    this.baseUrl = validateRepositoryApiBaseUrl(rawBaseUrl);

    // Strictly read-only token isolation: never read GITHUB_EXPORT_TOKEN or GITHUB_TOKEN.
    const rawToken =
      options.readToken !== undefined ? options.readToken : process.env['GITHUB_READ_TOKEN'];
    const trimmedToken = rawToken?.trim();
    this.readToken = trimmedToken && trimmedToken.length > 0 ? trimmedToken : undefined;

    this.allowlist = parseAllowlistPatterns(
      options.allowedRepositories ?? process.env['GITHUB_ALLOWED_REPOS']
    );

    this.timeoutMs = clampPositive(options.timeoutMs, DEFAULT_TIMEOUT_MS, MAX_TIMEOUT_MS_CAP);
    this.defaultPerPage = clampPositive(options.perPage, DEFAULT_PER_PAGE, MAX_PER_PAGE_CAP);
    this.defaultMaxPages = clampPositive(options.maxPages, DEFAULT_MAX_PAGES, MAX_PAGES_CAP);
    this.defaultMaxItems = clampPositive(options.maxItems, DEFAULT_MAX_ITEMS, MAX_ITEMS_CAP);
    this.defaultMaxTreeEntries = clampPositive(
      options.maxTreeEntries,
      DEFAULT_MAX_TREE_ENTRIES,
      MAX_TREE_ENTRIES_CAP
    );
    this.maxFilesPerRead = clampPositive(
      options.maxFilesPerRead,
      DEFAULT_MAX_FILES_PER_READ,
      MAX_FILES_PER_READ_CAP
    );
    this.defaultMaxFileBytes = clampPositive(
      options.maxFileBytes,
      DEFAULT_MAX_FILE_BYTES,
      MAX_FILE_BYTES_CAP
    );
    this.defaultMaxTotalReadBytes = clampPositive(
      options.maxTotalReadBytes,
      DEFAULT_MAX_TOTAL_READ_BYTES,
      DEFAULT_MAX_TOTAL_READ_BYTES * 2
    );
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  get authMode(): 'token' | 'public' {
    return this.readToken ? 'token' : 'public';
  }

  private sanitizeMessage(message: string): string {
    let sanitized = redactSensitiveText(message);
    if (this.readToken) {
      sanitized = sanitized.split(this.readToken).join('[REDACTED]');
    }
    return sanitized;
  }

  private parseAndAuthorizeRepo(repositorySlug: string): {
    readonly slug: string;
    readonly owner: string;
    readonly repo: string;
  } {
    let slug: string;
    try {
      slug = validateRepositorySlug(repositorySlug);
    } catch (err) {
      throw new RepositoryInvalidIdentifierError(
        err instanceof Error ? err.message : 'Invalid repository slug',
        err
      );
    }

    assertRepositoryAllowlisted(slug, this.allowlist);

    const [owner, repo] = slug.split('/');
    if (!owner || !repo) {
      throw new RepositoryInvalidIdentifierError(`Invalid repository slug '${slug}'`);
    }
    return { slug, owner, repo };
  }

  private validateSha(commitSha: string): string {
    try {
      return validateCommitSha(commitSha);
    } catch (err) {
      throw new RepositoryInvalidIdentifierError(
        err instanceof Error ? err.message : 'Invalid commit SHA',
        err
      );
    }
  }

  private async getJson<T>(
    url: URL,
    method: string = 'GET'
  ): Promise<{ readonly data: T; readonly headers: Headers }> {
    if (method !== 'GET') {
      throw new RepositoryMutationForbiddenError(
        `HTTP method '${method}' is forbidden in read-only repository reader`
      );
    }

    if (url.origin !== this.baseUrl.origin) {
      throw new RepositoryUnsafeEndpointError(
        `Refusing request to origin '${url.origin}' outside configured base '${this.baseUrl.origin}'`
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, this.timeoutMs);

    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'solutions-studio-readonly-reader/1.0'
    };
    if (this.readToken) {
      headers['Authorization'] = `Bearer ${this.readToken}`;
    }

    let response: Response;
    try {
      response = await this.fetchImpl(url.toString(), {
        method: 'GET',
        headers,
        redirect: 'manual',
        signal: controller.signal
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new RepositoryTimeoutError(
          `GitHub read request timed out after ${this.timeoutMs}ms`,
          err
        );
      }
      throw new RepositoryUnavailableError(
        `GitHub read request failed: ${this.sanitizeMessage(err instanceof Error ? err.message : String(err))}`,
        err
      );
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      throw new RepositoryUnsafeEndpointError(
        `GitHub API returned redirect HTTP ${response.status}; redirects are rejected to protect credentials and allowlist`
      );
    }

    if (
      response.status === 429 ||
      (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0')
    ) {
      const retryAfterRaw = response.headers.get('retry-after');
      const retryAfterSeconds =
        retryAfterRaw && /^\d+$/.test(retryAfterRaw.trim())
          ? Number.parseInt(retryAfterRaw.trim(), 10)
          : undefined;
      throw new RepositoryRateLimitError(
        `GitHub API rate limit exceeded (HTTP ${response.status})`,
        retryAfterSeconds
      );
    }

    if (response.status === 401 || response.status === 403) {
      throw new RepositoryAccessDeniedError(
        `GitHub API denied access to repository resource (HTTP ${response.status})`
      );
    }

    if (response.status === 404) {
      throw new RepositoryNotFoundError('GitHub repository or requested ref/path was not found');
    }

    if (!response.ok) {
      throw new RepositoryUnavailableError(
        `GitHub API returned unexpected HTTP ${response.status}`
      );
    }

    try {
      const data = (await response.json()) as T;
      return { data, headers: response.headers };
    } catch (err) {
      throw new RepositoryUnavailableError('GitHub API returned malformed JSON payload', err);
    }
  }

  async verifyRepository(params: VerifyRepositoryParams): Promise<VerifiedRepositoryMetadata> {
    const { slug, owner, repo } = this.parseAndAuthorizeRepo(params.repositorySlug);
    const repoUrl = buildSameOriginRepoUrl(this.baseUrl, ['repos', owner, repo]);
    const { data: repoPayload } = await this.getJson<GitHubRepoApiResponse>(repoUrl);

    if (repoPayload.id === undefined || repoPayload.id === null) {
      throw new RepositoryUnavailableError('GitHub repository response omitted repository id');
    }

    const externalRepositoryId = String(repoPayload.id);
    const remoteDefaultBranch = repoPayload.default_branch?.trim();
    if (!remoteDefaultBranch) {
      throw new RepositoryUnavailableError('GitHub repository response omitted default_branch');
    }

    let branchToResolve: string;
    if (params.expectedDefaultBranch !== undefined) {
      try {
        branchToResolve = validateBranchName(params.expectedDefaultBranch);
      } catch (err) {
        throw new RepositoryInvalidIdentifierError(
          err instanceof Error ? err.message : 'Invalid branch name',
          err
        );
      }
    } else {
      branchToResolve = validateBranchName(remoteDefaultBranch);
    }

    const visibility: RepositoryVisibility =
      repoPayload.private === true
        ? 'private'
        : repoPayload.private === false
          ? 'public'
          : 'unknown';

    const resolved = await this.resolveCommitSha({
      repositorySlug: slug,
      ref: branchToResolve
    });

    return {
      provider: 'github',
      repositorySlug: repoPayload.full_name?.trim() || slug,
      externalRepositoryId,
      defaultBranch: branchToResolve,
      visibility,
      commitSha: resolved.commitSha,
      verifiedAt: now()
    };
  }

  async resolveCommitSha(params: ResolveCommitShaParams): Promise<ResolvedCommitRef> {
    const { slug, owner, repo } = this.parseAndAuthorizeRepo(params.repositorySlug);
    let ref: string;
    try {
      ref = validateBranchName(params.ref);
    } catch (err) {
      throw new RepositoryInvalidIdentifierError(
        err instanceof Error ? err.message : 'Invalid commit ref',
        err
      );
    }

    const url = buildSameOriginRepoUrl(this.baseUrl, ['repos', owner, repo, 'commits', ref]);
    const { data } = await this.getJson<GitHubCommitApiResponse>(url);
    if (!data.sha) {
      throw new RepositoryUnavailableError('GitHub commit response omitted sha');
    }

    const commitSha = this.validateSha(data.sha);
    return {
      repositorySlug: slug,
      ref,
      commitSha,
      resolvedAt: now()
    };
  }

  async listTreeAtCommit(params: ListTreeAtCommitParams): Promise<RepositoryTreeSnapshot> {
    const { slug, owner, repo } = this.parseAndAuthorizeRepo(params.repositorySlug);
    const commitSha = this.validateSha(params.commitSha);
    const pathPrefix =
      params.pathPrefix !== undefined ? validateSafeRepoRelativePath(params.pathPrefix) : undefined;
    const maxEntries = clampPositive(
      params.maxEntries,
      this.defaultMaxTreeEntries,
      MAX_TREE_ENTRIES_CAP
    );

    const url = buildSameOriginRepoUrl(
      this.baseUrl,
      ['repos', owner, repo, 'git', 'trees', commitSha],
      { recursive: 1 }
    );
    const { data } = await this.getJson<GitHubTreeApiResponse>(url);

    const rawEntries = Array.isArray(data.tree) ? data.tree : [];
    const entries: RepositoryTreeEntry[] = [];
    let omittedSecretPaths = 0;
    let truncated = Boolean(data.truncated);

    for (const item of rawEntries) {
      if (!item.path || !item.sha || (item.type !== 'blob' && item.type !== 'tree')) {
        continue;
      }
      let safePath: string;
      try {
        safePath = validateSafeRepoRelativePath(item.path);
      } catch {
        continue;
      }

      if (pathPrefix && safePath !== pathPrefix && !safePath.startsWith(`${pathPrefix}/`)) {
        continue;
      }

      if (isBlockedSecretPath(safePath)) {
        omittedSecretPaths += 1;
        continue;
      }

      if (entries.length >= maxEntries) {
        truncated = true;
        break;
      }

      entries.push({
        path: safePath,
        type: item.type,
        ...(typeof item.size === 'number' ? { size: item.size } : {}),
        sha: item.sha
      });
    }

    return {
      repositorySlug: slug,
      commitSha,
      entries,
      truncated,
      omittedSecretPaths,
      capturedAt: now()
    };
  }

  async readFilesAtCommit(params: ReadFilesAtCommitParams): Promise<RepositoryFilesSnapshot> {
    const { slug, owner, repo } = this.parseAndAuthorizeRepo(params.repositorySlug);
    const commitSha = this.validateSha(params.commitSha);

    if (params.paths.length > this.maxFilesPerRead) {
      throw new RepositoryInvalidIdentifierError(
        `Requested ${params.paths.length} files, exceeding per-read limit of ${this.maxFilesPerRead}`
      );
    }

    const maxFileBytes = clampPositive(
      params.maxFileBytes,
      this.defaultMaxFileBytes,
      MAX_FILE_BYTES_CAP
    );
    const maxTotalBytes = clampPositive(
      params.maxTotalBytes,
      this.defaultMaxTotalReadBytes,
      DEFAULT_MAX_TOTAL_READ_BYTES * 2
    );

    const validatedPaths = params.paths.map((rawPath) => {
      const safePath = validateSafeRepoRelativePath(rawPath);
      if (isBlockedSecretPath(safePath)) {
        throw new RepositoryUnsafePathError(
          safePath,
          `Access to secret or restricted path '${safePath}' is forbidden`
        );
      }
      return safePath;
    });

    const files: RepositoryFileContent[] = [];
    const omitted: RepositoryOmittedFile[] = [];
    let totalBytesRead = 0;

    for (const filePath of validatedPaths) {
      const pathSegments = filePath.split('/');
      const url = buildSameOriginRepoUrl(
        this.baseUrl,
        ['repos', owner, repo, 'contents', ...pathSegments],
        { ref: commitSha }
      );

      let payload: GitHubContentApiResponse;
      try {
        const res = await this.getJson<GitHubContentApiResponse>(url);
        payload = res.data;
      } catch (err) {
        if (err instanceof RepositoryNotFoundError) {
          omitted.push({ path: filePath, reason: 'not_found' });
          continue;
        }
        throw err;
      }

      if (
        payload.type !== 'file' ||
        payload.encoding !== 'base64' ||
        typeof payload.content !== 'string'
      ) {
        omitted.push({ path: filePath, reason: 'binary_or_non_utf8' });
        continue;
      }

      const buffer = Buffer.from(payload.content.replace(/\s+/g, ''), 'base64');
      if (buffer.byteLength > maxFileBytes) {
        omitted.push({ path: filePath, reason: 'too_large' });
        continue;
      }

      if (totalBytesRead + buffer.byteLength > maxTotalBytes) {
        omitted.push({ path: filePath, reason: 'budget_exceeded' });
        continue;
      }

      if (buffer.includes(0)) {
        omitted.push({ path: filePath, reason: 'binary_or_non_utf8' });
        continue;
      }

      const text = buffer.toString('utf8');
      totalBytesRead += buffer.byteLength;
      files.push({
        path: filePath,
        sha: payload.sha ?? '',
        byteCount: buffer.byteLength,
        contentHash: sha256Hex(buffer),
        content: text,
        untrusted: true
      });
    }

    return {
      repositorySlug: slug,
      commitSha,
      files,
      omitted,
      totalBytesRead,
      capturedAt: now()
    };
  }

  async readBinaryFileAtCommit(
    params: ReadBinaryFileAtCommitParams
  ): Promise<RepositoryBinaryFileResult> {
    const { owner, repo } = this.parseAndAuthorizeRepo(params.repositorySlug);
    const commitSha = this.validateSha(params.commitSha);
    const safePath = validateSafeRepoRelativePath(params.path);
    if (isBlockedSecretPath(safePath)) {
      return {
        found: false,
        path: safePath,
        omittedReason: 'secret_path_blocked',
        untrusted: true
      };
    }

    const maxBytes = clampPositive(params.maxBytes, 5 * 1024 * 1024, 10 * 1024 * 1024);
    const pathSegments = safePath.split('/');
    const url = buildSameOriginRepoUrl(
      this.baseUrl,
      ['repos', owner, repo, 'contents', ...pathSegments],
      { ref: commitSha }
    );

    let payload: GitHubContentApiResponse;
    try {
      const res = await this.getJson<GitHubContentApiResponse>(url);
      payload = res.data;
    } catch (err) {
      if (err instanceof RepositoryNotFoundError) {
        return {
          found: false,
          path: safePath,
          omittedReason: 'not_found',
          untrusted: true
        };
      }
      throw err;
    }

    if (payload.type !== 'file') {
      return {
        found: false,
        path: safePath,
        omittedReason: 'not_found',
        untrusted: true
      };
    }

    if (typeof payload.size === 'number' && payload.size > maxBytes) {
      return {
        found: false,
        path: safePath,
        omittedReason: 'too_large',
        byteCount: payload.size,
        untrusted: true
      };
    }

    let base64Content: string | undefined;
    if (
      payload.encoding === 'base64' &&
      typeof payload.content === 'string' &&
      payload.content.length > 0
    ) {
      base64Content = payload.content;
    } else if (typeof payload.sha === 'string' && /^[0-9a-f]{40}$/i.test(payload.sha)) {
      // GitHub Contents API omits inline content (encoding: "none") for files > 1 MB;
      // fall back to the Git Blobs API (supports up to 100 MB, still bounded by maxBytes).
      const blobUrl = buildSameOriginRepoUrl(this.baseUrl, [
        'repos',
        owner,
        repo,
        'git',
        'blobs',
        payload.sha
      ]);
      try {
        const blobRes = await this.getJson<GitHubBlobApiResponse>(blobUrl);
        if (typeof blobRes.data.size === 'number' && blobRes.data.size > maxBytes) {
          return {
            found: false,
            path: safePath,
            omittedReason: 'too_large',
            byteCount: blobRes.data.size,
            untrusted: true
          };
        }
        if (blobRes.data.encoding === 'base64' && typeof blobRes.data.content === 'string') {
          base64Content = blobRes.data.content;
        }
      } catch (err) {
        if (err instanceof RepositoryNotFoundError) {
          return {
            found: false,
            path: safePath,
            omittedReason: 'not_found',
            untrusted: true
          };
        }
        throw err;
      }
    }

    if (typeof base64Content !== 'string') {
      return {
        found: false,
        path: safePath,
        omittedReason: 'not_found',
        untrusted: true
      };
    }

    const buffer = Buffer.from(base64Content.replace(/\s+/g, ''), 'base64');
    if (buffer.byteLength > maxBytes) {
      return {
        found: false,
        path: safePath,
        omittedReason: 'too_large',
        byteCount: buffer.byteLength,
        untrusted: true
      };
    }

    const contentHash = createHash('sha256').update(buffer).digest('hex');
    return {
      found: true,
      path: safePath,
      sha: payload.sha,
      byteCount: buffer.byteLength,
      contentHash,
      content: buffer,
      untrusted: true
    };
  }

  private async fetchPaginatedTracker<TRaw, TItem>(
    params: ListTrackerMetadataParams,
    resourcePath: 'issues' | 'pulls',
    expectedPrefixSuffix: string,
    mapAndFilter: (raw: TRaw) => TItem | undefined,
    getNumber: (item: TItem) => number
  ): Promise<{
    readonly slug: string;
    readonly items: readonly TItem[];
    readonly truncated: boolean;
    readonly pagesFetched: number;
    readonly snapshotHash: string;
  }> {
    const { slug, owner, repo } = this.parseAndAuthorizeRepo(params.repositorySlug);
    const perPage = clampPositive(params.perPage, this.defaultPerPage, MAX_PER_PAGE_CAP);
    const maxPages = clampPositive(params.maxPages, this.defaultMaxPages, MAX_PAGES_CAP);
    const maxItems = clampPositive(params.maxItems, this.defaultMaxItems, MAX_ITEMS_CAP);
    const state = params.state ?? 'open';

    let nextUrl: URL | undefined = buildSameOriginRepoUrl(
      this.baseUrl,
      ['repos', owner, repo, resourcePath],
      {
        state,
        per_page: perPage,
        page: 1
      }
    );

    const expectedPrefix = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${expectedPrefixSuffix}`;
    const items: TItem[] = [];
    let pagesFetched = 0;
    let truncated = false;

    while (nextUrl && pagesFetched < maxPages && items.length < maxItems) {
      const { data, headers } = await this.getJson<readonly TRaw[]>(nextUrl);
      pagesFetched += 1;

      const pageRows = Array.isArray(data) ? data : [];
      for (const raw of pageRows) {
        const mapped = mapAndFilter(raw);
        if (!mapped) {
          continue;
        }
        if (items.length >= maxItems) {
          truncated = true;
          break;
        }
        items.push(mapped);
      }

      if (items.length >= maxItems) {
        const maybeNext = parseSafeNextLinkHeader(
          headers.get('link'),
          this.baseUrl,
          expectedPrefix
        );
        if (maybeNext) {
          truncated = true;
        }
        break;
      }

      nextUrl = parseSafeNextLinkHeader(headers.get('link'), this.baseUrl, expectedPrefix);
      if (nextUrl && pagesFetched >= maxPages) {
        truncated = true;
      }
    }

    const sortedForHash = [...items].sort((a, b) => getNumber(a) - getNumber(b));
    const snapshotHash = sha256Hex(JSON.stringify(sortedForHash));

    return {
      slug,
      items,
      truncated,
      pagesFetched,
      snapshotHash
    };
  }

  async listIssuesMetadata(
    params: ListTrackerMetadataParams
  ): Promise<TrackerMetadataSnapshot<RepositoryIssueMetadata>> {
    const result = await this.fetchPaginatedTracker<GitHubIssueApiItem, RepositoryIssueMetadata>(
      params,
      'issues',
      'issues',
      (raw) => {
        if ('pull_request' in raw && raw.pull_request !== undefined) {
          return undefined;
        }
        if (typeof raw.number !== 'number' || typeof raw.title !== 'string') {
          return undefined;
        }
        return {
          number: raw.number,
          title: raw.title,
          state: raw.state ?? 'unknown',
          labels: Array.isArray(raw.labels)
            ? raw.labels.map((l) => l.name).filter((n): n is string => typeof n === 'string')
            : [],
          ...(raw.user?.login ? { authorLogin: raw.user.login } : {}),
          htmlUrl: raw.html_url ?? '',
          updatedAt: raw.updated_at ?? '',
          createdAt: raw.created_at ?? '',
          untrusted: true
        };
      },
      (item) => item.number
    );

    return {
      repositorySlug: result.slug,
      mutable: true,
      snapshotKind: 'issues',
      capturedAt: now(),
      snapshotHash: result.snapshotHash,
      items: result.items,
      truncated: result.truncated,
      pagesFetched: result.pagesFetched,
      untrusted: true
    };
  }

  async listPullRequestsMetadata(
    params: ListTrackerMetadataParams
  ): Promise<TrackerMetadataSnapshot<RepositoryPullRequestMetadata>> {
    const result = await this.fetchPaginatedTracker<
      GitHubPullRequestApiItem,
      RepositoryPullRequestMetadata
    >(
      params,
      'pulls',
      'pulls',
      (raw) => {
        if (typeof raw.number !== 'number' || typeof raw.title !== 'string') {
          return undefined;
        }
        return {
          number: raw.number,
          title: raw.title,
          state: raw.state ?? 'unknown',
          draft: Boolean(raw.draft),
          ...(raw.head?.ref ? { headRef: raw.head.ref } : {}),
          ...(raw.base?.ref ? { baseRef: raw.base.ref } : {}),
          ...(raw.user?.login ? { authorLogin: raw.user.login } : {}),
          htmlUrl: raw.html_url ?? '',
          updatedAt: raw.updated_at ?? '',
          createdAt: raw.created_at ?? '',
          ...(raw.merged_at ? { mergedAt: raw.merged_at } : {}),
          untrusted: true
        };
      },
      (item) => item.number
    );

    return {
      repositorySlug: result.slug,
      mutable: true,
      snapshotKind: 'pull_requests',
      capturedAt: now(),
      snapshotHash: result.snapshotHash,
      items: result.items,
      truncated: result.truncated,
      pagesFetched: result.pagesFetched,
      untrusted: true
    };
  }
}

export function isRepositoryReaderError(err: unknown): err is RepositoryReaderError {
  return err instanceof RepositoryReaderError;
}
