import type { IAuthenticator } from '../../ports/identity/IAuthenticator.js';
import type { IGenerationGateway } from '../../ports/generation/IGenerationGateway.js';
import type { IBacklogExportGateway } from '../../ports/backlog/IBacklogExportGateway.js';
import type { IRepositoryReaderPort } from '../../ports/repository/IRepositoryReaderPort.js';
import type { Phase4ExitGateAdapter, Phase4ExitGateResult } from '../runPhase4ExitGate.js';

export interface FounderMvpFakeRepoConfig {
  readonly repositorySlug: string;
  readonly externalRepositoryId?: string;
  readonly defaultBranch?: string;
  readonly visibility?: 'public' | 'private' | 'unknown';
  readonly commitSha: string;
  readonly files?: Readonly<Record<string, string | Buffer>>;
}

export interface FounderMvpFakeRepositoryPort extends IRepositoryReaderPort {
  configureRepository(config: FounderMvpFakeRepoConfig): void;
  advanceCommit(
    repositorySlug: string,
    nextCommitSha: string,
    patch?: {
      readonly upsert?: Readonly<Record<string, string | Buffer>>;
      readonly remove?: readonly string[];
    }
  ): void;
  mutateFile(
    repositorySlug: string,
    filePath: string,
    content: string | Buffer,
    commitSha?: string
  ): void;
  removeFile(repositorySlug: string, filePath: string, commitSha?: string): void;
}

export interface FounderMvpFakeBacklogGateway extends IBacklogExportGateway {
  readonly createCalls: readonly unknown[];
  readonly updateCalls: readonly unknown[];
}

export interface FounderMvpExitGateAdapter {
  createAuthenticator(): IAuthenticator;
  createGenerationGateway(): IGenerationGateway;
  createVisualInspectionGateway(): IGenerationGateway;
  createRepositoryReader(
    initialRepos?: readonly FounderMvpFakeRepoConfig[]
  ): FounderMvpFakeRepositoryPort;
  createBacklogGateway(): FounderMvpFakeBacklogGateway;
  createPhase4Adapter(): Phase4ExitGateAdapter;
}

export interface FounderMvpExitGateOptions {
  readonly adapter: FounderMvpExitGateAdapter;
  readonly candidateSha?: string;
  readonly silent?: boolean;
  readonly cleanup?: boolean;
  readonly storeDir?: string;
  readonly log?: (message: string) => void;
}

export interface CoreNoDesignOutcome {
  readonly passed: boolean;
  readonly migrationsApplied: number;
  readonly schemaVersion: number;
  readonly isolatedProductAId: string;
  readonly isolatedProductBId: string;
  readonly crossScopeBlockedStatusCodes: readonly number[];
  readonly agentApprovalRejected: boolean;
  readonly unauthenticatedApprovalRejected: boolean;
  readonly humanFixtureApprovalRecorded: boolean;
  readonly plantedBlockerRejected: boolean;
  readonly blockerRemediated: boolean;
  readonly exportedIssueCount: number;
  readonly realExternalMutationOccurred: false;
  readonly manifestId: string;
  readonly manifestIssueCount: number;
  readonly batchCommand: string;
  readonly idempotentRetryProviderCalls: number;
  readonly stalenessDetectedAfterInputMutation: boolean;
  readonly unconfirmedStaleExportBlocked: boolean;
  readonly interruptedJobRecovered: boolean;
  readonly backupRestoreRestartVerified: boolean;
}

export interface DesignArtifactOutcome {
  readonly passed: boolean;
  readonly designArtifactId: string;
  readonly designRevisionId: string;
  readonly unsafeContentRejected: boolean;
  readonly fixtureVisualInspectionConsentVerified: boolean;
  readonly fixtureVisualInspectionMode: 'fixture';
  readonly confirmedDesignObservationsRecorded: number;
  readonly designConflictDetectedAndResolved: boolean;
  readonly visualAcPresentInStories: boolean;
  readonly validExternalAssetPreflightPassed: boolean;
  readonly missingExternalAssetBlocked: boolean;
  readonly mutatedExternalAssetBlocked: boolean;
  readonly exportedWithVerifiedAssetRefs: boolean;
  readonly staleDesignRevisionBlockedExport: boolean;
}

export interface ArchitecturePolicyOutcome {
  readonly passed: boolean;
  readonly greenfieldPolicyId: string;
  readonly greenfieldPlanningOnlyBootstrapDownloaded: boolean;
  readonly unseededExportBlocked: boolean;
  readonly vacuousTestSeedRejected: boolean;
  readonly failedBoundaryViolationSeedRejected: boolean;
  readonly agentSeedSubmissionRejected: boolean;
  readonly fixtureSeedAcceptedAndResumed: boolean;
  readonly foundationToFeatureOrderVerified: boolean;
  readonly policyConstraintsPresentInIssuesAndManifest: boolean;
  readonly unapprovedExceptionBlocked: boolean;
  readonly staleSeedRejectedOnCommitDrift: boolean;
  readonly lightweightRegressionPassed: boolean;
  readonly brownfieldPreserveExistingPassed: boolean;
}

export interface LegacyAndPriorGatesOutcome {
  readonly passed: boolean;
  readonly legacyRecordsMigratedCount: number;
  readonly legacyEntityIdsPreserved: boolean;
  readonly phase1Passed: boolean;
  readonly phase2Passed: boolean;
  readonly phase3Passed: boolean;
  readonly phase4Passed: boolean;
  readonly phase4Result?: Phase4ExitGateResult;
}

export interface FounderMvpExitGateResult {
  readonly success: boolean;
  readonly evidenceClass: 'FIXTURE_ONLY';
  readonly humanPilotCompleted: false;
  readonly founderSignOffClaimed: false;
  readonly realExternalMutationOccurred: false;
  readonly candidateSha: string;
  readonly durationMs: number;
  readonly executedAt: string;
  readonly coreNoDesignOutcome: CoreNoDesignOutcome;
  readonly designArtifactOutcome: DesignArtifactOutcome;
  readonly architecturePolicyOutcome: ArchitecturePolicyOutcome;
  readonly legacyAndPriorGatesOutcome: LegacyAndPriorGatesOutcome;
  readonly syntheticFixtureNotices: readonly string[];
  readonly limitations: readonly string[];
}
