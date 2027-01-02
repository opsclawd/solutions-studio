import type { IRequirementsRepository } from '../../application/ports/persistence/IRequirementsRepository.js';
import type { IObjectStore } from '../../application/ports/persistence/IObjectStore.js';
import type { ISqlValidatorGateway } from '../../application/ports/validation/ISqlValidatorGateway.js';
import type { IOpenApiValidatorGateway } from '../../application/ports/validation/IOpenApiValidatorGateway.js';
import type { IGherkinValidatorGateway } from '../../application/ports/validation/IGherkinValidatorGateway.js';
import type { IEpicCompilationRepository } from '../../application/ports/persistence/IEpicCompilationRepository.js';
import type { IArchitecturePolicyRepository } from '../../application/ports/persistence/IArchitecturePolicyRepository.js';
import type { IAuthorizationPolicy } from '../../application/ports/identity/IAuthorizationPolicy.js';
import type { ITelemetryRegistry } from '../../application/ports/observability/index.js';
import type { GetAuthorityBundleUseCase } from '../../application/use-cases/GetAuthorityBundleUseCase.js';
import { EvaluateStoryReadinessUseCase } from '../../application/use-cases/EvaluateStoryReadinessUseCase.js';
import { ComputeRequirementCoverageUseCase } from '../../application/use-cases/ComputeRequirementCoverageUseCase.js';
import { BuildStoryDependencyGraphUseCase } from '../../application/use-cases/BuildStoryDependencyGraphUseCase.js';
import { UpdateStoryDependenciesUseCase } from '../../application/use-cases/UpdateStoryDependenciesUseCase.js';
import { UpdateStoryUseCase } from '../../application/use-cases/UpdateStoryUseCase.js';
import { GetEngineeringHandoffBundleUseCase } from '../../application/use-cases/GetEngineeringHandoffBundleUseCase.js';
import { ExportBacklogUseCase } from '../../application/use-cases/ExportBacklogUseCase.js';
import { EvaluateExportStalenessUseCase } from '../../application/use-cases/EvaluateExportStalenessUseCase.js';
import { GetBacklogExportMappingsUseCase } from '../../application/use-cases/GetBacklogExportMappingsUseCase.js';
import {
  ApproveSourceDisclosureExcerptUseCase,
  ExportPlanningOnlyPackageUseCase,
  GenerateSdlcBatchManifestUseCase,
  GetEpicHandoffPackageUseCase,
  GetSdlcBatchManifestUseCase,
  PinExternalDesignAssetLocatorsUseCase,
  PreviewEpicHandoffPackageUseCase,
  PreviewSdlcBatchManifestUseCase,
  PreviewSdlcGitHubIssuesUseCase,
  RenderEpicHandoffPackageUseCase
} from '../../application/use-cases/epic-compilation/index.js';
import { BacklogExportGatewayFactory } from '../../infrastructure/backlog/BacklogExportGatewayFactory.js';
import { InMemoryObjectStore } from '../../infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { ExternalArtifactVerifierAdapter } from '../../infrastructure/repository/ExternalArtifactVerifierAdapter.js';
import type { RepositoryReaderFactory } from '../../infrastructure/repository/RepositoryReaderFactory.js';
import type { ComposeHttpServerOptions } from './types.js';

export interface ComposeBacklogExportModuleDeps {
  readonly options: ComposeHttpServerOptions;
  readonly repository: IRequirementsRepository;
  readonly objectStore: IObjectStore | undefined;
  readonly sqlValidatorGateway: ISqlValidatorGateway;
  readonly openApiValidatorGateway: IOpenApiValidatorGateway;
  readonly gherkinValidatorGateway: IGherkinValidatorGateway;
  readonly epicCompilationRepository: IEpicCompilationRepository;
  readonly architecturePolicyRepository: IArchitecturePolicyRepository;
  readonly getAuthorityBundleUseCase: GetAuthorityBundleUseCase;
  readonly authorizer: IAuthorizationPolicy;
  readonly telemetryRegistry: ITelemetryRegistry;
  readonly repositoryReaderFactory: RepositoryReaderFactory;
}

export function composeBacklogExportModule(deps: ComposeBacklogExportModuleDeps) {
  const {
    options,
    repository,
    objectStore,
    sqlValidatorGateway,
    openApiValidatorGateway,
    gherkinValidatorGateway,
    epicCompilationRepository,
    architecturePolicyRepository,
    getAuthorityBundleUseCase,
    authorizer,
    telemetryRegistry,
    repositoryReaderFactory
  } = deps;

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

  const backlogGatewayFactory = options.backlogGatewayFactory ?? new BacklogExportGatewayFactory();
  const defaultBacklogGateway = backlogGatewayFactory.getGateway('github-issues');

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

  const getBacklogExportMappingsUseCase =
    options.getBacklogExportMappingsUseCase ?? new GetBacklogExportMappingsUseCase(repository);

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

  return {
    evaluateStoryReadinessUseCase,
    computeRequirementCoverageUseCase,
    buildStoryDependencyGraphUseCase,
    updateStoryDependenciesUseCase,
    updateStoryUseCase,
    defaultBacklogGateway,
    evaluateExportStalenessUseCase,
    getEngineeringHandoffBundleUseCase,
    getBacklogExportMappingsUseCase,
    pinExternalDesignAssetLocatorsUseCase,
    approveSourceDisclosureExcerptUseCase,
    previewEpicHandoffPackageUseCase,
    previewSdlcGitHubIssuesUseCase,
    previewSdlcBatchManifestUseCase,
    generateSdlcBatchManifestUseCase,
    getSdlcBatchManifestUseCase,
    exportBacklogUseCase,
    renderEpicHandoffPackageUseCase,
    getEpicHandoffPackageUseCase,
    exportPlanningOnlyPackageUseCase
  };
}
