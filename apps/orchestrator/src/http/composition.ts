import type { JobKind } from '@solutions-studio/domain';
import type { ISqlDatabaseClient } from '../application/ports/persistence/ISqlDatabaseClient.js';
import type { IJobStagePipeline } from '../application/jobs/IJobStagePipeline.js';
import { BackgroundJobWorker } from '../application/jobs/BackgroundJobWorker.js';
import { createRequirementsRepository } from '../infrastructure/persistence/RepositoryFactory.js';
import { PostgresRequirementsRepository } from '../infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { SchemaMigrationRunner } from '../infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { assertLiveDeploymentCredentials } from '../infrastructure/config/deploymentMode.js';
import { buildServer } from './server.js';
import type { ComposeHttpServerOptions, ComposedHttpServer } from './composition/types.js';
import { composeCoreRuntime } from './composition/composeCoreRuntime.js';
import { composeRepositoryModule } from './composition/composeRepositoryModule.js';
import { composeBacklogExportModule } from './composition/composeBacklogExportModule.js';
import {
  createDiscoveryPipeline,
  composeDiscoveryModule
} from './composition/composeDiscoveryModule.js';
import { createRoadmapPlanningPipeline } from './composition/composeRoadmapPipeline.js';
import { composeRoadmapModule } from './composition/composeRoadmapModule.js';
import {
  createEpicCompilationPipeline,
  composeEpicCompilationModule
} from './composition/composeEpicCompilationModule.js';

export type { ComposeHttpServerOptions, ComposedHttpServer } from './composition/types.js';

export function composeOrchestratorHttpServer(
  options: ComposeHttpServerOptions = {}
): ComposedHttpServer {
  const core = composeCoreRuntime(options);

  const repoModule = composeRepositoryModule({
    options,
    repository: core.repository,
    generationGateway: core.generationGateway,
    architecturePolicyRepository: core.architecturePolicyRepository,
    authorizer: core.authorizer
  });

  const backlogExportModule = composeBacklogExportModule({
    options,
    repository: core.repository,
    objectStore: core.objectStore,
    sqlValidatorGateway: core.sqlValidatorGateway,
    openApiValidatorGateway: core.openApiValidatorGateway,
    gherkinValidatorGateway: core.gherkinValidatorGateway,
    epicCompilationRepository: core.epicCompilationRepository,
    architecturePolicyRepository: core.architecturePolicyRepository,
    getAuthorityBundleUseCase: core.getAuthorityBundleUseCase,
    authorizer: core.authorizer,
    telemetryRegistry: core.telemetryRegistry,
    repositoryReaderFactory: repoModule.repositoryReaderFactory
  });

  const discoveryPipelineBundle = createDiscoveryPipeline({
    repository: core.repository,
    jobRepository: core.jobRepository,
    generationGateway: core.generationGateway,
    operationalLogger: core.operationalLogger,
    authorizer: core.authorizer,
    assembleProductContextUseCase: repoModule.assembleProductContextUseCase,
    getContextManifestUseCase: repoModule.getContextManifestUseCase,
    compileUseCase: core.compileUseCase,
    reconcileUseCase: core.reconcileUseCase,
    recordDiscoveryUseCase: core.recordDiscoveryUseCase
  });

  const { roadmapPlanningPipeline } = createRoadmapPlanningPipeline({
    repository: core.repository,
    featureInventoryRepository: core.featureInventoryRepository,
    capabilityAlignmentRepository: core.capabilityAlignmentRepository,
    featurePrioritizationRepository: core.featurePrioritizationRepository,
    roadmapRepository: core.roadmapRepository,
    assembleProductContextUseCase: repoModule.assembleProductContextUseCase,
    generationGateway: core.generationGateway
  });

  const epicPipelineBundle = createEpicCompilationPipeline({
    repository: core.repository,
    epicCompilationRepository: core.epicCompilationRepository,
    architecturePolicyRepository: core.architecturePolicyRepository,
    jobRepository: core.jobRepository,
    generationGateway: core.generationGateway,
    authorizer: core.authorizer,
    operationalLogger: core.operationalLogger,
    getAuthorityBundleUseCase: core.getAuthorityBundleUseCase,
    generateClarificationProposalsUseCase:
      discoveryPipelineBundle.generateClarificationProposalsUseCase,
    baselineUseCase: core.baselineUseCase,
    recordEngineeringDecisionUseCase: core.recordEngineeringDecisionUseCase,
    transitionEngineeringDecisionUseCase: core.transitionEngineeringDecisionUseCase,
    projectBaselineUseCase: core.projectBaselineUseCase,
    recordDiscoveryUseCase: core.recordDiscoveryUseCase,
    gherkinValidatorGateway: core.gherkinValidatorGateway,
    generateStoriesProjectionUseCase: core.generateStoriesProjectionUseCase,
    getEngineeringHandoffBundleUseCase: backlogExportModule.getEngineeringHandoffBundleUseCase,
    getStoriesUseCase: core.getStoriesUseCase
  });

  const backgroundJobWorker = new BackgroundJobWorker({
    jobRepository: core.jobRepository,
    pipelines: new Map<JobKind, IJobStagePipeline>([
      ['discovery', discoveryPipelineBundle.discoveryPipeline],
      ['requirements-compile', discoveryPipelineBundle.discoveryPipeline],
      ['roadmap-planning', roadmapPlanningPipeline],
      ['epic-compilation', epicPipelineBundle.epicCompilationPipeline]
    ]),
    stageTimeoutMs: core.jobStageTimeoutMs,
    operationalLogger: core.operationalLogger,
    telemetryRegistry: core.telemetryRegistry
  });

  const discoveryModule = composeDiscoveryModule({
    repository: core.repository,
    jobRepository: core.jobRepository,
    backgroundJobWorker,
    operationalLogger: core.operationalLogger,
    authorizer: core.authorizer,
    architecturePolicyRepository: core.architecturePolicyRepository,
    baselineUseCase: core.baselineUseCase,
    getContextManifestUseCase: repoModule.getContextManifestUseCase,
    analyzeDiscoveryGapsUseCase: discoveryPipelineBundle.analyzeDiscoveryGapsUseCase,
    generateClarificationProposalsUseCase:
      discoveryPipelineBundle.generateClarificationProposalsUseCase,
    evaluateDiscoveryStalenessUseCase: discoveryPipelineBundle.evaluateDiscoveryStalenessUseCase
  });

  const roadmapModule = composeRoadmapModule({
    repository: core.repository,
    jobRepository: core.jobRepository,
    featureInventoryRepository: core.featureInventoryRepository,
    capabilityAlignmentRepository: core.capabilityAlignmentRepository,
    featurePrioritizationRepository: core.featurePrioritizationRepository,
    roadmapRepository: core.roadmapRepository,
    architecturePolicyRepository: core.architecturePolicyRepository,
    epicCompilationRepository: core.epicCompilationRepository,
    createSourceUseCase: repoModule.createSourceUseCase,
    authorizer: core.authorizer,
    backgroundJobWorker
  });

  const epicLifecycleModule = composeEpicCompilationModule({
    repository: core.repository,
    epicCompilationRepository: core.epicCompilationRepository,
    roadmapRepository: core.roadmapRepository,
    jobRepository: core.jobRepository,
    architecturePolicyRepository: core.architecturePolicyRepository,
    getEngineeringHandoffBundleUseCase: backlogExportModule.getEngineeringHandoffBundleUseCase,
    authorizer: core.authorizer,
    backgroundJobWorker
  });

  const { repositoryReaderFactory: omittedRepoReaderFactory, ...repoUseCases } = repoModule;
  void omittedRepoReaderFactory;
  const { defaultBacklogGateway, ...backlogExportUseCases } = backlogExportModule;
  const { discoveryPipeline: omittedDiscoveryPipeline, ...discoveryPipelineUseCases } =
    discoveryPipelineBundle;
  void omittedDiscoveryPipeline;
  const { epicCompilationPipeline: omittedEpicPipeline, ...epicPipelineUseCases } =
    epicPipelineBundle;
  void omittedEpicPipeline;

  const app = buildServer(
    {
      repository: core.repository,
      authenticator: core.authenticator,
      authorizer: core.authorizer,
      telemetryRegistry: core.telemetryRegistry,
      operationalLogger: core.operationalLogger,
      deploymentMode: core.deploymentMode,
      generationGateway: core.generationGateway,
      backlogExportGateway: defaultBacklogGateway,
      pruneRetentionUseCase: core.pruneRetentionUseCase,
      reviewStateUseCase: core.reviewStateUseCase,
      reconcileUseCase: core.reconcileUseCase,
      baselineUseCase: core.baselineUseCase,
      projectBaselineUseCase: core.projectBaselineUseCase,
      recordDiscoveryUseCase: core.recordDiscoveryUseCase,
      recordPolicyConstraintRevisionUseCase: core.recordPolicyConstraintRevisionUseCase,
      getPolicyConstraintRevisionUseCase: core.getPolicyConstraintRevisionUseCase,
      getAuthorityBundleUseCase: core.getAuthorityBundleUseCase,
      recordEngineeringDecisionUseCase: core.recordEngineeringDecisionUseCase,
      transitionEngineeringDecisionUseCase: core.transitionEngineeringDecisionUseCase,
      getEngineeringDecisionsUseCase: core.getEngineeringDecisionsUseCase,
      generateStoriesProjectionUseCase: core.generateStoriesProjectionUseCase,
      getStoriesUseCase: core.getStoriesUseCase,
      recordValidationRunUseCase: core.recordValidationRunUseCase,
      approveCandidateUseCase: core.approveCandidateUseCase,
      evaluateCandidatePromotionStatusUseCase: core.evaluateCandidatePromotionStatusUseCase,
      revokeGovernanceApprovalUseCase: core.revokeGovernanceApprovalUseCase,
      exportGovernanceAuditUseCase: core.exportGovernanceAuditUseCase,
      epicCompilationRepository: core.epicCompilationRepository,
      asyncOperationRegistry: core.asyncOperationRegistry,
      ...repoUseCases,
      ...backlogExportUseCases,
      reconcileDiscoveryDecisionsUseCase:
        discoveryPipelineUseCases.reconcileDiscoveryDecisionsUseCase,
      evaluateDiscoveryStalenessUseCase:
        discoveryPipelineUseCases.evaluateDiscoveryStalenessUseCase,
      ...discoveryModule,
      ...roadmapModule,
      ...epicLifecycleModule,
      ...epicPipelineUseCases
    },
    options.fastifyOptions
  );

  const { repository } = core;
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
    core.asyncOperationRegistry.startCleanupTimer();
  });

  app.addHook('onClose', async () => {
    core.asyncOperationRegistry.stopCleanupTimer();
    await backgroundJobWorker.stop();
  });

  return {
    app,
    storeDir: core.storeDir,
    repository: core.repository,
    provider: core.provider,
    model: core.model,
    generationGateway: core.generationGateway,
    linterGateway: core.linterGateway,
    prototypeValidatorGateway: core.prototypeValidatorGateway,
    sqlValidatorGateway: core.sqlValidatorGateway,
    openApiValidatorGateway: core.openApiValidatorGateway,
    gherkinValidatorGateway: core.gherkinValidatorGateway,
    compileUseCase: core.compileUseCase,
    reconcileUseCase: core.reconcileUseCase,
    baselineUseCase: core.baselineUseCase,
    generateArtifactUseCase: core.generateArtifactUseCase,
    generatePrototypeProjectionUseCase: core.generatePrototypeProjectionUseCase,
    generateSqlSchemaProjectionUseCase: core.generateSqlSchemaProjectionUseCase,
    generateOpenApiProjectionUseCase: core.generateOpenApiProjectionUseCase,
    generateStoriesProjectionUseCase: core.generateStoriesProjectionUseCase,
    getStoriesUseCase: core.getStoriesUseCase,
    evaluateStoryReadinessUseCase: backlogExportModule.evaluateStoryReadinessUseCase,
    computeRequirementCoverageUseCase: backlogExportModule.computeRequirementCoverageUseCase,
    buildStoryDependencyGraphUseCase: backlogExportModule.buildStoryDependencyGraphUseCase,
    updateStoryDependenciesUseCase: backlogExportModule.updateStoryDependenciesUseCase,
    updateStoryUseCase: backlogExportModule.updateStoryUseCase,
    getEngineeringHandoffBundleUseCase: backlogExportModule.getEngineeringHandoffBundleUseCase,
    recordValidationRunUseCase: core.recordValidationRunUseCase,
    approveCandidateUseCase: core.approveCandidateUseCase,
    evaluateCandidatePromotionStatusUseCase: core.evaluateCandidatePromotionStatusUseCase,
    revokeGovernanceApprovalUseCase: core.revokeGovernanceApprovalUseCase,
    exportGovernanceAuditUseCase: core.exportGovernanceAuditUseCase,
    exportBacklogUseCase: backlogExportModule.exportBacklogUseCase,
    getBacklogExportMappingsUseCase: backlogExportModule.getBacklogExportMappingsUseCase,
    projectBaselineUseCase: core.projectBaselineUseCase,
    reviewStateUseCase: core.reviewStateUseCase,
    recordDiscoveryUseCase: core.recordDiscoveryUseCase,
    recordPolicyConstraintRevisionUseCase: core.recordPolicyConstraintRevisionUseCase,
    getPolicyConstraintRevisionUseCase: core.getPolicyConstraintRevisionUseCase,
    getAuthorityBundleUseCase: core.getAuthorityBundleUseCase,
    recordEngineeringDecisionUseCase: core.recordEngineeringDecisionUseCase,
    transitionEngineeringDecisionUseCase: core.transitionEngineeringDecisionUseCase,
    getEngineeringDecisionsUseCase: core.getEngineeringDecisionsUseCase,
    authenticator: core.authenticator,
    authorizer: core.authorizer,
    telemetryRegistry: core.telemetryRegistry,
    operationalLogger: core.operationalLogger,
    pruneRetentionUseCase: core.pruneRetentionUseCase,
    jobRepository: core.jobRepository,
    backgroundJobWorker,
    ...discoveryModule,
    reconcileDiscoveryDecisionsUseCase:
      discoveryPipelineUseCases.reconcileDiscoveryDecisionsUseCase,
    evaluateDiscoveryStalenessUseCase: discoveryPipelineUseCases.evaluateDiscoveryStalenessUseCase,
    startRoadmapGenerationUseCase: roadmapModule.startRoadmapGenerationUseCase,
    listRoadmapGenerationRunsUseCase: roadmapModule.listRoadmapGenerationRunsUseCase,
    getRoadmapGenerationRunUseCase: roadmapModule.getRoadmapGenerationRunUseCase,
    getProductRoadmapUseCase: roadmapModule.getProductRoadmapUseCase,
    listRoadmapRevisionsUseCase: roadmapModule.listRoadmapRevisionsUseCase,
    getRoadmapRevisionUseCase: roadmapModule.getRoadmapRevisionUseCase,
    getRoadmapEpicGraphUseCase: roadmapModule.getRoadmapEpicGraphUseCase,
    approveRoadmapRevisionUseCase: roadmapModule.approveRoadmapRevisionUseCase,
    evaluateRoadmapStalenessUseCase: roadmapModule.evaluateRoadmapStalenessUseCase,
    editRoadmapRevisionUseCase: roadmapModule.editRoadmapRevisionUseCase,
    listRoadmapApprovalAuditsUseCase: roadmapModule.listRoadmapApprovalAuditsUseCase,
    selectRoadmapEpicInitiativeUseCase: roadmapModule.selectRoadmapEpicInitiativeUseCase,
    listRoadmapInitiativeSelectionsUseCase: roadmapModule.listRoadmapInitiativeSelectionsUseCase,
    getInitiativeSelectionUseCase: roadmapModule.getInitiativeSelectionUseCase,
    createDirectEpicInitiativeUseCase: roadmapModule.createDirectEpicInitiativeUseCase,
    ...epicLifecycleModule,
    ...epicPipelineUseCases,
    pinExternalDesignAssetLocatorsUseCase:
      backlogExportModule.pinExternalDesignAssetLocatorsUseCase,
    approveSourceDisclosureExcerptUseCase:
      backlogExportModule.approveSourceDisclosureExcerptUseCase,
    previewEpicHandoffPackageUseCase: backlogExportModule.previewEpicHandoffPackageUseCase,
    previewSdlcGitHubIssuesUseCase: backlogExportModule.previewSdlcGitHubIssuesUseCase,
    previewSdlcBatchManifestUseCase: backlogExportModule.previewSdlcBatchManifestUseCase,
    generateSdlcBatchManifestUseCase: backlogExportModule.generateSdlcBatchManifestUseCase,
    getSdlcBatchManifestUseCase: backlogExportModule.getSdlcBatchManifestUseCase,
    renderEpicHandoffPackageUseCase: backlogExportModule.renderEpicHandoffPackageUseCase,
    getEpicHandoffPackageUseCase: backlogExportModule.getEpicHandoffPackageUseCase,
    exportPlanningOnlyPackageUseCase: backlogExportModule.exportPlanningOnlyPackageUseCase,
    architecturePolicyRepository: core.architecturePolicyRepository,
    listArchitecturePolicyProfilesUseCase: repoModule.listArchitecturePolicyProfilesUseCase,
    listArchitecturePoliciesUseCase: repoModule.listArchitecturePoliciesUseCase,
    getArchitecturePolicyUseCase: repoModule.getArchitecturePolicyUseCase,
    createArchitecturePolicyUseCase: repoModule.createArchitecturePolicyUseCase,
    proposePreserveExistingArchitecturePolicyUseCase:
      repoModule.proposePreserveExistingArchitecturePolicyUseCase,
    createArchitecturePolicyRevisionUseCase: repoModule.createArchitecturePolicyRevisionUseCase,
    approveArchitecturePolicyRevisionUseCase: repoModule.approveArchitecturePolicyRevisionUseCase,
    archiveArchitecturePolicyUseCase: repoModule.archiveArchitecturePolicyUseCase,
    createArchitecturePolicyExceptionUseCase: repoModule.createArchitecturePolicyExceptionUseCase,
    approveArchitecturePolicyExceptionUseCase: repoModule.approveArchitecturePolicyExceptionUseCase,
    revokeArchitecturePolicyExceptionUseCase: repoModule.revokeArchitecturePolicyExceptionUseCase,
    resolveEffectiveArchitecturePolicyUseCase: repoModule.resolveEffectiveArchitecturePolicyUseCase,
    raiseArchitecturePolicyDecisionProposalUseCase:
      repoModule.raiseArchitecturePolicyDecisionProposalUseCase,
    resolveArchitecturePolicyDecisionUseCase: repoModule.resolveArchitecturePolicyDecisionUseCase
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
