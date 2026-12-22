export { FeatureInventoryConcurrencyError } from '../../ports/persistence/IFeatureInventoryRepository.js';

export class FeatureNotFoundError extends Error {
  constructor(
    public readonly productId: string,
    public readonly featureId: string
  ) {
    super(`Feature '${featureId}' was not found in product '${productId}'`);
    this.name = 'FeatureNotFoundError';
  }
}

export class FeatureRevisionNotFoundError extends Error {
  constructor(
    public readonly productId: string,
    public readonly revisionId: string
  ) {
    super(`Feature revision '${revisionId}' was not found in product '${productId}'`);
    this.name = 'FeatureRevisionNotFoundError';
  }
}

export class FeatureExtractionRunNotFoundError extends Error {
  constructor(
    public readonly productId: string,
    public readonly runId: string
  ) {
    super(`Feature extraction run '${runId}' was not found in product '${productId}'`);
    this.name = 'FeatureExtractionRunNotFoundError';
  }
}

export class FeatureOverlapNotFoundError extends Error {
  constructor(
    public readonly productId: string,
    public readonly overlapId: string
  ) {
    super(`Feature overlap candidate '${overlapId}' was not found in product '${productId}'`);
    this.name = 'FeatureOverlapNotFoundError';
  }
}

export class MalformedFeatureExtractionOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MalformedFeatureExtractionOutputError';
  }
}

export class EmptyFeatureExtractionSourcesError extends Error {
  constructor(public readonly productId: string) {
    super(
      `Cannot extract feature inventory for product '${productId}': no eligible source revisions found`
    );
    this.name = 'EmptyFeatureExtractionSourcesError';
  }
}

export class FeatureExtractionLimitExceededError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FeatureExtractionLimitExceededError';
  }
}
