import {
  evaluateEpicCandidateApprovalStatus,
  now as nowInstant,
  validateAndBuildSdlcBatchManifest,
  type AuthenticatedActor,
  type EpicCompilationCandidate,
  type EpicCompilationCandidateId,
  type EpicExportRunId,
  type EpicHandoffPackageId,
  type InitiativeId,
  type LiveRepositoryVerificationState,
  type ProductId,
  type SdlcBatchManifest,
  type SdlcBatchManifestBlocker,
  type SdlcBatchManifestWarning
} from '@solutions-studio/domain';
import type { BaselineExportStalenessReportDto } from '@solutions-studio/contracts';
import type { IExternalArtifactVerifierPort } from '../../ports/epic-compilation/IExternalArtifactVerifierPort.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IObjectStore } from '../../ports/persistence/IObjectStore.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { BuildStoryDependencyGraphUseCase } from '../BuildStoryDependencyGraphUseCase.js';
import type { EvaluateExportStalenessUseCase } from '../EvaluateExportStalenessUseCase.js';
import type { GetEngineeringHandoffBundleUseCase } from '../GetEngineeringHandoffBundleUseCase.js';
import { assembleEpicHandoffPackage } from './assembleEpicHandoffPackage.js';
import { loadLiveEpicAcceptanceInputs } from './resolveAcceptanceContractLiveState.js';

export interface AssembleSdlcBatchManifestInputDeps {
  readonly epicCompilationRepo: IEpicCompilationRepository;
  readonly requirementsRepo: IRequirementsRepository;
  readonly evaluateExportStalenessUseCase: EvaluateExportStalenessUseCase;
  readonly buildStoryDependencyGraphUseCase: BuildStoryDependencyGraphUseCase;
  readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
  readonly objectStore?: IObjectStore;
  readonly getEngineeringHandoffBundleUseCase?: GetEngineeringHandoffBundleUseCase;
  readonly externalArtifactVerifier?: IExternalArtifactVerifierPort;
  readonly allowedArtifactRepositories?: readonly string[];
  readonly allowedArtifactOrigins?: readonly string[];
}

export interface AssembledSdlcBatchManifestResult {
  readonly candidate: EpicCompilationCandidate;
  readonly candidateDigest: string;
  readonly handoffPackageDigest: string;
  readonly handoffPackageId?: EpicHandoffPackageId;
  readonly handoffPackageVersion?: number;
  readonly latestExportRunId?: EpicExportRunId;
  readonly isReadyForBatchExecution: boolean;
  readonly blockers: readonly SdlcBatchManifestBlocker[];
  readonly warnings: readonly SdlcBatchManifestWarning[];
  readonly manifest?: SdlcBatchManifest;
  readonly manifestDigest?: string;
}

export async function assembleSdlcBatchManifestInput(
  deps: AssembleSdlcBatchManifestInputDeps,
  input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly candidate: EpicCompilationCandidate;
    readonly actor: AuthenticatedActor;
    readonly repoIdOverride?: string;
    readonly sourceBranchOverride?: string;
    readonly inspectRemote?: boolean;
    readonly trackingIssueNumber?: number;
    readonly humanGateOrTrackerIssueNumbers?: readonly number[];
  }
): Promise<AssembledSdlcBatchManifestResult> {
  const { candidate } = input;
  const scope = {
    kind: 'initiative' as const,
    productId: candidate.productId,
    initiativeId: candidate.initiativeId
  };

  const [assembled, live, latestApproval, mappings, exportRuns] = await Promise.all([
    assembleEpicHandoffPackage({
      candidate,
      requestedPackageKind: 'executable-handoff-package',
      epicCompilationRepo: deps.epicCompilationRepo,
      requirementsRepo: deps.requirementsRepo,
      architecturePolicyRepo: deps.architecturePolicyRepo,
      objectStore: deps.objectStore,
      getEngineeringHandoffBundleUseCase: deps.getEngineeringHandoffBundleUseCase,
      externalArtifactVerifier: deps.externalArtifactVerifier,
      allowedArtifactRepositories: deps.allowedArtifactRepositories,
      allowedArtifactOrigins: deps.allowedArtifactOrigins
    }),
    loadLiveEpicAcceptanceInputs({
      candidate,
      requirementsRepo: deps.requirementsRepo,
      epicCompilationRepo: deps.epicCompilationRepo,
      architecturePolicyRepo: deps.architecturePolicyRepo
    }),
    deps.epicCompilationRepo.getLatestCandidateApproval(candidate.id, candidate.productId),
    deps.requirementsRepo.listBacklogExportMappings({
      scope,
      provider: 'github-issues'
    }),
    deps.epicCompilationRepo.listEpicExportRuns(candidate.id, candidate.productId)
  ]);

  const persistedHandoffPkg = await deps.epicCompilationRepo.getHandoffPackageByDigest(
    candidate.id,
    candidate.productId,
    assembled.packageDigest
  );

  const preflightBlockers: SdlcBatchManifestBlocker[] = [];

  const approvalStatus = evaluateEpicCandidateApprovalStatus({
    candidate,
    liveReadiness: assembled.liveReadiness,
    liveCandidateDigest: assembled.candidateDigest,
    latestApproval,
    evaluatedAt: nowInstant()
  });

  if (!approvalStatus.isApprovedForExecution) {
    preflightBlockers.push({
      code:
        candidate.approvalStatus === 'approved'
          ? 'CANDIDATE_APPROVAL_STALE'
          : 'CANDIDATE_NOT_APPROVED',
      message:
        approvalStatus.staleReasons.length > 0
          ? `Candidate approval is stale or invalid: ${approvalStatus.staleReasons.join('; ')}`
          : `Candidate '${candidate.id}' is not currently approved`,
      entityId: candidate.id
    });
  }

  for (const pkgBlocker of assembled.blockers) {
    const code =
      pkgBlocker.code === 'EXTERNAL_DESIGN_ASSET_VERIFICATION_FAILED' ||
      pkgBlocker.code === 'MISSING_OR_UNVERIFIED_VISUAL_LOCATOR'
        ? 'DESIGN_ASSET_VERIFICATION_FAILED'
        : 'HANDOFF_PACKAGE_NOT_EXPORT_READY';
    preflightBlockers.push({
      code,
      message: pkgBlocker.message,
      ...(pkgBlocker.refId !== undefined ? { entityId: pkgBlocker.refId } : {})
    });
  }

  const target = candidate.inputManifest.target;
  let liveRepository: LiveRepositoryVerificationState | undefined;
  let seedEvidenceInput:
    | {
        readonly id: string;
        readonly evidenceDigest: string;
        readonly commitSha: string;
        readonly isValid: boolean;
        readonly failureReason?: string;
      }
    | undefined;

  if (target.mode === 'registered-execution') {
    const [repo, latestSnapshot, seedEvidence] = await Promise.all([
      deps.requirementsRepo.getRegisteredRepository(target.repositoryId, candidate.productId),
      deps.requirementsRepo.getLatestRepositoryContextSnapshot(
        target.repositoryId,
        candidate.productId
      ),
      target.architectureOrigin === 'greenfield-seeded'
        ? deps.epicCompilationRepo.getLatestGreenfieldSeedEvidence({
            candidateId: candidate.id,
            productId: candidate.productId,
            repositoryId: target.repositoryId
          })
        : Promise.resolve(undefined)
    ]);

    liveRepository = repo
      ? {
          exists: true,
          status: repo.status,
          refreshStatus: repo.refreshStatus,
          repositorySlug: repo.repositorySlug,
          defaultBranch: repo.defaultBranch,
          lastObservedCommitSha: repo.lastObservedCommitSha,
          lastVerifiedCommitSha: repo.lastVerifiedCommitSha,
          latestSnapshotId: latestSnapshot?.id,
          latestSnapshotCommitSha: latestSnapshot?.commitSha
        }
      : { exists: false };

    if (seedEvidence) {
      const isValid =
        seedEvidence.observedFacts.commitSha === target.commitSha &&
        seedEvidence.observedFacts.repositorySnapshotId === target.repositorySnapshotId;
      seedEvidenceInput = {
        id: seedEvidence.id,
        evidenceDigest: seedEvidence.seedEvidenceDigest,
        commitSha: seedEvidence.observedFacts.commitSha,
        isValid,
        ...(!isValid
          ? {
              failureReason: `Greenfield seed evidence '${seedEvidence.id}' commit/snapshot does not match pinned target '${target.commitSha}'`
            }
          : {})
      };
    }
  }

  const targetContainer =
    target.mode === 'registered-execution'
      ? target.repositorySlug
      : target.prospectiveRepositorySlug;

  if (!live.baseline) {
    preflightBlockers.push({
      code: 'HANDOFF_PACKAGE_NOT_EXPORT_READY',
      message: `Approved baseline '${candidate.inputManifest.approvedBaselineId}' was not found`,
      entityId: candidate.inputManifest.approvedBaselineId
    });
    return {
      candidate,
      candidateDigest: assembled.candidateDigest,
      handoffPackageDigest: assembled.packageDigest,
      handoffPackageId: persistedHandoffPkg?.id,
      handoffPackageVersion: persistedHandoffPkg?.packageVersion,
      latestExportRunId: exportRuns[0]?.id,
      isReadyForBatchExecution: false,
      blockers: preflightBlockers,
      warnings: []
    };
  }

  let stalenessReport: BaselineExportStalenessReportDto | undefined;
  try {
    stalenessReport = await deps.evaluateExportStalenessUseCase.execute({
      baselineId: live.baseline.id,
      provider: 'github-issues',
      targetContainer,
      actor: input.actor,
      scope,
      candidateId: candidate.id,
      productId: candidate.productId,
      inspectRemote: input.inspectRemote ?? true,
      trackingIssueNumber: input.trackingIssueNumber
    });
  } catch (err) {
    preflightBlockers.push({
      code: 'REMOTE_INSPECTION_FAILED',
      message: `Remote GitHub issue inspection failed (fail-closed): ${err instanceof Error ? err.message : String(err)}`,
      entityId: targetContainer
    });
  }

  const dependencyGraph = await deps.buildStoryDependencyGraphUseCase.execute({
    baselineId: live.baseline.id,
    scope
  });

  const emptyStalenessReport: BaselineExportStalenessReportDto = stalenessReport ?? {
    baselineId: live.baseline.id,
    totalStories: 0,
    currentCount: 0,
    staleCount: 0,
    impactedCount: 0,
    unexportedCount: 0,
    conflictedCount: 0,
    stories: []
  };

  const result = validateAndBuildSdlcBatchManifest({
    candidate,
    handoffPackageDigest: assembled.packageDigest,
    handoffManifest: assembled.manifest,
    liveRepository,
    architectureFoundationRevisionId: live.architectureFoundation?.id,
    architectureFoundationContentDigest: live.architectureFoundation?.foundationContentDigest,
    seedEvidence: seedEvidenceInput,
    visualIntentContractRevisionId: live.visualIntentContract?.id,
    visualIntentContractDigest: live.visualIntentContract?.contractContentDigest,
    dependencyGraph,
    mappings,
    stalenessReport: emptyStalenessReport as never,
    excludedOperatorSeedTaskIds: live.excludedOperatorSeedTaskIds,
    excludedTrackingIssueNumber: input.trackingIssueNumber,
    excludedHumanGateOrTrackerIssueNumbers: input.humanGateOrTrackerIssueNumbers,
    repoIdOverride: input.repoIdOverride,
    sourceBranchOverride: input.sourceBranchOverride,
    preflightBlockers
  });

  if (!result.isReadyForBatchExecution) {
    return {
      candidate,
      candidateDigest: assembled.candidateDigest,
      handoffPackageDigest: assembled.packageDigest,
      handoffPackageId: persistedHandoffPkg?.id,
      handoffPackageVersion: persistedHandoffPkg?.packageVersion,
      latestExportRunId: exportRuns[0]?.id,
      isReadyForBatchExecution: false,
      blockers: result.blockers,
      warnings: result.warnings
    };
  }

  return {
    candidate,
    candidateDigest: assembled.candidateDigest,
    handoffPackageDigest: assembled.packageDigest,
    handoffPackageId: persistedHandoffPkg?.id,
    handoffPackageVersion: persistedHandoffPkg?.packageVersion,
    latestExportRunId: exportRuns[0]?.id,
    isReadyForBatchExecution: true,
    blockers: [],
    warnings: result.warnings,
    manifest: result.manifest,
    manifestDigest: result.manifestDigest
  };
}
