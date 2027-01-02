import type { IRequirementsRepository } from '../../application/ports/persistence/IRequirementsRepository.js';
import type { IGenerationGateway } from '../../application/ports/generation/IGenerationGateway.js';
import type { IArchitecturePolicyRepository } from '../../application/ports/persistence/IArchitecturePolicyRepository.js';
import type { IAuthorizationPolicy } from '../../application/ports/identity/IAuthorizationPolicy.js';
import {
  CreateProductUseCase,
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
  AssembleProductContextUseCase,
  ListContextManifestsUseCase,
  GetContextManifestUseCase
} from '../../application/use-cases/product/index.js';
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
} from '../../application/use-cases/architecture-policy/index.js';
import { RepositoryReaderFactory } from '../../infrastructure/repository/RepositoryReaderFactory.js';
import { GenerationContextRelevanceAdvisor } from '../../infrastructure/context/GenerationContextRelevanceAdvisor.js';
import type { ComposeHttpServerOptions } from './types.js';

export interface ComposeRepositoryModuleDeps {
  readonly options: ComposeHttpServerOptions;
  readonly repository: IRequirementsRepository;
  readonly generationGateway: IGenerationGateway;
  readonly architecturePolicyRepository: IArchitecturePolicyRepository;
  readonly authorizer: IAuthorizationPolicy;
}

export function composeRepositoryModule(deps: ComposeRepositoryModuleDeps) {
  const { options, repository, generationGateway, architecturePolicyRepository, authorizer } = deps;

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

  return {
    createProductUseCase,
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
    repositoryReaderFactory,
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
    designIntakeLimits,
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
    assembleProductContextUseCase,
    listContextManifestsUseCase,
    getContextManifestUseCase,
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
