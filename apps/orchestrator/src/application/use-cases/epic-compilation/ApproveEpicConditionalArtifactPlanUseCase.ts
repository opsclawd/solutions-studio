import {
  approveEpicConditionalArtifactPlanRevision,
  EpicCompilationCandidateNotFoundError,
  EpicConditionalArtifactPlanNotFoundError,
  now as nowInstant,
  type AuthenticatedActor,
  type EpicCompilationCandidate,
  type EpicCompilationCandidateId,
  type EpicConditionalArtifactPlanRevision,
  type EpicConditionalArtifactPlanRevisionId,
  type InitiativeId,
  type ProductId
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import {
  hydrateConditionalArtifactContents,
  type HydratedConditionalArtifactContent
} from './CompileEpicConditionalArtifactsUseCase.js';
import { resolveConditionalArtifactPlanLiveState } from './resolveConditionalArtifactPlanLiveState.js';

export interface ApproveEpicConditionalArtifactPlanOutput {
  readonly planRevision: EpicConditionalArtifactPlanRevision;
  readonly liveReport: {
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
  readonly candidate?: EpicCompilationCandidate;
}

export class ApproveEpicConditionalArtifactPlanUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly revisionId: EpicConditionalArtifactPlanRevisionId;
    readonly actor: AuthenticatedActor;
  }): Promise<ApproveEpicConditionalArtifactPlanOutput> {
    this.authz.authorize(input.actor, 'product:manage');

    const revision = await this.epicCompilationRepo.getConditionalArtifactPlanRevision(
      input.revisionId,
      input.productId
    );
    if (
      !revision ||
      revision.candidateId !== input.candidateId ||
      revision.initiativeId !== input.initiativeId
    ) {
      throw new EpicConditionalArtifactPlanNotFoundError(input.revisionId, input.productId);
    }

    const candidate = await this.epicCompilationRepo.getCandidate(
      revision.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(revision.candidateId, input.productId);
    }

    const liveState = await resolveConditionalArtifactPlanLiveState({
      candidate,
      plan: revision,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo
    });

    const approved = approveEpicConditionalArtifactPlanRevision({
      plan: revision,
      actor: input.actor,
      approvedAt: nowInstant(),
      readinessBlockers: liveState.readiness.blockers,
      isStale: liveState.staleness.isStale,
      staleReasons: liveState.staleness.reasons
    });

    const saved = await this.epicCompilationRepo.approveConditionalArtifactPlanRevision({
      revisionId: approved.id,
      productId: input.productId,
      updatedRevision: approved
    });

    const postState = await resolveConditionalArtifactPlanLiveState({
      candidate,
      plan: saved,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo
    });

    const hydratedArtifacts = await hydrateConditionalArtifactContents(
      saved,
      this.requirementsRepo
    );

    return {
      planRevision: saved,
      liveReport: {
        exists: true,
        isApproved: saved.status === 'APPROVED',
        isStale: postState.staleness.isStale,
        staleReasons: postState.staleness.reasons,
        validationFailureCount: postState.readiness.validationFailureCount,
        conflictCount: postState.readiness.conflictCount,
        unresolvedDiscoveryCount: postState.readiness.unresolvedDiscoveryCount,
        externalDesignInvalidCount: postState.readiness.externalDesignInvalidCount,
        readinessBlockerMessages: postState.readiness.blockers
      },
      hydratedArtifacts,
      candidate
    };
  }
}
