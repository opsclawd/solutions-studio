export class RepositoryReaderError extends Error {
  constructor(
    message: string,
    public readonly code: string = 'REPOSITORY_UNAVAILABLE',
    public override readonly cause?: unknown
  ) {
    super(message);
    this.name = this.constructor.name;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class RepositoryNotAllowlistedError extends RepositoryReaderError {
  constructor(
    public readonly repositorySlug: string,
    message = `Repository '${repositorySlug}' is not in the configured read-only allowlist`
  ) {
    super(message, 'REPOSITORY_NOT_ALLOWLISTED');
  }
}

export class RepositoryAccessDeniedError extends RepositoryReaderError {
  constructor(message = 'Access to repository was denied by the provider', cause?: unknown) {
    super(message, 'REPOSITORY_ACCESS_DENIED', cause);
  }
}

export class RepositoryNotFoundError extends RepositoryReaderError {
  constructor(message = 'Repository or requested ref/resource was not found', cause?: unknown) {
    super(message, 'REPOSITORY_NOT_FOUND', cause);
  }
}

export class RepositoryRateLimitError extends RepositoryReaderError {
  constructor(
    message = 'Repository provider rate limit exceeded',
    public readonly retryAfterSeconds?: number,
    cause?: unknown
  ) {
    super(message, 'REPOSITORY_RATE_LIMITED', cause);
  }
}

export class RepositoryUnsafeEndpointError extends RepositoryReaderError {
  constructor(
    message = 'Repository endpoint URL or redirect failed safety validation',
    cause?: unknown
  ) {
    super(message, 'REPOSITORY_UNSAFE_ENDPOINT', cause);
  }
}

export class RepositoryUnsafePathError extends RepositoryReaderError {
  constructor(
    public readonly unsafePath: string,
    message = `Repository path '${unsafePath}' is unsafe or blocked by secret-access policy`
  ) {
    super(message, 'REPOSITORY_UNSAFE_PATH');
  }
}

export class RepositoryInvalidIdentifierError extends RepositoryReaderError {
  constructor(message = 'Invalid repository identifier or commit SHA', cause?: unknown) {
    super(message, 'REPOSITORY_INVALID_IDENTIFIER', cause);
  }
}

export class RepositoryTimeoutError extends RepositoryReaderError {
  constructor(message = 'Repository provider request timed out', cause?: unknown) {
    super(message, 'REPOSITORY_TIMEOUT', cause);
  }
}

export class RepositoryUnavailableError extends RepositoryReaderError {
  constructor(message = 'Repository provider is unavailable', cause?: unknown) {
    super(message, 'REPOSITORY_UNAVAILABLE', cause);
  }
}

export class RepositoryMutationForbiddenError extends RepositoryReaderError {
  constructor(
    message = 'Write or mutating operations are strictly forbidden in the read-only repository reader'
  ) {
    super(message, 'REPOSITORY_MUTATION_FORBIDDEN');
  }
}
