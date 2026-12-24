import {
  EpicCompilationCandidateNotFoundError,
  type AuthenticatedActor,
  type EpicCompilationCandidateId,
  type InitiativeId,
  type ProductId
} from '@solutions-studio/domain';
import type { PreviewSdlcBatchManifestResponseDto } from '@solutions-studio/contracts';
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

export class PreviewSdlcBatchManifestUseCase {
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
  }): Promise<PreviewSdlcBatchManifestResponseDto> {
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

    return {
      productId: candidate.productId,
      initiativeId: candidate.initiativeId,
      candidateId: candidate.id,
      candidateVersion: candidate.candidateVersion,
      candidateDigest: assembled.candidateDigest,
      handoffPackageDigest: assembled.handoffPackageDigest,
      isReadyForBatchExecution: assembled.isReadyForBatchExecution,
      blockers: [...assembled.blockers],
      warnings: [...assembled.warnings],
      ...(assembled.manifest !== undefined
        ? {
            manifest:
              assembled.manifest as unknown as PreviewSdlcBatchManifestResponseDto['manifest'],
            manifestDigest: assembled.manifestDigest,
            batchCommand: assembled.manifest
              .command as unknown as PreviewSdlcBatchManifestResponseDto['batchCommand']
          }
        : {})
    };
  }
}
