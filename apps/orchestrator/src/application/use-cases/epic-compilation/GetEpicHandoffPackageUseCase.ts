import { createHash } from 'node:crypto';
import {
  EpicCompilationCandidateNotFoundError,
  EpicHandoffPackageNotFoundError,
  HandoffPackageArtifactIntegrityError,
  type AuthenticatedActor,
  type EpicCompilationCandidateId,
  type EpicHandoffPackageId,
  type EpicHandoffPackageRecord,
  type InitiativeId,
  type ProductId
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IObjectStore } from '../../ports/persistence/IObjectStore.js';

export class GetEpicHandoffPackageUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly objectStore: IObjectStore,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async list(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly actor: AuthenticatedActor;
  }): Promise<{ readonly packages: readonly EpicHandoffPackageRecord[] }> {
    this.authz.authorize(input.actor, 'backlog:export');

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const packages = await this.epicCompilationRepo.listHandoffPackages(
      input.candidateId,
      input.productId
    );
    return { packages };
  }

  async get(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly packageId: EpicHandoffPackageId;
    readonly actor: AuthenticatedActor;
  }): Promise<{ readonly handoffPackage: EpicHandoffPackageRecord }> {
    this.authz.authorize(input.actor, 'backlog:export');

    const pkg = await this.epicCompilationRepo.getHandoffPackage(input.packageId, input.productId);
    if (!pkg || pkg.initiativeId !== input.initiativeId || pkg.candidateId !== input.candidateId) {
      throw new EpicHandoffPackageNotFoundError(input.packageId, input.productId);
    }
    return { handoffPackage: pkg };
  }

  async download(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly packageId: EpicHandoffPackageId;
    readonly actor: AuthenticatedActor;
  }): Promise<{
    readonly handoffPackage: EpicHandoffPackageRecord;
    readonly filename: string;
    readonly contentType: 'application/gzip';
    readonly archiveBuffer: Buffer;
  }> {
    const { handoffPackage } = await this.get(input);
    const bytes = await this.objectStore.getObject(handoffPackage.archiveObjectKey);
    if (!bytes) {
      throw new HandoffPackageArtifactIntegrityError(
        handoffPackage.archiveObjectKey,
        'Stored handoff package archive is missing from object store'
      );
    }
    const actualSha = createHash('sha256').update(bytes).digest('hex');
    if (actualSha !== handoffPackage.archiveSha256) {
      throw new HandoffPackageArtifactIntegrityError(
        handoffPackage.archiveObjectKey,
        `Archive SHA-256 mismatch: expected '${handoffPackage.archiveSha256}', got '${actualSha}'`
      );
    }

    return {
      handoffPackage,
      filename: `epic-handoff-${handoffPackage.initiativeId}-v${handoffPackage.packageVersion}-${handoffPackage.packageDigest.slice(0, 12)}.tar.gz`,
      contentType: 'application/gzip',
      archiveBuffer: bytes
    };
  }
}
