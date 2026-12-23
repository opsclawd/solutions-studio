import {
  EpicCompilationCandidateNotFoundError,
  type AuthenticatedActor,
  type EpicCompilationCandidateId,
  type EpicIndependentReview,
  type IndependentReviewReadinessResult,
  type InitiativeId,
  type ProductId
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import { resolveIndependentReviewLiveState } from './resolveIndependentReviewLiveState.js';

export interface GetIndependentEpicReviewOutput {
  readonly latestReview?: EpicIndependentReview;
  readonly reviews: readonly EpicIndependentReview[];
  readonly liveReport?: IndependentReviewReadinessResult;
}

export class GetIndependentEpicReviewUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly authz: IAuthorizationPolicy,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
  ) {}

  async execute(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly actor: AuthenticatedActor;
  }): Promise<GetIndependentEpicReviewOutput> {
    this.authz.authorize(input.actor, 'product:manage');

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const reviews = await this.epicCompilationRepo.listIndependentReviews(
      candidate.id,
      candidate.productId
    );
    const latestReview = reviews[0];
    if (!latestReview) {
      return { reviews: [] };
    }

    const liveState = await resolveIndependentReviewLiveState({
      candidate,
      review: latestReview,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      architecturePolicyRepo: this.architecturePolicyRepo
    });

    return {
      latestReview,
      reviews,
      liveReport: liveState.readiness
    };
  }
}
