import type { FastifyInstance, FastifyServerOptions } from 'fastify';
import type { IRequirementsRepository } from '../../application/ports/persistence/IRequirementsRepository.js';
import type { ISqlDatabaseClient } from '../../application/ports/persistence/ISqlDatabaseClient.js';
import type { IObjectStore } from '../../application/ports/persistence/IObjectStore.js';
import type { IGenerationGateway } from '../../application/ports/generation/IGenerationGateway.js';
import type { IMermaidLinterGateway } from '../../application/ports/validation/IMermaidLinterGateway.js';
import type { IPrototypeValidatorGateway } from '../../application/ports/validation/IPrototypeValidatorGateway.js';
import type { ISqlValidatorGateway } from '../../application/ports/validation/ISqlValidatorGateway.js';
import type { IOpenApiValidatorGateway } from '../../application/ports/validation/IOpenApiValidatorGateway.js';
import type { IGherkinValidatorGateway } from '../../application/ports/validation/IGherkinValidatorGateway.js';
import type { CompileRequirementsUseCase } from '../../application/use-cases/CompileRequirementsUseCase.js';
import type { ReconcileRequirementsUseCase } from '../../application/use-cases/ReconcileRequirementsUseCase.js';
import type { CreateRequirementsBaselineUseCase } from '../../application/use-cases/CreateRequirementsBaselineUseCase.js';
import type { GenerateArtifactUseCase } from '../../application/use-cases/GenerateArtifactUseCase.js';
import type { GeneratePrototypeProjectionUseCase } from '../../application/use-cases/GeneratePrototypeProjectionUseCase.js';
import type { GenerateSqlSchemaProjectionUseCase } from '../../application/use-cases/GenerateSqlSchemaProjectionUseCase.js';
import type { GenerateOpenApiProjectionUseCase } from '../../application/use-cases/GenerateOpenApiProjectionUseCase.js';
import type { GenerateStoriesProjectionUseCase } from '../../application/use-cases/GenerateStoriesProjectionUseCase.js';
import type { GetStoriesUseCase } from '../../application/use-cases/GetStoriesUseCase.js';
import type { EvaluateStoryReadinessUseCase } from '../../application/use-cases/EvaluateStoryReadinessUseCase.js';
import type { ComputeRequirementCoverageUseCase } from '../../application/use-cases/ComputeRequirementCoverageUseCase.js';
import type { ProjectBaselineUseCase } from '../../application/use-cases/ProjectBaselineUseCase.js';
import type { GetRequirementsReviewStateUseCase } from '../../application/use-cases/GetRequirementsReviewStateUseCase.js';
import type { RecordRequirementsDiscoveryUseCase } from '../../application/use-cases/RecordRequirementsDiscoveryUseCase.js';
import type { RecordPolicyConstraintRevisionUseCase } from '../../application/use-cases/RecordPolicyConstraintRevisionUseCase.js';
import type { GetPolicyConstraintRevisionUseCase } from '../../application/use-cases/GetPolicyConstraintRevisionUseCase.js';
import type { GetAuthorityBundleUseCase } from '../../application/use-cases/GetAuthorityBundleUseCase.js';
import type { RecordEngineeringDecisionUseCase } from '../../application/use-cases/RecordEngineeringDecisionUseCase.js';
import type { TransitionEngineeringDecisionUseCase } from '../../application/use-cases/TransitionEngineeringDecisionUseCase.js';
import type { GetEngineeringDecisionsUseCase } from '../../application/use-cases/GetEngineeringDecisionsUseCase.js';
import type { BuildStoryDependencyGraphUseCase } from '../../application/use-cases/BuildStoryDependencyGraphUseCase.js';
import type { UpdateStoryDependenciesUseCase } from '../../application/use-cases/UpdateStoryDependenciesUseCase.js';
import type { UpdateStoryUseCase } from '../../application/use-cases/UpdateStoryUseCase.js';
import type { GetEngineeringHandoffBundleUseCase } from '../../application/use-cases/GetEngineeringHandoffBundleUseCase.js';
import type { RecordValidationRunUseCase } from '../../application/use-cases/governance/RecordValidationRunUseCase.js';
import type { ApproveCandidateUseCase } from '../../application/use-cases/governance/ApproveCandidateUseCase.js';
import type { EvaluateCandidatePromotionStatusUseCase } from '../../application/use-cases/governance/EvaluateCandidatePromotionStatusUseCase.js';
import type { RevokeGovernanceApprovalUseCase } from '../../application/use-cases/governance/RevokeGovernanceApprovalUseCase.js';
import type { ExportGovernanceAuditUseCase } from '../../application/use-cases/governance/ExportGovernanceAuditUseCase.js';
import type { ExportBacklogUseCase } from '../../application/use-cases/ExportBacklogUseCase.js';
import type { EvaluateExportStalenessUseCase } from '../../application/use-cases/EvaluateExportStalenessUseCase.js';
import type { GetBacklogExportMappingsUseCase } from '../../application/use-cases/GetBacklogExportMappingsUseCase.js';
import type { BacklogExportGatewayFactory } from '../../infrastructure/backlog/BacklogExportGatewayFactory.js';
import type {
  RepositoryReaderFactory,
  RepositoryReaderFactoryOptions
} from '../../infrastructure/repository/RepositoryReaderFactory.js';
import type { ProviderType } from '../../infrastructure/generation/GatewayFactory.js';
import type { IAuthenticator } from '../../application/ports/identity/IAuthenticator.js';
import type { IAuthorizationPolicy } from '../../application/ports/identity/IAuthorizationPolicy.js';
import type {
  ITelemetryRegistry,
  IOperationalLogger
} from '../../application/ports/observability/index.js';
import type { PruneRetentionUseCase } from '../../application/use-cases/PruneRetentionUseCase.js';
import type {
  DesignIntakeLimits,
  SourceIntakeLimits
} from '../../application/use-cases/product/index.js';
import type { IBackgroundJobRepository } from '../../application/ports/persistence/IBackgroundJobRepository.js';
import type {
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
} from '../../application/use-cases/epic-compilation/index.js';
import type { BackgroundJobWorker } from '../../application/jobs/BackgroundJobWorker.js';
import type { IArchitecturePolicyRepository } from '../../application/ports/persistence/IArchitecturePolicyRepository.js';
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
} from '../../application/use-cases/architecture-policy/index.js';
import type {
  ApproveRoadmapRevisionUseCase,
  GetProductRoadmapUseCase,
  GetRoadmapEpicGraphUseCase,
  GetRoadmapGenerationRunUseCase,
  GetRoadmapRevisionUseCase,
  ListRoadmapGenerationRunsUseCase,
  ListRoadmapRevisionsUseCase,
  StartRoadmapGenerationUseCase
} from '../../application/use-cases/roadmap/RoadmapGenerationUseCases.js';
import type {
  CreateDirectEpicInitiativeUseCase,
  EditRoadmapRevisionUseCase,
  EvaluateRoadmapStalenessUseCase,
  GetInitiativeSelectionUseCase,
  ListRoadmapApprovalAuditsUseCase,
  ListRoadmapInitiativeSelectionsUseCase,
  SelectRoadmapEpicInitiativeUseCase
} from '../../application/use-cases/roadmap/RoadmapReviewUseCases.js';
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
} from '../../application/use-cases/discovery/DiscoverySessionUseCases.js';
import type {
  BulkApproveFounderDecisionsUseCase,
  ListFounderDecisionsUseCase,
  PreviewBulkFounderDecisionsUseCase,
  RecordFounderDecisionUseCase,
  ReverseFounderDecisionUseCase
} from '../../application/use-cases/discovery/FounderDecisionUseCases.js';
import type {
  EvaluateDiscoveryStalenessUseCase,
  FreezeSuccessorBaselineUseCase,
  ReconcileDiscoveryDecisionsUseCase
} from '../../application/use-cases/discovery/IterativeReconciliationUseCases.js';
import type {
  EvaluateDiscoveryReadinessUseCase,
  FreezeDiscoveryBaselineUseCase,
  ReopenDiscoveryScopeUseCase
} from '../../application/use-cases/discovery/DiscoveryReadinessUseCases.js';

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
