import type { ActorId, Instant } from '../requirements/ids.js';
import { createActorId, now } from '../requirements/ids.js';
import { DomainError } from '../requirements/errors.js';
import type { ProductId, RegisteredRepositoryId } from './ids.js';
import { createProductId, createRegisteredRepositoryId } from './ids.js';
import { isReservedLegacyProductId } from './Scope.js';
import type { Product } from './Product.js';
import { assertProductCanInitiateWork } from './Product.js';
import {
  ArchivedScopeMutationError,
  CrossScopeOwnershipError,
  LegacyScopeAssignmentError
} from './errors.js';

export const REPOSITORY_PROVIDERS = ['github', 'gitlab', 'bitbucket', 'local', 'other'] as const;
export type RepositoryProvider = (typeof REPOSITORY_PROVIDERS)[number];

export const REGISTERED_REPOSITORY_STATUSES = ['ACTIVE', 'ARCHIVED'] as const;
export type RegisteredRepositoryStatus = (typeof REGISTERED_REPOSITORY_STATUSES)[number];

export const REPOSITORY_REFRESH_STATUSES = ['PENDING', 'VERIFIED', 'FAILED', 'STALE'] as const;
export type RepositoryRefreshStatus = (typeof REPOSITORY_REFRESH_STATUSES)[number];

export const REPOSITORY_VISIBILITIES = ['public', 'private', 'unknown'] as const;
export type RepositoryVisibility = (typeof REPOSITORY_VISIBILITIES)[number];

const REPOSITORY_SLUG_REGEX = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const COMMIT_SHA_REGEX = /^[a-f0-9]{40}$/;
const SHA256_LOWERCASE_REGEX = /^[a-f0-9]{64}$/;
// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;
const WHITESPACE_REGEX = /\s/;

export function validateRepositorySlug(slug: string): string {
  if (typeof slug !== 'string' || slug.trim().length === 0) {
    throw new DomainError('Repository slug must be a non-empty owner/repo string');
  }
  const trimmed = slug.trim();
  if (CONTROL_CHAR_REGEX.test(trimmed) || WHITESPACE_REGEX.test(trimmed)) {
    throw new DomainError('Repository slug must not contain whitespace or control characters');
  }
  if (trimmed.includes('://') || trimmed.includes('@') || trimmed.includes('..')) {
    throw new DomainError(
      `Repository slug '${trimmed}' must use owner/repo format without URLs, credentials, or '..'`
    );
  }
  if (!REPOSITORY_SLUG_REGEX.test(trimmed)) {
    throw new DomainError(`Repository slug '${trimmed}' must match strict 'owner/repo' syntax`);
  }
  const [owner, repo] = trimmed.split('/');
  if (owner === '.' || owner === '..' || repo === '.' || repo === '..') {
    throw new DomainError(`Repository slug '${trimmed}' contains invalid path segment`);
  }
  return trimmed;
}

export function validateBranchName(branch: string): string {
  if (typeof branch !== 'string' || branch.trim().length === 0) {
    throw new DomainError('Default branch must be a non-empty string if provided');
  }
  const trimmed = branch.trim();
  if (
    CONTROL_CHAR_REGEX.test(trimmed) ||
    WHITESPACE_REGEX.test(trimmed) ||
    trimmed.includes('..')
  ) {
    throw new DomainError(
      `Default branch '${trimmed}' must not contain whitespace, control characters, or '..'`
    );
  }
  return trimmed;
}

export function validateCommitSha(sha: string): string {
  if (typeof sha !== 'string') {
    throw new DomainError('Commit SHA must be a 40-character lowercase hex string');
  }
  const trimmed = sha.trim();
  if (!COMMIT_SHA_REGEX.test(trimmed)) {
    throw new DomainError(
      `Commit SHA '${trimmed}' must be a 40-character lowercase hexadecimal string`
    );
  }
  return trimmed;
}

function validateOptionalSha256(hash: string | undefined, fieldName: string): string | undefined {
  if (hash === undefined) {
    return undefined;
  }
  if (typeof hash !== 'string' || !SHA256_LOWERCASE_REGEX.test(hash.trim())) {
    throw new DomainError(`${fieldName} must be a 64-character lowercase SHA-256 hex string`);
  }
  return hash.trim();
}

export interface RegisteredRepository {
  readonly id: RegisteredRepositoryId;
  readonly productId: ProductId;
  readonly provider: RepositoryProvider;
  readonly repositorySlug: string;
  readonly externalRepositoryId?: string;
  readonly defaultBranch?: string;
  readonly visibility?: RepositoryVisibility;
  readonly accessMode: 'read-only';
  readonly status: RegisteredRepositoryStatus;
  readonly refreshStatus?: RepositoryRefreshStatus;
  readonly lastVerifiedAt?: Instant;
  readonly lastRefreshedAt?: Instant;
  readonly lastVerifiedCommitSha?: string;
  readonly lastObservedCommitSha?: string;
  readonly lastObservedIssuesSnapshotHash?: string;
  readonly lastObservedPullRequestsSnapshotHash?: string;
  readonly lastStalenessCheckedAt?: Instant;
  readonly lastRefreshErrorCode?: string;
  readonly lastRefreshErrorMessage?: string;
  readonly registeredAt: Instant;
  readonly registeredBy: ActorId;
  readonly archivedAt?: Instant;
  readonly archivedBy?: ActorId;
  readonly archiveRationale?: string;
}

export interface CreateRegisteredRepositoryParams {
  readonly id: RegisteredRepositoryId | string;
  readonly productId: ProductId | string;
  readonly provider: RepositoryProvider;
  readonly repositorySlug: string;
  readonly externalRepositoryId?: string;
  readonly defaultBranch?: string;
  readonly visibility?: RepositoryVisibility;
  readonly accessMode?: 'read-only';
  readonly status?: RegisteredRepositoryStatus;
  readonly refreshStatus?: RepositoryRefreshStatus;
  readonly lastVerifiedAt?: Instant;
  readonly lastRefreshedAt?: Instant;
  readonly lastVerifiedCommitSha?: string;
  readonly lastObservedCommitSha?: string;
  readonly lastObservedIssuesSnapshotHash?: string;
  readonly lastObservedPullRequestsSnapshotHash?: string;
  readonly lastStalenessCheckedAt?: Instant;
  readonly lastRefreshErrorCode?: string;
  readonly lastRefreshErrorMessage?: string;
  readonly registeredAt?: Instant;
  readonly registeredBy: ActorId | string;
  readonly archivedAt?: Instant;
  readonly archivedBy?: ActorId | string;
  readonly archiveRationale?: string;
}

export function createRegisteredRepository(
  params: CreateRegisteredRepositoryParams,
  owningProduct?: Product
): RegisteredRepository {
  const id = createRegisteredRepositoryId(params.id);
  const productId = createProductId(params.productId);

  if (isReservedLegacyProductId(productId)) {
    throw new LegacyScopeAssignmentError(
      'Cannot register a repository under the reserved legacy product'
    );
  }

  if (owningProduct !== undefined) {
    if (owningProduct.id !== productId) {
      throw new CrossScopeOwnershipError(
        `Cannot register repository '${id}' for product '${productId}' using product '${owningProduct.id}'`
      );
    }
    assertProductCanInitiateWork(owningProduct, 'register repository');
  }

  if (!REPOSITORY_PROVIDERS.includes(params.provider)) {
    throw new DomainError(`Invalid RepositoryProvider: '${String(params.provider)}'`);
  }

  if (params.accessMode !== undefined && params.accessMode !== 'read-only') {
    throw new DomainError(
      `RegisteredRepository accessMode must be 'read-only', received '${String(params.accessMode)}'`
    );
  }

  const repositorySlug = validateRepositorySlug(params.repositorySlug);
  const defaultBranch =
    params.defaultBranch !== undefined ? validateBranchName(params.defaultBranch) : undefined;

  const externalRepositoryId =
    params.externalRepositoryId !== undefined && params.externalRepositoryId.trim().length > 0
      ? params.externalRepositoryId.trim()
      : undefined;
  if (externalRepositoryId !== undefined && CONTROL_CHAR_REGEX.test(externalRepositoryId)) {
    throw new DomainError('externalRepositoryId must not contain control characters');
  }

  const visibility = params.visibility;
  if (visibility !== undefined && !REPOSITORY_VISIBILITIES.includes(visibility)) {
    throw new DomainError(`Invalid RepositoryVisibility: '${String(visibility)}'`);
  }

  const status = params.status ?? 'ACTIVE';
  if (!REGISTERED_REPOSITORY_STATUSES.includes(status)) {
    throw new DomainError(`Invalid RegisteredRepositoryStatus: '${String(status)}'`);
  }

  const refreshStatus = params.refreshStatus ?? 'PENDING';
  if (!REPOSITORY_REFRESH_STATUSES.includes(refreshStatus)) {
    throw new DomainError(`Invalid RepositoryRefreshStatus: '${String(refreshStatus)}'`);
  }

  const lastVerifiedCommitSha =
    params.lastVerifiedCommitSha !== undefined
      ? validateCommitSha(params.lastVerifiedCommitSha)
      : undefined;

  const lastObservedCommitSha =
    params.lastObservedCommitSha !== undefined
      ? validateCommitSha(params.lastObservedCommitSha)
      : undefined;

  const lastObservedIssuesSnapshotHash = validateOptionalSha256(
    params.lastObservedIssuesSnapshotHash,
    'lastObservedIssuesSnapshotHash'
  );

  const lastObservedPullRequestsSnapshotHash = validateOptionalSha256(
    params.lastObservedPullRequestsSnapshotHash,
    'lastObservedPullRequestsSnapshotHash'
  );

  const lastRefreshErrorCode =
    params.lastRefreshErrorCode !== undefined && params.lastRefreshErrorCode.trim().length > 0
      ? params.lastRefreshErrorCode.trim()
      : undefined;

  const lastRefreshErrorMessage =
    params.lastRefreshErrorMessage !== undefined && params.lastRefreshErrorMessage.trim().length > 0
      ? params.lastRefreshErrorMessage.trim()
      : undefined;

  const registeredBy = createActorId(params.registeredBy);
  const registeredAt = params.registeredAt ?? now();

  let archivedAt: Instant | undefined;
  let archivedBy: ActorId | undefined;
  let archiveRationale: string | undefined;

  if (status === 'ARCHIVED') {
    if (!params.archivedAt) {
      throw new DomainError('Archived repository must specify archivedAt');
    }
    if (!params.archivedBy) {
      throw new DomainError('Archived repository must specify archivedBy');
    }
    archivedAt = params.archivedAt;
    archivedBy = createActorId(params.archivedBy);
    archiveRationale =
      params.archiveRationale !== undefined && params.archiveRationale.trim().length > 0
        ? params.archiveRationale.trim()
        : undefined;
  } else if (params.archivedAt !== undefined || params.archivedBy !== undefined) {
    throw new DomainError('ACTIVE repository cannot specify archivedAt or archivedBy');
  }

  return Object.freeze({
    id,
    productId,
    provider: params.provider,
    repositorySlug,
    ...(externalRepositoryId !== undefined ? { externalRepositoryId } : {}),
    ...(defaultBranch !== undefined ? { defaultBranch } : {}),
    ...(visibility !== undefined ? { visibility } : {}),
    accessMode: 'read-only',
    status,
    refreshStatus,
    ...(params.lastVerifiedAt !== undefined ? { lastVerifiedAt: params.lastVerifiedAt } : {}),
    ...(params.lastRefreshedAt !== undefined ? { lastRefreshedAt: params.lastRefreshedAt } : {}),
    ...(lastVerifiedCommitSha !== undefined ? { lastVerifiedCommitSha } : {}),
    ...(lastObservedCommitSha !== undefined ? { lastObservedCommitSha } : {}),
    ...(lastObservedIssuesSnapshotHash !== undefined ? { lastObservedIssuesSnapshotHash } : {}),
    ...(lastObservedPullRequestsSnapshotHash !== undefined
      ? { lastObservedPullRequestsSnapshotHash }
      : {}),
    ...(params.lastStalenessCheckedAt !== undefined
      ? { lastStalenessCheckedAt: params.lastStalenessCheckedAt }
      : {}),
    ...(lastRefreshErrorCode !== undefined ? { lastRefreshErrorCode } : {}),
    ...(lastRefreshErrorMessage !== undefined ? { lastRefreshErrorMessage } : {}),
    registeredAt,
    registeredBy,
    ...(archivedAt !== undefined ? { archivedAt } : {}),
    ...(archivedBy !== undefined ? { archivedBy } : {}),
    ...(archiveRationale !== undefined ? { archiveRationale } : {})
  });
}

export function recordRepositoryVerificationSuccess(
  repository: RegisteredRepository,
  params: {
    readonly externalRepositoryId: string;
    readonly defaultBranch: string;
    readonly visibility: RepositoryVisibility;
    readonly commitSha: string;
    readonly verifiedAt?: Instant;
  }
): RegisteredRepository {
  if (repository.status === 'ARCHIVED') {
    throw new ArchivedScopeMutationError('repository', repository.id, 'verify');
  }
  const externalRepositoryId = params.externalRepositoryId.trim();
  if (externalRepositoryId.length === 0 || CONTROL_CHAR_REGEX.test(externalRepositoryId)) {
    throw new DomainError(
      'externalRepositoryId must be a non-empty string without control characters'
    );
  }
  if (!REPOSITORY_VISIBILITIES.includes(params.visibility)) {
    throw new DomainError(`Invalid RepositoryVisibility: '${String(params.visibility)}'`);
  }
  const defaultBranch = validateBranchName(params.defaultBranch);
  const lastVerifiedCommitSha = validateCommitSha(params.commitSha);
  const verifiedAt = params.verifiedAt ?? now();

  return Object.freeze({
    ...repository,
    externalRepositoryId,
    defaultBranch,
    visibility: params.visibility,
    refreshStatus: 'VERIFIED',
    lastVerifiedAt: verifiedAt,
    lastRefreshedAt: verifiedAt,
    lastVerifiedCommitSha,
    lastObservedCommitSha: undefined,
    lastObservedIssuesSnapshotHash: undefined,
    lastObservedPullRequestsSnapshotHash: undefined,
    lastStalenessCheckedAt: undefined,
    lastRefreshErrorCode: undefined,
    lastRefreshErrorMessage: undefined
  });
}

export function recordRepositoryVerificationFailure(
  repository: RegisteredRepository,
  params: {
    readonly errorCode: string;
    readonly errorMessage: string;
    readonly failedAt?: Instant;
  }
): RegisteredRepository {
  if (repository.status === 'ARCHIVED') {
    throw new ArchivedScopeMutationError(
      'repository',
      repository.id,
      'record verification failure'
    );
  }
  const errorCode = params.errorCode.trim();
  const errorMessage = params.errorMessage.trim();
  if (errorCode.length === 0) {
    throw new DomainError('Verification failure errorCode must be non-empty');
  }
  if (errorMessage.length === 0) {
    throw new DomainError('Verification failure errorMessage must be non-empty');
  }
  const failedAt = params.failedAt ?? now();

  return Object.freeze({
    ...repository,
    refreshStatus: 'FAILED',
    lastRefreshedAt: failedAt,
    lastRefreshErrorCode: errorCode,
    lastRefreshErrorMessage: errorMessage
  });
}

export function markRepositoryRefreshStale(
  repository: RegisteredRepository,
  options?: {
    readonly markedAt?: Instant;
    readonly observedCommitSha?: string;
    readonly observedIssuesSnapshotHash?: string;
    readonly observedPullRequestsSnapshotHash?: string;
  }
): RegisteredRepository {
  if (repository.status === 'ARCHIVED') {
    throw new ArchivedScopeMutationError('repository', repository.id, 'mark stale');
  }
  const checkedAt = options?.markedAt ?? now();
  const observedCommitSha =
    options?.observedCommitSha !== undefined
      ? validateCommitSha(options.observedCommitSha)
      : repository.lastObservedCommitSha;
  const observedIssuesSnapshotHash =
    options?.observedIssuesSnapshotHash !== undefined
      ? validateOptionalSha256(options.observedIssuesSnapshotHash, 'observedIssuesSnapshotHash')
      : repository.lastObservedIssuesSnapshotHash;
  const observedPullRequestsSnapshotHash =
    options?.observedPullRequestsSnapshotHash !== undefined
      ? validateOptionalSha256(
          options.observedPullRequestsSnapshotHash,
          'observedPullRequestsSnapshotHash'
        )
      : repository.lastObservedPullRequestsSnapshotHash;

  return Object.freeze({
    ...repository,
    refreshStatus: 'STALE',
    lastRefreshedAt: options?.markedAt ?? repository.lastRefreshedAt ?? checkedAt,
    lastStalenessCheckedAt: checkedAt,
    ...(observedCommitSha !== undefined ? { lastObservedCommitSha: observedCommitSha } : {}),
    ...(observedIssuesSnapshotHash !== undefined
      ? { lastObservedIssuesSnapshotHash: observedIssuesSnapshotHash }
      : {}),
    ...(observedPullRequestsSnapshotHash !== undefined
      ? { lastObservedPullRequestsSnapshotHash: observedPullRequestsSnapshotHash }
      : {})
  });
}

export function archiveRegisteredRepository(
  repository: RegisteredRepository,
  params: {
    readonly archivedBy: ActorId | string;
    readonly archivedAt?: Instant;
    readonly rationale?: string;
  }
): RegisteredRepository {
  if (repository.status === 'ARCHIVED') {
    throw new ArchivedScopeMutationError('repository', repository.id, 'archive');
  }
  const archivedBy = createActorId(params.archivedBy);
  const archivedAt = params.archivedAt ?? now();
  const archiveRationale =
    params.rationale !== undefined && params.rationale.trim().length > 0
      ? params.rationale.trim()
      : undefined;

  return Object.freeze({
    ...repository,
    status: 'ARCHIVED',
    archivedAt,
    archivedBy,
    ...(archiveRationale !== undefined ? { archiveRationale } : {})
  });
}

export function assertRepositoryBelongsToProduct(
  repository: RegisteredRepository,
  productId: ProductId
): void {
  if (repository.productId !== productId) {
    throw new CrossScopeOwnershipError(
      `Repository '${repository.id}' belongs to product '${repository.productId}', not '${productId}'`
    );
  }
}
