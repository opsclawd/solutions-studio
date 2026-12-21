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

const REPOSITORY_SLUG_REGEX = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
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

export interface RegisteredRepository {
  readonly id: RegisteredRepositoryId;
  readonly productId: ProductId;
  readonly provider: RepositoryProvider;
  readonly repositorySlug: string;
  readonly defaultBranch?: string;
  readonly accessMode: 'read-only';
  readonly status: RegisteredRepositoryStatus;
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
  readonly defaultBranch?: string;
  readonly accessMode?: 'read-only';
  readonly status?: RegisteredRepositoryStatus;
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

  const status = params.status ?? 'ACTIVE';
  if (!REGISTERED_REPOSITORY_STATUSES.includes(status)) {
    throw new DomainError(`Invalid RegisteredRepositoryStatus: '${String(status)}'`);
  }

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
    ...(defaultBranch !== undefined ? { defaultBranch } : {}),
    accessMode: 'read-only',
    status,
    registeredAt,
    registeredBy,
    ...(archivedAt !== undefined ? { archivedAt } : {}),
    ...(archivedBy !== undefined ? { archivedBy } : {}),
    ...(archiveRationale !== undefined ? { archiveRationale } : {})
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
