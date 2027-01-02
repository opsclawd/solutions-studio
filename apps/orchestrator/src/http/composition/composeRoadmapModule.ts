import type { IRequirementsRepository } from '../../application/ports/persistence/IRequirementsRepository.js';
import type { IBackgroundJobRepository } from '../../application/ports/persistence/IBackgroundJobRepository.js';
import type { IFeatureInventoryRepository } from '../../application/ports/persistence/IFeatureInventoryRepository.js';
import type { ICapabilityAlignmentRepository } from '../../application/ports/persistence/ICapabilityAlignmentRepository.js';
import type { IFeaturePrioritizationRepository } from '../../application/ports/persistence/IFeaturePrioritizationRepository.js';
import type { IRoadmapRepository } from '../../application/ports/persistence/IRoadmapRepository.js';
import type { IArchitecturePolicyRepository } from '../../application/ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../application/ports/persistence/IEpicCompilationRepository.js';
import type { IAuthorizationPolicy } from '../../application/ports/identity/IAuthorizationPolicy.js';
import type { BackgroundJobWorker } from '../../application/jobs/BackgroundJobWorker.js';
import {
  GetFounderWorkflowStatusUseCase,
  type CreateSourceUseCase
} from '../../application/use-cases/product/index.js';
import {
  ApproveRoadmapRevisionUseCase,
  GetProductRoadmapUseCase,
  GetRoadmapEpicGraphUseCase,
  GetRoadmapGenerationRunUseCase,
  GetRoadmapRevisionUseCase,
  ListRoadmapGenerationRunsUseCase,
  ListRoadmapRevisionsUseCase,
  StartRoadmapGenerationUseCase
} from '../../application/use-cases/roadmap/RoadmapGenerationUseCases.js';
import {
  CreateDirectEpicInitiativeUseCase,
  EditRoadmapRevisionUseCase,
  EvaluateRoadmapStalenessUseCase,
  GetInitiativeSelectionUseCase,
  ListRoadmapApprovalAuditsUseCase,
  ListRoadmapInitiativeSelectionsUseCase,
  SelectRoadmapEpicInitiativeUseCase
} from '../../application/use-cases/roadmap/RoadmapReviewUseCases.js';
import {
  ArchiveBusinessGoalUseCase,
  CreateBusinessGoalUseCase,
  DeferFeaturePriorityUseCase,
  GetFeatureDependencyGraphUseCase,
  GetFeaturePriorityUseCase,
  GetPriorityProposalRunUseCase,
  ListBusinessGoalsUseCase,
  ListFeaturePrioritiesUseCase,
  ListFeaturePriorityRevisionsUseCase,
  ListPriorityConflictsUseCase,
  ListPriorityProposalRunsUseCase,
  ListProductDecisionProposalsUseCase,
  ListProductFounderDecisionsUseCase,
  ManageFeatureDependencyEdgeUseCase,
  OverrideFeaturePriorityOrderUseCase,
  RecordProductFounderDecisionUseCase,
  ResolvePriorityConflictUseCase,
  ReviewFeaturePriorityUseCase,
  StartFeaturePrioritizationUseCase,
  UpdateBusinessGoalUseCase
} from '../../application/use-cases/roadmap/FeaturePrioritizationUseCases.js';
import {
  GetCapabilityAlignmentRunUseCase,
  GetFeatureAlignmentUseCase,
  ListCapabilityAlignmentRunsUseCase,
  ListFeatureAlignmentRevisionsUseCase,
  ListFeatureAlignmentsUseCase,
  ListTrackerOverlapsUseCase,
  ResolveTrackerOverlapUseCase,
  ReviewFeatureAlignmentUseCase,
  StartCapabilityAlignmentUseCase
} from '../../application/use-cases/roadmap/CapabilityAlignmentUseCases.js';
import {
  GetFeatureExtractionRunUseCase,
  ListFeatureExtractionRunsUseCase,
  StartFeatureInventoryExtractionUseCase
} from '../../application/use-cases/roadmap/FeatureInventoryExtractionUseCases.js';
import {
  ArchiveFeatureUseCase,
  CreateManualFeatureUseCase,
  EditFeatureUseCase,
  GetFeatureUseCase,
  ListFeatureOverlapsUseCase,
  ListFeatureRevisionsUseCase,
  ListFeaturesUseCase,
  ResolveFeatureEvidenceUseCase,
  ResolveFeatureOverlapUseCase,
  TransitionFeatureLifecycleUseCase
} from '../../application/use-cases/roadmap/FeatureInventoryUseCases.js';

export interface ComposeRoadmapModuleDeps {
  readonly repository: IRequirementsRepository;
  readonly jobRepository: IBackgroundJobRepository;
  readonly featureInventoryRepository: IFeatureInventoryRepository;
  readonly capabilityAlignmentRepository: ICapabilityAlignmentRepository;
  readonly featurePrioritizationRepository: IFeaturePrioritizationRepository;
  readonly roadmapRepository: IRoadmapRepository;
  readonly architecturePolicyRepository: IArchitecturePolicyRepository;
  readonly epicCompilationRepository: IEpicCompilationRepository;
  readonly createSourceUseCase: CreateSourceUseCase;
  readonly authorizer: IAuthorizationPolicy;
  readonly backgroundJobWorker: BackgroundJobWorker;
}

export function composeRoadmapModule(deps: ComposeRoadmapModuleDeps) {
  const {
    repository,
    jobRepository,
    featureInventoryRepository,
    capabilityAlignmentRepository,
    featurePrioritizationRepository,
    roadmapRepository,
    architecturePolicyRepository,
    epicCompilationRepository,
    createSourceUseCase,
    authorizer,
    backgroundJobWorker
  } = deps;

  const getFounderWorkflowStatusUseCase = new GetFounderWorkflowStatusUseCase({
    requirementsRepo: repository,
    architecturePolicyRepo: architecturePolicyRepository,
    roadmapRepo: roadmapRepository,
    backgroundJobRepo: jobRepository,
    epicCompilationRepo: epicCompilationRepository
  });

  const startFeatureExtractionUseCase = new StartFeatureInventoryExtractionUseCase(
    repository,
    jobRepository,
    authorizer,
    () => backgroundJobWorker.nudge()
  );
  const listFeatureExtractionRunsUseCase = new ListFeatureExtractionRunsUseCase(
    repository,
    featureInventoryRepository,
    authorizer
  );
  const getFeatureExtractionRunUseCase = new GetFeatureExtractionRunUseCase(
    repository,
    featureInventoryRepository,
    authorizer
  );
  const listFeaturesUseCase = new ListFeaturesUseCase(
    repository,
    featureInventoryRepository,
    authorizer
  );
  const getFeatureUseCase = new GetFeatureUseCase(
    repository,
    featureInventoryRepository,
    authorizer
  );
  const listFeatureRevisionsUseCase = new ListFeatureRevisionsUseCase(
    featureInventoryRepository,
    authorizer
  );
  const createManualFeatureUseCase = new CreateManualFeatureUseCase(
    repository,
    featureInventoryRepository,
    authorizer
  );
  const editFeatureUseCase = new EditFeatureUseCase(featureInventoryRepository, authorizer);
  const transitionFeatureLifecycleUseCase = new TransitionFeatureLifecycleUseCase(
    featureInventoryRepository,
    authorizer
  );
  const archiveFeatureUseCase = new ArchiveFeatureUseCase(featureInventoryRepository, authorizer);
  const resolveFeatureEvidenceUseCase = new ResolveFeatureEvidenceUseCase(
    repository,
    featureInventoryRepository,
    authorizer
  );
  const listFeatureOverlapsUseCase = new ListFeatureOverlapsUseCase(
    featureInventoryRepository,
    authorizer
  );
  const resolveFeatureOverlapUseCase = new ResolveFeatureOverlapUseCase(
    featureInventoryRepository,
    authorizer
  );

  const startCapabilityAlignmentUseCase = new StartCapabilityAlignmentUseCase(
    repository,
    featureInventoryRepository,
    jobRepository,
    authorizer,
    () => backgroundJobWorker.nudge()
  );
  const listCapabilityAlignmentRunsUseCase = new ListCapabilityAlignmentRunsUseCase(
    capabilityAlignmentRepository,
    authorizer
  );
  const getCapabilityAlignmentRunUseCase = new GetCapabilityAlignmentRunUseCase(
    capabilityAlignmentRepository,
    authorizer
  );
  const listFeatureAlignmentsUseCase = new ListFeatureAlignmentsUseCase(
    repository,
    featureInventoryRepository,
    capabilityAlignmentRepository,
    authorizer
  );
  const getFeatureAlignmentUseCase = new GetFeatureAlignmentUseCase(
    repository,
    featureInventoryRepository,
    capabilityAlignmentRepository,
    authorizer
  );
  const listFeatureAlignmentRevisionsUseCase = new ListFeatureAlignmentRevisionsUseCase(
    featureInventoryRepository,
    capabilityAlignmentRepository,
    authorizer
  );
  const reviewFeatureAlignmentUseCase = new ReviewFeatureAlignmentUseCase(
    repository,
    featureInventoryRepository,
    capabilityAlignmentRepository,
    authorizer
  );
  const listTrackerOverlapsUseCase = new ListTrackerOverlapsUseCase(
    capabilityAlignmentRepository,
    authorizer
  );
  const resolveTrackerOverlapUseCase = new ResolveTrackerOverlapUseCase(
    repository,
    capabilityAlignmentRepository,
    authorizer
  );

  const createBusinessGoalUseCase = new CreateBusinessGoalUseCase(
    repository,
    featurePrioritizationRepository,
    authorizer
  );
  const listBusinessGoalsUseCase = new ListBusinessGoalsUseCase(
    repository,
    featurePrioritizationRepository,
    authorizer
  );
  const updateBusinessGoalUseCase = new UpdateBusinessGoalUseCase(
    repository,
    featurePrioritizationRepository,
    authorizer
  );
  const archiveBusinessGoalUseCase = new ArchiveBusinessGoalUseCase(
    repository,
    featurePrioritizationRepository,
    authorizer
  );
  const startFeaturePrioritizationUseCase = new StartFeaturePrioritizationUseCase(
    repository,
    jobRepository,
    authorizer
  );
  const listPriorityProposalRunsUseCase = new ListPriorityProposalRunsUseCase(
    repository,
    featurePrioritizationRepository,
    authorizer
  );
  const getPriorityProposalRunUseCase = new GetPriorityProposalRunUseCase(
    repository,
    featurePrioritizationRepository,
    authorizer
  );
  const listFeaturePrioritiesUseCase = new ListFeaturePrioritiesUseCase(
    repository,
    featurePrioritizationRepository,
    authorizer
  );
  const getFeaturePriorityUseCase = new GetFeaturePriorityUseCase(
    repository,
    featurePrioritizationRepository,
    authorizer
  );
  const listFeaturePriorityRevisionsUseCase = new ListFeaturePriorityRevisionsUseCase(
    repository,
    featurePrioritizationRepository,
    authorizer
  );
  const reviewFeaturePriorityUseCase = new ReviewFeaturePriorityUseCase(
    repository,
    featurePrioritizationRepository,
    authorizer
  );
  const overrideFeaturePriorityOrderUseCase = new OverrideFeaturePriorityOrderUseCase(
    repository,
    featurePrioritizationRepository,
    authorizer
  );
  const deferFeaturePriorityUseCase = new DeferFeaturePriorityUseCase(
    repository,
    featurePrioritizationRepository,
    authorizer
  );
  const getFeatureDependencyGraphUseCase = new GetFeatureDependencyGraphUseCase(
    repository,
    featureInventoryRepository,
    featurePrioritizationRepository,
    authorizer
  );
  const manageFeatureDependencyEdgeUseCase = new ManageFeatureDependencyEdgeUseCase(
    repository,
    featureInventoryRepository,
    featurePrioritizationRepository,
    authorizer
  );
  const listPriorityConflictsUseCase = new ListPriorityConflictsUseCase(
    repository,
    featurePrioritizationRepository,
    authorizer
  );
  const resolvePriorityConflictUseCase = new ResolvePriorityConflictUseCase(
    repository,
    featurePrioritizationRepository,
    authorizer
  );
  const listProductDecisionProposalsUseCase = new ListProductDecisionProposalsUseCase(
    repository,
    authorizer
  );
  const recordProductFounderDecisionUseCase = new RecordProductFounderDecisionUseCase(
    repository,
    authorizer
  );
  const listProductFounderDecisionsUseCase = new ListProductFounderDecisionsUseCase(
    repository,
    authorizer
  );

  const startRoadmapGenerationUseCase = new StartRoadmapGenerationUseCase(
    repository,
    featureInventoryRepository,
    jobRepository,
    authorizer
  );
  const listRoadmapGenerationRunsUseCase = new ListRoadmapGenerationRunsUseCase(
    repository,
    roadmapRepository,
    authorizer
  );
  const getRoadmapGenerationRunUseCase = new GetRoadmapGenerationRunUseCase(
    repository,
    roadmapRepository,
    authorizer
  );
  const getProductRoadmapUseCase = new GetProductRoadmapUseCase(
    repository,
    roadmapRepository,
    authorizer
  );
  const listRoadmapRevisionsUseCase = new ListRoadmapRevisionsUseCase(
    repository,
    roadmapRepository,
    authorizer
  );
  const getRoadmapRevisionUseCase = new GetRoadmapRevisionUseCase(
    repository,
    roadmapRepository,
    authorizer
  );
  const getRoadmapEpicGraphUseCase = new GetRoadmapEpicGraphUseCase(
    repository,
    roadmapRepository,
    authorizer
  );
  const approveRoadmapRevisionUseCase = new ApproveRoadmapRevisionUseCase(
    repository,
    roadmapRepository,
    authorizer,
    featureInventoryRepository,
    featurePrioritizationRepository,
    capabilityAlignmentRepository
  );
  const evaluateRoadmapStalenessUseCase = new EvaluateRoadmapStalenessUseCase(
    repository,
    featureInventoryRepository,
    featurePrioritizationRepository,
    capabilityAlignmentRepository,
    roadmapRepository,
    authorizer
  );
  const editRoadmapRevisionUseCase = new EditRoadmapRevisionUseCase(
    repository,
    featureInventoryRepository,
    featurePrioritizationRepository,
    capabilityAlignmentRepository,
    roadmapRepository,
    authorizer
  );
  const listRoadmapApprovalAuditsUseCase = new ListRoadmapApprovalAuditsUseCase(
    repository,
    roadmapRepository,
    authorizer
  );
  const selectRoadmapEpicInitiativeUseCase = new SelectRoadmapEpicInitiativeUseCase(
    repository,
    featureInventoryRepository,
    featurePrioritizationRepository,
    capabilityAlignmentRepository,
    roadmapRepository,
    authorizer
  );
  const listRoadmapInitiativeSelectionsUseCase = new ListRoadmapInitiativeSelectionsUseCase(
    repository,
    roadmapRepository,
    authorizer
  );
  const getInitiativeSelectionUseCase = new GetInitiativeSelectionUseCase(
    repository,
    roadmapRepository,
    authorizer
  );
  const createDirectEpicInitiativeUseCase = new CreateDirectEpicInitiativeUseCase(
    repository,
    featureInventoryRepository,
    roadmapRepository,
    createSourceUseCase,
    authorizer
  );

  return {
    getFounderWorkflowStatusUseCase,
    startFeatureExtractionUseCase,
    listFeatureExtractionRunsUseCase,
    getFeatureExtractionRunUseCase,
    listFeaturesUseCase,
    getFeatureUseCase,
    listFeatureRevisionsUseCase,
    createManualFeatureUseCase,
    editFeatureUseCase,
    transitionFeatureLifecycleUseCase,
    archiveFeatureUseCase,
    resolveFeatureEvidenceUseCase,
    listFeatureOverlapsUseCase,
    resolveFeatureOverlapUseCase,
    startCapabilityAlignmentUseCase,
    listCapabilityAlignmentRunsUseCase,
    getCapabilityAlignmentRunUseCase,
    listFeatureAlignmentsUseCase,
    getFeatureAlignmentUseCase,
    listFeatureAlignmentRevisionsUseCase,
    reviewFeatureAlignmentUseCase,
    listTrackerOverlapsUseCase,
    resolveTrackerOverlapUseCase,
    createBusinessGoalUseCase,
    listBusinessGoalsUseCase,
    updateBusinessGoalUseCase,
    archiveBusinessGoalUseCase,
    startFeaturePrioritizationUseCase,
    listPriorityProposalRunsUseCase,
    getPriorityProposalRunUseCase,
    listFeaturePrioritiesUseCase,
    getFeaturePriorityUseCase,
    listFeaturePriorityRevisionsUseCase,
    reviewFeaturePriorityUseCase,
    overrideFeaturePriorityOrderUseCase,
    deferFeaturePriorityUseCase,
    getFeatureDependencyGraphUseCase,
    manageFeatureDependencyEdgeUseCase,
    listPriorityConflictsUseCase,
    resolvePriorityConflictUseCase,
    listProductDecisionProposalsUseCase,
    recordProductFounderDecisionUseCase,
    listProductFounderDecisionsUseCase,
    startRoadmapGenerationUseCase,
    listRoadmapGenerationRunsUseCase,
    getRoadmapGenerationRunUseCase,
    getProductRoadmapUseCase,
    listRoadmapRevisionsUseCase,
    getRoadmapRevisionUseCase,
    getRoadmapEpicGraphUseCase,
    approveRoadmapRevisionUseCase,
    evaluateRoadmapStalenessUseCase,
    editRoadmapRevisionUseCase,
    listRoadmapApprovalAuditsUseCase,
    selectRoadmapEpicInitiativeUseCase,
    listRoadmapInitiativeSelectionsUseCase,
    getInitiativeSelectionUseCase,
    createDirectEpicInitiativeUseCase
  };
}
