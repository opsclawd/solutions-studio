import path from 'node:path';
import { existsSync } from 'node:fs';
import type { FastifyInstance, FastifyServerOptions } from 'fastify';
import type { IRequirementsRepository } from '../application/ports/persistence/IRequirementsRepository.js';
import type { ISqlDatabaseClient } from '../application/ports/persistence/ISqlDatabaseClient.js';
import type { IObjectStore } from '../application/ports/persistence/IObjectStore.js';
import type { IGenerationGateway } from '../application/ports/generation/IGenerationGateway.js';
import type { IMermaidLinterGateway } from '../application/ports/validation/IMermaidLinterGateway.js';
import type { IPrototypeValidatorGateway } from '../application/ports/validation/IPrototypeValidatorGateway.js';
import type { ISqlValidatorGateway } from '../application/ports/validation/ISqlValidatorGateway.js';
import type { IOpenApiValidatorGateway } from '../application/ports/validation/IOpenApiValidatorGateway.js';
import type { IGherkinValidatorGateway } from '../application/ports/validation/IGherkinValidatorGateway.js';
import { CompileRequirementsUseCase } from '../application/use-cases/CompileRequirementsUseCase.js';
import { ReconcileRequirementsUseCase } from '../application/use-cases/ReconcileRequirementsUseCase.js';
import { CreateRequirementsBaselineUseCase } from '../application/use-cases/CreateRequirementsBaselineUseCase.js';
import { GenerateArtifactUseCase } from '../application/use-cases/GenerateArtifactUseCase.js';
import { GeneratePrototypeProjectionUseCase } from '../application/use-cases/GeneratePrototypeProjectionUseCase.js';
import { GenerateSqlSchemaProjectionUseCase } from '../application/use-cases/GenerateSqlSchemaProjectionUseCase.js';
import { GenerateOpenApiProjectionUseCase } from '../application/use-cases/GenerateOpenApiProjectionUseCase.js';
import { GenerateStoriesProjectionUseCase } from '../application/use-cases/GenerateStoriesProjectionUseCase.js';
import { GetStoriesUseCase } from '../application/use-cases/GetStoriesUseCase.js';
import { EvaluateStoryReadinessUseCase } from '../application/use-cases/EvaluateStoryReadinessUseCase.js';
import { ComputeRequirementCoverageUseCase } from '../application/use-cases/ComputeRequirementCoverageUseCase.js';
import { ProjectBaselineUseCase } from '../application/use-cases/ProjectBaselineUseCase.js';
import { GetRequirementsReviewStateUseCase } from '../application/use-cases/GetRequirementsReviewStateUseCase.js';
import { RecordRequirementsDiscoveryUseCase } from '../application/use-cases/RecordRequirementsDiscoveryUseCase.js';
import { RecordPolicyConstraintRevisionUseCase } from '../application/use-cases/RecordPolicyConstraintRevisionUseCase.js';
import { GetPolicyConstraintRevisionUseCase } from '../application/use-cases/GetPolicyConstraintRevisionUseCase.js';
import { GetAuthorityBundleUseCase } from '../application/use-cases/GetAuthorityBundleUseCase.js';
import { RecordEngineeringDecisionUseCase } from '../application/use-cases/RecordEngineeringDecisionUseCase.js';
import { TransitionEngineeringDecisionUseCase } from '../application/use-cases/TransitionEngineeringDecisionUseCase.js';
import { GetEngineeringDecisionsUseCase } from '../application/use-cases/GetEngineeringDecisionsUseCase.js';
import { BuildStoryDependencyGraphUseCase } from '../application/use-cases/BuildStoryDependencyGraphUseCase.js';
import { UpdateStoryDependenciesUseCase } from '../application/use-cases/UpdateStoryDependenciesUseCase.js';
import { UpdateStoryUseCase } from '../application/use-cases/UpdateStoryUseCase.js';
import { GetEngineeringHandoffBundleUseCase } from '../application/use-cases/GetEngineeringHandoffBundleUseCase.js';
import { RecordValidationRunUseCase } from '../application/use-cases/governance/RecordValidationRunUseCase.js';
import { ApproveCandidateUseCase } from '../application/use-cases/governance/ApproveCandidateUseCase.js';
import { EvaluateCandidatePromotionStatusUseCase } from '../application/use-cases/governance/EvaluateCandidatePromotionStatusUseCase.js';
import { RevokeGovernanceApprovalUseCase } from '../application/use-cases/governance/RevokeGovernanceApprovalUseCase.js';
import { ExportGovernanceAuditUseCase } from '../application/use-cases/governance/ExportGovernanceAuditUseCase.js';
import { ExportBacklogUseCase } from '../application/use-cases/ExportBacklogUseCase.js';
import { EvaluateExportStalenessUseCase } from '../application/use-cases/EvaluateExportStalenessUseCase.js';
import { GetBacklogExportMappingsUseCase } from '../application/use-cases/GetBacklogExportMappingsUseCase.js';
import { BacklogExportGatewayFactory } from '../infrastructure/backlog/BacklogExportGatewayFactory.js';
import {
  RepositoryReaderFactory,
  type RepositoryReaderFactoryOptions
} from '../infrastructure/repository/RepositoryReaderFactory.js';
import {
  RepositoryFactory,
  createRequirementsRepository
} from '../infrastructure/persistence/RepositoryFactory.js';
import { PostgresRequirementsRepository } from '../infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { InMemoryObjectStore } from '../infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { ExternalArtifactVerifierAdapter } from '../infrastructure/repository/ExternalArtifactVerifierAdapter.js';
import { SchemaMigrationRunner } from '../infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import {
  GatewayFactory,
  type ProviderType,
  type GatewayConfig
} from '../infrastructure/generation/GatewayFactory.js';
import { resolveGenerationRuntimeConfig } from '../infrastructure/generation/GenerationRuntimeConfig.js';
import { DeterministicFallbackGateway } from '../infrastructure/generation/DeterministicFallbackGateway.js';
import { MermaidCliLinterAdapter } from '../infrastructure/validation/MermaidCliLinterAdapter.js';
import { BabelTsxValidatorAdapter } from '../infrastructure/validation/BabelTsxValidatorAdapter.js';
import { PGliteSqlValidatorAdapter } from '../infrastructure/validation/PGliteSqlValidatorAdapter.js';
import { OpenApiStructuralValidatorAdapter } from '../infrastructure/validation/OpenApiStructuralValidatorAdapter.js';
import { GherkinValidatorAdapter } from '../infrastructure/validation/GherkinValidatorAdapter.js';
import type { IAuthenticator } from '../application/ports/identity/IAuthenticator.js';
import type { IAuthorizationPolicy } from '../application/ports/identity/IAuthorizationPolicy.js';
import { GenericOidcAuthenticator } from '../infrastructure/identity/GenericOidcAuthenticator.js';
import { TestAuthenticator } from '../infrastructure/identity/TestAuthenticator.js';
import { DefaultAuthorizationPolicy } from '../infrastructure/identity/DefaultAuthorizationPolicy.js';
import type {
  ITelemetryRegistry,
  IOperationalLogger
} from '../application/ports/observability/index.js';
import {
  TelemetryRegistry,
  StructuredOperationalLogger
} from '../infrastructure/observability/index.js';
import { PruneRetentionUseCase } from '../application/use-cases/PruneRetentionUseCase.js';
import { RetentionLifecyclePrunerAdapter } from '../infrastructure/persistence/lifecycle/RetentionLifecyclePrunerAdapter.js';
import { assertLiveDeploymentCredentials } from '../infrastructure/config/deploymentMode.js';
import {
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
  RepositoryCapabilityAnalyzer,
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
  resolveSourceIntakeLimits,
  type SourceIntakeLimits,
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
  resolveDesignIntakeLimits,
  type DesignIntakeLimits,
  AssembleProductContextUseCase,
  ListContextManifestsUseCase,
  GetContextManifestUseCase
} from '../application/use-cases/product/index.js';
import { GenerationContextRelevanceAdvisor } from '../infrastructure/context/GenerationContextRelevanceAdvisor.js';
import type { IBackgroundJobRepository } from '../application/ports/persistence/IBackgroundJobRepository.js';
import { PostgresBackgroundJobRepository } from '../infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
import { PostgresAsyncOperationStore } from '../infrastructure/persistence/postgres/PostgresAsyncOperationStore.js';
import { AsyncOperationRegistry } from './asyncOperationRegistry.js';
import { FilesystemBackgroundJobRepository } from '../infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { PostgresEpicCompilationRepository } from '../infrastructure/persistence/postgres/PostgresEpicCompilationRepository.js';
import { FilesystemEpicCompilationRepository } from '../infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.js';
import { EpicCompilationStagePipeline } from '../application/jobs/EpicCompilationStagePipeline.js';
import {
  AcceptSharedSolutionDesignDecisionUseCase,
  ResolveSharedSolutionDesignBlockerUseCase,
  ApplyArtifactApplicabilityOverrideUseCase,
  ApproveEpicArchitectureFoundationUseCase,
  ApproveEpicBehavioralSpecUseCase,
  ApproveEpicConditionalArtifactPlanUseCase,
  CompileEpicStorySetUseCase,
  GetEpicStorySetUseCase,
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
  CompileEpicSharedSolutionDesignUseCase,
  ExportEpicArchitectureFoundationMarkdownUseCase,
  ExportEpicDesignBriefMarkdownUseCase,
  GenerateEpicDesignBriefUseCase,
  GetEpicArchitectureFoundationUseCase,
  GetEpicBehavioralSpecUseCase,
  GetEpicCompilationCandidateUseCase,
  GetEpicConditionalArtifactPlanUseCase,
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
import { DiscoveryCompilationStagePipeline } from '../application/jobs/DiscoveryCompilationStagePipeline.js';
import { BackgroundJobWorker } from '../application/jobs/BackgroundJobWorker.js';
import { FeatureInventoryExtractionStagePipeline } from '../application/jobs/FeatureInventoryExtractionStagePipeline.js';
import { CapabilityBacklogAlignmentStagePipeline } from '../application/jobs/CapabilityBacklogAlignmentStagePipeline.js';
import { FeaturePrioritizationStagePipeline } from '../application/jobs/FeaturePrioritizationStagePipeline.js';
import { RoadmapPlanningStagePipeline } from '../application/jobs/RoadmapPlanningStagePipeline.js';
import type { IRoadmapRepository } from '../application/ports/persistence/IRoadmapRepository.js';
import { PostgresRoadmapRepository } from '../infrastructure/persistence/postgres/PostgresRoadmapRepository.js';
import { FilesystemRoadmapRepository } from '../infrastructure/persistence/filesystem/FilesystemRoadmapRepository.js';
import type { IArchitecturePolicyRepository } from '../application/ports/persistence/IArchitecturePolicyRepository.js';
import { PostgresArchitecturePolicyRepository } from '../infrastructure/persistence/postgres/PostgresArchitecturePolicyRepository.js';
import { FilesystemArchitecturePolicyRepository } from '../infrastructure/persistence/filesystem/FilesystemArchitecturePolicyRepository.js';
import {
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
import { RoadmapGenerationStagePipeline } from '../application/jobs/RoadmapGenerationStagePipeline.js';
import {
  ApproveRoadmapRevisionUseCase,
  GetProductRoadmapUseCase,
  GetRoadmapEpicGraphUseCase,
  GetRoadmapGenerationRunUseCase,
  GetRoadmapRevisionUseCase,
  ListRoadmapGenerationRunsUseCase,
  ListRoadmapRevisionsUseCase,
  StartRoadmapGenerationUseCase
} from '../application/use-cases/roadmap/RoadmapGenerationUseCases.js';
import {
  CreateDirectEpicInitiativeUseCase,
  EditRoadmapRevisionUseCase,
  EvaluateRoadmapStalenessUseCase,
  GetInitiativeSelectionUseCase,
  ListRoadmapApprovalAuditsUseCase,
  ListRoadmapInitiativeSelectionsUseCase,
  SelectRoadmapEpicInitiativeUseCase
} from '../application/use-cases/roadmap/RoadmapReviewUseCases.js';
import type { IFeaturePrioritizationRepository } from '../application/ports/persistence/IFeaturePrioritizationRepository.js';
import { PostgresFeaturePrioritizationRepository } from '../infrastructure/persistence/postgres/PostgresFeaturePrioritizationRepository.js';
import { FilesystemFeaturePrioritizationRepository } from '../infrastructure/persistence/filesystem/FilesystemFeaturePrioritizationRepository.js';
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
} from '../application/use-cases/roadmap/FeaturePrioritizationUseCases.js';
import type { IFeatureInventoryRepository } from '../application/ports/persistence/IFeatureInventoryRepository.js';
import { PostgresFeatureInventoryRepository } from '../infrastructure/persistence/postgres/PostgresFeatureInventoryRepository.js';
import { FilesystemFeatureInventoryRepository } from '../infrastructure/persistence/filesystem/FilesystemFeatureInventoryRepository.js';
import type { ICapabilityAlignmentRepository } from '../application/ports/persistence/ICapabilityAlignmentRepository.js';
import { PostgresCapabilityAlignmentRepository } from '../infrastructure/persistence/postgres/PostgresCapabilityAlignmentRepository.js';
import { FilesystemCapabilityAlignmentRepository } from '../infrastructure/persistence/filesystem/FilesystemCapabilityAlignmentRepository.js';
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
} from '../application/use-cases/roadmap/CapabilityAlignmentUseCases.js';
import {
  GetFeatureExtractionRunUseCase,
  ListFeatureExtractionRunsUseCase,
  StartFeatureInventoryExtractionUseCase
} from '../application/use-cases/roadmap/FeatureInventoryExtractionUseCases.js';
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
} from '../application/use-cases/roadmap/FeatureInventoryUseCases.js';
import type { IJobStagePipeline } from '../application/jobs/IJobStagePipeline.js';
import type { JobKind } from '@solutions-studio/domain';
import {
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
import {
  BulkApproveFounderDecisionsUseCase,
  ListFounderDecisionsUseCase,
  PreviewBulkFounderDecisionsUseCase,
  RecordFounderDecisionUseCase,
  ReverseFounderDecisionUseCase
} from '../application/use-cases/discovery/FounderDecisionUseCases.js';
import {
  EvaluateDiscoveryStalenessUseCase,
  FreezeSuccessorBaselineUseCase,
  ReconcileDiscoveryDecisionsUseCase
} from '../application/use-cases/discovery/IterativeReconciliationUseCases.js';
import {
  EvaluateDiscoveryReadinessUseCase,
  FreezeDiscoveryBaselineUseCase,
  ReopenDiscoveryScopeUseCase
} from '../application/use-cases/discovery/DiscoveryReadinessUseCases.js';
import { AnalyzeDiscoveryGapsUseCase } from '../application/use-cases/AnalyzeDiscoveryGapsUseCase.js';
import { GenerateClarificationProposalsUseCase } from '../application/use-cases/GenerateClarificationProposalsUseCase.js';
import { buildServer } from './server.js';

export interface ComposeHttpServerOptions {
  readonly storeDir?: string;
  readonly connectionString?: string;
  readonly dbClient?: ISqlDatabaseClient;
  readonly objectStore?: IObjectStore;
  readonly authenticator?: IAuthenticator;
  readonly authorizer?: IAuthorizationPolicy;
  readonly telemetryRegistry?: ITelemetryRegistry;
  readonly operationalLogger?: IOperationalLogger;
  readonly pruneRetentionUseCase?: PruneRetentionUseCase;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly pool?: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly clientFactory?: () => Promise<any> | any;
  readonly autoMigrate?: boolean;
  readonly provider?: ProviderType;
  readonly timeoutMs?: number;
  readonly jobStageTimeoutMs?: number;
  readonly agyBinPath?: string;
  readonly opencodeBinPath?: string;
  readonly modelName?: string;
  readonly allowFixtureProvider?: boolean;
  readonly repository?: IRequirementsRepository;
  readonly jobRepository?: IBackgroundJobRepository;
  readonly startBackgroundWorker?: boolean;
  readonly generationGateway?: IGenerationGateway;
  readonly linterGateway?: IMermaidLinterGateway;
  readonly prototypeValidatorGateway?: IPrototypeValidatorGateway;
  readonly sqlValidatorGateway?: ISqlValidatorGateway;
  readonly openApiValidatorGateway?: IOpenApiValidatorGateway;
  readonly gherkinValidatorGateway?: IGherkinValidatorGateway;
  readonly fastifyOptions?: FastifyServerOptions;
  readonly sourceIntakeLimits?: Partial<SourceIntakeLimits>;
  readonly designIntakeLimits?: Partial<DesignIntakeLimits>;
  readonly repositoryReaderFactory?: RepositoryReaderFactory;
  readonly repositoryReaderOptions?: RepositoryReaderFactoryOptions;
  // Use cases overrides (e.g. for testing)
  readonly compileUseCase?: CompileRequirementsUseCase;
  readonly reconcileUseCase?: ReconcileRequirementsUseCase;
  readonly baselineUseCase?: CreateRequirementsBaselineUseCase;
  readonly generateArtifactUseCase?: GenerateArtifactUseCase;
  readonly generatePrototypeProjectionUseCase?: GeneratePrototypeProjectionUseCase;
  readonly generateSqlSchemaProjectionUseCase?: GenerateSqlSchemaProjectionUseCase;
  readonly generateOpenApiProjectionUseCase?: GenerateOpenApiProjectionUseCase;
  readonly generateStoriesProjectionUseCase?: GenerateStoriesProjectionUseCase;
  readonly getStoriesUseCase?: GetStoriesUseCase;
  readonly evaluateStoryReadinessUseCase?: EvaluateStoryReadinessUseCase;
  readonly computeRequirementCoverageUseCase?: ComputeRequirementCoverageUseCase;
  readonly projectBaselineUseCase?: ProjectBaselineUseCase;
  readonly reviewStateUseCase?: GetRequirementsReviewStateUseCase;
  readonly recordDiscoveryUseCase?: RecordRequirementsDiscoveryUseCase;
  readonly recordPolicyConstraintRevisionUseCase?: RecordPolicyConstraintRevisionUseCase;
  readonly getPolicyConstraintRevisionUseCase?: GetPolicyConstraintRevisionUseCase;
  readonly getAuthorityBundleUseCase?: GetAuthorityBundleUseCase;
  readonly recordEngineeringDecisionUseCase?: RecordEngineeringDecisionUseCase;
  readonly transitionEngineeringDecisionUseCase?: TransitionEngineeringDecisionUseCase;
  readonly getEngineeringDecisionsUseCase?: GetEngineeringDecisionsUseCase;
  readonly buildStoryDependencyGraphUseCase?: BuildStoryDependencyGraphUseCase;
  readonly updateStoryDependenciesUseCase?: UpdateStoryDependenciesUseCase;
  readonly updateStoryUseCase?: UpdateStoryUseCase;
  readonly getEngineeringHandoffBundleUseCase?: GetEngineeringHandoffBundleUseCase;
  readonly recordValidationRunUseCase?: RecordValidationRunUseCase;
  readonly approveCandidateUseCase?: ApproveCandidateUseCase;
  readonly evaluateCandidatePromotionStatusUseCase?: EvaluateCandidatePromotionStatusUseCase;
  readonly revokeGovernanceApprovalUseCase?: RevokeGovernanceApprovalUseCase;
  readonly exportGovernanceAuditUseCase?: ExportGovernanceAuditUseCase;
  readonly backlogGatewayFactory?: BacklogExportGatewayFactory;
  readonly exportBacklogUseCase?: ExportBacklogUseCase;
  readonly evaluateExportStalenessUseCase?: EvaluateExportStalenessUseCase;
  readonly getBacklogExportMappingsUseCase?: GetBacklogExportMappingsUseCase;
}

export interface ComposedHttpServer {
  readonly app: FastifyInstance;
  readonly storeDir: string;
  readonly repository: IRequirementsRepository;
  readonly provider: ProviderType;
  readonly model?: string;
  readonly startRoadmapGenerationUseCase: StartRoadmapGenerationUseCase;
  readonly listRoadmapGenerationRunsUseCase: ListRoadmapGenerationRunsUseCase;
  readonly getRoadmapGenerationRunUseCase: GetRoadmapGenerationRunUseCase;
  readonly getProductRoadmapUseCase: GetProductRoadmapUseCase;
  readonly listRoadmapRevisionsUseCase: ListRoadmapRevisionsUseCase;
  readonly getRoadmapRevisionUseCase: GetRoadmapRevisionUseCase;
  readonly getRoadmapEpicGraphUseCase: GetRoadmapEpicGraphUseCase;
  readonly approveRoadmapRevisionUseCase: ApproveRoadmapRevisionUseCase;
  readonly evaluateRoadmapStalenessUseCase: EvaluateRoadmapStalenessUseCase;
  readonly editRoadmapRevisionUseCase: EditRoadmapRevisionUseCase;
  readonly listRoadmapApprovalAuditsUseCase: ListRoadmapApprovalAuditsUseCase;
  readonly selectRoadmapEpicInitiativeUseCase: SelectRoadmapEpicInitiativeUseCase;
  readonly listRoadmapInitiativeSelectionsUseCase: ListRoadmapInitiativeSelectionsUseCase;
  readonly getInitiativeSelectionUseCase: GetInitiativeSelectionUseCase;
  readonly createDirectEpicInitiativeUseCase: CreateDirectEpicInitiativeUseCase;
  readonly generationGateway: IGenerationGateway;
  readonly linterGateway: IMermaidLinterGateway;
  readonly prototypeValidatorGateway: IPrototypeValidatorGateway;
  readonly sqlValidatorGateway: ISqlValidatorGateway;
  readonly openApiValidatorGateway: IOpenApiValidatorGateway;
  readonly gherkinValidatorGateway: IGherkinValidatorGateway;
  readonly compileUseCase: CompileRequirementsUseCase;
  readonly reconcileUseCase: ReconcileRequirementsUseCase;
  readonly baselineUseCase: CreateRequirementsBaselineUseCase;
  readonly generateArtifactUseCase: GenerateArtifactUseCase;
  readonly generatePrototypeProjectionUseCase: GeneratePrototypeProjectionUseCase;
  readonly generateSqlSchemaProjectionUseCase: GenerateSqlSchemaProjectionUseCase;
  readonly generateOpenApiProjectionUseCase: GenerateOpenApiProjectionUseCase;
  readonly generateStoriesProjectionUseCase: GenerateStoriesProjectionUseCase;
  readonly getStoriesUseCase: GetStoriesUseCase;
  readonly evaluateStoryReadinessUseCase: EvaluateStoryReadinessUseCase;
  readonly computeRequirementCoverageUseCase: ComputeRequirementCoverageUseCase;
  readonly buildStoryDependencyGraphUseCase: BuildStoryDependencyGraphUseCase;
  readonly updateStoryDependenciesUseCase: UpdateStoryDependenciesUseCase;
  readonly updateStoryUseCase: UpdateStoryUseCase;
  readonly getEngineeringHandoffBundleUseCase: GetEngineeringHandoffBundleUseCase;
  readonly recordValidationRunUseCase: RecordValidationRunUseCase;
  readonly approveCandidateUseCase: ApproveCandidateUseCase;
  readonly evaluateCandidatePromotionStatusUseCase: EvaluateCandidatePromotionStatusUseCase;
  readonly revokeGovernanceApprovalUseCase: RevokeGovernanceApprovalUseCase;
  readonly exportGovernanceAuditUseCase: ExportGovernanceAuditUseCase;
  readonly exportBacklogUseCase: ExportBacklogUseCase;
  readonly getBacklogExportMappingsUseCase: GetBacklogExportMappingsUseCase;
  readonly projectBaselineUseCase: ProjectBaselineUseCase;
  readonly reviewStateUseCase: GetRequirementsReviewStateUseCase;
  readonly recordDiscoveryUseCase: RecordRequirementsDiscoveryUseCase;
  readonly recordPolicyConstraintRevisionUseCase: RecordPolicyConstraintRevisionUseCase;
  readonly getPolicyConstraintRevisionUseCase: GetPolicyConstraintRevisionUseCase;
  readonly getAuthorityBundleUseCase: GetAuthorityBundleUseCase;
  readonly recordEngineeringDecisionUseCase: RecordEngineeringDecisionUseCase;
  readonly transitionEngineeringDecisionUseCase: TransitionEngineeringDecisionUseCase;
  readonly getEngineeringDecisionsUseCase: GetEngineeringDecisionsUseCase;
  readonly authenticator: IAuthenticator;
  readonly authorizer: IAuthorizationPolicy;
  readonly telemetryRegistry: ITelemetryRegistry;
  readonly operationalLogger: IOperationalLogger;
  readonly pruneRetentionUseCase?: PruneRetentionUseCase;
  readonly jobRepository: IBackgroundJobRepository;
  readonly backgroundJobWorker: BackgroundJobWorker;
  readonly startDiscoverySessionUseCase: StartDiscoverySessionUseCase;
  readonly compileDiscoverySessionUseCase: CompileDiscoverySessionUseCase;
  readonly listDiscoverySessionsUseCase: ListDiscoverySessionsUseCase;
  readonly getDiscoverySessionUseCase: GetDiscoverySessionUseCase;
  readonly analyzeDiscoverySessionUseCase: AnalyzeDiscoverySessionUseCase;
  readonly generateDiscoveryProposalsUseCase: GenerateDiscoveryProposalsUseCase;
  readonly listDiscoveryProposalsUseCase: ListDiscoveryProposalsUseCase;
  readonly getDiscoveryProposalUseCase: GetDiscoveryProposalUseCase;
  readonly recordFounderDecisionUseCase: RecordFounderDecisionUseCase;
  readonly previewBulkFounderDecisionsUseCase: PreviewBulkFounderDecisionsUseCase;
  readonly bulkApproveFounderDecisionsUseCase: BulkApproveFounderDecisionsUseCase;
  readonly listFounderDecisionsUseCase: ListFounderDecisionsUseCase;
  readonly reverseFounderDecisionUseCase: ReverseFounderDecisionUseCase;
  readonly reconcileDiscoveryDecisionsUseCase: ReconcileDiscoveryDecisionsUseCase;
  readonly evaluateDiscoveryStalenessUseCase: EvaluateDiscoveryStalenessUseCase;
  readonly freezeSuccessorBaselineUseCase: FreezeSuccessorBaselineUseCase;
  readonly evaluateDiscoveryReadinessUseCase: EvaluateDiscoveryReadinessUseCase;
  readonly freezeDiscoveryBaselineUseCase: FreezeDiscoveryBaselineUseCase;
  readonly reopenDiscoveryScopeUseCase: ReopenDiscoveryScopeUseCase;
  readonly listBackgroundJobsUseCase: ListBackgroundJobsUseCase;
  readonly getBackgroundJobUseCase: GetBackgroundJobUseCase;
  readonly cancelBackgroundJobUseCase: CancelBackgroundJobUseCase;
  readonly resumeBackgroundJobUseCase: ResumeBackgroundJobUseCase;
  readonly startEpicCompilationUseCase: StartEpicCompilationUseCase;
  readonly getEpicCompilationCandidateUseCase: GetEpicCompilationCandidateUseCase;
  readonly refreshAndResumeEpicCompilationUseCase: RefreshAndResumeEpicCompilationUseCase;
  readonly cancelEpicCompilationUseCase: CancelEpicCompilationUseCase;
  readonly retryEpicCompilationUseCase: RetryEpicCompilationUseCase;
  readonly compileEpicBehavioralSpecUseCase: CompileEpicBehavioralSpecUseCase;
  readonly getEpicBehavioralSpecUseCase: GetEpicBehavioralSpecUseCase;
  readonly approveEpicBehavioralSpecUseCase: ApproveEpicBehavioralSpecUseCase;
  readonly compileEpicArchitectureFoundationUseCase: CompileEpicArchitectureFoundationUseCase;
  readonly getEpicArchitectureFoundationUseCase: GetEpicArchitectureFoundationUseCase;
  readonly exportEpicArchitectureFoundationMarkdownUseCase: ExportEpicArchitectureFoundationMarkdownUseCase;
  readonly approveEpicArchitectureFoundationUseCase: ApproveEpicArchitectureFoundationUseCase;
  readonly recordGreenfieldSeedEvidenceUseCase: RecordGreenfieldSeedEvidenceUseCase;
  readonly compileEpicSharedSolutionDesignUseCase: CompileEpicSharedSolutionDesignUseCase;
  readonly getEpicSharedSolutionDesignUseCase: GetEpicSharedSolutionDesignUseCase;
  readonly approveEpicSharedSolutionDesignUseCase: ApproveEpicSharedSolutionDesignUseCase;
  readonly acceptSharedSolutionDesignDecisionUseCase: AcceptSharedSolutionDesignDecisionUseCase;
  readonly resolveSharedSolutionDesignBlockerUseCase: ResolveSharedSolutionDesignBlockerUseCase;
  readonly generateEpicDesignBriefUseCase: GenerateEpicDesignBriefUseCase;
  readonly getEpicDesignBriefUseCase: GetEpicDesignBriefUseCase;
  readonly exportEpicDesignBriefMarkdownUseCase: ExportEpicDesignBriefMarkdownUseCase;
  readonly reconcileEpicDesignUseCase: ReconcileEpicDesignUseCase;
  readonly getEpicVisualIntentContractUseCase: GetEpicVisualIntentContractUseCase;
  readonly approveEpicVisualIntentContractUseCase: ApproveEpicVisualIntentContractUseCase;
  readonly upsertCandidateDesignObservationsUseCase: UpsertCandidateDesignObservationsUseCase;
  readonly compileEpicConditionalArtifactsUseCase: CompileEpicConditionalArtifactsUseCase;
  readonly getEpicConditionalArtifactPlanUseCase: GetEpicConditionalArtifactPlanUseCase;
  readonly applyArtifactApplicabilityOverrideUseCase: ApplyArtifactApplicabilityOverrideUseCase;
  readonly approveEpicConditionalArtifactPlanUseCase: ApproveEpicConditionalArtifactPlanUseCase;
  readonly compileEpicStorySetUseCase: CompileEpicStorySetUseCase;
  readonly getEpicStorySetUseCase: GetEpicStorySetUseCase;
  readonly approveEpicStorySetUseCase: ApproveEpicStorySetUseCase;
  readonly runIndependentEpicReviewUseCase: RunIndependentEpicReviewUseCase;
  readonly getIndependentEpicReviewUseCase: GetIndependentEpicReviewUseCase;
  readonly resolveIndependentReviewEscalationUseCase: ResolveIndependentReviewEscalationUseCase;
  readonly compileEpicAcceptanceContractUseCase: CompileEpicAcceptanceContractUseCase;
  readonly getEpicAcceptanceContractUseCase: GetEpicAcceptanceContractUseCase;
  readonly exportPlanningOnlyEpicSpecUseCase: ExportPlanningOnlyEpicSpecUseCase;
  readonly approveEpicCompilationCandidateUseCase: ApproveEpicCompilationCandidateUseCase;
  readonly revokeEpicCandidateApprovalUseCase: RevokeEpicCandidateApprovalUseCase;
  readonly pinExternalDesignAssetLocatorsUseCase: PinExternalDesignAssetLocatorsUseCase;
  readonly approveSourceDisclosureExcerptUseCase: ApproveSourceDisclosureExcerptUseCase;
  readonly previewEpicHandoffPackageUseCase: PreviewEpicHandoffPackageUseCase;
  readonly previewSdlcGitHubIssuesUseCase: PreviewSdlcGitHubIssuesUseCase;
  readonly previewSdlcBatchManifestUseCase: PreviewSdlcBatchManifestUseCase;
  readonly generateSdlcBatchManifestUseCase: GenerateSdlcBatchManifestUseCase;
  readonly getSdlcBatchManifestUseCase: GetSdlcBatchManifestUseCase;
  readonly renderEpicHandoffPackageUseCase: RenderEpicHandoffPackageUseCase;
  readonly getEpicHandoffPackageUseCase: GetEpicHandoffPackageUseCase;
  readonly exportPlanningOnlyPackageUseCase: ExportPlanningOnlyPackageUseCase;
  readonly architecturePolicyRepository: IArchitecturePolicyRepository;
  readonly listArchitecturePolicyProfilesUseCase: ListArchitecturePolicyProfilesUseCase;
  readonly listArchitecturePoliciesUseCase: ListArchitecturePoliciesUseCase;
  readonly getArchitecturePolicyUseCase: GetArchitecturePolicyUseCase;
  readonly createArchitecturePolicyUseCase: CreateArchitecturePolicyUseCase;
  readonly proposePreserveExistingArchitecturePolicyUseCase: ProposePreserveExistingArchitecturePolicyUseCase;
  readonly createArchitecturePolicyRevisionUseCase: CreateArchitecturePolicyRevisionUseCase;
  readonly approveArchitecturePolicyRevisionUseCase: ApproveArchitecturePolicyRevisionUseCase;
  readonly archiveArchitecturePolicyUseCase: ArchiveArchitecturePolicyUseCase;
  readonly createArchitecturePolicyExceptionUseCase: CreateArchitecturePolicyExceptionUseCase;
  readonly approveArchitecturePolicyExceptionUseCase: ApproveArchitecturePolicyExceptionUseCase;
  readonly revokeArchitecturePolicyExceptionUseCase: RevokeArchitecturePolicyExceptionUseCase;
  readonly resolveEffectiveArchitecturePolicyUseCase: ResolveEffectiveArchitecturePolicyUseCase;
  readonly raiseArchitecturePolicyDecisionProposalUseCase: RaiseArchitecturePolicyDecisionProposalUseCase;
  readonly resolveArchitecturePolicyDecisionUseCase: ResolveArchitecturePolicyDecisionUseCase;
}

export function composeOrchestratorHttpServer(
  options: ComposeHttpServerOptions = {}
): ComposedHttpServer {
  const { deploymentMode } = assertLiveDeploymentCredentials(process.env, options.connectionString);
  const storeDir =
    options.storeDir ??
    (process.env.REQUIREMENTS_STORE_DIR?.trim() ||
      path.resolve(process.cwd(), '.requirements-store'));
  const repository =
    options.repository ??
    RepositoryFactory.createFromEnvironment({
      baseDir: storeDir,
      connectionString: options.connectionString,
      dbClient: options.dbClient,
      objectStore: options.objectStore,
      pool: options.pool,
      clientFactory: options.clientFactory,
      autoMigrate: options.autoMigrate
    });

  const telemetryRegistry = options.telemetryRegistry ?? TelemetryRegistry.default;
  const operationalLogger = options.operationalLogger ?? new StructuredOperationalLogger();

  let provider: ProviderType;
  let model: string | undefined;
  let generationGateway: IGenerationGateway;

  let resolvedGenerationTimeoutMs = options.timeoutMs ?? 90_000;

  if (options.generationGateway) {
    provider = options.provider ?? (process.env.GENERATION_PROVIDER as ProviderType) ?? 'fake';
    model = options.modelName ?? process.env.GENERATION_MODEL?.trim();
    generationGateway = options.generationGateway;
  } else {
    const runtimeConfig = resolveGenerationRuntimeConfig({
      provider: options.provider,
      defaultProvider: 'agy',
      model: options.modelName,
      timeoutMs: options.timeoutMs,
      agyBinPath: options.agyBinPath,
      opencodeBinPath: options.opencodeBinPath,
      allowFixtureProvider: options.allowFixtureProvider
    });
    provider = runtimeConfig.provider;
    model = runtimeConfig.model;
    resolvedGenerationTimeoutMs = runtimeConfig.timeoutMs;

    const gatewayConfig: GatewayConfig = {
      provider: runtimeConfig.provider,
      timeoutMs: runtimeConfig.timeoutMs,
      agyBinPath: runtimeConfig.agyBinPath,
      opencodeBinPath: runtimeConfig.opencodeBinPath,
      model: runtimeConfig.model,
      allowFixtureProvider: runtimeConfig.allowFixtureProvider,
      cwd: process.cwd()
    };

    const fallbackGateway =
      provider === 'fake' || provider === 'fixture-replay'
        ? new DeterministicFallbackGateway()
        : undefined;

    generationGateway = GatewayFactory.createGateway(gatewayConfig, fallbackGateway);
  }

  const mmdcBinPath =
    process.env.MMDC_BIN_PATH ??
    (existsSync(path.resolve(process.cwd(), 'node_modules/.bin/mmdc'))
      ? path.resolve(process.cwd(), 'node_modules/.bin/mmdc')
      : existsSync(path.resolve(process.cwd(), 'apps/orchestrator/node_modules/.bin/mmdc'))
        ? path.resolve(process.cwd(), 'apps/orchestrator/node_modules/.bin/mmdc')
        : undefined);

  const linterGateway =
    options.linterGateway ??
    new MermaidCliLinterAdapter({
      timeoutMs: options.timeoutMs,
      executablePath: mmdcBinPath
    });

  const prototypeValidatorGateway =
    options.prototypeValidatorGateway ?? new BabelTsxValidatorAdapter();

  const sqlValidatorGateway = options.sqlValidatorGateway ?? new PGliteSqlValidatorAdapter();

  const openApiValidatorGateway =
    options.openApiValidatorGateway ?? new OpenApiStructuralValidatorAdapter();

  const gherkinValidatorGateway = options.gherkinValidatorGateway ?? new GherkinValidatorAdapter();

  const compileUseCase =
    options.compileUseCase ?? new CompileRequirementsUseCase(generationGateway, repository);

  const reconcileUseCase = options.reconcileUseCase ?? new ReconcileRequirementsUseCase(repository);

  const baselineUseCase =
    options.baselineUseCase ?? new CreateRequirementsBaselineUseCase(repository);

  const generateArtifactUseCase =
    options.generateArtifactUseCase ??
    new GenerateArtifactUseCase(generationGateway, linterGateway);

  const generatePrototypeProjectionUseCase =
    options.generatePrototypeProjectionUseCase ??
    new GeneratePrototypeProjectionUseCase(
      generationGateway,
      prototypeValidatorGateway,
      repository,
      provider,
      model
    );

  const generateSqlSchemaProjectionUseCase =
    options.generateSqlSchemaProjectionUseCase ??
    new GenerateSqlSchemaProjectionUseCase(
      generationGateway,
      sqlValidatorGateway,
      repository,
      provider,
      model
    );

  const generateOpenApiProjectionUseCase =
    options.generateOpenApiProjectionUseCase ??
    new GenerateOpenApiProjectionUseCase(
      generationGateway,
      openApiValidatorGateway,
      repository,
      provider,
      model
    );

  const generateStoriesProjectionUseCase =
    options.generateStoriesProjectionUseCase ??
    new GenerateStoriesProjectionUseCase(
      generationGateway,
      gherkinValidatorGateway,
      repository,
      provider,
      model
    );

  const getStoriesUseCase = options.getStoriesUseCase ?? new GetStoriesUseCase(repository);

  const projectBaselineUseCase =
    options.projectBaselineUseCase ??
    new ProjectBaselineUseCase(
      generateArtifactUseCase,
      repository,
      provider,
      generatePrototypeProjectionUseCase,
      generateSqlSchemaProjectionUseCase,
      generateOpenApiProjectionUseCase,
      generateStoriesProjectionUseCase,
      model
    );

  const reviewStateUseCase =
    options.reviewStateUseCase ?? new GetRequirementsReviewStateUseCase(repository);

  const recordDiscoveryUseCase =
    options.recordDiscoveryUseCase ?? new RecordRequirementsDiscoveryUseCase(repository);

  const recordPolicyConstraintRevisionUseCase =
    options.recordPolicyConstraintRevisionUseCase ??
    new RecordPolicyConstraintRevisionUseCase(repository);

  const getPolicyConstraintRevisionUseCase =
    options.getPolicyConstraintRevisionUseCase ??
    new GetPolicyConstraintRevisionUseCase(repository);

  const getAuthorityBundleUseCase =
    options.getAuthorityBundleUseCase ?? new GetAuthorityBundleUseCase(repository);

  const recordEngineeringDecisionUseCase =
    options.recordEngineeringDecisionUseCase ?? new RecordEngineeringDecisionUseCase(repository);

  const transitionEngineeringDecisionUseCase =
    options.transitionEngineeringDecisionUseCase ??
    new TransitionEngineeringDecisionUseCase(repository);

  const getEngineeringDecisionsUseCase =
    options.getEngineeringDecisionsUseCase ?? new GetEngineeringDecisionsUseCase(repository);

  const dbClient: ISqlDatabaseClient | undefined =
    options.dbClient ??
    ('db' in repository && repository.db ? (repository.db as ISqlDatabaseClient) : undefined);

  const architecturePolicyRepository: IArchitecturePolicyRepository = dbClient
    ? new PostgresArchitecturePolicyRepository(dbClient)
    : new FilesystemArchitecturePolicyRepository(storeDir);

  const jobRepository: IBackgroundJobRepository =
    options.jobRepository ??
    (dbClient
      ? new PostgresBackgroundJobRepository(dbClient)
      : new FilesystemBackgroundJobRepository(storeDir));

  const asyncOperationRegistry = new AsyncOperationRegistry(
    dbClient ? { store: new PostgresAsyncOperationStore(dbClient) } : {}
  );

  const epicCompilationRepository = dbClient
    ? new PostgresEpicCompilationRepository(dbClient, jobRepository)
    : new FilesystemEpicCompilationRepository(storeDir, jobRepository);

  const evaluateStoryReadinessUseCase =
    options.evaluateStoryReadinessUseCase ??
    new EvaluateStoryReadinessUseCase(
      repository,
      sqlValidatorGateway,
      openApiValidatorGateway,
      epicCompilationRepository,
      architecturePolicyRepository
    );

  const computeRequirementCoverageUseCase =
    options.computeRequirementCoverageUseCase ?? new ComputeRequirementCoverageUseCase(repository);

  const buildStoryDependencyGraphUseCase =
    options.buildStoryDependencyGraphUseCase ??
    new BuildStoryDependencyGraphUseCase(
      repository,
      evaluateStoryReadinessUseCase,
      epicCompilationRepository,
      architecturePolicyRepository
    );

  const updateStoryDependenciesUseCase =
    options.updateStoryDependenciesUseCase ??
    new UpdateStoryDependenciesUseCase(
      repository,
      epicCompilationRepository,
      architecturePolicyRepository
    );

  const updateStoryUseCase =
    options.updateStoryUseCase ??
    new UpdateStoryUseCase(
      repository,
      gherkinValidatorGateway,
      epicCompilationRepository,
      architecturePolicyRepository
    );

  const authorizer = options.authorizer ?? new DefaultAuthorizationPolicy(telemetryRegistry);

  const backlogGatewayFactory = options.backlogGatewayFactory ?? new BacklogExportGatewayFactory();

  const evaluateExportStalenessUseCase =
    options.evaluateExportStalenessUseCase ??
    new EvaluateExportStalenessUseCase(
      repository,
      getAuthorityBundleUseCase,
      buildStoryDependencyGraphUseCase,
      authorizer,
      undefined,
      telemetryRegistry,
      epicCompilationRepository,
      architecturePolicyRepository,
      (providerId) => backlogGatewayFactory.getGateway(providerId)
    );

  const getEngineeringHandoffBundleUseCase =
    options.getEngineeringHandoffBundleUseCase ??
    new GetEngineeringHandoffBundleUseCase(
      repository,
      getAuthorityBundleUseCase,
      evaluateStoryReadinessUseCase,
      computeRequirementCoverageUseCase,
      buildStoryDependencyGraphUseCase,
      evaluateExportStalenessUseCase
    );

  const resolveAuthenticator = (): IAuthenticator => {
    if (options.authenticator) {
      return options.authenticator;
    }

    const authProviderEnv = process.env.AUTH_PROVIDER?.trim().toLowerCase();
    const isProduction = process.env.NODE_ENV === 'production';
    const isTestEnv = process.env.NODE_ENV === 'test';

    // 1. Fail closed on unknown/misspelled provider values
    if (authProviderEnv && authProviderEnv !== 'oidc' && authProviderEnv !== 'test') {
      throw new Error(
        `Invalid or unsupported AUTH_PROVIDER: '${process.env.AUTH_PROVIDER}'. Supported values are 'oidc' and 'test'.`
      );
    }

    // 2. Reject test auth in production environment
    if (isProduction && authProviderEnv === 'test') {
      throw new Error(
        'Test authentication (AUTH_PROVIDER=test) is not permitted in production (NODE_ENV=production).'
      );
    }

    // 3. Determine effective auth provider
    // When unset: default to 'test' under test environment (NODE_ENV=test), otherwise default to 'oidc'
    const effectiveProvider = authProviderEnv ?? (isTestEnv ? 'test' : 'oidc');

    if (effectiveProvider === 'oidc') {
      const issuer = (process.env.OIDC_ISSUER ?? process.env.OIDC_ISSUER_URL)?.trim();
      const audience = process.env.OIDC_AUDIENCE?.trim();
      const jwksUri = process.env.OIDC_JWKS_URI?.trim();

      if (isProduction) {
        if (!issuer) {
          throw new Error(
            'Missing required OIDC configuration in production: OIDC_ISSUER (or OIDC_ISSUER_URL)'
          );
        }
        if (!audience) {
          throw new Error('Missing required OIDC configuration in production: OIDC_AUDIENCE');
        }
      }

      const effectiveIssuer = issuer || 'http://localhost:8080/realms/solutions-studio';
      const effectiveAudience = audience || 'solutions-studio-api';
      const effectiveJwksUri =
        jwksUri ||
        (effectiveIssuer.endsWith('/')
          ? `${effectiveIssuer}protocol/openid-connect/certs`
          : `${effectiveIssuer}/protocol/openid-connect/certs`);

      return new GenericOidcAuthenticator({
        issuer: effectiveIssuer,
        audience: effectiveAudience,
        jwksUri: effectiveJwksUri
      });
    }

    return new TestAuthenticator();
  };

  const authenticator = resolveAuthenticator();

  const recordValidationRunUseCase =
    options.recordValidationRunUseCase ?? new RecordValidationRunUseCase(repository);
  const approveCandidateUseCase =
    options.approveCandidateUseCase ??
    new ApproveCandidateUseCase(repository, authorizer, telemetryRegistry);
  const evaluateCandidatePromotionStatusUseCase =
    options.evaluateCandidatePromotionStatusUseCase ??
    new EvaluateCandidatePromotionStatusUseCase(repository);
  const revokeGovernanceApprovalUseCase =
    options.revokeGovernanceApprovalUseCase ??
    new RevokeGovernanceApprovalUseCase(repository, authorizer, telemetryRegistry);
  const exportGovernanceAuditUseCase =
    options.exportGovernanceAuditUseCase ??
    new ExportGovernanceAuditUseCase(repository, evaluateCandidatePromotionStatusUseCase);

  const getBacklogExportMappingsUseCase =
    options.getBacklogExportMappingsUseCase ?? new GetBacklogExportMappingsUseCase(repository);

  const createProductUseCase = new CreateProductUseCase(repository);
  const listProductsUseCase = new ListProductsUseCase(repository);
  const getProductUseCase = new GetProductUseCase(repository);
  const renameProductUseCase = new RenameProductUseCase(repository);
  const archiveProductUseCase = new ArchiveProductUseCase(repository);
  const createInitiativeUseCase = new CreateInitiativeUseCase(repository);
  const listInitiativesUseCase = new ListInitiativesUseCase(repository);
  const getInitiativeUseCase = new GetInitiativeUseCase(repository);
  const updateInitiativeUseCase = new UpdateInitiativeUseCase(repository);
  const archiveInitiativeUseCase = new ArchiveInitiativeUseCase(repository);
  const selectInitiativeRepositoryUseCase = new SelectInitiativeRepositoryUseCase(repository);
  const repositoryReaderFactory =
    options.repositoryReaderFactory ?? new RepositoryReaderFactory(options.repositoryReaderOptions);
  const registerRepositoryUseCase = new RegisterRepositoryUseCase(
    repository,
    repositoryReaderFactory
  );
  const listRepositoriesUseCase = new ListRepositoriesUseCase(repository);
  const getRepositoryUseCase = new GetRepositoryUseCase(repository);
  const verifyRepositoryUseCase = new VerifyRepositoryUseCase(repository, repositoryReaderFactory);
  const removeRepositoryUseCase = new RemoveRepositoryUseCase(repository);
  const repositoryCapabilityAnalyzer = new RepositoryCapabilityAnalyzer(generationGateway);
  const refreshRepositorySnapshotUseCase = new RefreshRepositorySnapshotUseCase(
    repository,
    repositoryReaderFactory,
    repositoryCapabilityAnalyzer
  );
  const listRepositorySnapshotsUseCase = new ListRepositorySnapshotsUseCase(repository);
  const getRepositorySnapshotUseCase = new GetRepositorySnapshotUseCase(repository);
  const checkRepositorySnapshotStalenessUseCase = new CheckRepositorySnapshotStalenessUseCase(
    repository,
    repositoryReaderFactory
  );
  const migrateLegacyScopeUseCase = new MigrateLegacyScopeUseCase(repository);
  const sourceIntakeLimits = resolveSourceIntakeLimits(options.sourceIntakeLimits);
  const createSourceUseCase = new CreateSourceUseCase(repository, sourceIntakeLimits);
  const listSourcesUseCase = new ListSourcesUseCase(repository, sourceIntakeLimits);
  const getSourceUseCase = new GetSourceUseCase(repository);
  const getSourceRevisionUseCase = new GetSourceRevisionUseCase(repository);
  const appendSourceRevisionUseCase = new AppendSourceRevisionUseCase(
    repository,
    sourceIntakeLimits
  );
  const updateSourceMetadataUseCase = new UpdateSourceMetadataUseCase(repository);
  const setActiveSourceRevisionUseCase = new SetActiveSourceRevisionUseCase(repository);
  const archiveSourceUseCase = new ArchiveSourceUseCase(repository);
  const diffSourceRevisionsUseCase = new DiffSourceRevisionsUseCase(repository);
  const listSourceLocatorsUseCase = new ListSourceLocatorsUseCase(repository);
  const resolveSourceLocatorUseCase = new ResolveSourceLocatorUseCase(repository);
  const getSourceImpactUseCase = new GetSourceImpactUseCase(repository);
  const resolvePlanningSourceSelectionUseCase = new ResolvePlanningSourceSelectionUseCase(
    repository
  );
  const evaluateBaselineSourceStalenessUseCase = new EvaluateBaselineSourceStalenessUseCase(
    repository
  );
  const designIntakeLimits = resolveDesignIntakeLimits(options.designIntakeLimits);
  const importDesignArtifactUseCase = new ImportDesignArtifactUseCase(
    repository,
    designIntakeLimits
  );
  const appendDesignArtifactRevisionUseCase = new AppendDesignArtifactRevisionUseCase(
    repository,
    designIntakeLimits
  );
  const listDesignArtifactsUseCase = new ListDesignArtifactsUseCase(repository, designIntakeLimits);
  const getDesignArtifactUseCase = new GetDesignArtifactUseCase(repository);
  const getDesignArtifactRevisionUseCase = new GetDesignArtifactRevisionUseCase(repository);
  const getDesignAssetContentUseCase = new GetDesignAssetContentUseCase(repository);
  const selectActiveDesignRevisionUseCase = new SelectActiveDesignRevisionUseCase(repository);
  const approveDesignVisualIntentUseCase = new ApproveDesignVisualIntentUseCase(repository);
  const archiveDesignArtifactUseCase = new ArchiveDesignArtifactUseCase(repository);
  const getDesignContextUseCase = new GetDesignContextUseCase(repository);

  const contextRelevanceAdvisor = generationGateway
    ? new GenerationContextRelevanceAdvisor(generationGateway)
    : undefined;
  const assembleProductContextUseCase = new AssembleProductContextUseCase(
    repository,
    contextRelevanceAdvisor,
    architecturePolicyRepository
  );
  const listContextManifestsUseCase = new ListContextManifestsUseCase(
    repository,
    architecturePolicyRepository
  );
  const getContextManifestUseCase = new GetContextManifestUseCase(
    repository,
    architecturePolicyRepository
  );
  const objectStore: IObjectStore | undefined =
    options.objectStore ??
    ('objectStore' in repository && repository.objectStore
      ? (repository.objectStore as IObjectStore)
      : undefined);

  const pruneRetentionUseCase =
    options.pruneRetentionUseCase ??
    (dbClient && objectStore
      ? new PruneRetentionUseCase(
          new RetentionLifecyclePrunerAdapter(dbClient, objectStore),
          authorizer
        )
      : undefined);

  const defaultBacklogGateway = backlogGatewayFactory.getGateway('github-issues');

  const featureInventoryRepository: IFeatureInventoryRepository = dbClient
    ? new PostgresFeatureInventoryRepository(dbClient)
    : new FilesystemFeatureInventoryRepository(storeDir);

  const capabilityAlignmentRepository: ICapabilityAlignmentRepository = dbClient
    ? new PostgresCapabilityAlignmentRepository(dbClient)
    : new FilesystemCapabilityAlignmentRepository(storeDir);

  const featurePrioritizationRepository: IFeaturePrioritizationRepository = dbClient
    ? new PostgresFeaturePrioritizationRepository(dbClient)
    : new FilesystemFeaturePrioritizationRepository(storeDir);

  const roadmapRepository: IRoadmapRepository = dbClient
    ? new PostgresRoadmapRepository(dbClient)
    : new FilesystemRoadmapRepository(storeDir);

  const analyzeDiscoveryGapsUseCase = new AnalyzeDiscoveryGapsUseCase(
    repository,
    generationGateway
  );
  const generateClarificationProposalsUseCase = new GenerateClarificationProposalsUseCase(
    repository,
    generationGateway,
    operationalLogger
  );

  const evaluateDiscoveryStalenessUseCase = new EvaluateDiscoveryStalenessUseCase({
    requirementsRepository: repository,
    jobRepository
  });

  const reconcileDiscoveryDecisionsUseCase = new ReconcileDiscoveryDecisionsUseCase({
    requirementsRepository: repository,
    jobRepository,
    authorizationPolicy: authorizer,
    assembleProductContextUseCase,
    compileRequirementsUseCase: compileUseCase,
    reconcileRequirementsUseCase: reconcileUseCase,
    recordRequirementsDiscoveryUseCase: recordDiscoveryUseCase,
    analyzeDiscoveryGapsUseCase,
    generateClarificationProposalsUseCase,
    evaluateDiscoveryStalenessUseCase
  });

  const discoveryPipeline = new DiscoveryCompilationStagePipeline(
    repository,
    assembleProductContextUseCase,
    getContextManifestUseCase,
    compileUseCase,
    analyzeDiscoveryGapsUseCase,
    generateClarificationProposalsUseCase,
    reconcileDiscoveryDecisionsUseCase
  );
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
  const compileEpicBehavioralSpecUseCase = new CompileEpicBehavioralSpecUseCase(
    epicCompilationRepository,
    repository,
    jobRepository,
    generationGateway,
    getAuthorityBundleUseCase,
    authorizer,
    generateClarificationProposalsUseCase,
    operationalLogger
  );
  const getEpicBehavioralSpecUseCase = new GetEpicBehavioralSpecUseCase(
    epicCompilationRepository,
    repository,
    jobRepository,
    authorizer
  );
  const approveEpicBehavioralSpecUseCase = new ApproveEpicBehavioralSpecUseCase(
    epicCompilationRepository,
    repository,
    jobRepository,
    baselineUseCase,
    authorizer,
    architecturePolicyRepository
  );
  const compileEpicArchitectureFoundationUseCase = new CompileEpicArchitectureFoundationUseCase(
    repository,
    epicCompilationRepository,
    architecturePolicyRepository,
    authorizer,
    jobRepository
  );
  const getEpicArchitectureFoundationUseCase = new GetEpicArchitectureFoundationUseCase(
    repository,
    epicCompilationRepository,
    authorizer,
    architecturePolicyRepository,
    jobRepository
  );
  const exportEpicArchitectureFoundationMarkdownUseCase =
    new ExportEpicArchitectureFoundationMarkdownUseCase(epicCompilationRepository, authorizer);
  const approveEpicArchitectureFoundationUseCase = new ApproveEpicArchitectureFoundationUseCase(
    repository,
    epicCompilationRepository,
    authorizer,
    architecturePolicyRepository,
    jobRepository
  );
  const recordGreenfieldSeedEvidenceUseCase = new RecordGreenfieldSeedEvidenceUseCase(
    repository,
    epicCompilationRepository,
    authorizer,
    architecturePolicyRepository,
    jobRepository
  );
  const compileEpicSharedSolutionDesignUseCase = new CompileEpicSharedSolutionDesignUseCase(
    repository,
    epicCompilationRepository,
    getAuthorityBundleUseCase,
    authorizer,
    architecturePolicyRepository,
    generationGateway,
    operationalLogger
  );
  const getEpicSharedSolutionDesignUseCase = new GetEpicSharedSolutionDesignUseCase(
    repository,
    epicCompilationRepository,
    authorizer,
    architecturePolicyRepository
  );
  const approveEpicSharedSolutionDesignUseCase = new ApproveEpicSharedSolutionDesignUseCase(
    repository,
    epicCompilationRepository,
    authorizer,
    architecturePolicyRepository,
    jobRepository
  );
  const acceptSharedSolutionDesignDecisionUseCase = new AcceptSharedSolutionDesignDecisionUseCase(
    repository,
    epicCompilationRepository,
    recordEngineeringDecisionUseCase,
    transitionEngineeringDecisionUseCase,
    authorizer,
    architecturePolicyRepository
  );
  const resolveSharedSolutionDesignBlockerUseCase = new ResolveSharedSolutionDesignBlockerUseCase(
    repository,
    epicCompilationRepository,
    recordEngineeringDecisionUseCase,
    transitionEngineeringDecisionUseCase,
    authorizer,
    architecturePolicyRepository
  );
  const generateEpicDesignBriefUseCase = new GenerateEpicDesignBriefUseCase(
    epicCompilationRepository,
    repository
  );
  const getEpicDesignBriefUseCase = new GetEpicDesignBriefUseCase(epicCompilationRepository);
  const exportEpicDesignBriefMarkdownUseCase = new ExportEpicDesignBriefMarkdownUseCase(
    epicCompilationRepository
  );
  const reconcileEpicDesignUseCase = new ReconcileEpicDesignUseCase(
    epicCompilationRepository,
    repository,
    generationGateway
  );
  const getEpicVisualIntentContractUseCase = new GetEpicVisualIntentContractUseCase(
    epicCompilationRepository,
    repository,
    architecturePolicyRepository
  );
  const approveEpicVisualIntentContractUseCase = new ApproveEpicVisualIntentContractUseCase(
    epicCompilationRepository,
    repository,
    architecturePolicyRepository,
    jobRepository
  );
  const upsertCandidateDesignObservationsUseCase = new UpsertCandidateDesignObservationsUseCase(
    epicCompilationRepository
  );
  const compileEpicConditionalArtifactsUseCase = new CompileEpicConditionalArtifactsUseCase(
    epicCompilationRepository,
    repository,
    projectBaselineUseCase,
    authorizer,
    recordDiscoveryUseCase,
    gherkinValidatorGateway
  );
  const getEpicConditionalArtifactPlanUseCase = new GetEpicConditionalArtifactPlanUseCase(
    epicCompilationRepository,
    repository
  );
  const applyArtifactApplicabilityOverrideUseCase = new ApplyArtifactApplicabilityOverrideUseCase(
    epicCompilationRepository,
    compileEpicConditionalArtifactsUseCase,
    authorizer
  );
  const approveEpicConditionalArtifactPlanUseCase = new ApproveEpicConditionalArtifactPlanUseCase(
    epicCompilationRepository,
    repository,
    authorizer,
    architecturePolicyRepository,
    jobRepository
  );
  const compileEpicStorySetUseCase = new CompileEpicStorySetUseCase(
    epicCompilationRepository,
    repository,
    generateStoriesProjectionUseCase,
    generationGateway,
    authorizer,
    architecturePolicyRepository,
    operationalLogger
  );
  const getEpicStorySetUseCase = new GetEpicStorySetUseCase(
    epicCompilationRepository,
    repository,
    architecturePolicyRepository
  );
  const approveEpicStorySetUseCase = new ApproveEpicStorySetUseCase(
    epicCompilationRepository,
    repository,
    authorizer,
    architecturePolicyRepository,
    jobRepository
  );
  const runIndependentEpicReviewUseCase = new RunIndependentEpicReviewUseCase(
    epicCompilationRepository,
    repository,
    generationGateway,
    authorizer,
    architecturePolicyRepository,
    operationalLogger
  );
  const getIndependentEpicReviewUseCase = new GetIndependentEpicReviewUseCase(
    epicCompilationRepository,
    repository,
    authorizer,
    architecturePolicyRepository
  );
  const resolveIndependentReviewEscalationUseCase = new ResolveIndependentReviewEscalationUseCase(
    epicCompilationRepository,
    repository,
    authorizer,
    architecturePolicyRepository
  );
  const compileEpicAcceptanceContractUseCase = new CompileEpicAcceptanceContractUseCase(
    epicCompilationRepository,
    repository,
    authorizer,
    architecturePolicyRepository,
    generationGateway
  );
  const getEpicAcceptanceContractUseCase = new GetEpicAcceptanceContractUseCase(
    epicCompilationRepository,
    repository,
    authorizer,
    architecturePolicyRepository
  );
  const exportPlanningOnlyEpicSpecUseCase = new ExportPlanningOnlyEpicSpecUseCase(
    epicCompilationRepository,
    repository,
    authorizer,
    architecturePolicyRepository
  );
  const approveEpicCompilationCandidateUseCase = new ApproveEpicCompilationCandidateUseCase(
    epicCompilationRepository,
    repository,
    authorizer,
    architecturePolicyRepository
  );
  const revokeEpicCandidateApprovalUseCase = new RevokeEpicCandidateApprovalUseCase(
    epicCompilationRepository,
    repository,
    authorizer,
    architecturePolicyRepository
  );
  const externalArtifactVerifier = new ExternalArtifactVerifierAdapter({
    repositoryReader: repositoryReaderFactory.getReader('github')
  });
  const allowedArtifactRepositories = (process.env.HANDOFF_AUTHORIZED_ARTIFACT_REPOS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const allowedArtifactOrigins = (process.env.HANDOFF_ALLOWED_ARTIFACT_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const pinExternalDesignAssetLocatorsUseCase = new PinExternalDesignAssetLocatorsUseCase(
    epicCompilationRepository,
    repository,
    authorizer,
    repositoryReaderFactory.getReader('github')
  );
  const approveSourceDisclosureExcerptUseCase = new ApproveSourceDisclosureExcerptUseCase(
    epicCompilationRepository,
    repository,
    authorizer
  );
  const handoffObjectStore = objectStore ?? new InMemoryObjectStore();
  const previewEpicHandoffPackageUseCase = new PreviewEpicHandoffPackageUseCase(
    epicCompilationRepository,
    repository,
    authorizer,
    architecturePolicyRepository,
    handoffObjectStore,
    getEngineeringHandoffBundleUseCase,
    externalArtifactVerifier,
    allowedArtifactRepositories,
    allowedArtifactOrigins
  );
  const previewSdlcGitHubIssuesUseCase = new PreviewSdlcGitHubIssuesUseCase(
    epicCompilationRepository,
    repository,
    authorizer,
    architecturePolicyRepository,
    handoffObjectStore,
    getEngineeringHandoffBundleUseCase,
    externalArtifactVerifier,
    allowedArtifactRepositories,
    allowedArtifactOrigins
  );
  const previewSdlcBatchManifestUseCase = new PreviewSdlcBatchManifestUseCase(
    epicCompilationRepository,
    repository,
    authorizer,
    evaluateExportStalenessUseCase,
    buildStoryDependencyGraphUseCase,
    architecturePolicyRepository,
    handoffObjectStore,
    getEngineeringHandoffBundleUseCase,
    externalArtifactVerifier,
    allowedArtifactRepositories,
    allowedArtifactOrigins
  );
  const generateSdlcBatchManifestUseCase = new GenerateSdlcBatchManifestUseCase(
    epicCompilationRepository,
    repository,
    authorizer,
    evaluateExportStalenessUseCase,
    buildStoryDependencyGraphUseCase,
    architecturePolicyRepository,
    handoffObjectStore,
    getEngineeringHandoffBundleUseCase,
    externalArtifactVerifier,
    allowedArtifactRepositories,
    allowedArtifactOrigins
  );
  const getSdlcBatchManifestUseCase = new GetSdlcBatchManifestUseCase(
    epicCompilationRepository,
    repository,
    authorizer,
    evaluateExportStalenessUseCase,
    architecturePolicyRepository
  );
  const exportBacklogUseCase =
    options.exportBacklogUseCase ??
    new ExportBacklogUseCase(
      repository,
      (providerId) => backlogGatewayFactory.getGateway(providerId),
      authorizer,
      getAuthorityBundleUseCase,
      evaluateStoryReadinessUseCase,
      buildStoryDependencyGraphUseCase,
      evaluateExportStalenessUseCase,
      telemetryRegistry,
      epicCompilationRepository,
      architecturePolicyRepository,
      handoffObjectStore,
      getEngineeringHandoffBundleUseCase,
      externalArtifactVerifier,
      allowedArtifactRepositories,
      allowedArtifactOrigins
    );
  const renderEpicHandoffPackageUseCase = new RenderEpicHandoffPackageUseCase(
    epicCompilationRepository,
    repository,
    handoffObjectStore,
    authorizer,
    architecturePolicyRepository,
    getEngineeringHandoffBundleUseCase,
    externalArtifactVerifier,
    allowedArtifactRepositories,
    allowedArtifactOrigins
  );
  const getEpicHandoffPackageUseCase = new GetEpicHandoffPackageUseCase(
    epicCompilationRepository,
    handoffObjectStore,
    authorizer
  );
  const exportPlanningOnlyPackageUseCase = new ExportPlanningOnlyPackageUseCase(
    epicCompilationRepository,
    repository,
    authorizer,
    architecturePolicyRepository,
    handoffObjectStore,
    getEngineeringHandoffBundleUseCase
  );
  const epicCompilationPipeline = new EpicCompilationStagePipeline({
    epicCompilationRepo: epicCompilationRepository,
    requirementsRepo: repository,
    architecturePolicyRepo: architecturePolicyRepository,
    jobRepo: jobRepository,
    compileEpicBehavioralSpecUseCase,
    compileEpicArchitectureFoundationUseCase,
    compileEpicSharedSolutionDesignUseCase,
    compileEpicConditionalArtifactsUseCase,
    compileEpicStorySetUseCase,
    runIndependentEpicReviewUseCase,
    compileEpicAcceptanceContractUseCase,
    generateEpicDesignBriefUseCase,
    reconcileEpicDesignUseCase,
    getAuthorityBundleUseCase,
    getEngineeringHandoffBundleUseCase,
    getStoriesUseCase,
    projectBaselineUseCase
  });
  const rawJobStageTimeout = options.jobStageTimeoutMs ?? process.env.JOB_STAGE_TIMEOUT_MS?.trim();
  let jobStageTimeoutMs = Math.max(300_000, resolvedGenerationTimeoutMs * 2);
  if (rawJobStageTimeout !== undefined && rawJobStageTimeout !== '') {
    const parsedStageTimeout =
      typeof rawJobStageTimeout === 'number' ? rawJobStageTimeout : Number(rawJobStageTimeout);
    if (
      !Number.isInteger(parsedStageTimeout) ||
      parsedStageTimeout < 1_000 ||
      parsedStageTimeout > 1_800_000
    ) {
      throw new Error(
        `Invalid JOB_STAGE_TIMEOUT_MS '${rawJobStageTimeout}'. Expected an integer between 1000 and 1800000.`
      );
    }
    jobStageTimeoutMs = parsedStageTimeout;
  }

  const backgroundJobWorker = new BackgroundJobWorker({
    jobRepository,
    pipelines: new Map<JobKind, IJobStagePipeline>([
      ['discovery', discoveryPipeline],
      ['requirements-compile', discoveryPipeline],
      ['roadmap-planning', roadmapPlanningPipeline],
      ['epic-compilation', epicCompilationPipeline]
    ]),
    stageTimeoutMs: jobStageTimeoutMs,
    operationalLogger,
    telemetryRegistry
  });
  const getFounderWorkflowStatusUseCase = new GetFounderWorkflowStatusUseCase({
    requirementsRepo: repository,
    architecturePolicyRepo: architecturePolicyRepository,
    roadmapRepo: roadmapRepository,
    backgroundJobRepo: jobRepository,
    epicCompilationRepo: epicCompilationRepository
  });

  const startEpicCompilationUseCase = new StartEpicCompilationUseCase(
    repository,
    epicCompilationRepository,
    roadmapRepository,
    authorizer,
    backgroundJobWorker,
    architecturePolicyRepository
  );
  const getEpicCompilationCandidateUseCase = new GetEpicCompilationCandidateUseCase(
    epicCompilationRepository,
    jobRepository,
    repository,
    getEngineeringHandoffBundleUseCase,
    authorizer,
    architecturePolicyRepository
  );
  const refreshAndResumeEpicCompilationUseCase = new RefreshAndResumeEpicCompilationUseCase(
    repository,
    epicCompilationRepository,
    authorizer,
    backgroundJobWorker,
    architecturePolicyRepository,
    jobRepository
  );
  const cancelEpicCompilationUseCase = new CancelEpicCompilationUseCase(
    epicCompilationRepository,
    jobRepository,
    authorizer,
    backgroundJobWorker
  );
  const retryEpicCompilationUseCase = new RetryEpicCompilationUseCase(
    epicCompilationRepository,
    jobRepository,
    authorizer,
    backgroundJobWorker
  );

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

  const discoveryUseCaseDeps = {
    jobRepository,
    requirementsRepository: repository,
    worker: backgroundJobWorker,
    operationalLogger
  };

  const startDiscoverySessionUseCase = new StartDiscoverySessionUseCase(discoveryUseCaseDeps);
  const compileDiscoverySessionUseCase = new CompileDiscoverySessionUseCase(discoveryUseCaseDeps);
  const listDiscoverySessionsUseCase = new ListDiscoverySessionsUseCase(discoveryUseCaseDeps);
  const getDiscoverySessionUseCase = new GetDiscoverySessionUseCase({
    ...discoveryUseCaseDeps,
    evaluateDiscoveryStalenessUseCase
  });
  const analyzeDiscoverySessionUseCase = new AnalyzeDiscoverySessionUseCase({
    ...discoveryUseCaseDeps,
    analyzeDiscoveryGapsUseCase,
    getContextManifestUseCase
  });
  const generateDiscoveryProposalsUseCase = new GenerateDiscoveryProposalsUseCase({
    ...discoveryUseCaseDeps,
    generateClarificationProposalsUseCase
  });
  const listDiscoveryProposalsUseCase = new ListDiscoveryProposalsUseCase(discoveryUseCaseDeps);
  const getDiscoveryProposalUseCase = new GetDiscoveryProposalUseCase(discoveryUseCaseDeps);
  const founderDecisionDeps = {
    ...discoveryUseCaseDeps,
    authorizer,
    architecturePolicyRepository
  };
  const architecturePolicyDeps = {
    architecturePolicyRepo: architecturePolicyRepository,
    requirementsRepo: repository,
    authorizer
  };
  const listArchitecturePolicyProfilesUseCase = new ListArchitecturePolicyProfilesUseCase(
    authorizer
  );
  const listArchitecturePoliciesUseCase = new ListArchitecturePoliciesUseCase(
    architecturePolicyDeps
  );
  const getArchitecturePolicyUseCase = new GetArchitecturePolicyUseCase(architecturePolicyDeps);
  const createArchitecturePolicyUseCase = new CreateArchitecturePolicyUseCase(
    architecturePolicyDeps
  );
  const proposePreserveExistingArchitecturePolicyUseCase =
    new ProposePreserveExistingArchitecturePolicyUseCase(architecturePolicyDeps);
  const createArchitecturePolicyRevisionUseCase = new CreateArchitecturePolicyRevisionUseCase(
    architecturePolicyDeps
  );
  const approveArchitecturePolicyRevisionUseCase = new ApproveArchitecturePolicyRevisionUseCase(
    architecturePolicyDeps
  );
  const archiveArchitecturePolicyUseCase = new ArchiveArchitecturePolicyUseCase(
    architecturePolicyDeps
  );
  const createArchitecturePolicyExceptionUseCase = new CreateArchitecturePolicyExceptionUseCase(
    architecturePolicyDeps
  );
  const approveArchitecturePolicyExceptionUseCase = new ApproveArchitecturePolicyExceptionUseCase(
    architecturePolicyDeps
  );
  const revokeArchitecturePolicyExceptionUseCase = new RevokeArchitecturePolicyExceptionUseCase(
    architecturePolicyDeps
  );
  const resolveEffectiveArchitecturePolicyUseCase = new ResolveEffectiveArchitecturePolicyUseCase(
    architecturePolicyDeps
  );
  const raiseArchitecturePolicyDecisionProposalUseCase =
    new RaiseArchitecturePolicyDecisionProposalUseCase(architecturePolicyDeps);
  const resolveArchitecturePolicyDecisionUseCase = new ResolveArchitecturePolicyDecisionUseCase(
    architecturePolicyDeps
  );
  const recordFounderDecisionUseCase = new RecordFounderDecisionUseCase(founderDecisionDeps);
  const previewBulkFounderDecisionsUseCase = new PreviewBulkFounderDecisionsUseCase(
    founderDecisionDeps
  );
  const bulkApproveFounderDecisionsUseCase = new BulkApproveFounderDecisionsUseCase(
    founderDecisionDeps
  );
  const listFounderDecisionsUseCase = new ListFounderDecisionsUseCase(founderDecisionDeps);
  const reverseFounderDecisionUseCase = new ReverseFounderDecisionUseCase(founderDecisionDeps);
  const freezeSuccessorBaselineUseCase = new FreezeSuccessorBaselineUseCase({
    requirementsRepository: repository,
    jobRepository,
    authorizationPolicy: authorizer,
    createRequirementsBaselineUseCase: baselineUseCase,
    evaluateDiscoveryStalenessUseCase
  });
  const evaluateDiscoveryReadinessUseCase = new EvaluateDiscoveryReadinessUseCase({
    requirementsRepository: repository,
    jobRepository,
    authorizationPolicy: authorizer
  });
  const freezeDiscoveryBaselineUseCase = new FreezeDiscoveryBaselineUseCase({
    requirementsRepository: repository,
    jobRepository,
    evaluateDiscoveryReadinessUseCase,
    createRequirementsBaselineUseCase: baselineUseCase,
    evaluateDiscoveryStalenessUseCase,
    authorizationPolicy: authorizer
  });
  const reopenDiscoveryScopeUseCase = new ReopenDiscoveryScopeUseCase({
    requirementsRepository: repository,
    jobRepository,
    compileDiscoverySessionUseCase,
    authorizationPolicy: authorizer
  });
  const listBackgroundJobsUseCase = new ListBackgroundJobsUseCase(discoveryUseCaseDeps);
  const getBackgroundJobUseCase = new GetBackgroundJobUseCase(discoveryUseCaseDeps);
  const cancelBackgroundJobUseCase = new CancelBackgroundJobUseCase(discoveryUseCaseDeps);
  const resumeBackgroundJobUseCase = new ResumeBackgroundJobUseCase(discoveryUseCaseDeps);

  const app = buildServer(
    {
      repository,
      authenticator,
      authorizer,
      telemetryRegistry,
      operationalLogger,
      deploymentMode,
      generationGateway,
      backlogExportGateway: defaultBacklogGateway,
      pruneRetentionUseCase,
      reviewStateUseCase,
      reconcileUseCase,
      baselineUseCase,
      projectBaselineUseCase,
      recordDiscoveryUseCase,
      recordPolicyConstraintRevisionUseCase,
      getPolicyConstraintRevisionUseCase,
      getAuthorityBundleUseCase,
      recordEngineeringDecisionUseCase,
      transitionEngineeringDecisionUseCase,
      getEngineeringDecisionsUseCase,
      generateStoriesProjectionUseCase,
      getStoriesUseCase,
      evaluateStoryReadinessUseCase,
      computeRequirementCoverageUseCase,
      buildStoryDependencyGraphUseCase,
      updateStoryDependenciesUseCase,
      updateStoryUseCase,
      getEngineeringHandoffBundleUseCase,
      recordValidationRunUseCase,
      approveCandidateUseCase,
      evaluateCandidatePromotionStatusUseCase,
      revokeGovernanceApprovalUseCase,
      exportGovernanceAuditUseCase,
      exportBacklogUseCase,
      evaluateExportStalenessUseCase,
      getBacklogExportMappingsUseCase,
      createProductUseCase,
      getFounderWorkflowStatusUseCase,
      listProductsUseCase,
      getProductUseCase,
      renameProductUseCase,
      archiveProductUseCase,
      createInitiativeUseCase,
      listInitiativesUseCase,
      getInitiativeUseCase,
      updateInitiativeUseCase,
      archiveInitiativeUseCase,
      selectInitiativeRepositoryUseCase,
      registerRepositoryUseCase,
      listRepositoriesUseCase,
      getRepositoryUseCase,
      verifyRepositoryUseCase,
      removeRepositoryUseCase,
      refreshRepositorySnapshotUseCase,
      listRepositorySnapshotsUseCase,
      getRepositorySnapshotUseCase,
      checkRepositorySnapshotStalenessUseCase,
      migrateLegacyScopeUseCase,
      createSourceUseCase,
      listSourcesUseCase,
      getSourceUseCase,
      getSourceRevisionUseCase,
      appendSourceRevisionUseCase,
      updateSourceMetadataUseCase,
      setActiveSourceRevisionUseCase,
      archiveSourceUseCase,
      diffSourceRevisionsUseCase,
      listSourceLocatorsUseCase,
      resolveSourceLocatorUseCase,
      getSourceImpactUseCase,
      resolvePlanningSourceSelectionUseCase,
      evaluateBaselineSourceStalenessUseCase,
      importDesignArtifactUseCase,
      appendDesignArtifactRevisionUseCase,
      listDesignArtifactsUseCase,
      getDesignArtifactUseCase,
      getDesignArtifactRevisionUseCase,
      getDesignAssetContentUseCase,
      selectActiveDesignRevisionUseCase,
      approveDesignVisualIntentUseCase,
      archiveDesignArtifactUseCase,
      getDesignContextUseCase,
      designIntakeLimits,
      assembleProductContextUseCase,
      listContextManifestsUseCase,
      getContextManifestUseCase,
      startDiscoverySessionUseCase,
      compileDiscoverySessionUseCase,
      listDiscoverySessionsUseCase,
      getDiscoverySessionUseCase,
      analyzeDiscoverySessionUseCase,
      generateDiscoveryProposalsUseCase,
      listDiscoveryProposalsUseCase,
      getDiscoveryProposalUseCase,
      recordFounderDecisionUseCase,
      previewBulkFounderDecisionsUseCase,
      bulkApproveFounderDecisionsUseCase,
      listFounderDecisionsUseCase,
      reverseFounderDecisionUseCase,
      reconcileDiscoveryDecisionsUseCase,
      evaluateDiscoveryStalenessUseCase,
      freezeSuccessorBaselineUseCase,
      evaluateDiscoveryReadinessUseCase,
      freezeDiscoveryBaselineUseCase,
      reopenDiscoveryScopeUseCase,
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
      createDirectEpicInitiativeUseCase,
      listBackgroundJobsUseCase,
      getBackgroundJobUseCase,
      cancelBackgroundJobUseCase,
      resumeBackgroundJobUseCase,
      startEpicCompilationUseCase,
      getEpicCompilationCandidateUseCase,
      refreshAndResumeEpicCompilationUseCase,
      cancelEpicCompilationUseCase,
      retryEpicCompilationUseCase,
      compileEpicBehavioralSpecUseCase,
      getEpicBehavioralSpecUseCase,
      approveEpicBehavioralSpecUseCase,
      compileEpicArchitectureFoundationUseCase,
      getEpicArchitectureFoundationUseCase,
      exportEpicArchitectureFoundationMarkdownUseCase,
      approveEpicArchitectureFoundationUseCase,
      recordGreenfieldSeedEvidenceUseCase,
      compileEpicSharedSolutionDesignUseCase,
      getEpicSharedSolutionDesignUseCase,
      approveEpicSharedSolutionDesignUseCase,
      acceptSharedSolutionDesignDecisionUseCase,
      resolveSharedSolutionDesignBlockerUseCase,
      generateEpicDesignBriefUseCase,
      getEpicDesignBriefUseCase,
      exportEpicDesignBriefMarkdownUseCase,
      reconcileEpicDesignUseCase,
      getEpicVisualIntentContractUseCase,
      approveEpicVisualIntentContractUseCase,
      upsertCandidateDesignObservationsUseCase,
      compileEpicConditionalArtifactsUseCase,
      getEpicConditionalArtifactPlanUseCase,
      applyArtifactApplicabilityOverrideUseCase,
      approveEpicConditionalArtifactPlanUseCase,
      compileEpicStorySetUseCase,
      getEpicStorySetUseCase,
      approveEpicStorySetUseCase,
      runIndependentEpicReviewUseCase,
      getIndependentEpicReviewUseCase,
      resolveIndependentReviewEscalationUseCase,
      compileEpicAcceptanceContractUseCase,
      getEpicAcceptanceContractUseCase,
      exportPlanningOnlyEpicSpecUseCase,
      approveEpicCompilationCandidateUseCase,
      revokeEpicCandidateApprovalUseCase,
      pinExternalDesignAssetLocatorsUseCase,
      approveSourceDisclosureExcerptUseCase,
      previewEpicHandoffPackageUseCase,
      previewSdlcGitHubIssuesUseCase,
      previewSdlcBatchManifestUseCase,
      generateSdlcBatchManifestUseCase,
      getSdlcBatchManifestUseCase,
      renderEpicHandoffPackageUseCase,
      getEpicHandoffPackageUseCase,
      exportPlanningOnlyPackageUseCase,
      epicCompilationRepository,
      listArchitecturePolicyProfilesUseCase,
      listArchitecturePoliciesUseCase,
      getArchitecturePolicyUseCase,
      createArchitecturePolicyUseCase,
      proposePreserveExistingArchitecturePolicyUseCase,
      createArchitecturePolicyRevisionUseCase,
      approveArchitecturePolicyRevisionUseCase,
      archiveArchitecturePolicyUseCase,
      createArchitecturePolicyExceptionUseCase,
      approveArchitecturePolicyExceptionUseCase,
      revokeArchitecturePolicyExceptionUseCase,
      resolveEffectiveArchitecturePolicyUseCase,
      raiseArchitecturePolicyDecisionProposalUseCase,
      resolveArchitecturePolicyDecisionUseCase,
      asyncOperationRegistry
    },
    options.fastifyOptions
  );

  if (
    repository instanceof PostgresRequirementsRepository &&
    (repository as { db?: unknown }).db &&
    options.autoMigrate !== false
  ) {
    app.addHook('onReady', async () => {
      const runner = new SchemaMigrationRunner({
        db: (repository as { db: ISqlDatabaseClient }).db
      });
      await runner.migrate();
    });
  }

  if (options.startBackgroundWorker !== false) {
    app.addHook('onReady', async () => {
      await backgroundJobWorker.start();
    });
  }

  app.addHook('onReady', async () => {
    asyncOperationRegistry.startCleanupTimer();
  });

  app.addHook('onClose', async () => {
    asyncOperationRegistry.stopCleanupTimer();
    await backgroundJobWorker.stop();
  });

  return {
    app,
    storeDir,
    repository,
    provider,
    model,
    generationGateway,
    linterGateway,
    prototypeValidatorGateway,
    sqlValidatorGateway,
    openApiValidatorGateway,
    gherkinValidatorGateway,
    compileUseCase,
    reconcileUseCase,
    baselineUseCase,
    generateArtifactUseCase,
    generatePrototypeProjectionUseCase,
    generateSqlSchemaProjectionUseCase,
    generateOpenApiProjectionUseCase,
    generateStoriesProjectionUseCase,
    getStoriesUseCase,
    evaluateStoryReadinessUseCase,
    computeRequirementCoverageUseCase,
    buildStoryDependencyGraphUseCase,
    updateStoryDependenciesUseCase,
    updateStoryUseCase,
    getEngineeringHandoffBundleUseCase,
    recordValidationRunUseCase,
    approveCandidateUseCase,
    evaluateCandidatePromotionStatusUseCase,
    revokeGovernanceApprovalUseCase,
    exportGovernanceAuditUseCase,
    exportBacklogUseCase,
    getBacklogExportMappingsUseCase,
    projectBaselineUseCase,
    reviewStateUseCase,
    recordDiscoveryUseCase,
    recordPolicyConstraintRevisionUseCase,
    getPolicyConstraintRevisionUseCase,
    getAuthorityBundleUseCase,
    recordEngineeringDecisionUseCase,
    transitionEngineeringDecisionUseCase,
    getEngineeringDecisionsUseCase,
    authenticator,
    authorizer,
    telemetryRegistry,
    operationalLogger,
    pruneRetentionUseCase,
    jobRepository,
    backgroundJobWorker,
    startDiscoverySessionUseCase,
    compileDiscoverySessionUseCase,
    listDiscoverySessionsUseCase,
    getDiscoverySessionUseCase,
    analyzeDiscoverySessionUseCase,
    generateDiscoveryProposalsUseCase,
    listDiscoveryProposalsUseCase,
    getDiscoveryProposalUseCase,
    recordFounderDecisionUseCase,
    previewBulkFounderDecisionsUseCase,
    bulkApproveFounderDecisionsUseCase,
    listFounderDecisionsUseCase,
    reverseFounderDecisionUseCase,
    reconcileDiscoveryDecisionsUseCase,
    evaluateDiscoveryStalenessUseCase,
    freezeSuccessorBaselineUseCase,
    evaluateDiscoveryReadinessUseCase,
    freezeDiscoveryBaselineUseCase,
    reopenDiscoveryScopeUseCase,
    listBackgroundJobsUseCase,
    getBackgroundJobUseCase,
    cancelBackgroundJobUseCase,
    resumeBackgroundJobUseCase,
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
    createDirectEpicInitiativeUseCase,
    startEpicCompilationUseCase,
    getEpicCompilationCandidateUseCase,
    refreshAndResumeEpicCompilationUseCase,
    cancelEpicCompilationUseCase,
    retryEpicCompilationUseCase,
    compileEpicBehavioralSpecUseCase,
    getEpicBehavioralSpecUseCase,
    approveEpicBehavioralSpecUseCase,
    compileEpicArchitectureFoundationUseCase,
    getEpicArchitectureFoundationUseCase,
    exportEpicArchitectureFoundationMarkdownUseCase,
    approveEpicArchitectureFoundationUseCase,
    recordGreenfieldSeedEvidenceUseCase,
    compileEpicSharedSolutionDesignUseCase,
    getEpicSharedSolutionDesignUseCase,
    approveEpicSharedSolutionDesignUseCase,
    acceptSharedSolutionDesignDecisionUseCase,
    resolveSharedSolutionDesignBlockerUseCase,
    generateEpicDesignBriefUseCase,
    getEpicDesignBriefUseCase,
    exportEpicDesignBriefMarkdownUseCase,
    reconcileEpicDesignUseCase,
    getEpicVisualIntentContractUseCase,
    approveEpicVisualIntentContractUseCase,
    upsertCandidateDesignObservationsUseCase,
    compileEpicConditionalArtifactsUseCase,
    getEpicConditionalArtifactPlanUseCase,
    applyArtifactApplicabilityOverrideUseCase,
    approveEpicConditionalArtifactPlanUseCase,
    compileEpicStorySetUseCase,
    getEpicStorySetUseCase,
    approveEpicStorySetUseCase,
    runIndependentEpicReviewUseCase,
    getIndependentEpicReviewUseCase,
    resolveIndependentReviewEscalationUseCase,
    compileEpicAcceptanceContractUseCase,
    getEpicAcceptanceContractUseCase,
    exportPlanningOnlyEpicSpecUseCase,
    approveEpicCompilationCandidateUseCase,
    revokeEpicCandidateApprovalUseCase,
    pinExternalDesignAssetLocatorsUseCase,
    approveSourceDisclosureExcerptUseCase,
    previewEpicHandoffPackageUseCase,
    previewSdlcGitHubIssuesUseCase,
    previewSdlcBatchManifestUseCase,
    generateSdlcBatchManifestUseCase,
    getSdlcBatchManifestUseCase,
    renderEpicHandoffPackageUseCase,
    getEpicHandoffPackageUseCase,
    exportPlanningOnlyPackageUseCase,
    architecturePolicyRepository,
    listArchitecturePolicyProfilesUseCase,
    listArchitecturePoliciesUseCase,
    getArchitecturePolicyUseCase,
    createArchitecturePolicyUseCase,
    proposePreserveExistingArchitecturePolicyUseCase,
    createArchitecturePolicyRevisionUseCase,
    approveArchitecturePolicyRevisionUseCase,
    archiveArchitecturePolicyUseCase,
    createArchitecturePolicyExceptionUseCase,
    approveArchitecturePolicyExceptionUseCase,
    revokeArchitecturePolicyExceptionUseCase,
    resolveEffectiveArchitecturePolicyUseCase,
    raiseArchitecturePolicyDecisionProposalUseCase,
    resolveArchitecturePolicyDecisionUseCase
  };
}

export async function composeOrchestratorHttpServerAsync(
  options: ComposeHttpServerOptions = {}
): Promise<ComposedHttpServer> {
  assertLiveDeploymentCredentials(process.env, options.connectionString);
  let repository = options.repository;
  if (
    !repository &&
    (options.connectionString ||
      process.env.DATABASE_URL ||
      process.env.STORAGE_TYPE === 'postgres' ||
      options.dbClient)
  ) {
    repository = await createRequirementsRepository({
      baseDir: options.storeDir,
      connectionString: options.connectionString,
      dbClient: options.dbClient,
      objectStore: options.objectStore,
      pool: options.pool,
      clientFactory: options.clientFactory,
      autoMigrate: options.autoMigrate
    });
  }
  const composed = composeOrchestratorHttpServer({
    ...options,
    repository
  });
  await composed.app.ready();
  return composed;
}
