import {
  EpicCompilationCandidateNotFoundError,
  type EpicCompilationCandidateId,
  type EpicConditionalArtifactPlanRevision,
  type InitiativeId,
  type ProductId
} from '@solutions-studio/domain';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import {
  hydrateConditionalArtifactContents,
  type HydratedConditionalArtifactContent
} from './CompileEpicConditionalArtifactsUseCase.js';
import { resolveConditionalArtifactPlanLiveState } from './resolveConditionalArtifactPlanLiveState.js';

export interface GetEpicConditionalArtifactPlanOutput {
  readonly latestRevision?: EpicConditionalArtifactPlanRevision;
  readonly revisions: readonly EpicConditionalArtifactPlanRevision[];
  readonly liveReport?: {
    readonly exists: boolean;
    readonly isApproved: boolean;
    readonly isStale: boolean;
    readonly staleReasons: readonly string[];
    readonly validationFailureCount: number;
    readonly conflictCount: number;
    readonly unresolvedDiscoveryCount: number;
    readonly externalDesignInvalidCount: number;
    readonly readinessBlockerMessages: readonly string[];
  };
  readonly hydratedArtifacts: readonly HydratedConditionalArtifactContent[];
}

export class GetEpicConditionalArtifactPlanUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository
  ) {}

  async execute(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
  }): Promise<GetEpicConditionalArtifactPlanOutput> {
    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const revisions = await this.epicCompilationRepo.listConditionalArtifactPlanRevisions(
      input.candidateId,
      input.productId
    );
    const latest = revisions[0];
    if (!latest) {
      return {
        revisions,
        hydratedArtifacts: []
      };
    }

    const liveState = await resolveConditionalArtifactPlanLiveState({
      candidate,
      plan: latest,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo
    });

    const displayedLatest =
      liveState.staleness.isStale && latest.status !== 'SUPERSEDED'
        ? Object.freeze({ ...latest, status: 'STALE' as const })
        : latest;

    const hydratedArtifacts = await hydrateConditionalArtifactContents(
      displayedLatest,
      this.requirementsRepo
    );

    return {
      latestRevision: displayedLatest,
      revisions,
      liveReport: {
        exists: true,
        isApproved: displayedLatest.status === 'APPROVED',
        isStale: liveState.staleness.isStale,
        staleReasons: liveState.staleness.reasons,
        validationFailureCount: liveState.readiness.validationFailureCount,
        conflictCount: liveState.readiness.conflictCount,
        unresolvedDiscoveryCount: liveState.readiness.unresolvedDiscoveryCount,
        externalDesignInvalidCount: liveState.readiness.externalDesignInvalidCount,
        readinessBlockerMessages: liveState.readiness.blockers
      },
      hydratedArtifacts
    };
  }
}
