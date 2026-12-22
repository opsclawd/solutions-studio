import { DomainError } from '../requirements/errors.js';

export class ArchitecturePolicyNotFoundError extends DomainError {
  constructor(
    public readonly policyId: string,
    public readonly productId?: string
  ) {
    super(
      `Architecture policy '${policyId}' not found` +
        (productId ? ` in product '${productId}'` : '')
    );
  }
}

export class ArchitecturePolicyRevisionNotFoundError extends DomainError {
  constructor(
    public readonly revisionId: string,
    public readonly policyId?: string
  ) {
    super(
      `Architecture policy revision '${revisionId}' not found` +
        (policyId ? ` for policy '${policyId}'` : '')
    );
  }
}

export class ArchitecturePolicyExceptionNotFoundError extends DomainError {
  constructor(
    public readonly exceptionId: string,
    public readonly policyId?: string
  ) {
    super(
      `Architecture policy exception '${exceptionId}' not found` +
        (policyId ? ` for policy '${policyId}'` : '')
    );
  }
}

export class ArchitecturePolicyInvalidStateError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class ArchitecturePolicyImmutabilityError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class ArchitecturePolicyCompatibilityError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class ArchitecturePolicyConflictError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class StaleArchitecturePolicyExceptionError extends DomainError {
  constructor(
    public readonly exceptionId: string,
    public readonly reason: string
  ) {
    super(`Architecture policy exception '${exceptionId}' is stale: ${reason}`);
  }
}
