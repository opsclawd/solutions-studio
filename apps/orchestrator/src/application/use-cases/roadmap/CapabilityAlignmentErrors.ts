export { CapabilityAlignmentConcurrencyError } from '../../ports/persistence/ICapabilityAlignmentRepository.js';

export class CapabilityAlignmentRunNotFoundError extends Error {
  constructor(
    public readonly productId: string,
    public readonly runId: string
  ) {
    super(`Capability alignment run '${runId}' was not found in product '${productId}'`);
    this.name = 'CapabilityAlignmentRunNotFoundError';
  }
}

export class FeatureAlignmentNotFoundError extends Error {
  constructor(
    public readonly productId: string,
    public readonly identifier: string
  ) {
    super(`Feature alignment '${identifier}' was not found in product '${productId}'`);
    this.name = 'FeatureAlignmentNotFoundError';
  }
}

export class TrackerOverlapNotFoundError extends Error {
  constructor(
    public readonly productId: string,
    public readonly overlapId: string
  ) {
    super(`Tracker overlap link '${overlapId}' was not found in product '${productId}'`);
    this.name = 'TrackerOverlapNotFoundError';
  }
}

export class AmbiguousFeatureAlignmentSelectorError extends Error {
  constructor(
    public readonly productId: string,
    public readonly featureId: string,
    public readonly count: number
  ) {
    super(
      `Feature '${featureId}' in product '${productId}' has ${count} repository alignments; specify 'repositoryId' or 'alignmentId' to disambiguate`
    );
    this.name = 'AmbiguousFeatureAlignmentSelectorError';
  }
}

export class AmbiguousAlignmentRepositorySelectionError extends Error {
  constructor(
    public readonly productId: string,
    public readonly count: number
  ) {
    super(
      `Product '${productId}' has ${count} active registered repositories; specify 'repositoryId' or 'repositorySnapshotId' to run capability alignment`
    );
    this.name = 'AmbiguousAlignmentRepositorySelectionError';
  }
}

export class InvalidCapabilityAlignmentRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidCapabilityAlignmentRequestError';
  }
}

export class MalformedAlignmentOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MalformedAlignmentOutputError';
  }
}
