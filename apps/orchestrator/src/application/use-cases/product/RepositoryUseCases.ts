import { randomUUID } from 'node:crypto';
import {
  ArchivedScopeMutationError,
  CrossScopeOwnershipError,
  archiveRegisteredRepository,
  assertProductCanInitiateWork,
  createProductId,
  createRegisteredRepository,
  createRegisteredRepositoryId,
  recordRepositoryVerificationFailure,
  recordRepositoryVerificationSuccess,
  validateRepositorySlug,
  type ActorId,
  type Instant,
  type ProductId,
  type RegisteredRepository,
  type RegisteredRepositoryId,
  type RepositoryProvider
} from '@solutions-studio/domain';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import { redactSensitiveText } from '../../ports/observability/RedactionUtils.js';
import type {
  IRepositoryReaderPort,
  VerifiedRepositoryMetadata
} from '../../ports/repository/IRepositoryReaderPort.js';
import { RepositoryReaderError } from '../../ports/repository/RepositoryReaderErrors.js';
import { UnknownProductError } from './ProductErrors.js';
import {
  DuplicateRegisteredRepositoryError,
  RepositoryIdentityMismatchError,
  UnknownRepositoryError,
  UnsupportedRepositoryProviderError
} from './RepositoryErrors.js';

export interface IRepositoryReaderResolver {
  getReader(provider: RepositoryProvider): IRepositoryReaderPort | undefined;
}

export interface RegisterRepositoryInput {
  readonly id?: RegisteredRepositoryId | string;
  readonly productId: ProductId | string;
  readonly provider: RepositoryProvider;
  readonly repositorySlug: string;
  readonly defaultBranch?: string;
  readonly registeredBy: ActorId | string;
  readonly registeredAt?: Instant;
}

export interface RegisterRepositoryResult {
  readonly repository: RegisteredRepository;
  readonly verification: VerifiedRepositoryMetadata;
}

export interface VerifyRepositoryInput {
  readonly productId: ProductId | string;
  readonly repositoryId: RegisteredRepositoryId | string;
}

export interface RemoveRepositoryInput {
  readonly productId: ProductId | string;
  readonly repositoryId: RegisteredRepositoryId | string;
  readonly archivedBy: ActorId | string;
  readonly archivedAt?: Instant;
  readonly rationale?: string;
}

export class RegisterRepositoryUseCase {
  constructor(
    private readonly repository: IRequirementsRepository,
    private readonly readerResolver: IRepositoryReaderResolver
  ) {}

  async execute(input: RegisterRepositoryInput): Promise<RegisterRepositoryResult> {
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    assertProductCanInitiateWork(product, 'register repository');

    const slug = validateRepositorySlug(input.repositorySlug);
    const reader = this.readerResolver.getReader(input.provider);
    if (!reader) {
      throw new UnsupportedRepositoryProviderError(input.provider);
    }

    const existingActive = await this.repository.getRegisteredRepositoryBySlug(
      productId,
      input.provider,
      slug
    );
    if (existingActive) {
      throw new DuplicateRegisteredRepositoryError(productId, input.provider, slug);
    }

    const verification = await reader.verifyRepository({
      repositorySlug: slug,
      expectedDefaultBranch: input.defaultBranch
    });

    const id = input.id
      ? createRegisteredRepositoryId(input.id)
      : createRegisteredRepositoryId(`repo-${randomUUID()}`);

    const registered = createRegisteredRepository(
      {
        id,
        productId,
        provider: input.provider,
        repositorySlug: verification.repositorySlug,
        externalRepositoryId: verification.externalRepositoryId,
        defaultBranch: verification.defaultBranch,
        visibility: verification.visibility,
        accessMode: 'read-only',
        status: 'ACTIVE',
        refreshStatus: 'VERIFIED',
        lastVerifiedAt: verification.verifiedAt,
        lastRefreshedAt: verification.verifiedAt,
        lastVerifiedCommitSha: verification.commitSha,
        registeredBy: input.registeredBy,
        registeredAt: input.registeredAt ?? verification.verifiedAt
      },
      product
    );

    await this.repository.saveRegisteredRepository(registered);
    return { repository: registered, verification };
  }
}

export class ListRepositoriesUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(
    productId: ProductId | string,
    options?: { readonly includeArchived?: boolean }
  ): Promise<readonly RegisteredRepository[]> {
    const normalizedProductId = createProductId(productId);
    const product = await this.repository.getProduct(normalizedProductId);
    if (!product) {
      throw new UnknownProductError(normalizedProductId);
    }
    return this.repository.listRegisteredRepositories(normalizedProductId, options);
  }
}

export class GetRepositoryUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(
    productId: ProductId | string,
    repositoryId: RegisteredRepositoryId | string
  ): Promise<RegisteredRepository> {
    const normalizedProductId = createProductId(productId);
    const normalizedRepoId = createRegisteredRepositoryId(repositoryId);

    const product = await this.repository.getProduct(normalizedProductId);
    if (!product) {
      throw new UnknownProductError(normalizedProductId);
    }

    const repo = await this.repository.getRegisteredRepository(normalizedRepoId);
    if (!repo) {
      throw new UnknownRepositoryError(normalizedRepoId, normalizedProductId);
    }
    if (repo.productId !== normalizedProductId) {
      throw new CrossScopeOwnershipError(
        `Repository '${normalizedRepoId}' belongs to product '${repo.productId}', not '${normalizedProductId}'`
      );
    }
    return repo;
  }
}

export class VerifyRepositoryUseCase {
  constructor(
    private readonly repository: IRequirementsRepository,
    private readonly readerResolver: IRepositoryReaderResolver
  ) {}

  async execute(input: VerifyRepositoryInput): Promise<RegisterRepositoryResult> {
    const productId = createProductId(input.productId);
    const repositoryId = createRegisteredRepositoryId(input.repositoryId);

    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    assertProductCanInitiateWork(product, 'verify repository');

    const existing = await this.repository.getRegisteredRepository(repositoryId);
    if (!existing) {
      throw new UnknownRepositoryError(repositoryId, productId);
    }
    if (existing.productId !== productId) {
      throw new CrossScopeOwnershipError(
        `Repository '${repositoryId}' belongs to product '${existing.productId}', not '${productId}'`
      );
    }
    if (existing.status === 'ARCHIVED') {
      throw new ArchivedScopeMutationError('repository', existing.id, 'verify');
    }

    const reader = this.readerResolver.getReader(existing.provider);
    if (!reader) {
      throw new UnsupportedRepositoryProviderError(existing.provider);
    }

    let verification: VerifiedRepositoryMetadata;
    try {
      verification = await reader.verifyRepository({
        repositorySlug: existing.repositorySlug,
        expectedDefaultBranch: existing.defaultBranch
      });
    } catch (err) {
      const errorCode =
        err instanceof RepositoryReaderError ? err.code : 'REPOSITORY_VERIFICATION_FAILED';
      const rawMessage = err instanceof Error ? err.message : String(err);
      const errorMessage =
        redactSensitiveText(rawMessage).trim() || 'Repository verification failed';
      const failed = recordRepositoryVerificationFailure(existing, {
        errorCode,
        errorMessage
      });
      await this.repository.updateRegisteredRepository(failed);
      throw err;
    }

    if (
      existing.externalRepositoryId !== undefined &&
      existing.externalRepositoryId !== verification.externalRepositoryId
    ) {
      const mismatchError = new RepositoryIdentityMismatchError(
        existing.id,
        existing.externalRepositoryId,
        verification.externalRepositoryId
      );
      const failed = recordRepositoryVerificationFailure(existing, {
        errorCode: 'REPOSITORY_IDENTITY_MISMATCH',
        errorMessage: mismatchError.message
      });
      await this.repository.updateRegisteredRepository(failed);
      throw mismatchError;
    }

    const verified = recordRepositoryVerificationSuccess(existing, {
      externalRepositoryId: verification.externalRepositoryId,
      defaultBranch: verification.defaultBranch,
      visibility: verification.visibility,
      commitSha: verification.commitSha,
      verifiedAt: verification.verifiedAt
    });
    await this.repository.updateRegisteredRepository(verified);
    return { repository: verified, verification };
  }
}

export class RemoveRepositoryUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: RemoveRepositoryInput): Promise<RegisteredRepository> {
    const productId = createProductId(input.productId);
    const repositoryId = createRegisteredRepositoryId(input.repositoryId);

    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    assertProductCanInitiateWork(product, 'remove repository');

    const existing = await this.repository.getRegisteredRepository(repositoryId);
    if (!existing) {
      throw new UnknownRepositoryError(repositoryId, productId);
    }
    if (existing.productId !== productId) {
      throw new CrossScopeOwnershipError(
        `Repository '${repositoryId}' belongs to product '${existing.productId}', not '${productId}'`
      );
    }

    const archived = archiveRegisteredRepository(existing, {
      archivedBy: input.archivedBy,
      archivedAt: input.archivedAt,
      rationale: input.rationale
    });
    await this.repository.updateRegisteredRepository(archived);
    return archived;
  }
}
