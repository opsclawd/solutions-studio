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

export class ConflictingFounderDecisionError extends ClarificationProposalError {
  constructor(
    message: string,
    public readonly conflicts: readonly {
      readonly proposalIds: readonly string[];
      readonly decisionIds: readonly string[];
      readonly reason: string;
    }[] = []
  ) {
    super(message);
  }
}

export class StaleReconciliationInputError extends ClarificationProposalError {
  constructor(
    message: string,
    public readonly staleDetails: readonly string[] = []
  ) {
    super(message);
  }
}

export class DiscoveryReadinessBlockedError extends ClarificationProposalError {
  constructor(
    public readonly readinessInputDigest: string,
    public readonly blockers: readonly {
      readonly ruleId: string;
      readonly code: string;
      readonly message: string;
      readonly affectedIds: readonly string[];
      readonly category: string;
    }[]
  ) {
    super(
      `Baseline freeze blocked by ${blockers.length} discovery readiness blocker(s): ${blockers.map((b) => b.code).join(', ')}`
    );
  }
}

export class StaleDiscoveryReadinessError extends ClarificationProposalError {
  constructor(
    public readonly expectedDigest: string,
    public readonly actualDigest: string
  ) {
    super(
      `Discovery readiness input changed since preview (expected digest '${expectedDigest}', actual '${actualDigest}'). Re-evaluate readiness and confirm the updated baseline input.`
    );
  }
}
