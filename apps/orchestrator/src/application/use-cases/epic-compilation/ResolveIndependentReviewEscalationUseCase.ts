import {
  EpicCompilationCandidateNotFoundError,
  EpicIndependentReviewNotFoundError,
  now as nowInstant,
  resolveEpicReviewEscalation,
  type AuthenticatedActor,
  type EpicCompilationCandidate,
  type EpicCompilationCandidateId,
  type EpicIndependentReview,
  type EpicIndependentReviewId,
  type EpicReviewEscalationDisposition,
  type EpicReviewEscalationId,
  type IndependentReviewReadinessResult,
  type InitiativeId,
  type ProductId
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import { resolveIndependentReviewLiveState } from './resolveIndependentReviewLiveState.js';

export interface ResolveIndependentReviewEscalationOutput {
  readonly review: EpicIndependentReview;
  readonly liveReport: IndependentReviewReadinessResult;
  readonly candidate?: EpicCompilationCandidate;
}

export class ResolveIndependentReviewEscalationUseCase {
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
    readonly reviewId: EpicIndependentReviewId;
    readonly escalationId: EpicReviewEscalationId;
    readonly disposition: EpicReviewEscalationDisposition;
    readonly rationale: string;
    readonly actor: AuthenticatedActor;
  }): Promise<ResolveIndependentReviewEscalationOutput> {
    this.authz.authorize(input.actor, 'product:manage');

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const review = await this.epicCompilationRepo.getIndependentReview(
      input.reviewId,
      input.productId
    );
    if (
      !review ||
      review.candidateId !== input.candidateId ||
      review.initiativeId !== input.initiativeId
    ) {
      throw new EpicIndependentReviewNotFoundError(input.reviewId, input.productId);
    }

    const resolved = resolveEpicReviewEscalation({
      review,
      escalationId: input.escalationId,
      actor: input.actor,
      disposition: input.disposition,
      rationale: input.rationale,
      resolvedAt: nowInstant()
    });

    const updated = await this.epicCompilationRepo.updateIndependentReview({
      reviewId: resolved.id,
      productId: candidate.productId,
      updatedReview: resolved
    });

    const liveState = await resolveIndependentReviewLiveState({
      candidate,
      review: updated,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      architecturePolicyRepo: this.architecturePolicyRepo
    });

    return {
      review: updated,
      liveReport: liveState.readiness,
      candidate
    };
  }
}
