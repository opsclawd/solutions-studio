import {
  createEpicArchitectureFoundationRevisionId,
  createEpicCompilationCandidateId,
  createInitiativeId,
  createProductId,
  EpicArchitectureFoundationNotFoundError,
  EpicCompilationCandidateNotFoundError,
  renderArchitectureFoundationMarkdownBundle,
  type ArchitectureFoundationMarkdownBundle,
  type AuthenticatedActor
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';

export class ExportEpicArchitectureFoundationMarkdownUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly initiativeId: string;
    readonly candidateId: string;
    readonly revisionId: string;
    readonly actor: AuthenticatedActor;
  }): Promise<ArchitectureFoundationMarkdownBundle> {
    const productId = createProductId(input.productId);
    const initiativeId = createInitiativeId(input.initiativeId);
    const candidateId = createEpicCompilationCandidateId(input.candidateId);
    const revisionId = createEpicArchitectureFoundationRevisionId(input.revisionId);
    this.authz.authorize(input.actor, 'product:manage');

    const candidate = await this.epicCompilationRepo.getCandidate(candidateId, productId);
    if (!candidate || candidate.initiativeId !== initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
    }

    const revision = await this.epicCompilationRepo.getArchitectureFoundationRevision(
      revisionId,
      productId
    );
    if (!revision || revision.candidateId !== candidate.id) {
      throw new EpicArchitectureFoundationNotFoundError(revisionId, productId);
    }

    return renderArchitectureFoundationMarkdownBundle(revision);
  }
}
