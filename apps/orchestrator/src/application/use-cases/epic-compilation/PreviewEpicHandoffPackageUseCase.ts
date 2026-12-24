import {
  EpicCompilationCandidateNotFoundError,
  type AuthenticatedActor,
  type EpicCompilationCandidateId,
  type HandoffDisclosurePreview,
  type InitiativeId,
  type ProductId
} from '@solutions-studio/domain';
import type { IExternalArtifactVerifierPort } from '../../ports/epic-compilation/IExternalArtifactVerifierPort.js';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IObjectStore } from '../../ports/persistence/IObjectStore.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { GetEngineeringHandoffBundleUseCase } from '../GetEngineeringHandoffBundleUseCase.js';
import { assembleEpicHandoffPackage } from './assembleEpicHandoffPackage.js';

export class PreviewEpicHandoffPackageUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly authz: IAuthorizationPolicy,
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
  }): Promise<HandoffDisclosurePreview> {
    this.authz.authorize(input.actor, 'backlog:export');

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const assembled = await assembleEpicHandoffPackage({
      candidate,
      requestedPackageKind: 'executable-handoff-package',
      epicCompilationRepo: this.epicCompilationRepo,
      requirementsRepo: this.requirementsRepo,
      architecturePolicyRepo: this.architecturePolicyRepo,
      objectStore: this.objectStore,
      getEngineeringHandoffBundleUseCase: this.getEngineeringHandoffBundleUseCase,
      externalArtifactVerifier: this.externalArtifactVerifier,
      allowedArtifactRepositories: this.allowedArtifactRepositories,
      allowedArtifactOrigins: this.allowedArtifactOrigins
    });

    return {
      productId: candidate.productId,
      initiativeId: candidate.initiativeId,
      candidateId: candidate.id,
      candidateVersion: candidate.candidateVersion,
      candidateDigest: assembled.candidateDigest,
      packageKind: assembled.packageKind,
      isExportReady: assembled.isExportReady,
      isPlanningDownloadable: assembled.isPlanningDownloadable,
      disclosurePreviewDigest: assembled.disclosurePreviewDigest,
      includedEntries: assembled.manifest.entries,
      excludedItems: assembled.excludedItems,
      secretFindings: assembled.secretFindings,
      externalDesignVerifications: assembled.externalDesignVerifications,
      blockers: assembled.blockers
    };
  }
}
