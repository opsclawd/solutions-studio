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
