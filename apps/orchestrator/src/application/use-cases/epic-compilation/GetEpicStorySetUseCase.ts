import {
  EpicCompilationCandidateNotFoundError,
  EpicStorySetNotFoundError,
  type EpicCompilationCandidateId,
  type EpicStorySetReadinessResult,
  type EpicStorySetRevision,
  type EpicStorySetRevisionId,
  type InitiativeId,
  type ProductId
} from '@solutions-studio/domain';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import { resolveStorySetLiveState } from './resolveStorySetLiveState.js';

export interface GetEpicStorySetOutput {
  readonly latestRevision?: EpicStorySetRevision;
  readonly revisions: readonly EpicStorySetRevision[];
  readonly liveReport?: EpicStorySetReadinessResult;
}

export class GetEpicStorySetUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
  ) {}

  async execute(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly revisionId?: EpicStorySetRevisionId;
  }): Promise<GetEpicStorySetOutput> {
    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const revisions = await this.epicCompilationRepo.listStorySetRevisions(
      input.candidateId,
      input.productId
    );

    const target = input.revisionId
      ? revisions.find((r) => r.id === input.revisionId)
      : revisions[0];

    if (input.revisionId && !target) {
      throw new EpicStorySetNotFoundError(input.revisionId, input.productId);
    }
    if (!target) {
      return { revisions };
    }

    const liveState = await resolveStorySetLiveState({
      candidate,
      storySet: target,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      architecturePolicyRepo: this.architecturePolicyRepo
    });

    const displayed =
      liveState.staleness.isStale && target.status !== 'SUPERSEDED'
        ? Object.freeze({
            ...target,
            status: 'STALE' as const,
            staleReasons:
              target.staleReasons.length > 0
                ? target.staleReasons
                : liveState.staleness.staleReasons
          })
        : target;

    return {
      latestRevision: displayed,
      revisions,
      liveReport: liveState.readiness
    };
  }
}
