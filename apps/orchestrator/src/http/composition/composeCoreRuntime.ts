import path from 'node:path';
import { existsSync } from 'node:fs';
import type { ISqlDatabaseClient } from '../../application/ports/persistence/ISqlDatabaseClient.js';
import type { IObjectStore } from '../../application/ports/persistence/IObjectStore.js';
import type { IGenerationGateway } from '../../application/ports/generation/IGenerationGateway.js';
import type { IAuthenticator } from '../../application/ports/identity/IAuthenticator.js';
import type { IBackgroundJobRepository } from '../../application/ports/persistence/IBackgroundJobRepository.js';
import type { IArchitecturePolicyRepository } from '../../application/ports/persistence/IArchitecturePolicyRepository.js';
import type { IRoadmapRepository } from '../../application/ports/persistence/IRoadmapRepository.js';
import type { IFeaturePrioritizationRepository } from '../../application/ports/persistence/IFeaturePrioritizationRepository.js';
import type { IFeatureInventoryRepository } from '../../application/ports/persistence/IFeatureInventoryRepository.js';
import type { ICapabilityAlignmentRepository } from '../../application/ports/persistence/ICapabilityAlignmentRepository.js';
import { CompileRequirementsUseCase } from '../../application/use-cases/CompileRequirementsUseCase.js';
import { ReconcileRequirementsUseCase } from '../../application/use-cases/ReconcileRequirementsUseCase.js';
import { CreateRequirementsBaselineUseCase } from '../../application/use-cases/CreateRequirementsBaselineUseCase.js';
import { GenerateArtifactUseCase } from '../../application/use-cases/GenerateArtifactUseCase.js';
import { GeneratePrototypeProjectionUseCase } from '../../application/use-cases/GeneratePrototypeProjectionUseCase.js';
import { GenerateSqlSchemaProjectionUseCase } from '../../application/use-cases/GenerateSqlSchemaProjectionUseCase.js';
import { GenerateOpenApiProjectionUseCase } from '../../application/use-cases/GenerateOpenApiProjectionUseCase.js';
import { GenerateStoriesProjectionUseCase } from '../../application/use-cases/GenerateStoriesProjectionUseCase.js';
import { GetStoriesUseCase } from '../../application/use-cases/GetStoriesUseCase.js';
import { ProjectBaselineUseCase } from '../../application/use-cases/ProjectBaselineUseCase.js';
import { GetRequirementsReviewStateUseCase } from '../../application/use-cases/GetRequirementsReviewStateUseCase.js';
import { RecordRequirementsDiscoveryUseCase } from '../../application/use-cases/RecordRequirementsDiscoveryUseCase.js';
import { RecordPolicyConstraintRevisionUseCase } from '../../application/use-cases/RecordPolicyConstraintRevisionUseCase.js';
import { GetPolicyConstraintRevisionUseCase } from '../../application/use-cases/GetPolicyConstraintRevisionUseCase.js';
import { GetAuthorityBundleUseCase } from '../../application/use-cases/GetAuthorityBundleUseCase.js';
import { RecordEngineeringDecisionUseCase } from '../../application/use-cases/RecordEngineeringDecisionUseCase.js';
import { TransitionEngineeringDecisionUseCase } from '../../application/use-cases/TransitionEngineeringDecisionUseCase.js';
import { GetEngineeringDecisionsUseCase } from '../../application/use-cases/GetEngineeringDecisionsUseCase.js';
import { RecordValidationRunUseCase } from '../../application/use-cases/governance/RecordValidationRunUseCase.js';
import { ApproveCandidateUseCase } from '../../application/use-cases/governance/ApproveCandidateUseCase.js';
import { EvaluateCandidatePromotionStatusUseCase } from '../../application/use-cases/governance/EvaluateCandidatePromotionStatusUseCase.js';
import { RevokeGovernanceApprovalUseCase } from '../../application/use-cases/governance/RevokeGovernanceApprovalUseCase.js';
import { ExportGovernanceAuditUseCase } from '../../application/use-cases/governance/ExportGovernanceAuditUseCase.js';
import { PruneRetentionUseCase } from '../../application/use-cases/PruneRetentionUseCase.js';
import { RepositoryFactory } from '../../infrastructure/persistence/RepositoryFactory.js';
import {
  GatewayFactory,
  type ProviderType,
  type GatewayConfig
} from '../../infrastructure/generation/GatewayFactory.js';
import { resolveGenerationRuntimeConfig } from '../../infrastructure/generation/GenerationRuntimeConfig.js';
import { DeterministicFallbackGateway } from '../../infrastructure/generation/DeterministicFallbackGateway.js';
import { MermaidCliLinterAdapter } from '../../infrastructure/validation/MermaidCliLinterAdapter.js';
import { BabelTsxValidatorAdapter } from '../../infrastructure/validation/BabelTsxValidatorAdapter.js';
import { PGliteSqlValidatorAdapter } from '../../infrastructure/validation/PGliteSqlValidatorAdapter.js';
import { OpenApiStructuralValidatorAdapter } from '../../infrastructure/validation/OpenApiStructuralValidatorAdapter.js';
import { GherkinValidatorAdapter } from '../../infrastructure/validation/GherkinValidatorAdapter.js';
import { GenericOidcAuthenticator } from '../../infrastructure/identity/GenericOidcAuthenticator.js';
import { TestAuthenticator } from '../../infrastructure/identity/TestAuthenticator.js';
import { DefaultAuthorizationPolicy } from '../../infrastructure/identity/DefaultAuthorizationPolicy.js';
import {
  TelemetryRegistry,
  StructuredOperationalLogger
} from '../../infrastructure/observability/index.js';
import { RetentionLifecyclePrunerAdapter } from '../../infrastructure/persistence/lifecycle/RetentionLifecyclePrunerAdapter.js';
import { assertLiveDeploymentCredentials } from '../../infrastructure/config/deploymentMode.js';
import { PostgresBackgroundJobRepository } from '../../infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
import { PostgresAsyncOperationStore } from '../../infrastructure/persistence/postgres/PostgresAsyncOperationStore.js';
import { FilesystemBackgroundJobRepository } from '../../infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { PostgresEpicCompilationRepository } from '../../infrastructure/persistence/postgres/PostgresEpicCompilationRepository.js';
import { FilesystemEpicCompilationRepository } from '../../infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.js';
import { PostgresRoadmapRepository } from '../../infrastructure/persistence/postgres/PostgresRoadmapRepository.js';
import { FilesystemRoadmapRepository } from '../../infrastructure/persistence/filesystem/FilesystemRoadmapRepository.js';
import { PostgresArchitecturePolicyRepository } from '../../infrastructure/persistence/postgres/PostgresArchitecturePolicyRepository.js';
import { FilesystemArchitecturePolicyRepository } from '../../infrastructure/persistence/filesystem/FilesystemArchitecturePolicyRepository.js';
import { PostgresFeaturePrioritizationRepository } from '../../infrastructure/persistence/postgres/PostgresFeaturePrioritizationRepository.js';
import { FilesystemFeaturePrioritizationRepository } from '../../infrastructure/persistence/filesystem/FilesystemFeaturePrioritizationRepository.js';
import { PostgresFeatureInventoryRepository } from '../../infrastructure/persistence/postgres/PostgresFeatureInventoryRepository.js';
import { FilesystemFeatureInventoryRepository } from '../../infrastructure/persistence/filesystem/FilesystemFeatureInventoryRepository.js';
import { PostgresCapabilityAlignmentRepository } from '../../infrastructure/persistence/postgres/PostgresCapabilityAlignmentRepository.js';
import { FilesystemCapabilityAlignmentRepository } from '../../infrastructure/persistence/filesystem/FilesystemCapabilityAlignmentRepository.js';
import { AsyncOperationRegistry } from '../asyncOperationRegistry.js';
import type { ComposeHttpServerOptions } from './types.js';

export function composeCoreRuntime(options: ComposeHttpServerOptions) {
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

  const authorizer = options.authorizer ?? new DefaultAuthorizationPolicy(telemetryRegistry);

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

  return {
    deploymentMode,
    storeDir,
    repository,
    dbClient,
    objectStore,
    telemetryRegistry,
    operationalLogger,
    provider,
    model,
    resolvedGenerationTimeoutMs,
    jobStageTimeoutMs,
    generationGateway,
    linterGateway,
    prototypeValidatorGateway,
    sqlValidatorGateway,
    openApiValidatorGateway,
    gherkinValidatorGateway,
    authenticator,
    authorizer,
    asyncOperationRegistry,
    pruneRetentionUseCase,
    architecturePolicyRepository,
    jobRepository,
    epicCompilationRepository,
    featureInventoryRepository,
    capabilityAlignmentRepository,
    featurePrioritizationRepository,
    roadmapRepository,
    compileUseCase,
    reconcileUseCase,
    baselineUseCase,
    generateArtifactUseCase,
    generatePrototypeProjectionUseCase,
    generateSqlSchemaProjectionUseCase,
    generateOpenApiProjectionUseCase,
    generateStoriesProjectionUseCase,
    getStoriesUseCase,
    projectBaselineUseCase,
    reviewStateUseCase,
    recordDiscoveryUseCase,
    recordPolicyConstraintRevisionUseCase,
    getPolicyConstraintRevisionUseCase,
    getAuthorityBundleUseCase,
    recordEngineeringDecisionUseCase,
    transitionEngineeringDecisionUseCase,
    getEngineeringDecisionsUseCase,
    recordValidationRunUseCase,
    approveCandidateUseCase,
    evaluateCandidatePromotionStatusUseCase,
    revokeGovernanceApprovalUseCase,
    exportGovernanceAuditUseCase
  };
}
