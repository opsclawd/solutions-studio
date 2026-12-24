import type {
  AuthenticatedActor,
  ConfirmedDesignObservation,
  EpicCompilationCandidateId,
  ProductId
} from '@solutions-studio/domain';
import {
  createConfirmedDesignObservation,
  EpicCompilationCandidateNotFoundError,
  now as nowInstant
} from '@solutions-studio/domain';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import { computeConfirmedObservationsDigest } from './resolveVisualIntentContractLiveState.js';

export interface ConfirmedDesignObservationInput {
  readonly observationId: string;
  readonly designArtifactId: string;
  readonly designRevisionId: string;
  readonly screenId: string;
  readonly regionRef?: string;
  readonly observedElement: string;
  readonly behavioralNote?: string;
}

export class UpsertCandidateDesignObservationsUseCase {
  constructor(private readonly epicCompilationRepo: IEpicCompilationRepository) {}

  async execute(input: {
    readonly productId: ProductId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly actor: AuthenticatedActor;
    readonly observations: readonly ConfirmedDesignObservationInput[];
  }): Promise<{
    readonly observations: readonly ConfirmedDesignObservation[];
    readonly confirmedDesignObservationsDigest: string;
  }> {
    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const now = nowInstant();
    const domainObs = input.observations.map((o) =>
      createConfirmedDesignObservation({
        observationId: o.observationId,
        designArtifactId: o.designArtifactId,
        designRevisionId: o.designRevisionId,
        screenId: o.screenId,
        ...(o.regionRef ? { regionRef: o.regionRef } : {}),
        observedElement: o.observedElement,
        ...(o.behavioralNote ? { behavioralNote: o.behavioralNote } : {}),
        confirmedBy: input.actor.id,
        confirmedAt: now
      })
    );

    await this.epicCompilationRepo.upsertCandidateConfirmedDesignObservations({
      candidateId: candidate.id,
      productId: candidate.productId,
      observations: domainObs
    });

    const saved = await this.epicCompilationRepo.listCandidateConfirmedDesignObservations(
      candidate.id,
      candidate.productId
    );

    return {
      observations: saved,
      confirmedDesignObservationsDigest: computeConfirmedObservationsDigest(saved)
    };
  }
}
