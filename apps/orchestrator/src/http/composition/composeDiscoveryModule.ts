import type { IRequirementsRepository } from '../../application/ports/persistence/IRequirementsRepository.js';
import type { IBackgroundJobRepository } from '../../application/ports/persistence/IBackgroundJobRepository.js';
import type { IArchitecturePolicyRepository } from '../../application/ports/persistence/IArchitecturePolicyRepository.js';
import type { IGenerationGateway } from '../../application/ports/generation/IGenerationGateway.js';
import type { IOperationalLogger } from '../../application/ports/observability/index.js';
import type { IAuthorizationPolicy } from '../../application/ports/identity/IAuthorizationPolicy.js';
import type { BackgroundJobWorker } from '../../application/jobs/BackgroundJobWorker.js';
import { DiscoveryCompilationStagePipeline } from '../../application/jobs/DiscoveryCompilationStagePipeline.js';
import type { CompileRequirementsUseCase } from '../../application/use-cases/CompileRequirementsUseCase.js';
import type { ReconcileRequirementsUseCase } from '../../application/use-cases/ReconcileRequirementsUseCase.js';
import type { CreateRequirementsBaselineUseCase } from '../../application/use-cases/CreateRequirementsBaselineUseCase.js';
import type { RecordRequirementsDiscoveryUseCase } from '../../application/use-cases/RecordRequirementsDiscoveryUseCase.js';
import type {
  AssembleProductContextUseCase,
  GetContextManifestUseCase
} from '../../application/use-cases/product/index.js';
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
} from '../../application/use-cases/discovery/DiscoverySessionUseCases.js';
import {
  BulkApproveFounderDecisionsUseCase,
  ListFounderDecisionsUseCase,
  PreviewBulkFounderDecisionsUseCase,
  RecordFounderDecisionUseCase,
  ReverseFounderDecisionUseCase
} from '../../application/use-cases/discovery/FounderDecisionUseCases.js';
import {
  EvaluateDiscoveryStalenessUseCase,
  FreezeSuccessorBaselineUseCase,
  ReconcileDiscoveryDecisionsUseCase
} from '../../application/use-cases/discovery/IterativeReconciliationUseCases.js';
import {
  EvaluateDiscoveryReadinessUseCase,
  FreezeDiscoveryBaselineUseCase,
  ReopenDiscoveryScopeUseCase
} from '../../application/use-cases/discovery/DiscoveryReadinessUseCases.js';
import { AnalyzeDiscoveryGapsUseCase } from '../../application/use-cases/AnalyzeDiscoveryGapsUseCase.js';
import { GenerateClarificationProposalsUseCase } from '../../application/use-cases/GenerateClarificationProposalsUseCase.js';

export interface CreateDiscoveryPipelineDeps {
  readonly repository: IRequirementsRepository;
  readonly jobRepository: IBackgroundJobRepository;
  readonly generationGateway: IGenerationGateway;
  readonly operationalLogger: IOperationalLogger;
  readonly authorizer: IAuthorizationPolicy;
  readonly assembleProductContextUseCase: AssembleProductContextUseCase;
  readonly getContextManifestUseCase: GetContextManifestUseCase;
  readonly compileUseCase: CompileRequirementsUseCase;
  readonly reconcileUseCase: ReconcileRequirementsUseCase;
  readonly recordDiscoveryUseCase: RecordRequirementsDiscoveryUseCase;
}

export function createDiscoveryPipeline(deps: CreateDiscoveryPipelineDeps) {
  const {
    repository,
    jobRepository,
    generationGateway,
    operationalLogger,
    authorizer,
    assembleProductContextUseCase,
    getContextManifestUseCase,
    compileUseCase,
    reconcileUseCase,
    recordDiscoveryUseCase
  } = deps;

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

  return {
    analyzeDiscoveryGapsUseCase,
    generateClarificationProposalsUseCase,
    evaluateDiscoveryStalenessUseCase,
    reconcileDiscoveryDecisionsUseCase,
    discoveryPipeline
  };
}

export interface ComposeDiscoveryModuleDeps {
  readonly repository: IRequirementsRepository;
  readonly jobRepository: IBackgroundJobRepository;
  readonly backgroundJobWorker: BackgroundJobWorker;
  readonly operationalLogger: IOperationalLogger;
  readonly authorizer: IAuthorizationPolicy;
  readonly architecturePolicyRepository: IArchitecturePolicyRepository;
  readonly baselineUseCase: CreateRequirementsBaselineUseCase;
  readonly getContextManifestUseCase: GetContextManifestUseCase;
  readonly analyzeDiscoveryGapsUseCase: AnalyzeDiscoveryGapsUseCase;
  readonly generateClarificationProposalsUseCase: GenerateClarificationProposalsUseCase;
  readonly evaluateDiscoveryStalenessUseCase: EvaluateDiscoveryStalenessUseCase;
}

export function composeDiscoveryModule(deps: ComposeDiscoveryModuleDeps) {
  const {
    repository,
    jobRepository,
    backgroundJobWorker,
    operationalLogger,
    authorizer,
    architecturePolicyRepository,
    baselineUseCase,
    getContextManifestUseCase,
    analyzeDiscoveryGapsUseCase,
    generateClarificationProposalsUseCase,
    evaluateDiscoveryStalenessUseCase
  } = deps;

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

  return {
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
    freezeSuccessorBaselineUseCase,
    evaluateDiscoveryReadinessUseCase,
    freezeDiscoveryBaselineUseCase,
    reopenDiscoveryScopeUseCase,
    listBackgroundJobsUseCase,
    getBackgroundJobUseCase,
    cancelBackgroundJobUseCase,
    resumeBackgroundJobUseCase
  };
}
