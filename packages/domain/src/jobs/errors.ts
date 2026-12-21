import { DomainError } from '../requirements/errors.js';

export class InvalidJobStateTransitionError extends DomainError {
  constructor(
    public readonly jobId: string,
    public readonly fromStatus: string,
    public readonly toStatus: string
  ) {
    super(`Cannot transition background job '${jobId}' from '${fromStatus}' to '${toStatus}'`);
  }
}

export class StaleJobAttemptError extends DomainError {
  constructor(
    public readonly jobId: string,
    public readonly expectedAttemptId: string,
    public readonly actualAttemptId?: string
  ) {
    super(
      `Stale ownership for job '${jobId}': expected attempt '${expectedAttemptId}'` +
        (actualAttemptId ? ` (current attempt is '${actualAttemptId}')` : '')
    );
  }
}

export class JobCancelledError extends DomainError {
  constructor(
    public readonly jobId: string,
    public readonly reason?: string
  ) {
    super(`Background job '${jobId}' has been cancelled` + (reason ? `: ${reason}` : ''));
  }
}

export class IdempotencyConflictError extends DomainError {
  constructor(
    public readonly idempotencyKey: string,
    public readonly existingJobId: string
  ) {
    super(
      `Idempotency key '${idempotencyKey}' was already used with a different input manifest (existing job '${existingJobId}')`
    );
  }
}

export class InvalidJobCheckpointError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class JobRetryBudgetExhaustedError extends DomainError {
  constructor(
    public readonly jobId: string,
    public readonly attemptCount: number,
    public readonly maxAttempts: number
  ) {
    super(
      `Background job '${jobId}' exhausted retry budget (${attemptCount}/${maxAttempts} attempts)`
    );
  }
}

export class InvalidJobInputManifestError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}
