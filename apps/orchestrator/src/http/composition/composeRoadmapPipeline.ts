import type { IRequirementsRepository } from '../../application/ports/persistence/IRequirementsRepository.js';
import type { IFeatureInventoryRepository } from '../../application/ports/persistence/IFeatureInventoryRepository.js';
import type { ICapabilityAlignmentRepository } from '../../application/ports/persistence/ICapabilityAlignmentRepository.js';
import type { IFeaturePrioritizationRepository } from '../../application/ports/persistence/IFeaturePrioritizationRepository.js';
import type { IRoadmapRepository } from '../../application/ports/persistence/IRoadmapRepository.js';
import type { IGenerationGateway } from '../../application/ports/generation/IGenerationGateway.js';
import { FeatureInventoryExtractionStagePipeline } from '../../application/jobs/FeatureInventoryExtractionStagePipeline.js';
import { CapabilityBacklogAlignmentStagePipeline } from '../../application/jobs/CapabilityBacklogAlignmentStagePipeline.js';
import { FeaturePrioritizationStagePipeline } from '../../application/jobs/FeaturePrioritizationStagePipeline.js';
import { RoadmapGenerationStagePipeline } from '../../application/jobs/RoadmapGenerationStagePipeline.js';
import { RoadmapPlanningStagePipeline } from '../../application/jobs/RoadmapPlanningStagePipeline.js';
import type { AssembleProductContextUseCase } from '../../application/use-cases/product/index.js';

export interface CreateRoadmapPlanningPipelineDeps {
  readonly repository: IRequirementsRepository;
  readonly featureInventoryRepository: IFeatureInventoryRepository;
  readonly capabilityAlignmentRepository: ICapabilityAlignmentRepository;
  readonly featurePrioritizationRepository: IFeaturePrioritizationRepository;
  readonly roadmapRepository: IRoadmapRepository;
  readonly assembleProductContextUseCase: AssembleProductContextUseCase;
  readonly generationGateway: IGenerationGateway;
}

export function createRoadmapPlanningPipeline(deps: CreateRoadmapPlanningPipelineDeps) {
  const {
    repository,
    featureInventoryRepository,
    capabilityAlignmentRepository,
    featurePrioritizationRepository,
    roadmapRepository,
    assembleProductContextUseCase,
    generationGateway
  } = deps;

  const featureInventoryPipeline = new FeatureInventoryExtractionStagePipeline(
    repository,
    featureInventoryRepository,
    assembleProductContextUseCase,
    generationGateway
  );
  const capabilityAlignmentPipeline = new CapabilityBacklogAlignmentStagePipeline(
    repository,
    featureInventoryRepository,
    capabilityAlignmentRepository,
    generationGateway
  );
  const featurePrioritizationPipeline = new FeaturePrioritizationStagePipeline(
    repository,
    featureInventoryRepository,
    capabilityAlignmentRepository,
    featurePrioritizationRepository,
    generationGateway
  );
  const roadmapGenerationPipeline = new RoadmapGenerationStagePipeline(
    repository,
    featureInventoryRepository,
    capabilityAlignmentRepository,
    featurePrioritizationRepository,
    roadmapRepository,
    generationGateway
  );
  const roadmapPlanningPipeline = new RoadmapPlanningStagePipeline(
    featureInventoryPipeline,
    capabilityAlignmentPipeline,
    featurePrioritizationPipeline,
    roadmapGenerationPipeline
  );

  return { roadmapPlanningPipeline };
}
