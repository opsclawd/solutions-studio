export class ClarificationProposalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class MalformedClarificationProposalError extends ClarificationProposalError {}

export class InvalidProposalReferenceError extends ClarificationProposalError {}

export class UnsupportedProposalChoiceError extends ClarificationProposalError {}

export class DuplicateClarificationProposalError extends ClarificationProposalError {}

export class ConflictingClarificationProposalError extends ClarificationProposalError {}

export class UncoveredBlockingFindingsError extends ClarificationProposalError {}

export class ClarificationProposalNotFoundError extends ClarificationProposalError {}
