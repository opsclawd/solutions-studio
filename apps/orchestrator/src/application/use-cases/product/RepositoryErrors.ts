import { ProductApplicationError } from './ProductErrors.js';

export class UnknownRepositoryError extends ProductApplicationError {
  constructor(
    public readonly repositoryId: string,
    public readonly productId?: string
  ) {
    super(
      productId
        ? `Unknown repository '${repositoryId}' for product '${productId}'`
        : `Unknown repository: '${repositoryId}'`
    );
  }
}

export class DuplicateRegisteredRepositoryError extends ProductApplicationError {
  constructor(
    public readonly productId: string,
    public readonly provider: string,
    public readonly repositorySlug: string
  ) {
    super(
      `Repository '${provider}:${repositorySlug}' is already actively registered for product '${productId}'`
    );
  }
}

export class UnsupportedRepositoryProviderError extends ProductApplicationError {
  constructor(public readonly provider: string) {
    super(`Repository provider '${provider}' is not configured for read-only verification`);
  }
}

export class RepositoryIdentityMismatchError extends ProductApplicationError {
  constructor(
    public readonly repositoryId: string,
    public readonly expectedExternalId: string,
    public readonly observedExternalId: string
  ) {
    super(
      `Repository '${repositoryId}' remote identity changed from '${expectedExternalId}' to '${observedExternalId}'`
    );
  }
}

export class UnknownRepositorySnapshotError extends ProductApplicationError {
  constructor(
    public readonly snapshotId: string,
    public readonly repositoryId?: string
  ) {
    super(
      repositoryId
        ? `Unknown repository snapshot '${snapshotId}' for repository '${repositoryId}'`
        : `Unknown repository snapshot: '${snapshotId}'`
    );
  }
}
