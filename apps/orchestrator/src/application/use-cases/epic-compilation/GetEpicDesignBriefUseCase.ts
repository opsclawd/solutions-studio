import type {
  EpicCompilationCandidateId,
  EpicDesignBriefRevision,
  ProductId
} from '@solutions-studio/domain';
import {
  EpicCompilationCandidateNotFoundError,
  EpicDesignBriefNotFoundError
} from '@solutions-studio/domain';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';

export class GetEpicDesignBriefUseCase {
  constructor(private readonly epicCompilationRepo: IEpicCompilationRepository) {}

  async execute(input: {
    readonly productId: ProductId;
    readonly candidateId: EpicCompilationCandidateId;
  }): Promise<{
    readonly latestRevision?: EpicDesignBriefRevision;
    readonly revisions: readonly EpicDesignBriefRevision[];
  }> {
    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const revisions = await this.epicCompilationRepo.listDesignBriefRevisions(
      input.candidateId,
      input.productId
    );
    const latestRevision = revisions[0];

    return {
      ...(latestRevision ? { latestRevision } : {}),
      revisions
    };
  }

  async getByRevisionId(input: {
    readonly productId: ProductId;
    readonly revisionId: EpicDesignBriefRevision['id'];
  }): Promise<EpicDesignBriefRevision> {
    const revision = await this.epicCompilationRepo.getDesignBriefRevision(
      input.revisionId,
      input.productId
    );
    if (!revision) {
      throw new EpicDesignBriefNotFoundError(input.revisionId, input.productId);
    }
    return revision;
  }
}
