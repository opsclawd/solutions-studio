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

export class StaleClarificationProposalError extends ClarificationProposalError {
  constructor(
    public readonly proposalId: string,
    public readonly reason: string,
    public readonly staleDetails?: readonly string[]
  ) {
    super(`ClarificationProposal '${proposalId}' is stale and requires refresh: ${reason}`);
  }
}

export class BlockedByUnresolvedDecisionsError extends ClarificationProposalError {
  constructor(
    public readonly blockingProposalIds: readonly string[],
    public readonly blockingReasons: readonly string[]
  ) {
    super(
      `Baseline creation blocked by ${blockingProposalIds.length} unresolved material founder decision(s): ${blockingProposalIds.join(', ')}`
    );
  }
}
