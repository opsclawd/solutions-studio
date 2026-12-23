export interface BaselineMembershipViolation<TRevisionId = string, TRequirementId = string> {
  readonly revisionId: TRevisionId;
  readonly requirementId: TRequirementId;
  readonly reasons: readonly string[];
}

export class DomainError extends Error {
  constructor(
    message: string,
    public override readonly cause?: unknown
  ) {
    super(message);
    this.name = this.constructor.name;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class EmptyIdentifierError extends DomainError {
  constructor(public readonly identifierType: string) {
    super(`Identifier for '${identifierType}' must be a non-empty string`);
  }
}

export class InvalidInstantError extends DomainError {
  constructor(public readonly value: string) {
    super(`Invalid ISO-8601 instant string: '${value}'`);
  }
}

export class InvalidRevisionNumberError extends DomainError {
  constructor(public readonly revision: number) {
    super(`Revision number must be an integer >= 1, received: ${revision}`);
  }
}

export class FindingRationaleRequiredError extends DomainError {
  constructor(public readonly disposition: string) {
    super(`An auditable rationale is required when transitioning a finding to '${disposition}'`);
  }
}

export class InvalidBaselineMembershipError extends DomainError {
  constructor(public readonly violations: readonly BaselineMembershipViolation[]) {
    const summary = violations.map((v) => `${v.revisionId}: ${v.reasons.join(', ')}`).join('; ');
    super(
      `Cannot create requirements baseline: ${violations.length} revision(s) are invalid: ${summary}`
    );
  }
}

export class EmptyBaselineError extends DomainError {
  constructor(
    message = 'Cannot create requirements baseline: requirements list must not be empty'
  ) {
    super(message);
  }
}

export class StoryDependencyGraphError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class MissingStoryDependencyNodeError extends StoryDependencyGraphError {
  constructor(
    public readonly storyId: string,
    public readonly dependencyId: string
  ) {
    super(`Story '${storyId}' references unknown dependency story '${dependencyId}'`);
  }
}

export class StorySelfDependencyError extends StoryDependencyGraphError {
  constructor(public readonly storyId: string) {
    super(`Story '${storyId}' cannot declare a dependency on itself`);
  }
}

export class StoryDependencyCycleError extends StoryDependencyGraphError {
  constructor(public readonly cycle: readonly string[]) {
    super(`Dependency cycle detected: [${cycle.join(' -> ')}]`);
  }
}

export class NonExecutableStoryDependencyError extends StoryDependencyGraphError {
  constructor(
    public readonly storyId: string,
    public readonly dependencyId: string,
    public readonly reason: string
  ) {
    super(`Story '${storyId}' references non-executable dependency '${dependencyId}': ${reason}`);
  }
}

export class MissingStoryDependencyRationaleError extends StoryDependencyGraphError {
  constructor(
    public readonly storyId: string,
    public readonly dependencyId: string
  ) {
    super(
      `Story '${storyId}' dependency on '${dependencyId}' requires a non-empty producer-consumer rationale`
    );
  }
}

export class EmptySourceContentError extends DomainError {
  constructor(message = 'Source content must be non-empty after trimming whitespace') {
    super(message);
  }
}

export class UnsafeSourceFilenameError extends DomainError {
  constructor(
    public readonly filename: string,
    reason: string
  ) {
    super(`Unsafe source filename '${filename}': ${reason}`);
  }
}

export class UnsupportedSourceFormatError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class ArchivedSourceMutationError extends DomainError {
  constructor(
    public readonly sourceId: string,
    public readonly operation: string
  ) {
    super(
      `Cannot ${operation} on archived source '${sourceId}'; archived sources remain immutable and readable for historical provenance`
    );
  }
}

export class ArchivedSourceAuthorityError extends DomainError {
  constructor(
    public readonly sourceId: string,
    public readonly revisionId?: string
  ) {
    super(
      revisionId
        ? `Source revision '${revisionId}' belongs to archived source '${sourceId}' and cannot be used as current planning authority`
        : `Source '${sourceId}' is archived and cannot be used as current planning authority`
    );
  }
}

export class SupersededSourceRevisionError extends DomainError {
  constructor(
    public readonly sourceId: string,
    public readonly revisionId: string,
    public readonly activeRevisionId?: string
  ) {
    super(
      activeRevisionId
        ? `Source revision '${revisionId}' of source '${sourceId}' is superseded by active revision '${activeRevisionId}' and cannot be used as current planning authority`
        : `Source revision '${revisionId}' of source '${sourceId}' is superseded and cannot be used as current planning authority`
    );
  }
}

export class InvalidSourceSupersessionError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class InvalidSourceLocatorError extends DomainError {
  constructor(
    public readonly locator: string,
    public readonly revisionId?: string,
    reason?: string
  ) {
    super(
      revisionId
        ? `Invalid or unresolved source locator '${locator}' for revision '${revisionId}'${reason ? `: ${reason}` : ''}`
        : `Invalid source locator '${locator}'${reason ? `: ${reason}` : ''}`
    );
  }
}
