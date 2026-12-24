import { createHash } from 'node:crypto';
import { createInstant } from '@solutions-studio/domain';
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
} from '../../src/application/ports/repository/IRepositoryReaderPort.js';

export interface FakeRepoConfig {
  readonly repositorySlug: string;
  readonly externalRepositoryId?: string;
  readonly defaultBranch?: string;
  readonly visibility?: 'public' | 'private' | 'unknown';
  readonly commitSha: string;
  readonly files?: Readonly<Record<string, string | Buffer>>;
  readonly issues?: readonly RepositoryIssueMetadata[];
  readonly pullRequests?: readonly RepositoryPullRequestMetadata[];
}

interface MutableRepoState {
  externalRepositoryId: string;
  defaultBranch: string;
  visibility: 'public' | 'private' | 'unknown';
  commitSha: string;
  filesByCommit: Map<string, Map<string, Buffer>>;
  issues: RepositoryIssueMetadata[];
  pullRequests: RepositoryPullRequestMetadata[];
}

function sha256Buffer(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

function blobSha(seed: string): string {
  return createHash('sha1').update(seed, 'utf8').digest('hex');
}

const DEFAULT_CAPTURED_AT = createInstant('2026-12-24T00:00:00.000Z');

/**
 * Deterministic in-memory IRepositoryReaderPort fake for cumulative exit-gate
 * and integration testing. Zero network calls.
 */
export class FakeRepositoryReader implements IRepositoryReaderPort {
  readonly provider = 'github' as const;
  private readonly repos = new Map<string, MutableRepoState>();
  readonly calls: string[] = [];

  constructor(configs: readonly FakeRepoConfig[] = []) {
    for (const cfg of configs) {
      this.configureRepository(cfg);
    }
  }

  configureRepository(config: FakeRepoConfig): void {
    const key = config.repositorySlug.toLowerCase();
    const fileMap = new Map<string, Buffer>();
    if (config.files) {
      for (const [filePath, content] of Object.entries(config.files)) {
        fileMap.set(
          filePath,
          Buffer.isBuffer(content) ? Buffer.from(content) : Buffer.from(content, 'utf8')
        );
      }
    }
    const filesByCommit = new Map<string, Map<string, Buffer>>();
    filesByCommit.set(config.commitSha, fileMap);
    this.repos.set(key, {
      externalRepositoryId:
        config.externalRepositoryId ?? `fake-repo-${key.replace(/[^a-z0-9]/g, '-')}`,
      defaultBranch: config.defaultBranch ?? 'main',
      visibility: config.visibility ?? 'private',
      commitSha: config.commitSha,
      filesByCommit,
      issues: [...(config.issues ?? [])],
      pullRequests: [...(config.pullRequests ?? [])]
    });
  }

  private getRepo(repositorySlug: string): MutableRepoState {
    const repo = this.repos.get(repositorySlug.toLowerCase());
    if (!repo) {
      throw new Error(`FakeRepositoryReader: repository '${repositorySlug}' is not configured`);
    }
    return repo;
  }

  private getCommitFiles(repo: MutableRepoState, commitSha: string): Map<string, Buffer> {
    return repo.filesByCommit.get(commitSha) ?? new Map();
  }

  /**
   * Advances the repository's HEAD commit SHA, cloning the previous commit's file tree
   * and optionally applying file additions/mutations/removals.
   */
  advanceCommit(
    repositorySlug: string,
    nextCommitSha: string,
    patch?: {
      readonly upsert?: Readonly<Record<string, string | Buffer>>;
      readonly remove?: readonly string[];
    }
  ): void {
    const repo = this.getRepo(repositorySlug);
    const prevFiles = this.getCommitFiles(repo, repo.commitSha);
    const nextFiles = new Map<string, Buffer>(prevFiles);
    if (patch?.remove) {
      for (const p of patch.remove) {
        nextFiles.delete(p);
      }
    }
    if (patch?.upsert) {
      for (const [p, content] of Object.entries(patch.upsert)) {
        nextFiles.set(
          p,
          Buffer.isBuffer(content) ? Buffer.from(content) : Buffer.from(content, 'utf8')
        );
      }
    }
    repo.commitSha = nextCommitSha;
    repo.filesByCommit.set(nextCommitSha, nextFiles);
  }

  mutateFile(
    repositorySlug: string,
    filePath: string,
    content: string | Buffer,
    commitSha?: string
  ): void {
    const repo = this.getRepo(repositorySlug);
    const targetSha = commitSha ?? repo.commitSha;
    const files = this.getCommitFiles(repo, targetSha);
    const cloned = new Map(files);
    cloned.set(
      filePath,
      Buffer.isBuffer(content) ? Buffer.from(content) : Buffer.from(content, 'utf8')
    );
    repo.filesByCommit.set(targetSha, cloned);
  }

  removeFile(repositorySlug: string, filePath: string, commitSha?: string): void {
    const repo = this.getRepo(repositorySlug);
    const targetSha = commitSha ?? repo.commitSha;
    const files = this.getCommitFiles(repo, targetSha);
    const cloned = new Map(files);
    cloned.delete(filePath);
    repo.filesByCommit.set(targetSha, cloned);
  }

  async verifyRepository(params: VerifyRepositoryParams): Promise<VerifiedRepositoryMetadata> {
    this.calls.push(`verifyRepository:${params.repositorySlug}`);
    const repo = this.getRepo(params.repositorySlug);
    return {
      provider: 'github',
      repositorySlug: params.repositorySlug,
      externalRepositoryId: repo.externalRepositoryId,
      defaultBranch: params.expectedDefaultBranch ?? repo.defaultBranch,
      visibility: repo.visibility,
      commitSha: repo.commitSha,
      verifiedAt: DEFAULT_CAPTURED_AT
    };
  }

  async resolveCommitSha(params: ResolveCommitShaParams): Promise<ResolvedCommitRef> {
    this.calls.push(`resolveCommitSha:${params.repositorySlug}:${params.ref}`);
    const repo = this.getRepo(params.repositorySlug);
    return {
      repositorySlug: params.repositorySlug,
      ref: params.ref,
      commitSha: repo.commitSha,
      resolvedAt: DEFAULT_CAPTURED_AT
    };
  }

  async listTreeAtCommit(params: ListTreeAtCommitParams): Promise<RepositoryTreeSnapshot> {
    this.calls.push(`listTreeAtCommit:${params.repositorySlug}:${params.commitSha}`);
    const repo = this.getRepo(params.repositorySlug);
    const files = this.getCommitFiles(repo, params.commitSha);
    const entries: RepositoryTreeEntry[] = [];
    for (const [filePath, buf] of files.entries()) {
      if (params.pathPrefix && !filePath.startsWith(params.pathPrefix)) {
        continue;
      }
      entries.push({
        path: filePath,
        type: 'blob',
        size: buf.byteLength,
        sha: blobSha(`${params.commitSha}:${filePath}`)
      });
    }
    const maxEntries = params.maxEntries ?? entries.length;
    const truncated = entries.length > maxEntries;
    return {
      repositorySlug: params.repositorySlug,
      commitSha: params.commitSha,
      entries: entries.slice(0, maxEntries),
      truncated,
      omittedSecretPaths: 0,
      capturedAt: DEFAULT_CAPTURED_AT
    };
  }

  async readFilesAtCommit(params: ReadFilesAtCommitParams): Promise<RepositoryFilesSnapshot> {
    this.calls.push(`readFilesAtCommit:${params.repositorySlug}:${params.commitSha}`);
    const repo = this.getRepo(params.repositorySlug);
    const filesMap = this.getCommitFiles(repo, params.commitSha);
    const files: RepositoryFileContent[] = [];
    const omitted: RepositoryOmittedFile[] = [];
    let totalBytesRead = 0;
    const maxFile = params.maxFileBytes ?? 131072;
    const maxTotal = params.maxTotalBytes ?? 1048576;

    for (const p of params.paths) {
      const buf = filesMap.get(p);
      if (!buf) {
        omitted.push({ path: p, reason: 'not_found' });
        continue;
      }
      if (buf.byteLength > maxFile) {
        omitted.push({ path: p, reason: 'too_large' });
        continue;
      }
      if (totalBytesRead + buf.byteLength > maxTotal) {
        omitted.push({ path: p, reason: 'budget_exceeded' });
        continue;
      }
      totalBytesRead += buf.byteLength;
      files.push({
        path: p,
        sha: blobSha(`${params.commitSha}:${p}`),
        byteCount: buf.byteLength,
        contentHash: sha256Buffer(buf),
        content: buf.toString('utf8'),
        untrusted: true
      });
    }

    return {
      repositorySlug: params.repositorySlug,
      commitSha: params.commitSha,
      files,
      omitted,
      totalBytesRead,
      capturedAt: DEFAULT_CAPTURED_AT
    };
  }

  async readBinaryFileAtCommit(
    params: ReadBinaryFileAtCommitParams
  ): Promise<RepositoryBinaryFileResult> {
    this.calls.push(
      `readBinaryFileAtCommit:${params.repositorySlug}:${params.commitSha}:${params.path}`
    );
    const repo = this.getRepo(params.repositorySlug);
    const filesMap = this.getCommitFiles(repo, params.commitSha);
    const buf = filesMap.get(params.path);
    if (!buf) {
      return {
        found: false,
        path: params.path,
        omittedReason: 'not_found',
        untrusted: true
      };
    }
    const maxBytes = params.maxBytes ?? 5 * 1024 * 1024;
    if (buf.byteLength > maxBytes) {
      return {
        found: false,
        path: params.path,
        byteCount: buf.byteLength,
        omittedReason: 'too_large',
        untrusted: true
      };
    }
    return {
      found: true,
      path: params.path,
      sha: blobSha(`${params.commitSha}:${params.path}`),
      byteCount: buf.byteLength,
      contentHash: sha256Buffer(buf),
      content: Buffer.from(buf),
      untrusted: true
    };
  }

  async listIssuesMetadata(
    params: ListTrackerMetadataParams
  ): Promise<TrackerMetadataSnapshot<RepositoryIssueMetadata>> {
    this.calls.push(`listIssuesMetadata:${params.repositorySlug}`);
    const repo = this.getRepo(params.repositorySlug);
    const items = repo.issues.slice(0, params.maxItems ?? 50);
    return {
      repositorySlug: params.repositorySlug,
      mutable: true,
      snapshotKind: 'issues',
      capturedAt: DEFAULT_CAPTURED_AT,
      snapshotHash: createHash('sha256').update(JSON.stringify(items)).digest('hex'),
      items,
      truncated: repo.issues.length > items.length,
      pagesFetched: 1,
      untrusted: true
    };
  }

  async listPullRequestsMetadata(
    params: ListTrackerMetadataParams
  ): Promise<TrackerMetadataSnapshot<RepositoryPullRequestMetadata>> {
    this.calls.push(`listPullRequestsMetadata:${params.repositorySlug}`);
    const repo = this.getRepo(params.repositorySlug);
    const items = repo.pullRequests.slice(0, params.maxItems ?? 50);
    return {
      repositorySlug: params.repositorySlug,
      mutable: true,
      snapshotKind: 'pull_requests',
      capturedAt: DEFAULT_CAPTURED_AT,
      snapshotHash: createHash('sha256').update(JSON.stringify(items)).digest('hex'),
      items,
      truncated: repo.pullRequests.length > items.length,
      pagesFetched: 1,
      untrusted: true
    };
  }
}
