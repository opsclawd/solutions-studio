export class RoadmapNotFoundError extends Error {
  constructor(public readonly productId: string) {
    super(`Product roadmap was not found for product '${productId}'`);
    this.name = 'RoadmapNotFoundError';
  }
}

export class RoadmapRevisionNotFoundError extends Error {
  constructor(
    public readonly productId: string,
    public readonly revisionId: string
  ) {
    super(`Roadmap revision '${revisionId}' was not found in product '${productId}'`);
    this.name = 'RoadmapRevisionNotFoundError';
  }
}

export class RoadmapGenerationRunNotFoundError extends Error {
  constructor(
    public readonly productId: string,
    public readonly runId: string
  ) {
    super(`Roadmap generation run '${runId}' was not found in product '${productId}'`);
    this.name = 'RoadmapGenerationRunNotFoundError';
  }
}

export class InvalidRoadmapGenerationRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidRoadmapGenerationRequestError';
  }
}

export class MalformedRoadmapGenerationOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MalformedRoadmapGenerationOutputError';
  }
}

export class EmptyAcceptedFeatureInventoryError extends Error {
  constructor(public readonly productId: string) {
    super(`Product '${productId}' has no accepted features available for roadmap generation`);
    this.name = 'EmptyAcceptedFeatureInventoryError';
  }
}

export class RoadmapConcurrencyError extends Error {
  constructor(
    public readonly productId: string,
    message = `Concurrent modification detected for roadmap of product '${productId}'`
  ) {
    super(message);
    this.name = 'RoadmapConcurrencyError';
  }
}
