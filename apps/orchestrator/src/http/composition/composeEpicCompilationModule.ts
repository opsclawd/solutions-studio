import type { IRequirementsRepository } from '../../application/ports/persistence/IRequirementsRepository.js';
import type { IEpicCompilationRepository } from '../../application/ports/persistence/IEpicCompilationRepository.js';
import type { IArchitecturePolicyRepository } from '../../application/ports/persistence/IArchitecturePolicyRepository.js';
import type { IBackgroundJobRepository } from '../../application/ports/persistence/IBackgroundJobRepository.js';
import type { IRoadmapRepository } from '../../application/ports/persistence/IRoadmapRepository.js';
import type { IGenerationGateway } from '../../application/ports/generation/IGenerationGateway.js';
import type { IAuthorizationPolicy } from '../../application/ports/identity/IAuthorizationPolicy.js';
import type { IOperationalLogger } from '../../application/ports/observability/index.js';
import type { IGherkinValidatorGateway } from '../../application/ports/validation/IGherkinValidatorGateway.js';
import type { BackgroundJobWorker } from '../../application/jobs/BackgroundJobWorker.js';
import { EpicCompilationStagePipeline } from '../../application/jobs/EpicCompilationStagePipeline.js';
import type { GetAuthorityBundleUseCase } from '../../application/use-cases/GetAuthorityBundleUseCase.js';
import type { GenerateClarificationProposalsUseCase } from '../../application/use-cases/GenerateClarificationProposalsUseCase.js';
import type { CreateRequirementsBaselineUseCase } from '../../application/use-cases/CreateRequirementsBaselineUseCase.js';
import type { RecordEngineeringDecisionUseCase } from '../../application/use-cases/RecordEngineeringDecisionUseCase.js';
import type { TransitionEngineeringDecisionUseCase } from '../../application/use-cases/TransitionEngineeringDecisionUseCase.js';
import type { ProjectBaselineUseCase } from '../../application/use-cases/ProjectBaselineUseCase.js';
import type { RecordRequirementsDiscoveryUseCase } from '../../application/use-cases/RecordRequirementsDiscoveryUseCase.js';
import type { GenerateStoriesProjectionUseCase } from '../../application/use-cases/GenerateStoriesProjectionUseCase.js';
import type { GetEngineeringHandoffBundleUseCase } from '../../application/use-cases/GetEngineeringHandoffBundleUseCase.js';
import type { GetStoriesUseCase } from '../../application/use-cases/GetStoriesUseCase.js';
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

export interface CreateEpicCompilationPipelineDeps {
  readonly repository: IRequirementsRepository;
  readonly epicCompilationRepository: IEpicCompilationRepository;
  readonly architecturePolicyRepository: IArchitecturePolicyRepository;
  readonly jobRepository: IBackgroundJobRepository;
  readonly generationGateway: IGenerationGateway;
  readonly authorizer: IAuthorizationPolicy;
  readonly operationalLogger: IOperationalLogger;
  readonly getAuthorityBundleUseCase: GetAuthorityBundleUseCase;
  readonly generateClarificationProposalsUseCase: GenerateClarificationProposalsUseCase;
  readonly baselineUseCase: CreateRequirementsBaselineUseCase;
  readonly recordEngineeringDecisionUseCase: RecordEngineeringDecisionUseCase;
  readonly transitionEngineeringDecisionUseCase: TransitionEngineeringDecisionUseCase;
  readonly projectBaselineUseCase: ProjectBaselineUseCase;
  readonly recordDiscoveryUseCase: RecordRequirementsDiscoveryUseCase;
  readonly gherkinValidatorGateway: IGherkinValidatorGateway;
  readonly generateStoriesProjectionUseCase: GenerateStoriesProjectionUseCase;
  readonly getEngineeringHandoffBundleUseCase: GetEngineeringHandoffBundleUseCase;
  readonly getStoriesUseCase: GetStoriesUseCase;
}

export function createEpicCompilationPipeline(deps: CreateEpicCompilationPipelineDeps) {
  const {
    repository,
    epicCompilationRepository,
    architecturePolicyRepository,
    jobRepository,
    generationGateway,
    authorizer,
    operationalLogger,
    getAuthorityBundleUseCase,
    generateClarificationProposalsUseCase,
    baselineUseCase,
    recordEngineeringDecisionUseCase,
    transitionEngineeringDecisionUseCase,
    projectBaselineUseCase,
    recordDiscoveryUseCase,
    gherkinValidatorGateway,
    generateStoriesProjectionUseCase,
    getEngineeringHandoffBundleUseCase,
    getStoriesUseCase
  } = deps;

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

  return {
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
    epicCompilationPipeline
  };
}

export interface ComposeEpicCompilationModuleDeps {
  readonly repository: IRequirementsRepository;
  readonly epicCompilationRepository: IEpicCompilationRepository;
  readonly roadmapRepository: IRoadmapRepository;
  readonly jobRepository: IBackgroundJobRepository;
  readonly architecturePolicyRepository: IArchitecturePolicyRepository;
  readonly getEngineeringHandoffBundleUseCase: GetEngineeringHandoffBundleUseCase;
  readonly authorizer: IAuthorizationPolicy;
  readonly backgroundJobWorker: BackgroundJobWorker;
}

export function composeEpicCompilationModule(deps: ComposeEpicCompilationModuleDeps) {
  const {
    repository,
    epicCompilationRepository,
    roadmapRepository,
    jobRepository,
    architecturePolicyRepository,
    getEngineeringHandoffBundleUseCase,
    authorizer,
    backgroundJobWorker
  } = deps;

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

  return {
    startEpicCompilationUseCase,
    getEpicCompilationCandidateUseCase,
    refreshAndResumeEpicCompilationUseCase,
    cancelEpicCompilationUseCase,
    retryEpicCompilationUseCase
  };
}
