import { DomainError } from '../requirements/errors.js';

export class InvalidFeatureInventoryError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class FeatureLifecycleTransitionError extends DomainError {
  constructor(
    public readonly featureId: string,
    public readonly fromState: string,
    public readonly toState: string,
    reason?: string
  ) {
    super(
      reason ??
        `Invalid feature lifecycle transition for '${featureId}': '${fromState}' -> '${toState}'`
    );
  }
}

export class FeatureArchivedMutationError extends DomainError {
  constructor(
    public readonly featureId: string,
    public readonly operation: string
  ) {
    super(`Cannot perform '${operation}' on archived feature '${featureId}'`);
  }
}

export class UngroundedSourcePriorityError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class InvalidFeatureOverlapError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class FeatureEvidenceScopeError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class InvalidFeatureAlignmentError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class UngroundedAlignmentClassificationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class FabricatedAbsenceClassificationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class InvalidTrackerOverlapError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}
