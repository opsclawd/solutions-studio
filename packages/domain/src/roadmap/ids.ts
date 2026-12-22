import { DomainError, EmptyIdentifierError } from '../requirements/errors.js';

export type FeatureId = string & { readonly __brand: 'FeatureId' };
export type FeatureRevisionId = string & { readonly __brand: 'FeatureRevisionId' };
export type FeatureExtractionRunId = string & { readonly __brand: 'FeatureExtractionRunId' };
export type FeatureOverlapId = string & { readonly __brand: 'FeatureOverlapId' };
export type CapabilityAlignmentRunId = string & { readonly __brand: 'CapabilityAlignmentRunId' };
export type FeatureAlignmentId = string & { readonly __brand: 'FeatureAlignmentId' };
export type FeatureAlignmentRevisionId = string & {
  readonly __brand: 'FeatureAlignmentRevisionId';
};
export type TrackerOverlapLinkId = string & { readonly __brand: 'TrackerOverlapLinkId' };
export type BusinessGoalId = string & { readonly __brand: 'BusinessGoalId' };
export type PriorityProposalRunId = string & { readonly __brand: 'PriorityProposalRunId' };
export type FeaturePriorityId = string & { readonly __brand: 'FeaturePriorityId' };
export type FeaturePriorityRevisionId = string & {
  readonly __brand: 'FeaturePriorityRevisionId';
};
export type FeatureDependencyEdgeId = string & { readonly __brand: 'FeatureDependencyEdgeId' };
export type FeatureDependencyEdgeRevisionId = string & {
  readonly __brand: 'FeatureDependencyEdgeRevisionId';
};
export type PriorityConflictId = string & { readonly __brand: 'PriorityConflictId' };
export type RoadmapId = string & { readonly __brand: 'RoadmapId' };
export type RoadmapRevisionId = string & { readonly __brand: 'RoadmapRevisionId' };
export type RoadmapGenerationRunId = string & { readonly __brand: 'RoadmapGenerationRunId' };
export type RoadmapEpicId = string & { readonly __brand: 'RoadmapEpicId' };
export type RoadmapEpicDependencyId = string & { readonly __brand: 'RoadmapEpicDependencyId' };
export type RoadmapConflictId = string & { readonly __brand: 'RoadmapConflictId' };
export type CrossRepoFlagId = string & { readonly __brand: 'CrossRepoFlagId' };
export type RoadmapApprovalAuditId = string & { readonly __brand: 'RoadmapApprovalAuditId' };
export type InitiativeSelectionId = string & { readonly __brand: 'InitiativeSelectionId' };

// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;

function assertValidRoadmapIdentifier(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EmptyIdentifierError(name);
  }
  const trimmed = value.trim();
  if (CONTROL_CHAR_REGEX.test(trimmed)) {
    throw new DomainError(`Identifier for '${name}' must not contain ASCII control characters`);
  }
  if (trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..')) {
    throw new DomainError(`Identifier for '${name}' must not contain path traversal characters`);
  }
  return trimmed;
}

export function createFeatureId(value: string): FeatureId {
  return assertValidRoadmapIdentifier(value, 'FeatureId') as FeatureId;
}

export function createFeatureRevisionId(value: string): FeatureRevisionId {
  return assertValidRoadmapIdentifier(value, 'FeatureRevisionId') as FeatureRevisionId;
}

export function createFeatureExtractionRunId(value: string): FeatureExtractionRunId {
  return assertValidRoadmapIdentifier(value, 'FeatureExtractionRunId') as FeatureExtractionRunId;
}

export function createFeatureOverlapId(value: string): FeatureOverlapId {
  return assertValidRoadmapIdentifier(value, 'FeatureOverlapId') as FeatureOverlapId;
}

export function createCapabilityAlignmentRunId(value: string): CapabilityAlignmentRunId {
  return assertValidRoadmapIdentifier(
    value,
    'CapabilityAlignmentRunId'
  ) as CapabilityAlignmentRunId;
}

export function createFeatureAlignmentId(value: string): FeatureAlignmentId {
  return assertValidRoadmapIdentifier(value, 'FeatureAlignmentId') as FeatureAlignmentId;
}

export function createFeatureAlignmentRevisionId(value: string): FeatureAlignmentRevisionId {
  return assertValidRoadmapIdentifier(
    value,
    'FeatureAlignmentRevisionId'
  ) as FeatureAlignmentRevisionId;
}

export function createTrackerOverlapLinkId(value: string): TrackerOverlapLinkId {
  return assertValidRoadmapIdentifier(value, 'TrackerOverlapLinkId') as TrackerOverlapLinkId;
}

export function createBusinessGoalId(value: string): BusinessGoalId {
  return assertValidRoadmapIdentifier(value, 'BusinessGoalId') as BusinessGoalId;
}

export function createPriorityProposalRunId(value: string): PriorityProposalRunId {
  return assertValidRoadmapIdentifier(value, 'PriorityProposalRunId') as PriorityProposalRunId;
}

export function createFeaturePriorityId(value: string): FeaturePriorityId {
  return assertValidRoadmapIdentifier(value, 'FeaturePriorityId') as FeaturePriorityId;
}

export function createFeaturePriorityRevisionId(value: string): FeaturePriorityRevisionId {
  return assertValidRoadmapIdentifier(
    value,
    'FeaturePriorityRevisionId'
  ) as FeaturePriorityRevisionId;
}

export function createFeatureDependencyEdgeId(value: string): FeatureDependencyEdgeId {
  return assertValidRoadmapIdentifier(value, 'FeatureDependencyEdgeId') as FeatureDependencyEdgeId;
}

export function createFeatureDependencyEdgeRevisionId(
  value: string
): FeatureDependencyEdgeRevisionId {
  return assertValidRoadmapIdentifier(
    value,
    'FeatureDependencyEdgeRevisionId'
  ) as FeatureDependencyEdgeRevisionId;
}

export function createPriorityConflictId(value: string): PriorityConflictId {
  return assertValidRoadmapIdentifier(value, 'PriorityConflictId') as PriorityConflictId;
}

export function createRoadmapId(value: string): RoadmapId {
  return assertValidRoadmapIdentifier(value, 'RoadmapId') as RoadmapId;
}

export function createRoadmapRevisionId(value: string): RoadmapRevisionId {
  return assertValidRoadmapIdentifier(value, 'RoadmapRevisionId') as RoadmapRevisionId;
}

export function createRoadmapGenerationRunId(value: string): RoadmapGenerationRunId {
  return assertValidRoadmapIdentifier(value, 'RoadmapGenerationRunId') as RoadmapGenerationRunId;
}

export function createRoadmapEpicId(value: string): RoadmapEpicId {
  return assertValidRoadmapIdentifier(value, 'RoadmapEpicId') as RoadmapEpicId;
}

export function createRoadmapEpicDependencyId(value: string): RoadmapEpicDependencyId {
  return assertValidRoadmapIdentifier(value, 'RoadmapEpicDependencyId') as RoadmapEpicDependencyId;
}

export function createRoadmapConflictId(value: string): RoadmapConflictId {
  return assertValidRoadmapIdentifier(value, 'RoadmapConflictId') as RoadmapConflictId;
}

export function createCrossRepoFlagId(value: string): CrossRepoFlagId {
  return assertValidRoadmapIdentifier(value, 'CrossRepoFlagId') as CrossRepoFlagId;
}

export function createRoadmapApprovalAuditId(value: string): RoadmapApprovalAuditId {
  return assertValidRoadmapIdentifier(value, 'RoadmapApprovalAuditId') as RoadmapApprovalAuditId;
}

export function createInitiativeSelectionId(value: string): InitiativeSelectionId {
  return assertValidRoadmapIdentifier(value, 'InitiativeSelectionId') as InitiativeSelectionId;
}
