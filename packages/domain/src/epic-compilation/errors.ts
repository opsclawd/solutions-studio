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

export class EpicBehavioralSpecNotFoundError extends DomainError {
  constructor(
    public readonly identifier: string,
    public readonly productId?: string
  ) {
    super(
      `Epic behavioral specification '${identifier}' not found` +
        (productId ? ` in product '${productId}'` : '')
    );
  }
}

export class EpicBehavioralSpecValidationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicBehavioralSpecApprovalBlockedError extends DomainError {
  constructor(
    public readonly specRevisionId: string,
    public readonly reasons: readonly string[]
  ) {
    super(
      `Epic behavioral specification '${specRevisionId}' cannot be approved: ${reasons.join('; ')}`
    );
  }
}

export class EpicBehavioralSpecAuthorityViolationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicArchitectureFoundationNotFoundError extends DomainError {
  constructor(
    public readonly identifier: string,
    public readonly productId?: string
  ) {
    super(
      `Epic architecture foundation '${identifier}' not found` +
        (productId ? ` in product '${productId}'` : '')
    );
  }
}

export class EpicArchitectureFoundationValidationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicArchitectureFoundationApprovalBlockedError extends DomainError {
  constructor(
    public readonly foundationRevisionId: string,
    public readonly reasons: readonly string[]
  ) {
    super(
      `Epic architecture foundation '${foundationRevisionId}' cannot be approved: ${reasons.join('; ')}`
    );
  }
}

export class EpicArchitectureFoundationAuthorityViolationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class InvalidGreenfieldSeedEvidenceError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicSharedSolutionDesignNotFoundError extends DomainError {
  constructor(
    public readonly identifier: string,
    public readonly productId?: string
  ) {
    super(
      `Epic shared solution design '${identifier}' not found` +
        (productId ? ` in product '${productId}'` : '')
    );
  }
}

export class EpicSharedSolutionDesignValidationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class EpicSharedSolutionDesignApprovalBlockedError extends DomainError {
  constructor(
    public readonly designRevisionId: string,
    public readonly reasons: readonly string[]
  ) {
    super(
      `Epic shared solution design '${designRevisionId}' cannot be approved: ${reasons.join('; ')}`
    );
  }
}

export class EpicSharedSolutionDesignAuthorityViolationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}
