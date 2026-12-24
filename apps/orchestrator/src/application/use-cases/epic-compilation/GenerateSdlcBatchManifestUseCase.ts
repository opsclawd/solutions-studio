import {
  createActorId,
  deriveSdlcBatchManifestId,
  EpicCompilationCandidateNotFoundError,
  now as nowInstant,
  SdlcBatchManifestBlockedError,
  type AuthenticatedActor,
  type EpicCompilationCandidateId,
  type InitiativeId,
  type ProductId,
  type SdlcBatchManifestFreshness,
  type SdlcBatchManifestRecord
} from '@solutions-studio/domain';
import type { IExternalArtifactVerifierPort } from '../../ports/epic-compilation/IExternalArtifactVerifierPort.js';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IObjectStore } from '../../ports/persistence/IObjectStore.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { BuildStoryDependencyGraphUseCase } from '../BuildStoryDependencyGraphUseCase.js';
import type { EvaluateExportStalenessUseCase } from '../EvaluateExportStalenessUseCase.js';
import type { GetEngineeringHandoffBundleUseCase } from '../GetEngineeringHandoffBundleUseCase.js';
import { assembleSdlcBatchManifestInput } from './assembleSdlcBatchManifestInput.js';

export interface GenerateSdlcBatchManifestResult {
  readonly record: SdlcBatchManifestRecord;
  readonly reusedExisting: boolean;
  readonly freshness: SdlcBatchManifestFreshness;
}

export class GenerateSdlcBatchManifestUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly authz: IAuthorizationPolicy,
    private readonly evaluateExportStalenessUseCase: EvaluateExportStalenessUseCase,
    private readonly buildStoryDependencyGraphUseCase: BuildStoryDependencyGraphUseCase,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository,
    private readonly objectStore?: IObjectStore,
    private readonly getEngineeringHandoffBundleUseCase?: GetEngineeringHandoffBundleUseCase,
    private readonly externalArtifactVerifier?: IExternalArtifactVerifierPort,
    private readonly allowedArtifactRepositories: readonly string[] = [],
    private readonly allowedArtifactOrigins: readonly string[] = []
  ) {}

  async execute(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly actor: AuthenticatedActor;
    readonly repoId?: string;
    readonly sourceBranch?: string;
    readonly inspectRemote?: boolean;
    readonly trackingIssueNumber?: number;
    readonly humanGateOrTrackerIssueNumbers?: readonly number[];
  }): Promise<GenerateSdlcBatchManifestResult> {
    this.authz.authorize(input.actor, 'backlog:export');

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const assembled = await assembleSdlcBatchManifestInput(
      {
        epicCompilationRepo: this.epicCompilationRepo,
        requirementsRepo: this.requirementsRepo,
        evaluateExportStalenessUseCase: this.evaluateExportStalenessUseCase,
        buildStoryDependencyGraphUseCase: this.buildStoryDependencyGraphUseCase,
        architecturePolicyRepo: this.architecturePolicyRepo,
        objectStore: this.objectStore,
        getEngineeringHandoffBundleUseCase: this.getEngineeringHandoffBundleUseCase,
        externalArtifactVerifier: this.externalArtifactVerifier,
        allowedArtifactRepositories: this.allowedArtifactRepositories,
        allowedArtifactOrigins: this.allowedArtifactOrigins
      },
      {
        productId: input.productId,
        initiativeId: input.initiativeId,
        candidateId: input.candidateId,
        candidate,
        actor: input.actor,
        repoIdOverride: input.repoId,
        sourceBranchOverride: input.sourceBranch,
        inspectRemote: input.inspectRemote,
        trackingIssueNumber: input.trackingIssueNumber,
        humanGateOrTrackerIssueNumbers: input.humanGateOrTrackerIssueNumbers
      }
    );

    if (!assembled.isReadyForBatchExecution || !assembled.manifest || !assembled.manifestDigest) {
      throw new SdlcBatchManifestBlockedError(candidate.id, assembled.blockers);
    }

    const existing = await this.epicCompilationRepo.getSdlcBatchManifestByDigest(
      candidate.id,
      candidate.productId,
      assembled.manifestDigest
    );
    if (existing) {
      return {
        record: existing,
        reusedExisting: true,
        freshness: {
          status: 'current',
          warnings: []
        }
      };
    }

    const manifestVersion = await this.epicCompilationRepo.getNextSdlcBatchManifestVersion(
      candidate.id,
      candidate.productId
    );

    const record: SdlcBatchManifestRecord = {
      id: deriveSdlcBatchManifestId(candidate.id, assembled.manifestDigest),
      productId: candidate.productId,
      initiativeId: candidate.initiativeId,
      candidateId: candidate.id,
      candidateVersion: candidate.candidateVersion,
      manifestVersion,
      manifestDigest: assembled.manifestDigest,
      ...(assembled.handoffPackageId !== undefined
        ? { handoffPackageId: assembled.handoffPackageId }
        : {}),
      ...(assembled.handoffPackageVersion !== undefined
        ? { handoffPackageVersion: assembled.handoffPackageVersion }
        : {}),
      ...(assembled.latestExportRunId !== undefined
        ? { latestExportRunId: assembled.latestExportRunId }
        : {}),
      ...(input.trackingIssueNumber !== undefined
        ? { excludedTrackingIssueNumber: input.trackingIssueNumber }
        : {}),
      ...(input.humanGateOrTrackerIssueNumbers !== undefined &&
      input.humanGateOrTrackerIssueNumbers.length > 0
        ? {
            excludedHumanGateOrTrackerIssueNumbers: [...input.humanGateOrTrackerIssueNumbers]
          }
        : {}),
      manifest: assembled.manifest,
      createdAt: nowInstant(),
      createdBy: createActorId(input.actor.id)
    };

    const saved = await this.epicCompilationRepo.saveSdlcBatchManifest(record);
    return {
      record: saved,
      reusedExisting: false,
      freshness: {
        status: 'current',
        warnings: []
      }
    };
  }
}
