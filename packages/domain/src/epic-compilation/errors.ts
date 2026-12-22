import { DomainError } from '../requirements/errors.js';

export class ActiveEpicCompilationJobExistsError extends DomainError {
  constructor(
    public readonly productId: string,
    public readonly initiativeId: string,
    public readonly existingCandidateId: string,
    public readonly existingJobId: string
  ) {
    super(
      `An active epic compilation job '${existingJobId}' (candidate '${existingCandidateId}') already exists for initiative '${initiativeId}' in product '${productId}'`
    );
  }
}

export class InvalidEpicCompilationTargetError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicCompilationCandidateNotFoundError extends DomainError {
  constructor(
    public readonly candidateId: string,
    public readonly productId?: string
  ) {
    super(
      `Epic compilation candidate '${candidateId}' not found` +
        (productId ? ` in product '${productId}'` : '')
    );
  }
}

export class EpicCompilationInvalidStateError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}
