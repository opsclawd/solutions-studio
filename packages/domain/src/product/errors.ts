import { DomainError } from '../requirements/errors.js';

export class InvalidScopeError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class CrossScopeOwnershipError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class RepositoryProductMismatchError extends CrossScopeOwnershipError {
  constructor(
    public readonly repositoryId: string,
    public readonly repositoryProductId: string,
    public readonly initiativeId: string,
    public readonly initiativeProductId: string
  ) {
    super(
      `Repository '${repositoryId}' belongs to product '${repositoryProductId}' and cannot be used by initiative '${initiativeId}' in product '${initiativeProductId}'`
    );
  }
}

export class InvalidProductLifecycleTransitionError extends DomainError {
  constructor(
    public readonly productId: string,
    public readonly fromState: string,
    public readonly toState: string
  ) {
    super(`Cannot transition product '${productId}' from '${fromState}' to '${toState}'`);
  }
}

export class InvalidInitiativeLifecycleTransitionError extends DomainError {
  constructor(
    public readonly initiativeId: string,
    public readonly fromState: string,
    public readonly toState: string
  ) {
    super(`Cannot transition initiative '${initiativeId}' from '${fromState}' to '${toState}'`);
  }
}

export class ArchivedScopeMutationError extends DomainError {
  constructor(
    public readonly scopeKind: 'product' | 'initiative' | 'repository',
    public readonly entityId: string,
    public readonly operation: string
  ) {
    super(
      `Cannot ${operation} on archived or legacy ${scopeKind} '${entityId}'; archived records remain readable only`
    );
  }
}

export class ImplementationRepositoryRequiredError extends DomainError {
  constructor(public readonly initiativeId: string) {
    super(
      `Initiative '${initiativeId}' must select an active implementation repository belonging to its product before compilation`
    );
  }
}

export class LegacyScopeAssignmentError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class InvalidSnapshotCitationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class UngroundedCapabilityClaimError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class DesignPackageValidationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class UnsupportedDesignAssetFormatError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class DesignMimeMismatchError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class UnsafeDesignPathError extends DomainError {
  constructor(
    public readonly path: string,
    reason: string
  ) {
    super(`Unsafe design asset path '${path}': ${reason}`);
  }
}

export class UnsafeDesignContentError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class DesignPackageLimitExceededError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class ArchivedDesignArtifactMutationError extends DomainError {
  constructor(
    public readonly designArtifactId: string,
    public readonly operation: string
  ) {
    super(
      `Cannot ${operation} on archived design artifact '${designArtifactId}'; archived design artifacts remain immutable and readable for historical provenance`
    );
  }
}

export class CompanionDesignSourceMutationError extends DomainError {
  constructor(
    public readonly sourceId: string,
    public readonly sourceType: string,
    public readonly operation: string
  ) {
    super(
      `Cannot ${operation} on companion design source '${sourceId}' (sourceType='${sourceType}'); use /design-artifacts endpoints to manage design artifact revisions and lifecycle`
    );
  }
}

export class RequiredContextUnavailableError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class RequiredContextBudgetExceededError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class InvalidContextBudgetError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}
