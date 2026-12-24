import { createHash } from 'node:crypto';
import {
  deriveEpicHandoffPackageId,
  EpicCompilationCandidateNotFoundError,
  EpicHandoffPackageBlockedError,
  HandoffPackageArtifactIntegrityError,
  HandoffPackageDisclosureMismatchError,
  now as nowInstant,
  type AuthenticatedActor,
  type EpicCompilationCandidateId,
  type EpicHandoffPackageRecord,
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
import { buildDeterministicTarGz } from './deterministicTarGz.js';

export class RenderEpicHandoffPackageUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly objectStore: IObjectStore,
    private readonly authz: IAuthorizationPolicy,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository,
    private readonly getEngineeringHandoffBundleUseCase?: GetEngineeringHandoffBundleUseCase,
    private readonly externalArtifactVerifier?: IExternalArtifactVerifierPort,
    private readonly allowedArtifactRepositories: readonly string[] = [],
    private readonly allowedArtifactOrigins: readonly string[] = []
  ) {}

  async execute(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly expectedDisclosurePreviewDigest?: string;
    readonly actor: AuthenticatedActor;
  }): Promise<{
    readonly handoffPackage: EpicHandoffPackageRecord;
    readonly reusedExisting: boolean;
  }> {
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

    if (
      input.expectedDisclosurePreviewDigest &&
      input.expectedDisclosurePreviewDigest !== assembled.disclosurePreviewDigest
    ) {
      throw new HandoffPackageDisclosureMismatchError(
        input.expectedDisclosurePreviewDigest,
        assembled.disclosurePreviewDigest
      );
    }

    if (!assembled.isExportReady || assembled.blockers.length > 0) {
      throw new EpicHandoffPackageBlockedError(
        candidate.id,
        assembled.blockers.map((b) => b.code),
        assembled.blockers.map((b) => `${b.code}: ${b.message}`)
      );
    }

    const existing = await this.epicCompilationRepo.getHandoffPackageByDigest(
      candidate.id,
      candidate.productId,
      assembled.packageDigest
    );
    if (existing) {
      const existingBytes = await this.objectStore.getObject(existing.archiveObjectKey);
      if (!existingBytes) {
        throw new HandoffPackageArtifactIntegrityError(
          existing.archiveObjectKey,
          'Immutable handoff package archive is missing from object store'
        );
      }
      const actualArchiveSha = createHash('sha256').update(existingBytes).digest('hex');
      if (actualArchiveSha !== existing.archiveSha256) {
        throw new HandoffPackageArtifactIntegrityError(
          existing.archiveObjectKey,
          `Archive SHA-256 mismatch: expected '${existing.archiveSha256}', got '${actualArchiveSha}'`
        );
      }
      return { handoffPackage: existing, reusedExisting: true };
    }

    const archiveBuffer = buildDeterministicTarGz(
      assembled.entries.map((e) => ({ path: e.path, data: e.data }))
    );
    const archiveSha256 = createHash('sha256').update(archiveBuffer).digest('hex');
    const archiveObjectKey = `products/${candidate.productId}/initiatives/${candidate.initiativeId}/handoff-packages/${candidate.id}/${assembled.packageDigest}.tar.gz`;

    await this.objectStore.putObject(archiveObjectKey, archiveBuffer, {
      contentType: 'application/gzip',
      contentHash: archiveSha256,
      overwrite: true
    });

    const packageVersion = await this.epicCompilationRepo.getNextHandoffPackageVersion(
      candidate.id,
      candidate.productId
    );
    const record: EpicHandoffPackageRecord = {
      id: deriveEpicHandoffPackageId(candidate.id, assembled.packageDigest),
      productId: candidate.productId,
      initiativeId: candidate.initiativeId,
      candidateId: candidate.id,
      candidateVersion: candidate.candidateVersion,
      packageVersion,
      packageKind: 'executable-handoff-package',
      isExportReady: true,
      packageDigest: assembled.packageDigest,
      archiveObjectKey,
      archiveSha256,
      archiveByteCount: archiveBuffer.byteLength,
      disclosurePreviewDigest: assembled.disclosurePreviewDigest,
      manifest: assembled.manifest,
      renderedAt: nowInstant(),
      renderedBy: input.actor.id
    };

    const saved = await this.epicCompilationRepo.saveHandoffPackage(record);
    return { handoffPackage: saved, reusedExisting: false };
  }
}
