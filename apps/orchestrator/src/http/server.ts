import fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import type { IEpicCompilationRepository } from '../application/ports/persistence/IEpicCompilationRepository.js';
import cors from '@fastify/cors';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import type { AuthenticatedActor } from '@solutions-studio/domain';
import type {
  ITelemetryRegistry,
  IOperationalLogger
} from '../application/ports/observability/index.js';
import type { PruneRetentionUseCase } from '../application/use-cases/PruneRetentionUseCase.js';
import { observabilityRoutes } from './routes/observability.js';
import { maintenanceRoutes } from './routes/maintenance.js';
import type { GetRequirementsReviewStateUseCase } from '../application/use-cases/GetRequirementsReviewStateUseCase.js';
import type { ReconcileRequirementsUseCase } from '../application/use-cases/ReconcileRequirementsUseCase.js';
import type { CreateRequirementsBaselineUseCase } from '../application/use-cases/CreateRequirementsBaselineUseCase.js';
import type { ProjectBaselineUseCase } from '../application/use-cases/ProjectBaselineUseCase.js';
import type { RecordRequirementsDiscoveryUseCase } from '../application/use-cases/RecordRequirementsDiscoveryUseCase.js';
import type { GetAuthorityBundleUseCase } from '../application/use-cases/GetAuthorityBundleUseCase.js';
import type { RecordEngineeringDecisionUseCase } from '../application/use-cases/RecordEngineeringDecisionUseCase.js';
import type { TransitionEngineeringDecisionUseCase } from '../application/use-cases/TransitionEngineeringDecisionUseCase.js';
import type { GetEngineeringDecisionsUseCase } from '../application/use-cases/GetEngineeringDecisionsUseCase.js';
import type { RecordPolicyConstraintRevisionUseCase } from '../application/use-cases/RecordPolicyConstraintRevisionUseCase.js';
import type { GetPolicyConstraintRevisionUseCase } from '../application/use-cases/GetPolicyConstraintRevisionUseCase.js';
import type { GenerateStoriesProjectionUseCase } from '../application/use-cases/GenerateStoriesProjectionUseCase.js';
import type { GetStoriesUseCase } from '../application/use-cases/GetStoriesUseCase.js';
import type { EvaluateStoryReadinessUseCase } from '../application/use-cases/EvaluateStoryReadinessUseCase.js';
import type { ComputeRequirementCoverageUseCase } from '../application/use-cases/ComputeRequirementCoverageUseCase.js';
import type { BuildStoryDependencyGraphUseCase } from '../application/use-cases/BuildStoryDependencyGraphUseCase.js';
import type { UpdateStoryDependenciesUseCase } from '../application/use-cases/UpdateStoryDependenciesUseCase.js';
import type { UpdateStoryUseCase } from '../application/use-cases/UpdateStoryUseCase.js';
import type { GetEngineeringHandoffBundleUseCase } from '../application/use-cases/GetEngineeringHandoffBundleUseCase.js';
import type { IRequirementsRepository } from '../application/ports/persistence/IRequirementsRepository.js';
import type { IAuthenticator } from '../application/ports/identity/IAuthenticator.js';
import type { IAuthorizationPolicy } from '../application/ports/identity/IAuthorizationPolicy.js';
import { mapErrorToResponse } from './errorMapper.js';
import { reviewRoutes } from './routes/review.js';
import { requirementsRoutes } from './routes/requirements.js';
import { findingsRoutes } from './routes/findings.js';
import { baselinesRoutes } from './routes/baselines.js';
import { discoveriesRoutes } from './routes/discoveries.js';
import { policyConstraintsRoutes } from './routes/policy-constraints.js';
import { decisionsRoutes } from './routes/decisions.js';
import { storiesRoutes } from './routes/stories.js';
import { dependencyGraphRoutes } from './routes/dependency-graph.js';
import { handoffRoutes } from './routes/handoff.js';
import { governanceRoutes } from './routes/governance.js';
import { productsRoutes } from './routes/products.js';
import { repositoriesRoutes } from './routes/repositories.js';
import { repositorySnapshotsRoutes } from './routes/repositorySnapshots.js';
import { sourcesRoutes } from './routes/sources.js';
import { designArtifactsRoutes } from './routes/designArtifacts.js';
import { contextManifestsRoutes } from './routes/contextManifests.js';
import { discoverySessionsRoutes } from './routes/discoverySessions.js';
import { backgroundJobsRoutes } from './routes/backgroundJobs.js';
import { featureInventoryRoutes } from './routes/featureInventory.js';
import { capabilityAlignmentRoutes } from './routes/capabilityAlignment.js';
import { featurePrioritizationRoutes } from './routes/featurePrioritization.js';
import { roadmapGenerationRoutes } from './routes/roadmapGeneration.js';
import { roadmapReviewRoutes } from './routes/roadmapReview.js';
import { epicCompilationRoutes } from './routes/epicCompilation.js';
import { architecturePoliciesRoutes } from './routes/architecturePolicies.js';
import { AsyncOperationRegistry } from './asyncOperationRegistry.js';
import { asyncOperationsRoutes } from './routes/asyncOperations.js';
import type {
  ApproveArchitecturePolicyExceptionUseCase,
  ApproveArchitecturePolicyRevisionUseCase,
  ArchiveArchitecturePolicyUseCase,
  CreateArchitecturePolicyExceptionUseCase,
  CreateArchitecturePolicyRevisionUseCase,
  CreateArchitecturePolicyUseCase,
  GetArchitecturePolicyUseCase,
  ListArchitecturePoliciesUseCase,
  ListArchitecturePolicyProfilesUseCase,
  ProposePreserveExistingArchitecturePolicyUseCase,
  RaiseArchitecturePolicyDecisionProposalUseCase,
  ResolveArchitecturePolicyDecisionUseCase,
  ResolveEffectiveArchitecturePolicyUseCase,
  RevokeArchitecturePolicyExceptionUseCase
} from '../application/use-cases/architecture-policy/index.js';
import type {
  AcceptSharedSolutionDesignDecisionUseCase,
  ResolveSharedSolutionDesignBlockerUseCase,
  ApplyArtifactApplicabilityOverrideUseCase,
  ApproveEpicArchitectureFoundationUseCase,
  ApproveEpicBehavioralSpecUseCase,
  ApproveEpicConditionalArtifactPlanUseCase,
  ApproveEpicStorySetUseCase,
  RunIndependentEpicReviewUseCase,
  GetIndependentEpicReviewUseCase,
  ResolveIndependentReviewEscalationUseCase,
  CompileEpicAcceptanceContractUseCase,
  GetEpicAcceptanceContractUseCase,
  ExportPlanningOnlyEpicSpecUseCase,
  ExportPlanningOnlyPackageUseCase,
  GetEpicHandoffPackageUseCase,
  PinExternalDesignAssetLocatorsUseCase,
  PreviewEpicHandoffPackageUseCase,
  PreviewSdlcGitHubIssuesUseCase,
  PreviewSdlcBatchManifestUseCase,
  GenerateSdlcBatchManifestUseCase,
  GetSdlcBatchManifestUseCase,
  RenderEpicHandoffPackageUseCase,
  ApproveSourceDisclosureExcerptUseCase,
  ApproveEpicCompilationCandidateUseCase,
  RevokeEpicCandidateApprovalUseCase,
  ApproveEpicSharedSolutionDesignUseCase,
  ApproveEpicVisualIntentContractUseCase,
  CancelEpicCompilationUseCase,
  CompileEpicArchitectureFoundationUseCase,
  CompileEpicBehavioralSpecUseCase,
  CompileEpicConditionalArtifactsUseCase,
  CompileEpicStorySetUseCase,
  CompileEpicSharedSolutionDesignUseCase,
  ExportEpicArchitectureFoundationMarkdownUseCase,
  ExportEpicDesignBriefMarkdownUseCase,
  GenerateEpicDesignBriefUseCase,
  GetEpicArchitectureFoundationUseCase,
  GetEpicBehavioralSpecUseCase,
  GetEpicCompilationCandidateUseCase,
  GetEpicConditionalArtifactPlanUseCase,
  GetEpicStorySetUseCase,
  GetEpicDesignBriefUseCase,
  GetEpicSharedSolutionDesignUseCase,
  GetEpicVisualIntentContractUseCase,
  ReconcileEpicDesignUseCase,
  RecordGreenfieldSeedEvidenceUseCase,
  RefreshAndResumeEpicCompilationUseCase,
  RetryEpicCompilationUseCase,
  StartEpicCompilationUseCase,
  UpsertCandidateDesignObservationsUseCase
} from '../application/use-cases/epic-compilation/index.js';
import type {
  ApproveRoadmapRevisionUseCase,
  GetProductRoadmapUseCase,
  GetRoadmapEpicGraphUseCase,
  GetRoadmapGenerationRunUseCase,
  GetRoadmapRevisionUseCase,
  ListRoadmapGenerationRunsUseCase,
  ListRoadmapRevisionsUseCase,
  StartRoadmapGenerationUseCase
} from '../application/use-cases/roadmap/RoadmapGenerationUseCases.js';
import type {
  CreateDirectEpicInitiativeUseCase,
  EditRoadmapRevisionUseCase,
  EvaluateRoadmapStalenessUseCase,
  GetInitiativeSelectionUseCase,
  ListRoadmapApprovalAuditsUseCase,
  ListRoadmapInitiativeSelectionsUseCase,
  SelectRoadmapEpicInitiativeUseCase
} from '../application/use-cases/roadmap/RoadmapReviewUseCases.js';
import type {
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
} from '../application/use-cases/roadmap/FeaturePrioritizationUseCases.js';
import type {
  GetCapabilityAlignmentRunUseCase,
  GetFeatureAlignmentUseCase,
  ListCapabilityAlignmentRunsUseCase,
  ListFeatureAlignmentRevisionsUseCase,
  ListFeatureAlignmentsUseCase,
  ListTrackerOverlapsUseCase,
  ResolveTrackerOverlapUseCase,
  ReviewFeatureAlignmentUseCase,
  StartCapabilityAlignmentUseCase
} from '../application/use-cases/roadmap/CapabilityAlignmentUseCases.js';
import type {
  GetFeatureExtractionRunUseCase,
  ListFeatureExtractionRunsUseCase,
  StartFeatureInventoryExtractionUseCase
} from '../application/use-cases/roadmap/FeatureInventoryExtractionUseCases.js';
import type {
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
} from '../application/use-cases/roadmap/FeatureInventoryUseCases.js';
import type {
  CompileDiscoverySessionUseCase,
  StartDiscoverySessionUseCase,
  ListDiscoverySessionsUseCase,
  GetDiscoverySessionUseCase,
  ListBackgroundJobsUseCase,
  GetBackgroundJobUseCase,
  CancelBackgroundJobUseCase,
  ResumeBackgroundJobUseCase,
  AnalyzeDiscoverySessionUseCase,
  GenerateDiscoveryProposalsUseCase,
  GetDiscoveryProposalUseCase,
  ListDiscoveryProposalsUseCase
} from '../application/use-cases/discovery/DiscoverySessionUseCases.js';
import type {
  BulkApproveFounderDecisionsUseCase,
  ListFounderDecisionsUseCase,
  PreviewBulkFounderDecisionsUseCase,
  RecordFounderDecisionUseCase,
  ReverseFounderDecisionUseCase
} from '../application/use-cases/discovery/FounderDecisionUseCases.js';
import type {
  EvaluateDiscoveryStalenessUseCase,
  FreezeSuccessorBaselineUseCase,
  ReconcileDiscoveryDecisionsUseCase
} from '../application/use-cases/discovery/IterativeReconciliationUseCases.js';
import type {
  EvaluateDiscoveryReadinessUseCase,
  FreezeDiscoveryBaselineUseCase,
  ReopenDiscoveryScopeUseCase
} from '../application/use-cases/discovery/DiscoveryReadinessUseCases.js';
import type {
  CreateProductUseCase,
  GetFounderWorkflowStatusUseCase,
  ListProductsUseCase,
  GetProductUseCase,
  RenameProductUseCase,
  ArchiveProductUseCase,
  CreateInitiativeUseCase,
  ListInitiativesUseCase,
  GetInitiativeUseCase,
  UpdateInitiativeUseCase,
  ArchiveInitiativeUseCase,
  SelectInitiativeRepositoryUseCase,
  RegisterRepositoryUseCase,
  ListRepositoriesUseCase,
  GetRepositoryUseCase,
  VerifyRepositoryUseCase,
  RemoveRepositoryUseCase,
  RefreshRepositorySnapshotUseCase,
  ListRepositorySnapshotsUseCase,
  GetRepositorySnapshotUseCase,
  CheckRepositorySnapshotStalenessUseCase,
  MigrateLegacyScopeUseCase,
  CreateSourceUseCase,
  ListSourcesUseCase,
  GetSourceUseCase,
  GetSourceRevisionUseCase,
  AppendSourceRevisionUseCase,
  UpdateSourceMetadataUseCase,
  SetActiveSourceRevisionUseCase,
  ArchiveSourceUseCase,
  DiffSourceRevisionsUseCase,
  ListSourceLocatorsUseCase,
  ResolveSourceLocatorUseCase,
  GetSourceImpactUseCase,
  ResolvePlanningSourceSelectionUseCase,
  EvaluateBaselineSourceStalenessUseCase,
  ImportDesignArtifactUseCase,
  AppendDesignArtifactRevisionUseCase,
  ListDesignArtifactsUseCase,
  GetDesignArtifactUseCase,
  GetDesignArtifactRevisionUseCase,
  GetDesignAssetContentUseCase,
  SelectActiveDesignRevisionUseCase,
  ApproveDesignVisualIntentUseCase,
  ArchiveDesignArtifactUseCase,
  GetDesignContextUseCase,
  DesignIntakeLimits,
  AssembleProductContextUseCase,
  ListContextManifestsUseCase,
  GetContextManifestUseCase
} from '../application/use-cases/product/index.js';
import type { ExportBacklogUseCase } from '../application/use-cases/ExportBacklogUseCase.js';
import type { EvaluateExportStalenessUseCase } from '../application/use-cases/EvaluateExportStalenessUseCase.js';
import type { GetBacklogExportMappingsUseCase } from '../application/use-cases/GetBacklogExportMappingsUseCase.js';
import { backlogRoutes } from './routes/backlog.js';
import type { RecordValidationRunUseCase } from '../application/use-cases/governance/RecordValidationRunUseCase.js';
import type { ApproveCandidateUseCase } from '../application/use-cases/governance/ApproveCandidateUseCase.js';
import type { EvaluateCandidatePromotionStatusUseCase } from '../application/use-cases/governance/EvaluateCandidatePromotionStatusUseCase.js';
import type { RevokeGovernanceApprovalUseCase } from '../application/use-cases/governance/RevokeGovernanceApprovalUseCase.js';
import type { ExportGovernanceAuditUseCase } from '../application/use-cases/governance/ExportGovernanceAuditUseCase.js';
import type { IGenerationGateway } from '../application/ports/generation/IGenerationGateway.js';
import { GenerationGatewayError } from '../application/ports/generation/GenerationErrors.js';
import type { IBacklogExportGateway } from '../application/ports/backlog/IBacklogExportGateway.js';
import { redactErrorForLog } from '../application/ports/observability/RedactionUtils.js';
import { CorrelationContext } from '../application/ports/observability/CorrelationContext.js';

declare module 'fastify' {
  interface FastifyRequest {
    actor?: AuthenticatedActor;
    correlationId?: string;
  }
}

export interface OrchestratorServerDependencies {
  readonly repository?: IRequirementsRepository;
  readonly asyncOperationRegistry?: AsyncOperationRegistry;
  readonly authenticator?: IAuthenticator;
  readonly authorizer?: IAuthorizationPolicy;
  readonly telemetryRegistry?: ITelemetryRegistry;
  readonly operationalLogger?: IOperationalLogger;
  readonly deploymentMode?: 'live' | 'demo' | 'test';
  readonly pruneRetentionUseCase?: PruneRetentionUseCase;
  readonly generationGateway?: IGenerationGateway;
  readonly backlogExportGateway?: IBacklogExportGateway;
  readonly reviewStateUseCase: GetRequirementsReviewStateUseCase;
  readonly reconcileUseCase: ReconcileRequirementsUseCase;
  readonly baselineUseCase: CreateRequirementsBaselineUseCase;
  readonly projectBaselineUseCase: ProjectBaselineUseCase;
  readonly recordDiscoveryUseCase?: RecordRequirementsDiscoveryUseCase;
  readonly getAuthorityBundleUseCase?: GetAuthorityBundleUseCase;
  readonly recordEngineeringDecisionUseCase?: RecordEngineeringDecisionUseCase;
  readonly transitionEngineeringDecisionUseCase?: TransitionEngineeringDecisionUseCase;
  readonly getEngineeringDecisionsUseCase?: GetEngineeringDecisionsUseCase;
  readonly recordPolicyConstraintRevisionUseCase?: RecordPolicyConstraintRevisionUseCase;
  readonly getPolicyConstraintRevisionUseCase?: GetPolicyConstraintRevisionUseCase;
  readonly generateStoriesProjectionUseCase?: GenerateStoriesProjectionUseCase;
  readonly getStoriesUseCase?: GetStoriesUseCase;
  readonly evaluateStoryReadinessUseCase?: EvaluateStoryReadinessUseCase;
  readonly computeRequirementCoverageUseCase?: ComputeRequirementCoverageUseCase;
  readonly buildStoryDependencyGraphUseCase?: BuildStoryDependencyGraphUseCase;
  readonly updateStoryDependenciesUseCase?: UpdateStoryDependenciesUseCase;
  readonly updateStoryUseCase?: UpdateStoryUseCase;
  readonly getEngineeringHandoffBundleUseCase?: GetEngineeringHandoffBundleUseCase;
  readonly recordValidationRunUseCase?: RecordValidationRunUseCase;
  readonly approveCandidateUseCase?: ApproveCandidateUseCase;
  readonly evaluateCandidatePromotionStatusUseCase?: EvaluateCandidatePromotionStatusUseCase;
  readonly revokeGovernanceApprovalUseCase?: RevokeGovernanceApprovalUseCase;
  readonly exportGovernanceAuditUseCase?: ExportGovernanceAuditUseCase;
  readonly exportBacklogUseCase?: ExportBacklogUseCase;
  readonly evaluateExportStalenessUseCase?: EvaluateExportStalenessUseCase;
  readonly getBacklogExportMappingsUseCase?: GetBacklogExportMappingsUseCase;
  readonly createProductUseCase?: CreateProductUseCase;
  readonly getFounderWorkflowStatusUseCase?: GetFounderWorkflowStatusUseCase;
  readonly listProductsUseCase?: ListProductsUseCase;
  readonly getProductUseCase?: GetProductUseCase;
  readonly renameProductUseCase?: RenameProductUseCase;
  readonly archiveProductUseCase?: ArchiveProductUseCase;
  readonly createInitiativeUseCase?: CreateInitiativeUseCase;
  readonly listInitiativesUseCase?: ListInitiativesUseCase;
  readonly getInitiativeUseCase?: GetInitiativeUseCase;
  readonly updateInitiativeUseCase?: UpdateInitiativeUseCase;
  readonly archiveInitiativeUseCase?: ArchiveInitiativeUseCase;
  readonly selectInitiativeRepositoryUseCase?: SelectInitiativeRepositoryUseCase;
  readonly registerRepositoryUseCase?: RegisterRepositoryUseCase;
  readonly listRepositoriesUseCase?: ListRepositoriesUseCase;
  readonly getRepositoryUseCase?: GetRepositoryUseCase;
  readonly verifyRepositoryUseCase?: VerifyRepositoryUseCase;
  readonly removeRepositoryUseCase?: RemoveRepositoryUseCase;
  readonly refreshRepositorySnapshotUseCase?: RefreshRepositorySnapshotUseCase;
  readonly listRepositorySnapshotsUseCase?: ListRepositorySnapshotsUseCase;
  readonly getRepositorySnapshotUseCase?: GetRepositorySnapshotUseCase;
  readonly checkRepositorySnapshotStalenessUseCase?: CheckRepositorySnapshotStalenessUseCase;
  readonly migrateLegacyScopeUseCase?: MigrateLegacyScopeUseCase;
  readonly createSourceUseCase?: CreateSourceUseCase;
  readonly listSourcesUseCase?: ListSourcesUseCase;
  readonly getSourceUseCase?: GetSourceUseCase;
  readonly getSourceRevisionUseCase?: GetSourceRevisionUseCase;
  readonly appendSourceRevisionUseCase?: AppendSourceRevisionUseCase;
  readonly updateSourceMetadataUseCase?: UpdateSourceMetadataUseCase;
  readonly setActiveSourceRevisionUseCase?: SetActiveSourceRevisionUseCase;
  readonly archiveSourceUseCase?: ArchiveSourceUseCase;
  readonly diffSourceRevisionsUseCase?: DiffSourceRevisionsUseCase;
  readonly listSourceLocatorsUseCase?: ListSourceLocatorsUseCase;
  readonly resolveSourceLocatorUseCase?: ResolveSourceLocatorUseCase;
  readonly getSourceImpactUseCase?: GetSourceImpactUseCase;
  readonly resolvePlanningSourceSelectionUseCase?: ResolvePlanningSourceSelectionUseCase;
  readonly evaluateBaselineSourceStalenessUseCase?: EvaluateBaselineSourceStalenessUseCase;
  readonly importDesignArtifactUseCase?: ImportDesignArtifactUseCase;
  readonly appendDesignArtifactRevisionUseCase?: AppendDesignArtifactRevisionUseCase;
  readonly listDesignArtifactsUseCase?: ListDesignArtifactsUseCase;
  readonly getDesignArtifactUseCase?: GetDesignArtifactUseCase;
  readonly getDesignArtifactRevisionUseCase?: GetDesignArtifactRevisionUseCase;
  readonly getDesignAssetContentUseCase?: GetDesignAssetContentUseCase;
  readonly selectActiveDesignRevisionUseCase?: SelectActiveDesignRevisionUseCase;
  readonly approveDesignVisualIntentUseCase?: ApproveDesignVisualIntentUseCase;
  readonly archiveDesignArtifactUseCase?: ArchiveDesignArtifactUseCase;
  readonly getDesignContextUseCase?: GetDesignContextUseCase;
  readonly designIntakeLimits?: DesignIntakeLimits;
  readonly assembleProductContextUseCase?: AssembleProductContextUseCase;
  readonly listContextManifestsUseCase?: ListContextManifestsUseCase;
  readonly getContextManifestUseCase?: GetContextManifestUseCase;
  readonly startDiscoverySessionUseCase?: StartDiscoverySessionUseCase;
  readonly compileDiscoverySessionUseCase?: CompileDiscoverySessionUseCase;
  readonly listDiscoverySessionsUseCase?: ListDiscoverySessionsUseCase;
  readonly getDiscoverySessionUseCase?: GetDiscoverySessionUseCase;
  readonly analyzeDiscoverySessionUseCase?: AnalyzeDiscoverySessionUseCase;
  readonly generateDiscoveryProposalsUseCase?: GenerateDiscoveryProposalsUseCase;
  readonly listDiscoveryProposalsUseCase?: ListDiscoveryProposalsUseCase;
  readonly getDiscoveryProposalUseCase?: GetDiscoveryProposalUseCase;
  readonly recordFounderDecisionUseCase?: RecordFounderDecisionUseCase;
  readonly previewBulkFounderDecisionsUseCase?: PreviewBulkFounderDecisionsUseCase;
  readonly bulkApproveFounderDecisionsUseCase?: BulkApproveFounderDecisionsUseCase;
  readonly listFounderDecisionsUseCase?: ListFounderDecisionsUseCase;
  readonly reverseFounderDecisionUseCase?: ReverseFounderDecisionUseCase;
  readonly reconcileDiscoveryDecisionsUseCase?: ReconcileDiscoveryDecisionsUseCase;
  readonly evaluateDiscoveryStalenessUseCase?: EvaluateDiscoveryStalenessUseCase;
  readonly freezeSuccessorBaselineUseCase?: FreezeSuccessorBaselineUseCase;
  readonly evaluateDiscoveryReadinessUseCase?: EvaluateDiscoveryReadinessUseCase;
  readonly freezeDiscoveryBaselineUseCase?: FreezeDiscoveryBaselineUseCase;
  readonly reopenDiscoveryScopeUseCase?: ReopenDiscoveryScopeUseCase;
  readonly listBackgroundJobsUseCase?: ListBackgroundJobsUseCase;
  readonly getBackgroundJobUseCase?: GetBackgroundJobUseCase;
  readonly cancelBackgroundJobUseCase?: CancelBackgroundJobUseCase;
  readonly resumeBackgroundJobUseCase?: ResumeBackgroundJobUseCase;
  readonly startFeatureExtractionUseCase?: StartFeatureInventoryExtractionUseCase;
  readonly listFeatureExtractionRunsUseCase?: ListFeatureExtractionRunsUseCase;
  readonly getFeatureExtractionRunUseCase?: GetFeatureExtractionRunUseCase;
  readonly listFeaturesUseCase?: ListFeaturesUseCase;
  readonly getFeatureUseCase?: GetFeatureUseCase;
  readonly listFeatureRevisionsUseCase?: ListFeatureRevisionsUseCase;
  readonly createManualFeatureUseCase?: CreateManualFeatureUseCase;
  readonly editFeatureUseCase?: EditFeatureUseCase;
  readonly transitionFeatureLifecycleUseCase?: TransitionFeatureLifecycleUseCase;
  readonly archiveFeatureUseCase?: ArchiveFeatureUseCase;
  readonly resolveFeatureEvidenceUseCase?: ResolveFeatureEvidenceUseCase;
  readonly listFeatureOverlapsUseCase?: ListFeatureOverlapsUseCase;
  readonly resolveFeatureOverlapUseCase?: ResolveFeatureOverlapUseCase;
  readonly startCapabilityAlignmentUseCase?: StartCapabilityAlignmentUseCase;
  readonly listCapabilityAlignmentRunsUseCase?: ListCapabilityAlignmentRunsUseCase;
  readonly getCapabilityAlignmentRunUseCase?: GetCapabilityAlignmentRunUseCase;
  readonly listFeatureAlignmentsUseCase?: ListFeatureAlignmentsUseCase;
  readonly getFeatureAlignmentUseCase?: GetFeatureAlignmentUseCase;
  readonly listFeatureAlignmentRevisionsUseCase?: ListFeatureAlignmentRevisionsUseCase;
  readonly reviewFeatureAlignmentUseCase?: ReviewFeatureAlignmentUseCase;
  readonly listTrackerOverlapsUseCase?: ListTrackerOverlapsUseCase;
  readonly resolveTrackerOverlapUseCase?: ResolveTrackerOverlapUseCase;
  readonly createBusinessGoalUseCase?: CreateBusinessGoalUseCase;
  readonly listBusinessGoalsUseCase?: ListBusinessGoalsUseCase;
  readonly updateBusinessGoalUseCase?: UpdateBusinessGoalUseCase;
  readonly archiveBusinessGoalUseCase?: ArchiveBusinessGoalUseCase;
  readonly startFeaturePrioritizationUseCase?: StartFeaturePrioritizationUseCase;
  readonly listPriorityProposalRunsUseCase?: ListPriorityProposalRunsUseCase;
  readonly getPriorityProposalRunUseCase?: GetPriorityProposalRunUseCase;
  readonly listFeaturePrioritiesUseCase?: ListFeaturePrioritiesUseCase;
  readonly getFeaturePriorityUseCase?: GetFeaturePriorityUseCase;
  readonly listFeaturePriorityRevisionsUseCase?: ListFeaturePriorityRevisionsUseCase;
  readonly reviewFeaturePriorityUseCase?: ReviewFeaturePriorityUseCase;
  readonly overrideFeaturePriorityOrderUseCase?: OverrideFeaturePriorityOrderUseCase;
  readonly deferFeaturePriorityUseCase?: DeferFeaturePriorityUseCase;
  readonly getFeatureDependencyGraphUseCase?: GetFeatureDependencyGraphUseCase;
  readonly manageFeatureDependencyEdgeUseCase?: ManageFeatureDependencyEdgeUseCase;
  readonly listPriorityConflictsUseCase?: ListPriorityConflictsUseCase;
  readonly resolvePriorityConflictUseCase?: ResolvePriorityConflictUseCase;
  readonly listProductDecisionProposalsUseCase?: ListProductDecisionProposalsUseCase;
  readonly recordProductFounderDecisionUseCase?: RecordProductFounderDecisionUseCase;
  readonly listProductFounderDecisionsUseCase?: ListProductFounderDecisionsUseCase;
  readonly startRoadmapGenerationUseCase?: StartRoadmapGenerationUseCase;
  readonly listRoadmapGenerationRunsUseCase?: ListRoadmapGenerationRunsUseCase;
  readonly getRoadmapGenerationRunUseCase?: GetRoadmapGenerationRunUseCase;
  readonly getProductRoadmapUseCase?: GetProductRoadmapUseCase;
  readonly listRoadmapRevisionsUseCase?: ListRoadmapRevisionsUseCase;
  readonly getRoadmapRevisionUseCase?: GetRoadmapRevisionUseCase;
  readonly getRoadmapEpicGraphUseCase?: GetRoadmapEpicGraphUseCase;
  readonly approveRoadmapRevisionUseCase?: ApproveRoadmapRevisionUseCase;
  readonly evaluateRoadmapStalenessUseCase?: EvaluateRoadmapStalenessUseCase;
  readonly editRoadmapRevisionUseCase?: EditRoadmapRevisionUseCase;
  readonly listRoadmapApprovalAuditsUseCase?: ListRoadmapApprovalAuditsUseCase;
  readonly selectRoadmapEpicInitiativeUseCase?: SelectRoadmapEpicInitiativeUseCase;
  readonly listRoadmapInitiativeSelectionsUseCase?: ListRoadmapInitiativeSelectionsUseCase;
  readonly getInitiativeSelectionUseCase?: GetInitiativeSelectionUseCase;
  readonly createDirectEpicInitiativeUseCase?: CreateDirectEpicInitiativeUseCase;
  readonly startEpicCompilationUseCase?: StartEpicCompilationUseCase;
  readonly getEpicCompilationCandidateUseCase?: GetEpicCompilationCandidateUseCase;
  readonly refreshAndResumeEpicCompilationUseCase?: RefreshAndResumeEpicCompilationUseCase;
  readonly cancelEpicCompilationUseCase?: CancelEpicCompilationUseCase;
  readonly retryEpicCompilationUseCase?: RetryEpicCompilationUseCase;
  readonly compileEpicBehavioralSpecUseCase?: CompileEpicBehavioralSpecUseCase;
  readonly getEpicBehavioralSpecUseCase?: GetEpicBehavioralSpecUseCase;
  readonly approveEpicBehavioralSpecUseCase?: ApproveEpicBehavioralSpecUseCase;
  readonly compileEpicArchitectureFoundationUseCase?: CompileEpicArchitectureFoundationUseCase;
  readonly getEpicArchitectureFoundationUseCase?: GetEpicArchitectureFoundationUseCase;
  readonly exportEpicArchitectureFoundationMarkdownUseCase?: ExportEpicArchitectureFoundationMarkdownUseCase;
  readonly approveEpicArchitectureFoundationUseCase?: ApproveEpicArchitectureFoundationUseCase;
  readonly recordGreenfieldSeedEvidenceUseCase?: RecordGreenfieldSeedEvidenceUseCase;
  readonly compileEpicSharedSolutionDesignUseCase?: CompileEpicSharedSolutionDesignUseCase;
  readonly getEpicSharedSolutionDesignUseCase?: GetEpicSharedSolutionDesignUseCase;
  readonly approveEpicSharedSolutionDesignUseCase?: ApproveEpicSharedSolutionDesignUseCase;
  readonly acceptSharedSolutionDesignDecisionUseCase?: AcceptSharedSolutionDesignDecisionUseCase;
  readonly resolveSharedSolutionDesignBlockerUseCase?: ResolveSharedSolutionDesignBlockerUseCase;
  readonly generateEpicDesignBriefUseCase?: GenerateEpicDesignBriefUseCase;
  readonly getEpicDesignBriefUseCase?: GetEpicDesignBriefUseCase;
  readonly exportEpicDesignBriefMarkdownUseCase?: ExportEpicDesignBriefMarkdownUseCase;
  readonly reconcileEpicDesignUseCase?: ReconcileEpicDesignUseCase;
  readonly getEpicVisualIntentContractUseCase?: GetEpicVisualIntentContractUseCase;
  readonly approveEpicVisualIntentContractUseCase?: ApproveEpicVisualIntentContractUseCase;
  readonly upsertCandidateDesignObservationsUseCase?: UpsertCandidateDesignObservationsUseCase;
  readonly compileEpicConditionalArtifactsUseCase?: CompileEpicConditionalArtifactsUseCase;
  readonly getEpicConditionalArtifactPlanUseCase?: GetEpicConditionalArtifactPlanUseCase;
  readonly applyArtifactApplicabilityOverrideUseCase?: ApplyArtifactApplicabilityOverrideUseCase;
  readonly approveEpicConditionalArtifactPlanUseCase?: ApproveEpicConditionalArtifactPlanUseCase;
  readonly compileEpicStorySetUseCase?: CompileEpicStorySetUseCase;
  readonly getEpicStorySetUseCase?: GetEpicStorySetUseCase;
  readonly approveEpicStorySetUseCase?: ApproveEpicStorySetUseCase;
  readonly runIndependentEpicReviewUseCase?: RunIndependentEpicReviewUseCase;
  readonly getIndependentEpicReviewUseCase?: GetIndependentEpicReviewUseCase;
  readonly resolveIndependentReviewEscalationUseCase?: ResolveIndependentReviewEscalationUseCase;
  readonly compileEpicAcceptanceContractUseCase?: CompileEpicAcceptanceContractUseCase;
  readonly getEpicAcceptanceContractUseCase?: GetEpicAcceptanceContractUseCase;
  readonly exportPlanningOnlyEpicSpecUseCase?: ExportPlanningOnlyEpicSpecUseCase;
  readonly approveEpicCompilationCandidateUseCase?: ApproveEpicCompilationCandidateUseCase;
  readonly revokeEpicCandidateApprovalUseCase?: RevokeEpicCandidateApprovalUseCase;
  readonly pinExternalDesignAssetLocatorsUseCase?: PinExternalDesignAssetLocatorsUseCase;
  readonly approveSourceDisclosureExcerptUseCase?: ApproveSourceDisclosureExcerptUseCase;
  readonly previewEpicHandoffPackageUseCase?: PreviewEpicHandoffPackageUseCase;
  readonly previewSdlcGitHubIssuesUseCase?: PreviewSdlcGitHubIssuesUseCase;
  readonly previewSdlcBatchManifestUseCase?: PreviewSdlcBatchManifestUseCase;
  readonly generateSdlcBatchManifestUseCase?: GenerateSdlcBatchManifestUseCase;
  readonly getSdlcBatchManifestUseCase?: GetSdlcBatchManifestUseCase;
  readonly renderEpicHandoffPackageUseCase?: RenderEpicHandoffPackageUseCase;
  readonly getEpicHandoffPackageUseCase?: GetEpicHandoffPackageUseCase;
  readonly exportPlanningOnlyPackageUseCase?: ExportPlanningOnlyPackageUseCase;
  readonly epicCompilationRepository?: IEpicCompilationRepository;
  readonly listArchitecturePolicyProfilesUseCase?: ListArchitecturePolicyProfilesUseCase;
  readonly listArchitecturePoliciesUseCase?: ListArchitecturePoliciesUseCase;
  readonly getArchitecturePolicyUseCase?: GetArchitecturePolicyUseCase;
  readonly createArchitecturePolicyUseCase?: CreateArchitecturePolicyUseCase;
  readonly proposePreserveExistingArchitecturePolicyUseCase?: ProposePreserveExistingArchitecturePolicyUseCase;
  readonly createArchitecturePolicyRevisionUseCase?: CreateArchitecturePolicyRevisionUseCase;
  readonly approveArchitecturePolicyRevisionUseCase?: ApproveArchitecturePolicyRevisionUseCase;
  readonly archiveArchitecturePolicyUseCase?: ArchiveArchitecturePolicyUseCase;
  readonly createArchitecturePolicyExceptionUseCase?: CreateArchitecturePolicyExceptionUseCase;
  readonly approveArchitecturePolicyExceptionUseCase?: ApproveArchitecturePolicyExceptionUseCase;
  readonly revokeArchitecturePolicyExceptionUseCase?: RevokeArchitecturePolicyExceptionUseCase;
  readonly resolveEffectiveArchitecturePolicyUseCase?: ResolveEffectiveArchitecturePolicyUseCase;
  readonly raiseArchitecturePolicyDecisionProposalUseCase?: RaiseArchitecturePolicyDecisionProposalUseCase;
  readonly resolveArchitecturePolicyDecisionUseCase?: ResolveArchitecturePolicyDecisionUseCase;
}

export function buildServer(
  deps: OrchestratorServerDependencies,
  options?: FastifyServerOptions
): FastifyInstance {
  // Ensure logger redacts authorization headers unconditionally (including when options.logger is true or undefined)
  const defaultRedact = [
    'req.headers.authorization',
    'req.headers.Authorization',
    'req.headers.cookie',
    'req.headers["x-api-key"]'
  ];
  const defaultSerializers = {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    req(req: any) {
      const rawUrl = req.raw?.url ?? req.url ?? '';
      const pathname = rawUrl.split('?')[0];
      return {
        method: req.method,
        url: pathname,
        version: req.headers?.['accept-version'],
        host: req.headers?.host,
        remoteAddress: req.socket?.remoteAddress
      };
    }
  };

  let effectiveLogger: FastifyServerOptions['logger'];
  if (options?.logger === false) {
    effectiveLogger = false;
  } else if (options?.logger === true || options?.logger === undefined) {
    effectiveLogger = {
      redact: defaultRedact,
      serializers: defaultSerializers
    };
  } else if (typeof options?.logger === 'object' && options.logger !== null) {
    effectiveLogger = {
      ...options.logger,
      redact: Array.from(
        new Set([
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          ...((options.logger as any).redact ?? []),
          ...defaultRedact
        ])
      ),
      serializers: {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ...((options.logger as any).serializers ?? {}),
        ...defaultSerializers
      }
    };
  } else {
    effectiveLogger = options?.logger;
  }

  const app = fastify({
    ...options,
    logger: effectiveLogger
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  const rawOrigins = process.env.CORS_ORIGINS ?? process.env.CORS_ORIGIN;
  const allowedOrigins = rawOrigins
    ? rawOrigins.split(',').map((o) => o.trim())
    : ['http://localhost:3000', 'http://127.0.0.1:3000'];

  app.register(cors, {
    origin: allowedOrigins,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS']
  });

  app.setErrorHandler((error, _request, reply) => {
    const mapped = mapErrorToResponse(error);
    if (mapped.statusCode >= 500) {
      if (error instanceof GenerationGatewayError) {
        _request.log?.error?.(redactErrorForLog(error));
      } else {
        _request.log?.error?.(error);
      }
    }
    return reply.status(mapped.statusCode).send(mapped.body);
  });

  // Correlation ID extraction & propagation hook
  app.addHook('onRequest', (request, reply, done) => {
    const incomingCorrelation = (request.headers['x-correlation-id'] ??
      request.headers['x-request-id']) as string | undefined;
    const correlationId = incomingCorrelation?.trim() || CorrelationContext.generateCorrelationId();
    request.correlationId = correlationId;

    CorrelationContext.run(correlationId, () => {
      done();
    });
  });

  // Correlation ID header injection hook
  app.addHook('onSend', async (request, reply) => {
    if (request.correlationId) {
      reply.header('x-correlation-id', request.correlationId);
      reply.header('X-Correlation-ID', request.correlationId);
    }
  });

  // Request completion logging & telemetry hook
  app.addHook('onResponse', async (request, reply) => {
    const durationMs = Math.round(reply.elapsedTime);
    const safeUrl = request.routeOptions?.url ?? request.url.split('?')[0];

    deps.operationalLogger?.log(
      'http.request.completed',
      {
        method: request.method,
        url: safeUrl,
        statusCode: reply.statusCode,
        durationMs
      },
      {
        correlationId: request.correlationId,
        actorId: request.actor?.id
      }
    );

    if (deps.telemetryRegistry) {
      const route = request.routeOptions?.url ?? 'unmatched';
      deps.telemetryRegistry.incrementCounter('solutions_studio_http_requests_total', {
        method: request.method,
        route,
        status_code: reply.statusCode
      });
      deps.telemetryRegistry.observeHistogram(
        'solutions_studio_http_request_duration_ms',
        durationMs,
        {
          method: request.method,
          route
        }
      );
    }
  });

  // Authentication hook
  app.addHook('onRequest', async (request) => {
    if (
      request.url.startsWith('/api/health') ||
      request.url.startsWith('/api/metrics') ||
      request.url.startsWith('/api/telemetry')
    ) {
      return;
    }

    const authHeader = request.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader;

    if (deps.authenticator) {
      try {
        const actor = await deps.authenticator.authenticate(token);
        request.actor = actor;
        CorrelationContext.setActorId(actor.id);

        const capsCount = actor.capabilities
          ? Array.isArray(actor.capabilities)
            ? actor.capabilities.length
            : (actor.capabilities as Set<string>).size
          : 0;

        deps.operationalLogger?.log(
          'identity.actor.authenticated',
          {
            actorId: actor.id,
            actorType: actor.actorType,
            capabilitiesCount: capsCount
          },
          {
            correlationId: request.correlationId,
            actorId: actor.id
          }
        );
      } catch (authErr) {
        if (deps.telemetryRegistry) {
          const reason =
            authErr && typeof authErr === 'object' && 'reason' in authErr
              ? String((authErr as { reason: unknown }).reason)
              : 'UNAUTHENTICATED';
          deps.telemetryRegistry.incrementCounter('solutions_studio_auth_failures_total', {
            reason
          });
        }
        throw authErr;
      }
    }
  });

  // Public health endpoints
  app.get('/api/health', async (_request, reply) => {
    if (deps.repository?.checkStorageHealth || deps.repository?.checkHealth) {
      try {
        const checkFn = deps.repository.checkStorageHealth
          ? deps.repository.checkStorageHealth.bind(deps.repository)
          : deps.repository.checkHealth!.bind(deps.repository);
        const report = await checkFn();
        if (report.status === 'unhealthy') {
          return reply.status(503).send(report);
        }
      } catch (err) {
        return reply.status(503).send({
          status: 'unhealthy',
          timestamp: new Date().toISOString(),
          error: err instanceof Error ? err.message : String(err)
        });
      }
    }
    return { status: 'ok' };
  });

  app.get('/api/health/live', async () => {
    return {
      status: 'ok',
      uptime: process.uptime(),
      timestamp: new Date().toISOString()
    };
  });

  app.get('/api/health/ready', async (_request, reply) => {
    let storageReport: Record<string, unknown> | undefined = undefined;
    let isStorageHealthy = true;

    if (deps.repository?.checkStorageHealth || deps.repository?.checkHealth) {
      try {
        const checkFn = deps.repository.checkStorageHealth
          ? deps.repository.checkStorageHealth.bind(deps.repository)
          : deps.repository.checkHealth!.bind(deps.repository);
        const report = await checkFn();
        storageReport = report as unknown as Record<string, unknown>;
        if (report.status === 'unhealthy') {
          isStorageHealthy = false;
        }
      } catch (err) {
        isStorageHealthy = false;
        storageReport = {
          status: 'unhealthy',
          timestamp: new Date().toISOString(),
          error: err instanceof Error ? err.message : String(err)
        };
      }
    }

    let identityReport: Record<string, unknown> | undefined = undefined;
    let isIdentityHealthy = true;

    if (deps.authenticator?.checkHealth) {
      try {
        const report = await deps.authenticator.checkHealth();
        identityReport = report as unknown as Record<string, unknown>;
        if (report.status === 'unhealthy') {
          isIdentityHealthy = false;
        }
      } catch (err) {
        isIdentityHealthy = false;
        identityReport = {
          status: 'unhealthy',
          provider: 'unknown',
          reachable: false,
          error: err instanceof Error ? err.message : String(err)
        };
      }
    }

    let generationReport: Record<string, unknown> | undefined = undefined;
    let isGenerationHealthy = true;
    let isGenerationDegraded = false;

    if (deps.generationGateway?.checkHealth) {
      try {
        const report = await deps.generationGateway.checkHealth();
        generationReport = report as unknown as Record<string, unknown>;
        if (report.status === 'unhealthy') {
          isGenerationHealthy = false;
        } else if (report.status === 'degraded') {
          isGenerationDegraded = true;
        }
      } catch (err) {
        isGenerationHealthy = false;
        generationReport = {
          status: 'unhealthy',
          provider: 'unknown',
          available: false,
          error: err instanceof Error ? err.message : String(err)
        };
      }
    } else {
      const generationProvider = process.env.GENERATION_PROVIDER ?? 'fake';
      const available = generationProvider === 'fake' || generationProvider === 'fixture-replay';
      generationReport = {
        status: available ? 'healthy' : 'unhealthy',
        provider: generationProvider,
        available,
        ...(available
          ? {}
          : { error: `Generation provider '${generationProvider}' requires runtime CLI check` })
      };
      if (!available) {
        isGenerationHealthy = false;
      }
    }

    let backlogReport: Record<string, unknown> | undefined = undefined;
    let isBacklogDegraded = false;

    if (deps.backlogExportGateway?.checkHealth) {
      try {
        const report = await deps.backlogExportGateway.checkHealth();
        backlogReport = report as unknown as Record<string, unknown>;
        if (report.status === 'unhealthy') {
          isBacklogDegraded = true;
        } else if (report.status === 'degraded' || report.status === 'unconfigured') {
          isBacklogDegraded = true;
        }
      } catch (err) {
        isBacklogDegraded = true;
        backlogReport = {
          status: 'unhealthy',
          provider: 'github-issues',
          reachable: false,
          error: err instanceof Error ? err.message : String(err)
        };
      }
    } else {
      const hasToken = Boolean(process.env.GITHUB_TOKEN);
      backlogReport = {
        status: hasToken ? 'healthy' : 'degraded',
        provider: 'github-issues',
        reachable: hasToken,
        ...(hasToken ? {} : { error: 'Unconfigured: GITHUB_TOKEN not set' })
      };
      if (!hasToken) {
        isBacklogDegraded = true;
      }
    }

    // Storage, Identity, and Generation are critical dependencies
    const isCriticalHealthy = isStorageHealthy && isIdentityHealthy && isGenerationHealthy;
    const overallStatus = !isCriticalHealthy
      ? 'unhealthy'
      : isBacklogDegraded || isGenerationDegraded
        ? 'degraded'
        : 'healthy';
    const statusCode = isCriticalHealthy ? 200 : 503;

    const deploymentMode =
      deps.deploymentMode ??
      (process.env.NODE_ENV === 'test'
        ? 'test'
        : process.env.DEPLOYMENT_MODE?.trim().toLowerCase() === 'demo' ||
            process.env.ALLOW_DEMO_CREDENTIALS?.trim().toLowerCase() === 'true'
          ? 'demo'
          : 'live');

    const responseBody = {
      status: overallStatus,
      deploymentMode,
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      version: '0.1.0',
      database: storageReport?.database,
      objectStore: storageReport?.objectStore,
      identity: identityReport,
      generation: generationReport,
      backlog: backlogReport,
      dependencies: {
        database: storageReport?.database,
        objectStore: storageReport?.objectStore,
        identity: identityReport,
        generation: generationReport,
        backlog: backlogReport
      }
    };

    return reply.status(statusCode).send(responseBody);
  });

  // Current authenticated actor endpoint
  app.get('/api/auth/me', async (request, reply) => {
    if (!request.actor) {
      return reply.status(401).send({
        code: 'UNAUTHENTICATED',
        message: 'No authenticated actor'
      });
    }
    return reply.status(200).send({
      id: request.actor.id,
      name: request.actor.name,
      email: request.actor.email,
      actorType: request.actor.actorType,
      capabilities: Array.from(request.actor.capabilities)
    });
  });

  app.register(reviewRoutes, {
    reviewStateUseCase: deps.reviewStateUseCase,
    repository: deps.repository
  });

  app.register(requirementsRoutes, {
    reconcileUseCase: deps.reconcileUseCase,
    authorizer: deps.authorizer,
    repository: deps.repository
  });

  app.register(findingsRoutes, {
    reconcileUseCase: deps.reconcileUseCase,
    authorizer: deps.authorizer,
    repository: deps.repository
  });

  const asyncOperationRegistry = deps.asyncOperationRegistry ?? new AsyncOperationRegistry();
  if (deps.repository) {
    app.register(asyncOperationsRoutes, {
      asyncOperationRegistry,
      repository: deps.repository
    });
  }

  app.register(baselinesRoutes, {
    baselineUseCase: deps.baselineUseCase,
    projectBaselineUseCase: deps.projectBaselineUseCase,
    reviewStateUseCase: deps.reviewStateUseCase,
    getAuthorityBundleUseCase: deps.getAuthorityBundleUseCase,
    recordEngineeringDecisionUseCase: deps.recordEngineeringDecisionUseCase,
    getEngineeringDecisionsUseCase: deps.getEngineeringDecisionsUseCase,
    computeRequirementCoverageUseCase: deps.computeRequirementCoverageUseCase,
    evaluateBaselineSourceStalenessUseCase: deps.evaluateBaselineSourceStalenessUseCase,
    authorizer: deps.authorizer,
    repository: deps.repository,
    asyncOperationRegistry
  });

  if (deps.recordDiscoveryUseCase) {
    app.register(discoveriesRoutes, {
      recordDiscoveryUseCase: deps.recordDiscoveryUseCase,
      authorizer: deps.authorizer,
      repository: deps.repository
    });
  }

  if (deps.recordPolicyConstraintRevisionUseCase && deps.getPolicyConstraintRevisionUseCase) {
    app.register(policyConstraintsRoutes, {
      recordPolicyConstraintRevisionUseCase: deps.recordPolicyConstraintRevisionUseCase,
      getPolicyConstraintRevisionUseCase: deps.getPolicyConstraintRevisionUseCase,
      authorizer: deps.authorizer,
      repository: deps.repository
    });
  }

  if (deps.transitionEngineeringDecisionUseCase && deps.getEngineeringDecisionsUseCase) {
    app.register(decisionsRoutes, {
      transitionEngineeringDecisionUseCase: deps.transitionEngineeringDecisionUseCase,
      getEngineeringDecisionsUseCase: deps.getEngineeringDecisionsUseCase,
      authorizer: deps.authorizer,
      repository: deps.repository
    });
  }

  if (deps.generateStoriesProjectionUseCase && deps.getStoriesUseCase) {
    app.register(storiesRoutes, {
      generateStoriesProjectionUseCase: deps.generateStoriesProjectionUseCase,
      getStoriesUseCase: deps.getStoriesUseCase,
      evaluateStoryReadinessUseCase: deps.evaluateStoryReadinessUseCase,
      updateStoryDependenciesUseCase: deps.updateStoryDependenciesUseCase,
      updateStoryUseCase: deps.updateStoryUseCase,
      authorizer: deps.authorizer,
      repository: deps.repository
    });
  }

  if (deps.buildStoryDependencyGraphUseCase) {
    app.register(dependencyGraphRoutes, {
      buildStoryDependencyGraphUseCase: deps.buildStoryDependencyGraphUseCase,
      repository: deps.repository
    });
  }

  if (deps.getEngineeringHandoffBundleUseCase) {
    app.register(handoffRoutes, {
      getEngineeringHandoffBundleUseCase: deps.getEngineeringHandoffBundleUseCase,
      authorizer: deps.authorizer,
      repository: deps.repository
    });
  }

  if (
    deps.createProductUseCase &&
    deps.listProductsUseCase &&
    deps.getProductUseCase &&
    deps.renameProductUseCase &&
    deps.archiveProductUseCase &&
    deps.createInitiativeUseCase &&
    deps.listInitiativesUseCase &&
    deps.getInitiativeUseCase &&
    deps.updateInitiativeUseCase &&
    deps.archiveInitiativeUseCase &&
    deps.migrateLegacyScopeUseCase
  ) {
    app.register(productsRoutes, {
      createProductUseCase: deps.createProductUseCase,
      listProductsUseCase: deps.listProductsUseCase,
      getProductUseCase: deps.getProductUseCase,
      renameProductUseCase: deps.renameProductUseCase,
      archiveProductUseCase: deps.archiveProductUseCase,
      createInitiativeUseCase: deps.createInitiativeUseCase,
      listInitiativesUseCase: deps.listInitiativesUseCase,
      getInitiativeUseCase: deps.getInitiativeUseCase,
      updateInitiativeUseCase: deps.updateInitiativeUseCase,
      archiveInitiativeUseCase: deps.archiveInitiativeUseCase,
      migrateLegacyScopeUseCase: deps.migrateLegacyScopeUseCase,
      ...(deps.getFounderWorkflowStatusUseCase
        ? { getFounderWorkflowStatusUseCase: deps.getFounderWorkflowStatusUseCase }
        : {}),
      authorizer: deps.authorizer
    });
  }

  if (
    deps.registerRepositoryUseCase &&
    deps.listRepositoriesUseCase &&
    deps.getRepositoryUseCase &&
    deps.verifyRepositoryUseCase &&
    deps.removeRepositoryUseCase &&
    deps.selectInitiativeRepositoryUseCase
  ) {
    app.register(repositoriesRoutes, {
      registerRepositoryUseCase: deps.registerRepositoryUseCase,
      listRepositoriesUseCase: deps.listRepositoriesUseCase,
      getRepositoryUseCase: deps.getRepositoryUseCase,
      verifyRepositoryUseCase: deps.verifyRepositoryUseCase,
      removeRepositoryUseCase: deps.removeRepositoryUseCase,
      selectInitiativeRepositoryUseCase: deps.selectInitiativeRepositoryUseCase,
      authorizer: deps.authorizer
    });
  }

  if (
    deps.refreshRepositorySnapshotUseCase &&
    deps.listRepositorySnapshotsUseCase &&
    deps.getRepositorySnapshotUseCase &&
    deps.checkRepositorySnapshotStalenessUseCase
  ) {
    app.register(repositorySnapshotsRoutes, {
      refreshRepositorySnapshotUseCase: deps.refreshRepositorySnapshotUseCase,
      listRepositorySnapshotsUseCase: deps.listRepositorySnapshotsUseCase,
      getRepositorySnapshotUseCase: deps.getRepositorySnapshotUseCase,
      checkRepositorySnapshotStalenessUseCase: deps.checkRepositorySnapshotStalenessUseCase,
      authorizer: deps.authorizer,
      asyncOperationRegistry
    });
  }

  if (
    deps.createSourceUseCase &&
    deps.listSourcesUseCase &&
    deps.getSourceUseCase &&
    deps.getSourceRevisionUseCase &&
    deps.appendSourceRevisionUseCase &&
    deps.updateSourceMetadataUseCase
  ) {
    app.register(sourcesRoutes, {
      createSourceUseCase: deps.createSourceUseCase,
      listSourcesUseCase: deps.listSourcesUseCase,
      getSourceUseCase: deps.getSourceUseCase,
      getSourceRevisionUseCase: deps.getSourceRevisionUseCase,
      appendSourceRevisionUseCase: deps.appendSourceRevisionUseCase,
      updateSourceMetadataUseCase: deps.updateSourceMetadataUseCase,
      setActiveSourceRevisionUseCase: deps.setActiveSourceRevisionUseCase,
      archiveSourceUseCase: deps.archiveSourceUseCase,
      diffSourceRevisionsUseCase: deps.diffSourceRevisionsUseCase,
      listSourceLocatorsUseCase: deps.listSourceLocatorsUseCase,
      resolveSourceLocatorUseCase: deps.resolveSourceLocatorUseCase,
      getSourceImpactUseCase: deps.getSourceImpactUseCase,
      resolvePlanningSourceSelectionUseCase: deps.resolvePlanningSourceSelectionUseCase,
      authorizer: deps.authorizer
    });
  }

  if (
    deps.importDesignArtifactUseCase &&
    deps.appendDesignArtifactRevisionUseCase &&
    deps.listDesignArtifactsUseCase &&
    deps.getDesignArtifactUseCase &&
    deps.getDesignArtifactRevisionUseCase &&
    deps.getDesignAssetContentUseCase &&
    deps.selectActiveDesignRevisionUseCase &&
    deps.approveDesignVisualIntentUseCase &&
    deps.archiveDesignArtifactUseCase &&
    deps.getDesignContextUseCase
  ) {
    app.register(designArtifactsRoutes, {
      importDesignArtifactUseCase: deps.importDesignArtifactUseCase,
      appendDesignArtifactRevisionUseCase: deps.appendDesignArtifactRevisionUseCase,
      listDesignArtifactsUseCase: deps.listDesignArtifactsUseCase,
      getDesignArtifactUseCase: deps.getDesignArtifactUseCase,
      getDesignArtifactRevisionUseCase: deps.getDesignArtifactRevisionUseCase,
      getDesignAssetContentUseCase: deps.getDesignAssetContentUseCase,
      selectActiveDesignRevisionUseCase: deps.selectActiveDesignRevisionUseCase,
      approveDesignVisualIntentUseCase: deps.approveDesignVisualIntentUseCase,
      archiveDesignArtifactUseCase: deps.archiveDesignArtifactUseCase,
      getDesignContextUseCase: deps.getDesignContextUseCase,
      authorizer: deps.authorizer,
      limits: deps.designIntakeLimits
    });
  }

  if (
    deps.assembleProductContextUseCase &&
    deps.listContextManifestsUseCase &&
    deps.getContextManifestUseCase
  ) {
    app.register(contextManifestsRoutes, {
      assembleProductContextUseCase: deps.assembleProductContextUseCase,
      listContextManifestsUseCase: deps.listContextManifestsUseCase,
      getContextManifestUseCase: deps.getContextManifestUseCase,
      authorizer: deps.authorizer
    });
  }

  if (
    deps.startDiscoverySessionUseCase &&
    deps.compileDiscoverySessionUseCase &&
    deps.listDiscoverySessionsUseCase &&
    deps.getDiscoverySessionUseCase
  ) {
    app.register(discoverySessionsRoutes, {
      startDiscoverySessionUseCase: deps.startDiscoverySessionUseCase,
      compileDiscoverySessionUseCase: deps.compileDiscoverySessionUseCase,
      listDiscoverySessionsUseCase: deps.listDiscoverySessionsUseCase,
      getDiscoverySessionUseCase: deps.getDiscoverySessionUseCase,
      analyzeDiscoverySessionUseCase: deps.analyzeDiscoverySessionUseCase,
      generateDiscoveryProposalsUseCase: deps.generateDiscoveryProposalsUseCase,
      listDiscoveryProposalsUseCase: deps.listDiscoveryProposalsUseCase,
      getDiscoveryProposalUseCase: deps.getDiscoveryProposalUseCase,
      recordFounderDecisionUseCase: deps.recordFounderDecisionUseCase,
      previewBulkFounderDecisionsUseCase: deps.previewBulkFounderDecisionsUseCase,
      bulkApproveFounderDecisionsUseCase: deps.bulkApproveFounderDecisionsUseCase,
      listFounderDecisionsUseCase: deps.listFounderDecisionsUseCase,
      reverseFounderDecisionUseCase: deps.reverseFounderDecisionUseCase,
      reconcileDiscoveryDecisionsUseCase: deps.reconcileDiscoveryDecisionsUseCase,
      evaluateDiscoveryStalenessUseCase: deps.evaluateDiscoveryStalenessUseCase,
      freezeSuccessorBaselineUseCase: deps.freezeSuccessorBaselineUseCase,
      evaluateDiscoveryReadinessUseCase: deps.evaluateDiscoveryReadinessUseCase,
      freezeDiscoveryBaselineUseCase: deps.freezeDiscoveryBaselineUseCase,
      reopenDiscoveryScopeUseCase: deps.reopenDiscoveryScopeUseCase,
      authorizer: deps.authorizer,
      asyncOperationRegistry
    });
  }

  if (
    deps.listBackgroundJobsUseCase &&
    deps.getBackgroundJobUseCase &&
    deps.cancelBackgroundJobUseCase &&
    deps.resumeBackgroundJobUseCase
  ) {
    app.register(backgroundJobsRoutes, {
      listBackgroundJobsUseCase: deps.listBackgroundJobsUseCase,
      getBackgroundJobUseCase: deps.getBackgroundJobUseCase,
      cancelBackgroundJobUseCase: deps.cancelBackgroundJobUseCase,
      resumeBackgroundJobUseCase: deps.resumeBackgroundJobUseCase,
      authorizer: deps.authorizer
    });
  }

  if (
    deps.startFeatureExtractionUseCase &&
    deps.listFeatureExtractionRunsUseCase &&
    deps.getFeatureExtractionRunUseCase &&
    deps.listFeaturesUseCase &&
    deps.getFeatureUseCase &&
    deps.listFeatureRevisionsUseCase &&
    deps.createManualFeatureUseCase &&
    deps.editFeatureUseCase &&
    deps.transitionFeatureLifecycleUseCase &&
    deps.archiveFeatureUseCase &&
    deps.resolveFeatureEvidenceUseCase &&
    deps.listFeatureOverlapsUseCase &&
    deps.resolveFeatureOverlapUseCase
  ) {
    app.register(featureInventoryRoutes, {
      startFeatureExtractionUseCase: deps.startFeatureExtractionUseCase,
      listFeatureExtractionRunsUseCase: deps.listFeatureExtractionRunsUseCase,
      getFeatureExtractionRunUseCase: deps.getFeatureExtractionRunUseCase,
      listFeaturesUseCase: deps.listFeaturesUseCase,
      getFeatureUseCase: deps.getFeatureUseCase,
      listFeatureRevisionsUseCase: deps.listFeatureRevisionsUseCase,
      createManualFeatureUseCase: deps.createManualFeatureUseCase,
      editFeatureUseCase: deps.editFeatureUseCase,
      transitionFeatureLifecycleUseCase: deps.transitionFeatureLifecycleUseCase,
      archiveFeatureUseCase: deps.archiveFeatureUseCase,
      resolveFeatureEvidenceUseCase: deps.resolveFeatureEvidenceUseCase,
      listFeatureOverlapsUseCase: deps.listFeatureOverlapsUseCase,
      resolveFeatureOverlapUseCase: deps.resolveFeatureOverlapUseCase
    });
  }

  if (
    deps.startCapabilityAlignmentUseCase &&
    deps.listCapabilityAlignmentRunsUseCase &&
    deps.getCapabilityAlignmentRunUseCase &&
    deps.listFeatureAlignmentsUseCase &&
    deps.getFeatureAlignmentUseCase &&
    deps.listFeatureAlignmentRevisionsUseCase &&
    deps.reviewFeatureAlignmentUseCase &&
    deps.listTrackerOverlapsUseCase &&
    deps.resolveTrackerOverlapUseCase
  ) {
    app.register(capabilityAlignmentRoutes, {
      startCapabilityAlignmentUseCase: deps.startCapabilityAlignmentUseCase,
      listCapabilityAlignmentRunsUseCase: deps.listCapabilityAlignmentRunsUseCase,
      getCapabilityAlignmentRunUseCase: deps.getCapabilityAlignmentRunUseCase,
      listFeatureAlignmentsUseCase: deps.listFeatureAlignmentsUseCase,
      getFeatureAlignmentUseCase: deps.getFeatureAlignmentUseCase,
      listFeatureAlignmentRevisionsUseCase: deps.listFeatureAlignmentRevisionsUseCase,
      reviewFeatureAlignmentUseCase: deps.reviewFeatureAlignmentUseCase,
      listTrackerOverlapsUseCase: deps.listTrackerOverlapsUseCase,
      resolveTrackerOverlapUseCase: deps.resolveTrackerOverlapUseCase
    });
  }

  if (
    deps.createBusinessGoalUseCase &&
    deps.listBusinessGoalsUseCase &&
    deps.updateBusinessGoalUseCase &&
    deps.archiveBusinessGoalUseCase &&
    deps.startFeaturePrioritizationUseCase &&
    deps.listPriorityProposalRunsUseCase &&
    deps.getPriorityProposalRunUseCase &&
    deps.listFeaturePrioritiesUseCase &&
    deps.getFeaturePriorityUseCase &&
    deps.listFeaturePriorityRevisionsUseCase &&
    deps.reviewFeaturePriorityUseCase &&
    deps.overrideFeaturePriorityOrderUseCase &&
    deps.deferFeaturePriorityUseCase &&
    deps.getFeatureDependencyGraphUseCase &&
    deps.manageFeatureDependencyEdgeUseCase &&
    deps.listPriorityConflictsUseCase &&
    deps.resolvePriorityConflictUseCase &&
    deps.listProductDecisionProposalsUseCase &&
    deps.recordProductFounderDecisionUseCase &&
    deps.listProductFounderDecisionsUseCase
  ) {
    app.register(featurePrioritizationRoutes, {
      createBusinessGoalUseCase: deps.createBusinessGoalUseCase,
      listBusinessGoalsUseCase: deps.listBusinessGoalsUseCase,
      updateBusinessGoalUseCase: deps.updateBusinessGoalUseCase,
      archiveBusinessGoalUseCase: deps.archiveBusinessGoalUseCase,
      startFeaturePrioritizationUseCase: deps.startFeaturePrioritizationUseCase,
      listPriorityProposalRunsUseCase: deps.listPriorityProposalRunsUseCase,
      getPriorityProposalRunUseCase: deps.getPriorityProposalRunUseCase,
      listFeaturePrioritiesUseCase: deps.listFeaturePrioritiesUseCase,
      getFeaturePriorityUseCase: deps.getFeaturePriorityUseCase,
      listFeaturePriorityRevisionsUseCase: deps.listFeaturePriorityRevisionsUseCase,
      reviewFeaturePriorityUseCase: deps.reviewFeaturePriorityUseCase,
      overrideFeaturePriorityOrderUseCase: deps.overrideFeaturePriorityOrderUseCase,
      deferFeaturePriorityUseCase: deps.deferFeaturePriorityUseCase,
      getFeatureDependencyGraphUseCase: deps.getFeatureDependencyGraphUseCase,
      manageFeatureDependencyEdgeUseCase: deps.manageFeatureDependencyEdgeUseCase,
      listPriorityConflictsUseCase: deps.listPriorityConflictsUseCase,
      resolvePriorityConflictUseCase: deps.resolvePriorityConflictUseCase,
      listProductDecisionProposalsUseCase: deps.listProductDecisionProposalsUseCase,
      recordProductFounderDecisionUseCase: deps.recordProductFounderDecisionUseCase,
      listProductFounderDecisionsUseCase: deps.listProductFounderDecisionsUseCase
    });
  }

  if (
    deps.startRoadmapGenerationUseCase &&
    deps.listRoadmapGenerationRunsUseCase &&
    deps.getRoadmapGenerationRunUseCase &&
    deps.getProductRoadmapUseCase &&
    deps.listRoadmapRevisionsUseCase &&
    deps.getRoadmapRevisionUseCase &&
    deps.getRoadmapEpicGraphUseCase &&
    deps.approveRoadmapRevisionUseCase
  ) {
    app.register(roadmapGenerationRoutes, {
      startRoadmapGenerationUseCase: deps.startRoadmapGenerationUseCase,
      listRoadmapGenerationRunsUseCase: deps.listRoadmapGenerationRunsUseCase,
      getRoadmapGenerationRunUseCase: deps.getRoadmapGenerationRunUseCase,
      getProductRoadmapUseCase: deps.getProductRoadmapUseCase,
      listRoadmapRevisionsUseCase: deps.listRoadmapRevisionsUseCase,
      getRoadmapRevisionUseCase: deps.getRoadmapRevisionUseCase,
      getRoadmapEpicGraphUseCase: deps.getRoadmapEpicGraphUseCase,
      approveRoadmapRevisionUseCase: deps.approveRoadmapRevisionUseCase
    });
  }

  if (
    deps.evaluateRoadmapStalenessUseCase &&
    deps.editRoadmapRevisionUseCase &&
    deps.listRoadmapApprovalAuditsUseCase &&
    deps.selectRoadmapEpicInitiativeUseCase &&
    deps.listRoadmapInitiativeSelectionsUseCase &&
    deps.getInitiativeSelectionUseCase &&
    deps.createDirectEpicInitiativeUseCase
  ) {
    app.register(roadmapReviewRoutes, {
      evaluateRoadmapStalenessUseCase: deps.evaluateRoadmapStalenessUseCase,
      editRoadmapRevisionUseCase: deps.editRoadmapRevisionUseCase,
      listRoadmapApprovalAuditsUseCase: deps.listRoadmapApprovalAuditsUseCase,
      selectRoadmapEpicInitiativeUseCase: deps.selectRoadmapEpicInitiativeUseCase,
      listRoadmapInitiativeSelectionsUseCase: deps.listRoadmapInitiativeSelectionsUseCase,
      getInitiativeSelectionUseCase: deps.getInitiativeSelectionUseCase,
      createDirectEpicInitiativeUseCase: deps.createDirectEpicInitiativeUseCase
    });
  }

  if (
    deps.startEpicCompilationUseCase &&
    deps.getEpicCompilationCandidateUseCase &&
    deps.refreshAndResumeEpicCompilationUseCase &&
    deps.cancelEpicCompilationUseCase &&
    deps.retryEpicCompilationUseCase
  ) {
    app.register(epicCompilationRoutes, {
      startEpicCompilationUseCase: deps.startEpicCompilationUseCase,
      getEpicCompilationCandidateUseCase: deps.getEpicCompilationCandidateUseCase,
      refreshAndResumeEpicCompilationUseCase: deps.refreshAndResumeEpicCompilationUseCase,
      cancelEpicCompilationUseCase: deps.cancelEpicCompilationUseCase,
      retryEpicCompilationUseCase: deps.retryEpicCompilationUseCase,
      ...(deps.compileEpicBehavioralSpecUseCase
        ? { compileEpicBehavioralSpecUseCase: deps.compileEpicBehavioralSpecUseCase }
        : {}),
      ...(deps.getEpicBehavioralSpecUseCase
        ? { getEpicBehavioralSpecUseCase: deps.getEpicBehavioralSpecUseCase }
        : {}),
      ...(deps.approveEpicBehavioralSpecUseCase
        ? { approveEpicBehavioralSpecUseCase: deps.approveEpicBehavioralSpecUseCase }
        : {}),
      ...(deps.compileEpicArchitectureFoundationUseCase
        ? {
            compileEpicArchitectureFoundationUseCase: deps.compileEpicArchitectureFoundationUseCase
          }
        : {}),
      ...(deps.getEpicArchitectureFoundationUseCase
        ? { getEpicArchitectureFoundationUseCase: deps.getEpicArchitectureFoundationUseCase }
        : {}),
      ...(deps.exportEpicArchitectureFoundationMarkdownUseCase
        ? {
            exportEpicArchitectureFoundationMarkdownUseCase:
              deps.exportEpicArchitectureFoundationMarkdownUseCase
          }
        : {}),
      ...(deps.approveEpicArchitectureFoundationUseCase
        ? {
            approveEpicArchitectureFoundationUseCase: deps.approveEpicArchitectureFoundationUseCase
          }
        : {}),
      ...(deps.recordGreenfieldSeedEvidenceUseCase
        ? { recordGreenfieldSeedEvidenceUseCase: deps.recordGreenfieldSeedEvidenceUseCase }
        : {}),
      ...(deps.compileEpicSharedSolutionDesignUseCase
        ? {
            compileEpicSharedSolutionDesignUseCase: deps.compileEpicSharedSolutionDesignUseCase
          }
        : {}),
      ...(deps.getEpicSharedSolutionDesignUseCase
        ? { getEpicSharedSolutionDesignUseCase: deps.getEpicSharedSolutionDesignUseCase }
        : {}),
      ...(deps.approveEpicSharedSolutionDesignUseCase
        ? {
            approveEpicSharedSolutionDesignUseCase: deps.approveEpicSharedSolutionDesignUseCase
          }
        : {}),
      ...(deps.acceptSharedSolutionDesignDecisionUseCase
        ? {
            acceptSharedSolutionDesignDecisionUseCase:
              deps.acceptSharedSolutionDesignDecisionUseCase
          }
        : {}),
      ...(deps.resolveSharedSolutionDesignBlockerUseCase
        ? {
            resolveSharedSolutionDesignBlockerUseCase:
              deps.resolveSharedSolutionDesignBlockerUseCase
          }
        : {}),
      ...(deps.generateEpicDesignBriefUseCase
        ? { generateEpicDesignBriefUseCase: deps.generateEpicDesignBriefUseCase }
        : {}),
      ...(deps.getEpicDesignBriefUseCase
        ? { getEpicDesignBriefUseCase: deps.getEpicDesignBriefUseCase }
        : {}),
      ...(deps.exportEpicDesignBriefMarkdownUseCase
        ? { exportEpicDesignBriefMarkdownUseCase: deps.exportEpicDesignBriefMarkdownUseCase }
        : {}),
      ...(deps.reconcileEpicDesignUseCase
        ? { reconcileEpicDesignUseCase: deps.reconcileEpicDesignUseCase }
        : {}),
      ...(deps.getEpicVisualIntentContractUseCase
        ? { getEpicVisualIntentContractUseCase: deps.getEpicVisualIntentContractUseCase }
        : {}),
      ...(deps.approveEpicVisualIntentContractUseCase
        ? {
            approveEpicVisualIntentContractUseCase: deps.approveEpicVisualIntentContractUseCase
          }
        : {}),
      ...(deps.upsertCandidateDesignObservationsUseCase
        ? {
            upsertCandidateDesignObservationsUseCase: deps.upsertCandidateDesignObservationsUseCase
          }
        : {}),
      ...(deps.compileEpicConditionalArtifactsUseCase
        ? {
            compileEpicConditionalArtifactsUseCase: deps.compileEpicConditionalArtifactsUseCase
          }
        : {}),
      ...(deps.getEpicConditionalArtifactPlanUseCase
        ? {
            getEpicConditionalArtifactPlanUseCase: deps.getEpicConditionalArtifactPlanUseCase
          }
        : {}),
      ...(deps.applyArtifactApplicabilityOverrideUseCase
        ? {
            applyArtifactApplicabilityOverrideUseCase:
              deps.applyArtifactApplicabilityOverrideUseCase
          }
        : {}),
      ...(deps.approveEpicConditionalArtifactPlanUseCase
        ? {
            approveEpicConditionalArtifactPlanUseCase:
              deps.approveEpicConditionalArtifactPlanUseCase
          }
        : {}),
      ...(deps.compileEpicStorySetUseCase
        ? { compileEpicStorySetUseCase: deps.compileEpicStorySetUseCase }
        : {}),
      ...(deps.getEpicStorySetUseCase
        ? { getEpicStorySetUseCase: deps.getEpicStorySetUseCase }
        : {}),
      ...(deps.approveEpicStorySetUseCase
        ? { approveEpicStorySetUseCase: deps.approveEpicStorySetUseCase }
        : {}),
      ...(deps.runIndependentEpicReviewUseCase
        ? { runIndependentEpicReviewUseCase: deps.runIndependentEpicReviewUseCase }
        : {}),
      ...(deps.getIndependentEpicReviewUseCase
        ? { getIndependentEpicReviewUseCase: deps.getIndependentEpicReviewUseCase }
        : {}),
      ...(deps.resolveIndependentReviewEscalationUseCase
        ? {
            resolveIndependentReviewEscalationUseCase:
              deps.resolveIndependentReviewEscalationUseCase
          }
        : {}),
      ...(deps.compileEpicAcceptanceContractUseCase
        ? { compileEpicAcceptanceContractUseCase: deps.compileEpicAcceptanceContractUseCase }
        : {}),
      ...(deps.getEpicAcceptanceContractUseCase
        ? { getEpicAcceptanceContractUseCase: deps.getEpicAcceptanceContractUseCase }
        : {}),
      ...(deps.exportPlanningOnlyEpicSpecUseCase
        ? { exportPlanningOnlyEpicSpecUseCase: deps.exportPlanningOnlyEpicSpecUseCase }
        : {}),
      ...(deps.approveEpicCompilationCandidateUseCase
        ? { approveEpicCompilationCandidateUseCase: deps.approveEpicCompilationCandidateUseCase }
        : {}),
      ...(deps.revokeEpicCandidateApprovalUseCase
        ? { revokeEpicCandidateApprovalUseCase: deps.revokeEpicCandidateApprovalUseCase }
        : {}),
      ...(deps.pinExternalDesignAssetLocatorsUseCase
        ? { pinExternalDesignAssetLocatorsUseCase: deps.pinExternalDesignAssetLocatorsUseCase }
        : {}),
      ...(deps.approveSourceDisclosureExcerptUseCase
        ? { approveSourceDisclosureExcerptUseCase: deps.approveSourceDisclosureExcerptUseCase }
        : {}),
      ...(deps.previewEpicHandoffPackageUseCase
        ? { previewEpicHandoffPackageUseCase: deps.previewEpicHandoffPackageUseCase }
        : {}),
      ...(deps.previewSdlcGitHubIssuesUseCase
        ? { previewSdlcGitHubIssuesUseCase: deps.previewSdlcGitHubIssuesUseCase }
        : {}),
      ...(deps.previewSdlcBatchManifestUseCase
        ? { previewSdlcBatchManifestUseCase: deps.previewSdlcBatchManifestUseCase }
        : {}),
      ...(deps.generateSdlcBatchManifestUseCase
        ? { generateSdlcBatchManifestUseCase: deps.generateSdlcBatchManifestUseCase }
        : {}),
      ...(deps.getSdlcBatchManifestUseCase
        ? { getSdlcBatchManifestUseCase: deps.getSdlcBatchManifestUseCase }
        : {}),
      ...(deps.renderEpicHandoffPackageUseCase
        ? { renderEpicHandoffPackageUseCase: deps.renderEpicHandoffPackageUseCase }
        : {}),
      ...(deps.getEpicHandoffPackageUseCase
        ? { getEpicHandoffPackageUseCase: deps.getEpicHandoffPackageUseCase }
        : {}),
      ...(deps.exportPlanningOnlyPackageUseCase
        ? { exportPlanningOnlyPackageUseCase: deps.exportPlanningOnlyPackageUseCase }
        : {}),
      ...(deps.exportBacklogUseCase ? { exportBacklogUseCase: deps.exportBacklogUseCase } : {}),
      ...(deps.evaluateExportStalenessUseCase
        ? { evaluateExportStalenessUseCase: deps.evaluateExportStalenessUseCase }
        : {}),
      ...(deps.epicCompilationRepository
        ? { epicCompilationRepo: deps.epicCompilationRepository }
        : {}),
      ...(deps.authorizer ? { authorizer: deps.authorizer } : {}),
      asyncOperationRegistry
    });
  }

  if (
    deps.listArchitecturePolicyProfilesUseCase &&
    deps.listArchitecturePoliciesUseCase &&
    deps.getArchitecturePolicyUseCase &&
    deps.createArchitecturePolicyUseCase &&
    deps.proposePreserveExistingArchitecturePolicyUseCase &&
    deps.createArchitecturePolicyRevisionUseCase &&
    deps.approveArchitecturePolicyRevisionUseCase &&
    deps.archiveArchitecturePolicyUseCase &&
    deps.createArchitecturePolicyExceptionUseCase &&
    deps.approveArchitecturePolicyExceptionUseCase &&
    deps.revokeArchitecturePolicyExceptionUseCase &&
    deps.resolveEffectiveArchitecturePolicyUseCase &&
    deps.resolveArchitecturePolicyDecisionUseCase
  ) {
    app.register(architecturePoliciesRoutes, {
      listProfilesUseCase: deps.listArchitecturePolicyProfilesUseCase,
      listPoliciesUseCase: deps.listArchitecturePoliciesUseCase,
      getPolicyUseCase: deps.getArchitecturePolicyUseCase,
      createPolicyUseCase: deps.createArchitecturePolicyUseCase,
      proposePreserveExistingUseCase: deps.proposePreserveExistingArchitecturePolicyUseCase,
      createRevisionUseCase: deps.createArchitecturePolicyRevisionUseCase,
      approveRevisionUseCase: deps.approveArchitecturePolicyRevisionUseCase,
      archivePolicyUseCase: deps.archiveArchitecturePolicyUseCase,
      createExceptionUseCase: deps.createArchitecturePolicyExceptionUseCase,
      approveExceptionUseCase: deps.approveArchitecturePolicyExceptionUseCase,
      revokeExceptionUseCase: deps.revokeArchitecturePolicyExceptionUseCase,
      resolveEffectiveUseCase: deps.resolveEffectiveArchitecturePolicyUseCase,
      ...(deps.raiseArchitecturePolicyDecisionProposalUseCase
        ? { raiseDecisionProposalUseCase: deps.raiseArchitecturePolicyDecisionProposalUseCase }
        : {}),
      resolveDecisionProposalUseCase: deps.resolveArchitecturePolicyDecisionUseCase
    });
  }

  if (
    deps.repository &&
    deps.recordValidationRunUseCase &&
    deps.approveCandidateUseCase &&
    deps.evaluateCandidatePromotionStatusUseCase &&
    deps.revokeGovernanceApprovalUseCase &&
    deps.exportGovernanceAuditUseCase
  ) {
    app.register(governanceRoutes, {
      repository: deps.repository,
      recordRunUseCase: deps.recordValidationRunUseCase,
      approveUseCase: deps.approveCandidateUseCase,
      evaluateStatusUseCase: deps.evaluateCandidatePromotionStatusUseCase,
      revokeUseCase: deps.revokeGovernanceApprovalUseCase,
      exportUseCase: deps.exportGovernanceAuditUseCase
    });
  }

  if (
    deps.exportBacklogUseCase &&
    deps.evaluateExportStalenessUseCase &&
    deps.getBacklogExportMappingsUseCase
  ) {
    app.register(backlogRoutes, {
      exportBacklogUseCase: deps.exportBacklogUseCase,
      evaluateExportStalenessUseCase: deps.evaluateExportStalenessUseCase,
      getBacklogExportMappingsUseCase: deps.getBacklogExportMappingsUseCase,
      authorizer: deps.authorizer,
      repository: deps.repository
    });
  }

  if (deps.telemetryRegistry) {
    app.register(observabilityRoutes, {
      telemetryRegistry: deps.telemetryRegistry
    });
  }

  if (deps.pruneRetentionUseCase) {
    app.register(maintenanceRoutes, {
      pruneRetentionUseCase: deps.pruneRetentionUseCase
    });
  }

  return app;
}
