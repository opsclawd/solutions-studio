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

export class InvalidBusinessGoalError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class InvalidFeaturePriorityError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class UnsupportedFinancialOrScheduleClaimError extends DomainError {
  constructor(
    message: string,
    public readonly violations: readonly {
      readonly kind: 'fabricated-financial' | 'fabricated-roi' | 'fabricated-schedule';
      readonly matchedText: string;
      readonly reason: string;
    }[] = []
  ) {
    super(message);
  }
}

export class InvalidDependencyEdgeError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class UnknownDependencyNodeError extends DomainError {
  constructor(
    message: string,
    public readonly missingNodeIds: readonly string[] = []
  ) {
    super(message);
  }
}

export class SelfDependencyEdgeError extends DomainError {
  constructor(
    message: string,
    public readonly featureId: string
  ) {
    super(message);
  }
}

export class DuplicateDependencyEdgeError extends DomainError {
  constructor(
    message: string,
    public readonly prerequisiteFeatureId: string,
    public readonly dependentFeatureId: string,
    public readonly edgeType: string
  ) {
    super(message);
  }
}

export class FeatureDependencyCycleError extends DomainError {
  constructor(
    message: string,
    public readonly cycles: readonly (readonly string[])[] = []
  ) {
    super(message);
  }
}

export interface PriorityConstraintViolationDetail {
  readonly edgeId: string;
  readonly edgeType: string;
  readonly edgeStatus: string;
  readonly prerequisiteFeatureId: string;
  readonly dependentFeatureId: string;
  readonly violationKind: 'rank-inversion' | 'deferred-prerequisite';
  readonly message: string;
  readonly remediationOptions: readonly string[];
}

export class IncompatiblePriorityOverrideError extends DomainError {
  constructor(
    message: string,
    public readonly constraintViolations: readonly PriorityConstraintViolationDetail[] = []
  ) {
    super(message);
  }
}

export class InvalidRoadmapError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class DroppedAcceptedFeaturesError extends DomainError {
  constructor(
    message: string,
    public readonly droppedFeatureIds: readonly string[] = []
  ) {
    super(message);
  }
}

export class DuplicateRoadmapFeatureMappingError extends DomainError {
  constructor(
    message: string,
    public readonly duplicateFeatureIds: readonly string[] = []
  ) {
    super(message);
  }
}

export class UnknownRoadmapFeatureError extends DomainError {
  constructor(
    message: string,
    public readonly unknownFeatureIds: readonly string[] = []
  ) {
    super(message);
  }
}

export class InvalidRoadmapTargetRepositoryError extends DomainError {
  constructor(
    message: string,
    public readonly epicId?: string,
    public readonly repositoryId?: string
  ) {
    super(message);
  }
}

export class CrossRepositoryBatchViolationError extends DomainError {
  constructor(
    message: string,
    public readonly repositoryIds: readonly string[] = []
  ) {
    super(message);
  }
}

export class RoadmapDependencyCycleError extends DomainError {
  constructor(
    message: string,
    public readonly cycles: readonly (readonly string[])[] = []
  ) {
    super(message);
  }
}

export class RoadmapSequenceInversionError extends DomainError {
  constructor(
    message: string,
    public readonly prerequisiteEpicId: string,
    public readonly dependentEpicId: string
  ) {
    super(message);
  }
}

export class RoadmapApprovalBlockedError extends DomainError {
  constructor(
    message: string,
    public readonly blockingConflictIds: readonly string[] = [],
    public readonly nonExecutableEpicIds: readonly string[] = []
  ) {
    super(message);
  }
}

export class RoadmapRevisionImmutabilityError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export const ROADMAP_STALENESS_REASON_KINDS = [
  'superseded-revision',
  'digest-mismatch',
  'feature-inventory-drift',
  'priority-drift',
  'dependency-edge-drift',
  'alignment-drift',
  'target-repository-drift'
] as const;
export type RoadmapStalenessReasonKind = (typeof ROADMAP_STALENESS_REASON_KINDS)[number];

export interface RoadmapStalenessReason {
  readonly kind: RoadmapStalenessReasonKind;
  readonly entityId: string;
  readonly message: string;
  readonly expectedRevisionId?: string;
  readonly actualRevisionId?: string;
}

export class StaleRoadmapRevisionError extends DomainError {
  constructor(
    message: string,
    public readonly reasons: readonly RoadmapStalenessReason[] = []
  ) {
    super(message);
  }
}

export class RoadmapRevisionNotApprovedError extends DomainError {
  constructor(
    message: string,
    public readonly revisionId: string
  ) {
    super(message);
  }
}

export class RoadmapEpicNotFoundError extends DomainError {
  constructor(
    message: string,
    public readonly revisionId: string,
    public readonly epicId: string
  ) {
    super(message);
  }
}

export class RoadmapEpicNotExecutableError extends DomainError {
  constructor(
    message: string,
    public readonly epicId: string,
    public readonly executability: string
  ) {
    super(message);
  }
}

export class InitiativeSelectionConflictError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}
