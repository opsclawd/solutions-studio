import {
  EpicCompilationCandidateNotFoundError,
  EpicPlanningSpecBlockedError,
  HandoffPackageSensitiveDataError,
  type AuthenticatedActor,
  type EpicCompilationCandidateId,
  type InitiativeId,
  type ProductId
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IObjectStore } from '../../ports/persistence/IObjectStore.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { GetEngineeringHandoffBundleUseCase } from '../GetEngineeringHandoffBundleUseCase.js';
import { assembleEpicHandoffPackage } from './assembleEpicHandoffPackage.js';
import { buildDeterministicTarGz } from './deterministicTarGz.js';

export class ExportPlanningOnlyPackageUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly authz: IAuthorizationPolicy,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository,
    private readonly objectStore?: IObjectStore,
    private readonly getEngineeringHandoffBundleUseCase?: GetEngineeringHandoffBundleUseCase
  ) {}

  async execute(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly actor: AuthenticatedActor;
  }): Promise<{
    readonly filename: string;
    readonly contentType: 'application/gzip';
    readonly archiveBuffer: Buffer;
    readonly packageDigest: string;
    readonly isExportReady: false;
  }> {
    this.authz.authorize(input.actor, 'product:manage');

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const assembled = await assembleEpicHandoffPackage({
      candidate,
      requestedPackageKind: 'planning-only-specification',
      epicCompilationRepo: this.epicCompilationRepo,
      requirementsRepo: this.requirementsRepo,
      architecturePolicyRepo: this.architecturePolicyRepo,
      objectStore: this.objectStore,
      getEngineeringHandoffBundleUseCase: this.getEngineeringHandoffBundleUseCase
    });

    if (!assembled.isPlanningDownloadable) {
      throw new EpicPlanningSpecBlockedError(
        candidate.id,
        assembled.blockers.map((b) => `${b.code}: ${b.message}`)
      );
    }

    if (assembled.secretFindings.length > 0) {
      const first = assembled.secretFindings[0]!;
      throw new HandoffPackageSensitiveDataError(
        first.location,
        `${first.patternKey}: ${first.message}`
      );
    }

    const archiveBuffer = buildDeterministicTarGz(
      assembled.entries.map((e) => ({ path: e.path, data: e.data }))
    );

    return {
      filename: `epic-planning-only-${candidate.initiativeId}-v${candidate.candidateVersion}.tar.gz`,
      contentType: 'application/gzip',
      archiveBuffer,
      packageDigest: assembled.packageDigest,
      isExportReady: false
    };
  }
}
