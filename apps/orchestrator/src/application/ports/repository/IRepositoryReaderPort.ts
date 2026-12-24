import type { Instant, RepositoryProvider, RepositoryVisibility } from '@solutions-studio/domain';

export interface VerifyRepositoryParams {
  readonly repositorySlug: string;
  readonly expectedDefaultBranch?: string;
}

export interface VerifiedRepositoryMetadata {
  readonly provider: RepositoryProvider;
  readonly repositorySlug: string;
  readonly externalRepositoryId: string;
  readonly defaultBranch: string;
  readonly visibility: RepositoryVisibility;
  readonly commitSha: string;
  readonly verifiedAt: Instant;
}

export interface ResolveCommitShaParams {
  readonly repositorySlug: string;
  readonly ref: string;
}

export interface ResolvedCommitRef {
  readonly repositorySlug: string;
  readonly ref: string;
  readonly commitSha: string;
  readonly resolvedAt: Instant;
}

export interface ListTreeAtCommitParams {
  readonly repositorySlug: string;
  readonly commitSha: string;
  readonly pathPrefix?: string;
  readonly maxEntries?: number;
}

export interface RepositoryTreeEntry {
  readonly path: string;
  readonly type: 'blob' | 'tree';
  readonly size?: number;
  readonly sha: string;
}

export interface RepositoryTreeSnapshot {
  readonly repositorySlug: string;
  readonly commitSha: string;
  readonly entries: readonly RepositoryTreeEntry[];
  readonly truncated: boolean;
  readonly omittedSecretPaths: number;
  readonly capturedAt: Instant;
}

export interface ReadFilesAtCommitParams {
  readonly repositorySlug: string;
  readonly commitSha: string;
  readonly paths: readonly string[];
  readonly maxFileBytes?: number;
  readonly maxTotalBytes?: number;
}

export interface RepositoryFileContent {
  readonly path: string;
  readonly sha: string;
  readonly byteCount: number;
  readonly contentHash: string;
  readonly content: string;
  readonly untrusted: true;
}

export interface RepositoryOmittedFile {
  readonly path: string;
  readonly reason:
    'too_large' | 'budget_exceeded' | 'binary_or_non_utf8' | 'not_found' | 'secret_path_blocked';
}

export interface RepositoryFilesSnapshot {
  readonly repositorySlug: string;
  readonly commitSha: string;
  readonly files: readonly RepositoryFileContent[];
  readonly omitted: readonly RepositoryOmittedFile[];
  readonly totalBytesRead: number;
  readonly capturedAt: Instant;
}

export interface ListTrackerMetadataParams {
  readonly repositorySlug: string;
  readonly state?: 'open' | 'closed' | 'all';
  readonly perPage?: number;
  readonly maxPages?: number;
  readonly maxItems?: number;
}

export interface RepositoryIssueMetadata {
  readonly number: number;
  readonly title: string;
  readonly state: string;
  readonly labels: readonly string[];
  readonly authorLogin?: string;
  readonly htmlUrl: string;
  readonly updatedAt: string;
  readonly createdAt: string;
  readonly untrusted: true;
}

export interface RepositoryPullRequestMetadata {
  readonly number: number;
  readonly title: string;
  readonly state: string;
  readonly draft: boolean;
  readonly headRef?: string;
  readonly baseRef?: string;
  readonly authorLogin?: string;
  readonly htmlUrl: string;
  readonly updatedAt: string;
  readonly createdAt: string;
  readonly mergedAt?: string;
  readonly untrusted: true;
}

export interface TrackerMetadataSnapshot<TItem> {
  readonly repositorySlug: string;
  readonly mutable: true;
  readonly snapshotKind: 'issues' | 'pull_requests';
  readonly capturedAt: Instant;
  readonly snapshotHash: string;
  readonly items: readonly TItem[];
  readonly truncated: boolean;
  readonly pagesFetched: number;
  readonly untrusted: true;
}

export interface ReadBinaryFileAtCommitParams {
  readonly repositorySlug: string;
  readonly commitSha: string;
  readonly path: string;
  readonly maxBytes?: number;
}

export interface RepositoryBinaryFileResult {
  readonly found: boolean;
  readonly path: string;
  readonly sha?: string;
  readonly byteCount?: number;
  readonly contentHash?: string;
  readonly content?: Buffer;
  readonly omittedReason?: 'not_found' | 'too_large' | 'secret_path_blocked';
  readonly untrusted: true;
}

export interface IRepositoryReaderPort {
  readonly provider: RepositoryProvider;
  verifyRepository(params: VerifyRepositoryParams): Promise<VerifiedRepositoryMetadata>;
  resolveCommitSha(params: ResolveCommitShaParams): Promise<ResolvedCommitRef>;
  listTreeAtCommit(params: ListTreeAtCommitParams): Promise<RepositoryTreeSnapshot>;
  readFilesAtCommit(params: ReadFilesAtCommitParams): Promise<RepositoryFilesSnapshot>;
  readBinaryFileAtCommit(params: ReadBinaryFileAtCommitParams): Promise<RepositoryBinaryFileResult>;
  listIssuesMetadata(
    params: ListTrackerMetadataParams
  ): Promise<TrackerMetadataSnapshot<RepositoryIssueMetadata>>;
  listPullRequestsMetadata(
    params: ListTrackerMetadataParams
  ): Promise<TrackerMetadataSnapshot<RepositoryPullRequestMetadata>>;
}
