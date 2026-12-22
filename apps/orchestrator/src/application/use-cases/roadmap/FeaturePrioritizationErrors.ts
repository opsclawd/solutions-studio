export class BusinessGoalNotFoundError extends Error {
  constructor(
    public readonly productId: string,
    public readonly goalId: string
  ) {
    super(`Business goal '${goalId}' was not found in product '${productId}'`);
    this.name = 'BusinessGoalNotFoundError';
  }
}

export class FeaturePriorityNotFoundError extends Error {
  constructor(
    public readonly productId: string,
    public readonly identifier: string
  ) {
    super(`Feature priority '${identifier}' was not found in product '${productId}'`);
    this.name = 'FeaturePriorityNotFoundError';
  }
}

export class PriorityProposalRunNotFoundError extends Error {
  constructor(
    public readonly productId: string,
    public readonly runId: string
  ) {
    super(`Priority proposal run '${runId}' was not found in product '${productId}'`);
    this.name = 'PriorityProposalRunNotFoundError';
  }
}

export class DependencyEdgeNotFoundError extends Error {
  constructor(
    public readonly productId: string,
    public readonly edgeId: string
  ) {
    super(`Feature dependency edge '${edgeId}' was not found in product '${productId}'`);
    this.name = 'DependencyEdgeNotFoundError';
  }
}

export class PriorityConflictNotFoundError extends Error {
  constructor(
    public readonly productId: string,
    public readonly conflictId: string
  ) {
    super(`Priority conflict '${conflictId}' was not found in product '${productId}'`);
    this.name = 'PriorityConflictNotFoundError';
  }
}

export class MalformedPrioritizationOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MalformedPrioritizationOutputError';
  }
}

export class InvalidPrioritizationRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidPrioritizationRequestError';
  }
}
