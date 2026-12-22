import type {
  ProductId,
  ProductRoadmap,
  RoadmapGenerationRun,
  RoadmapGenerationRunId,
  RoadmapRevision,
  RoadmapRevisionId
} from '@solutions-studio/domain';

export interface IRoadmapRepository {
  // Generation Runs
  saveGenerationRun(run: RoadmapGenerationRun): Promise<void>;
  updateGenerationRun(run: RoadmapGenerationRun): Promise<void>;
  getGenerationRun(
    productId: ProductId,
    runId: RoadmapGenerationRunId
  ): Promise<RoadmapGenerationRun | undefined>;
  listGenerationRuns(productId: ProductId): Promise<readonly RoadmapGenerationRun[]>;
  findLatestSucceededGenerationRunByInputDigest(
    productId: ProductId,
    inputDigest: string
  ): Promise<RoadmapGenerationRun | undefined>;

  // Product Roadmap & Append-Only Immutable Revisions
  saveProductRoadmapWithInitialRevision(
    roadmap: ProductRoadmap,
    initialRevision: RoadmapRevision
  ): Promise<void>;
  appendRoadmapRevision(params: {
    readonly roadmap: ProductRoadmap;
    readonly newRevision: RoadmapRevision;
    readonly expectedVersion?: number;
  }): Promise<void>;
  getProductRoadmap(productId: ProductId): Promise<ProductRoadmap | undefined>;
  getRoadmapRevision(
    productId: ProductId,
    revisionId: RoadmapRevisionId
  ): Promise<RoadmapRevision | undefined>;
  getLatestRoadmapRevision(productId: ProductId): Promise<RoadmapRevision | undefined>;
  listRoadmapRevisions(productId: ProductId): Promise<readonly RoadmapRevision[]>;
}
